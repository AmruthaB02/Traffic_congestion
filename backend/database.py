from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import hashlib
import secrets
import sqlite3
from pathlib import Path
from werkzeug.security import check_password_hash, generate_password_hash

DB_PATH = Path(__file__).resolve().parent / "data" / "traffic.db"
DEMO_USER_EMAIL = "demo@trafficiq.local"
DEMO_USER_PASSWORD = "traffic123"
DEMO_USER_NAME = "Traffic Operator"
ADMIN_USER_EMAIL = "admin@trafficiq.local"
ADMIN_USER_PASSWORD = "admin123"
ADMIN_USER_NAME = "System Admin"

@contextmanager
def get_connection():
    """Open a SQLite connection and guarantee it commits/rolls back and closes cleanly."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def _seed_user(conn, name: str, email: str, password: str, role: str):
    existing = conn.execute("SELECT id, role FROM users WHERE email = ?", (email,)).fetchone()
    if not existing:
        conn.execute(
            "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
            (name, email, generate_password_hash(password), role)
        )
    elif role == "Admin" and existing["role"] != "Admin":
        conn.execute("UPDATE users SET role = 'Admin' WHERE id = ?", (existing["id"],))


def init_db():
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS predictions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                segment TEXT NOT NULL,
                vehicle_count REAL NOT NULL,
                average_speed REAL NOT NULL,
                occupancy REAL NOT NULL,
                forecast_hour INTEGER NOT NULL,
                predicted_vehicle_count REAL NOT NULL,
                predicted_speed REAL NOT NULL,
                congestion_level TEXT NOT NULL,
                congestion_score REAL NOT NULL
            )
        """)
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(predictions)").fetchall()}
        if "user_id" not in columns:
            conn.execute("ALTER TABLE predictions ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE SET NULL")
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'Analyst'
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                expires_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)
        _seed_user(conn, DEMO_USER_NAME, DEMO_USER_EMAIL, DEMO_USER_PASSWORD, "Operator")
        _seed_user(conn, ADMIN_USER_NAME, ADMIN_USER_EMAIL, ADMIN_USER_PASSWORD, "Admin")


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _public_user(row) -> dict:
    return {
        "id": int(row["id"]),
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
        "created_at": row["created_at"],
    }


def create_user(name: str, email: str, password: str) -> dict:
    """Register a new user with a salted password hash and return public user fields."""
    normalized_email = email.strip().lower()
    clean_name = name.strip()
    try:
        with get_connection() as conn:
            cur = conn.execute(
                "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
                (clean_name, normalized_email, generate_password_hash(password), "Analyst")
            )
            row = conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _public_user(row)
    except sqlite3.IntegrityError:
        raise ValueError("An account with this email already exists.")


def authenticate_user(email: str, password: str):
    """Verify email and password, returning public user metadata or None."""
    normalized_email = email.strip().lower()
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (normalized_email,)).fetchone()
    if not row or not check_password_hash(row["password_hash"], password):
        return None
    return _public_user(row)


def create_session(user_id: int, ttl_hours: int = 24 * 7) -> str:
    """Create a persistent bearer session token and purge expired sessions."""
    token = secrets.token_urlsafe(32)
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    expires_iso = (datetime.now(timezone.utc) + timedelta(hours=ttl_hours)).strftime("%Y-%m-%d %H:%M:%S")
    with get_connection() as conn:
        conn.execute("DELETE FROM sessions WHERE expires_at <= ?", (now_iso,))
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (_hash_token(token), user_id, expires_iso)
        )
    return token


def get_user_by_token(token: str):
    """Resolve an active bearer token to its public user object, or None if invalid/expired."""
    if not token:
        return None
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    with get_connection() as conn:
        row = conn.execute("""
            SELECT u.*
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > ?
        """, (_hash_token(token), now_iso)).fetchone()
    return _public_user(row) if row else None


def delete_session(token: str):
    """Invalidate a bearer session token."""
    if not token:
        return
    with get_connection() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash_token(token),))

def save_prediction(payload, result, user_id=None):
    with get_connection() as conn:
        cur = conn.execute("""
            INSERT INTO predictions (
                user_id, segment, vehicle_count, average_speed, occupancy, forecast_hour,
                predicted_vehicle_count, predicted_speed, congestion_level, congestion_score
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            user_id, payload["segment"], payload["vehicle_count"], payload["average_speed"],
            payload["occupancy"], payload["forecast_hour"],
            result["predicted_vehicle_count"], result["predicted_speed"],
            result["congestion_level"], result["congestion_score"]
        ))
        return cur.lastrowid


def get_history(limit=100, user_id=None):
    query = """
        SELECT
            p.*,
            u.name AS user_name,
            u.email AS user_email
        FROM predictions p
        LEFT JOIN users u ON u.id = p.user_id
    """
    params = []
    if user_id is not None:
        query += " WHERE p.user_id = ?"
        params.append(user_id)
    query += " ORDER BY p.id DESC LIMIT ?"
    params.append(limit)
    with get_connection() as conn:
        rows = conn.execute(query, params).fetchall()
    return [dict(row) for row in rows]


def get_overview_stats(user_id=None):
    """Aggregate total predictions, severity distribution, and average volume (optionally scoped to one user)."""
    counts = {"Low": 0, "Moderate": 0, "High": 0, "Severe": 0}
    where_clause = " WHERE user_id = ?" if user_id is not None else ""
    params = (user_id,) if user_id is not None else ()
    with get_connection() as conn:
        summary = conn.execute(f"""
            SELECT
                COUNT(*) AS total_predictions,
                COALESCE(AVG(predicted_vehicle_count), 0) AS average_predicted_volume
            FROM predictions{where_clause}
        """, params).fetchone()
        dist_rows = conn.execute(f"""
            SELECT congestion_level, COUNT(*) AS count
            FROM predictions{where_clause}
            GROUP BY congestion_level
        """, params).fetchall()
    for row in dist_rows:
        level = row["congestion_level"]
        counts[level] = counts.get(level, 0) + int(row["count"])
    total = int(summary["total_predictions"])
    return {
        "total_predictions": total,
        "congestion_distribution": counts,
        "average_predicted_volume": round(float(summary["average_predicted_volume"]), 1) if total else 0,
    }


def get_all_users_with_stats():
    """Return all registered users alongside their prediction activity summary."""
    with get_connection() as conn:
        rows = conn.execute("""
            SELECT
                u.id,
                u.name,
                u.email,
                u.role,
                u.created_at,
                COUNT(p.id) AS prediction_count,
                COALESCE(ROUND(AVG(p.predicted_vehicle_count), 1), 0) AS average_predicted_volume,
                MAX(p.created_at) AS last_prediction_at
            FROM users u
            LEFT JOIN predictions p ON p.user_id = u.id
            GROUP BY u.id
            ORDER BY CASE WHEN u.role = 'Admin' THEN 0 ELSE 1 END, u.id ASC
        """).fetchall()
    return [dict(row) for row in rows]

import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "data" / "traffic.db"

def get_connection():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS predictions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
        conn.commit()

def save_prediction(payload, result):
    with get_connection() as conn:
        cur = conn.execute("""
            INSERT INTO predictions (
                segment, vehicle_count, average_speed, occupancy, forecast_hour,
                predicted_vehicle_count, predicted_speed, congestion_level, congestion_score
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            payload["segment"], payload["vehicle_count"], payload["average_speed"],
            payload["occupancy"], payload["forecast_hour"],
            result["predicted_vehicle_count"], result["predicted_speed"],
            result["congestion_level"], result["congestion_score"]
        ))
        conn.commit()
        return cur.lastrowid

def get_history(limit=100):
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM predictions ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(row) for row in rows]

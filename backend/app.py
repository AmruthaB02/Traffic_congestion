from flask import Flask, jsonify, request, Response, g
from flask_cors import CORS
from functools import wraps
import csv
import io
import math
import os
import re
from database import (
    init_db, save_prediction, get_history, get_overview_stats, get_all_users_with_stats,
    create_user, authenticate_user, create_session, get_user_by_token, delete_session
)
from ml.predictor import predict, load_model
from ml.preprocessing import SEGMENTS

app = Flask(__name__)
CORS(app)
init_db()

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

EXPORT_FIELDS = [
    "id", "created_at", "user_id", "user_name", "user_email", "segment",
    "vehicle_count", "average_speed", "occupancy", "forecast_hour",
    "predicted_vehicle_count", "predicted_speed", "congestion_level", "congestion_score"
]


def _parse_float(value, field_name):
    """Parse a finite float while rejecting booleans and empty values."""
    if isinstance(value, bool) or value is None or value == "":
        raise ValueError(f"{field_name} must be a valid number.")
    parsed = float(value)
    if not math.isfinite(parsed):
        raise ValueError(f"{field_name} must be a finite number.")
    return parsed


def _parse_int(value, field_name):
    """Parse an exact integer while rejecting booleans and fractional floats."""
    parsed = _parse_float(value, field_name)
    if not parsed.is_integer():
        raise ValueError(f"{field_name} must be a whole number.")
    return int(parsed)


def _extract_bearer_token():
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    return ""


def require_auth(fn):
    """Protect API endpoints with bearer session token validation."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = _extract_bearer_token()
        user = get_user_by_token(token)
        if not user:
            return jsonify({"error": "Authentication required. Please sign in."}), 401
        g.current_user = user
        g.auth_token = token
        return fn(*args, **kwargs)
    return wrapper


def require_admin(fn):
    """Restrict access to users with the Admin role."""
    @wraps(fn)
    @require_auth
    def wrapper(*args, **kwargs):
        if g.current_user.get("role") != "Admin":
            return jsonify({"error": "Administrator access required."}), 403
        return fn(*args, **kwargs)
    return wrapper


def _scoped_user_id():
    return None if g.current_user.get("role") == "Admin" else g.current_user["id"]


def _parse_optional_user_id():
    raw = request.args.get("user_id")
    if raw is None or raw == "":
        return None
    try:
        return int(raw)
    except ValueError:
        raise ValueError("user_id filter must be an integer.")


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "service": "Traffic Flow Prediction API"})


@app.post("/api/auth/register")
def register():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body."}), 400
    name = str(data.get("name") or "").strip()
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    if len(name) < 2:
        return jsonify({"error": "Full name must be at least 2 characters."}), 400
    if not EMAIL_PATTERN.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400
    try:
        user = create_user(name, email, password)
        token = create_session(user["id"])
        return jsonify({"token": token, "user": user}), 201
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 409


@app.post("/api/auth/login")
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body."}), 400
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400
    user = authenticate_user(email, password)
    if not user:
        return jsonify({"error": "Invalid email or password."}), 401
    token = create_session(user["id"])
    return jsonify({"token": token, "user": user})


@app.get("/api/auth/me")
@require_auth
def auth_me():
    return jsonify({"user": g.current_user})


@app.post("/api/auth/logout")
@require_auth
def logout():
    delete_session(g.auth_token)
    return jsonify({"status": "ok"})


@app.get("/api/segments")
@require_auth
def segments():
    return jsonify({"segments": SEGMENTS})

@app.get("/api/overview")
@require_auth
def overview():
    scoped_user = _scoped_user_id()
    stats = get_overview_stats(user_id=scoped_user)
    metrics = load_model().get("metrics", {})
    return jsonify({
        **stats,
        "model_metrics": metrics,
        "recent_history": get_history(8, user_id=scoped_user)
    })

@app.post("/api/predict")
@require_auth
def create_prediction():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body."}), 400
    required = ["segment", "vehicle_count", "average_speed", "occupancy", "forecast_hour", "day_of_week"]
    missing = [key for key in required if key not in data or data[key] is None or data[key] == ""]
    if missing:
        return jsonify({"error": f"Missing fields: {', '.join(missing)}"}), 400
    try:
        payload = {
            "segment": str(data["segment"]).strip(),
            "vehicle_count": _parse_float(data["vehicle_count"], "Vehicle count"),
            "average_speed": _parse_float(data["average_speed"], "Average speed"),
            "occupancy": _parse_float(data["occupancy"], "Occupancy"),
            "forecast_hour": _parse_int(data["forecast_hour"], "Forecast hour"),
            "day_of_week": _parse_int(data["day_of_week"], "Day of week")
        }
        if payload["segment"] not in SEGMENTS:
            raise ValueError("Please select a valid road segment.")
        if not 0 <= payload["vehicle_count"] <= 10000:
            raise ValueError("Vehicle count must be between 0 and 10000.")
        if not 0 < payload["average_speed"] <= 150:
            raise ValueError("Average speed must be greater than 0 and at most 150 km/h.")
        if not 0 <= payload["occupancy"] <= 1:
            raise ValueError("Occupancy must be between 0 and 1.")
        if not 0 <= payload["forecast_hour"] <= 23:
            raise ValueError("Forecast hour must be between 0 and 23.")
        if not 0 <= payload["day_of_week"] <= 6:
            raise ValueError("Day of week must be between 0 and 6.")
        result = predict(payload)
        prediction_id = save_prediction(payload, result, user_id=g.current_user["id"])
        return jsonify({"id": prediction_id, **result})
    except (ValueError, TypeError) as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        app.logger.exception("Prediction failed")
        return jsonify({"error": "Prediction failed. Check backend logs."}), 500

@app.get("/api/history")
@require_auth
def history():
    return jsonify({"history": get_history(200, user_id=_scoped_user_id())})


@app.get("/api/admin/users")
@require_admin
def admin_users():
    return jsonify({"users": get_all_users_with_stats()})


@app.get("/api/admin/predictions")
@require_admin
def admin_predictions():
    try:
        filter_user_id = _parse_optional_user_id()
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    return jsonify({"predictions": get_history(500, user_id=filter_user_id)})


@app.get("/api/export")
@require_admin
def export():
    try:
        filter_user_id = _parse_optional_user_id()
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    rows = get_history(1000, user_id=filter_user_id)
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=EXPORT_FIELDS, extrasaction="ignore")
    writer.writeheader()
    if rows:
        writer.writerows(rows)
    return Response(
        output.getvalue(), mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=traffic_prediction_history.csv"}
    )

if __name__ == "__main__":
    # Load/train model once inside the reloader child process so startup doesn't load it twice.
    if os.environ.get("WERKZEUG_RUN_MAIN") == "true":
        load_model()
    app.run(host="127.0.0.1", port=5000, debug=True)

from flask import Flask, jsonify, request, Response
from flask_cors import CORS
import csv
import io
from database import init_db, save_prediction, get_history
from ml.predictor import predict, load_model
from ml.preprocessing import SEGMENTS

app = Flask(__name__)
CORS(app)
init_db()

@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "service": "Traffic Flow Prediction API"})

@app.get("/api/segments")
def segments():
    return jsonify({"segments": SEGMENTS})

@app.get("/api/overview")
def overview():
    history = get_history(100)
    counts = {"Low": 0, "Moderate": 0, "High": 0, "Severe": 0}
    for row in history:
        counts[row["congestion_level"]] = counts.get(row["congestion_level"], 0) + 1
    metrics = load_model().get("metrics", {})
    return jsonify({
        "total_predictions": len(history),
        "congestion_distribution": counts,
        "average_predicted_volume": round(
            sum(r["predicted_vehicle_count"] for r in history) / len(history), 1
        ) if history else 0,
        "model_metrics": metrics,
        "recent_history": history[:8]
    })

@app.post("/api/predict")
def create_prediction():
    data = request.get_json(silent=True) or {}
    required = ["segment", "vehicle_count", "average_speed", "occupancy", "forecast_hour", "day_of_week"]
    missing = [key for key in required if key not in data]
    if missing:
        return jsonify({"error": f"Missing fields: {', '.join(missing)}"}), 400
    try:
        payload = {
            "segment": str(data["segment"]),
            "vehicle_count": float(data["vehicle_count"]),
            "average_speed": float(data["average_speed"]),
            "occupancy": float(data["occupancy"]),
            "forecast_hour": int(data["forecast_hour"]),
            "day_of_week": int(data["day_of_week"])
        }
        if payload["segment"] not in SEGMENTS:
            raise ValueError("Please select a valid road segment.")
        if not 0 <= payload["vehicle_count"] <= 10000:
            raise ValueError("Vehicle count must be between 0 and 10000.")
        if not 0 < payload["average_speed"] <= 150:
            raise ValueError("Average speed must be between 0 and 150 km/h.")
        if not 0 <= payload["occupancy"] <= 1:
            raise ValueError("Occupancy must be between 0 and 1.")
        if not 0 <= payload["forecast_hour"] <= 23:
            raise ValueError("Forecast hour must be between 0 and 23.")
        if not 0 <= payload["day_of_week"] <= 6:
            raise ValueError("Day of week must be between 0 and 6.")
        result = predict(payload)
        prediction_id = save_prediction(payload, result)
        return jsonify({"id": prediction_id, **result})
    except (ValueError, TypeError) as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        app.logger.exception("Prediction failed")
        return jsonify({"error": "Prediction failed. Check backend logs."}), 500

@app.get("/api/history")
def history():
    return jsonify({"history": get_history(200)})

@app.get("/api/export")
def export():
    rows = get_history(1000)
    output = io.StringIO()
    if rows:
        writer = csv.DictWriter(output, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    else:
        output.write("id,created_at,segment,congestion_level\n")
    return Response(
        output.getvalue(), mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=traffic_prediction_history.csv"}
    )

if __name__ == "__main__":
    # Load/train model once during startup so first API prediction is responsive.
    load_model()
    app.run(host="127.0.0.1", port=5000, debug=True)

from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.model_selection import train_test_split
from .preprocessing import build_features, SEGMENTS

ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = ROOT / "models" / "traffic_model.joblib"
DATA_PATH = ROOT / "data" / "traffic_data.csv"
_MODEL_BUNDLE = None

def congestion_tier(speed: float, volume: float) -> str:
    # Combined speed/volume rule used to translate predicted traffic conditions into tiers.
    if speed < 12 or volume >= 1300:
        return "Severe"
    if speed < 22 or volume >= 950:
        return "High"
    if speed < 35 or volume >= 600:
        return "Moderate"
    return "Low"

def train_model():
    """Train the Random Forest baseline regressor and update the cached bundle."""
    global _MODEL_BUNDLE
    if not DATA_PATH.exists():
        from generate_dataset import main as generate_dataset
        generate_dataset()
    df = pd.read_csv(DATA_PATH)
    X = build_features(df)
    y = df["next_vehicle_count"].astype(float)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )
    model = RandomForestRegressor(
        n_estimators=180, max_depth=14, min_samples_leaf=2,
        random_state=42, n_jobs=-1
    )
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    metrics = {
        "mae": round(float(mean_absolute_error(y_test, pred)), 2),
        "rmse": round(float(np.sqrt(mean_squared_error(y_test, pred))), 2),
        "test_rows": int(len(y_test))
    }
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    bundle = {"model": model, "metrics": metrics}
    joblib.dump(bundle, MODEL_PATH)
    _MODEL_BUNDLE = bundle
    return metrics

def load_model():
    """Return the cached model bundle, loading from disk or training if missing/unreadable."""
    global _MODEL_BUNDLE
    if _MODEL_BUNDLE is not None:
        return _MODEL_BUNDLE
    if not MODEL_PATH.exists():
        train_model()
        return _MODEL_BUNDLE
    try:
        _MODEL_BUNDLE = joblib.load(MODEL_PATH)
    except Exception:
        train_model()
    return _MODEL_BUNDLE

def predict(payload):
    bundle = load_model()
    model = bundle["model"]
    frame = pd.DataFrame([{
        "vehicle_count": float(payload["vehicle_count"]),
        "average_speed": float(payload["average_speed"]),
        "occupancy": float(payload["occupancy"]),
        "hour": int(payload["forecast_hour"]),
        "day_of_week": int(payload["day_of_week"]),
        "segment": payload["segment"]
    }])
    features = build_features(frame)
    predicted_volume = max(0, float(model.predict(features)[0]))
    # Approximate future speed from current speed and projected volume.
    current_speed = float(payload["average_speed"])
    speed_factor = max(0.35, 1 - max(0, predicted_volume - 400) / 2400)
    predicted_speed = max(5, min(100, current_speed * speed_factor))
    tier = congestion_tier(predicted_speed, predicted_volume)
    return {
        "predicted_vehicle_count": round(predicted_volume, 1),
        "predicted_speed": round(predicted_speed, 1),
        "congestion_level": tier,
        "congestion_score": round(min(100, max(0, (1 - predicted_speed / 100) * 65 + predicted_volume / 20)), 1),
        "model": "Random Forest regression baseline",
        "metrics": bundle.get("metrics", {})
    }

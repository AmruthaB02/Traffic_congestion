"""
Optional TensorFlow LSTM training example.
Install requirements-lstm.txt first. Uses generated sample data and chronological sequences.
This script is an extension; the default Flask API uses the lightweight Random Forest model.
"""
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.preprocessing import MinMaxScaler
from tensorflow.keras import Sequential
from tensorflow.keras.layers import LSTM, Dense, Dropout
from tensorflow.keras.callbacks import EarlyStopping

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "traffic_data.csv"
OUT = ROOT / "models" / "lstm_traffic.keras"

def main():
    if not DATA.exists():
        raise FileNotFoundError("Run python generate_dataset.py first.")
    df = pd.read_csv(DATA).sort_values(["segment", "day_of_week", "hour"])
    values = df[["vehicle_count", "average_speed", "occupancy"]].to_numpy(dtype="float32")
    scaler = MinMaxScaler()
    scaled = scaler.fit_transform(values)
    lookback = 12
    X, y = [], []
    for i in range(lookback, len(scaled)):
        X.append(scaled[i-lookback:i])
        y.append(scaled[i, 0])
    X, y = np.asarray(X), np.asarray(y)
    split = int(len(X) * 0.8)
    model = Sequential([
        LSTM(48, input_shape=(lookback, 3), return_sequences=True),
        Dropout(0.15),
        LSTM(24),
        Dense(16, activation="relu"),
        Dense(1)
    ])
    model.compile(optimizer="adam", loss="mse", metrics=["mae"])
    model.fit(
        X[:split], y[:split], validation_data=(X[split:], y[split:]),
        epochs=18, batch_size=64,
        callbacks=[EarlyStopping(patience=3, restore_best_weights=True)],
        verbose=1
    )
    OUT.parent.mkdir(parents=True, exist_ok=True)
    model.save(OUT)
    print(f"Saved optional LSTM model to {OUT}")

if __name__ == "__main__":
    main()

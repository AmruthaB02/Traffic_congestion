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
from tensorflow.keras.layers import Input, LSTM, Dense, Dropout
from tensorflow.keras.callbacks import EarlyStopping

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "traffic_data.csv"
OUT = ROOT / "models" / "lstm_traffic.keras"
FEATURE_COLS = ["vehicle_count", "average_speed", "occupancy"]


def build_sequences(scaled_values: np.ndarray, lookback: int):
    """Create sliding windows of length lookback predicting the next vehicle_count."""
    X, y = [], []
    for i in range(lookback, len(scaled_values)):
        X.append(scaled_values[i - lookback:i])
        y.append(scaled_values[i, 0])
    return np.asarray(X, dtype="float32"), np.asarray(y, dtype="float32")


def main():
    if not DATA.exists():
        from generate_dataset import main as generate_dataset
        generate_dataset()
    df = pd.read_csv(DATA).sort_values(["segment", "day_of_week", "hour"]).reset_index(drop=True)
    lookback = 12
    train_parts, val_parts = [], []
    for _, group in df.groupby("segment", sort=False):
        split = int(len(group) * 0.8)
        if split <= lookback or len(group) - split <= lookback:
            continue
        train_parts.append(group.iloc[:split])
        val_parts.append(group.iloc[split:])
    if not train_parts or not val_parts:
        raise ValueError("Not enough records per segment to build LSTM sequences.")

    scaler = MinMaxScaler()
    scaler.fit(pd.concat(train_parts)[FEATURE_COLS].to_numpy(dtype="float32"))

    X_train_list, y_train_list, X_val_list, y_val_list = [], [], [], []
    for train_df, val_df in zip(train_parts, val_parts):
        X_tr, y_tr = build_sequences(scaler.transform(train_df[FEATURE_COLS].to_numpy(dtype="float32")), lookback)
        X_va, y_va = build_sequences(scaler.transform(val_df[FEATURE_COLS].to_numpy(dtype="float32")), lookback)
        X_train_list.append(X_tr)
        y_train_list.append(y_tr)
        X_val_list.append(X_va)
        y_val_list.append(y_va)

    X_train = np.concatenate(X_train_list, axis=0)
    y_train = np.concatenate(y_train_list, axis=0)
    X_val = np.concatenate(X_val_list, axis=0)
    y_val = np.concatenate(y_val_list, axis=0)

    model = Sequential([
        Input(shape=(lookback, len(FEATURE_COLS))),
        LSTM(48, return_sequences=True),
        Dropout(0.15),
        LSTM(24),
        Dense(16, activation="relu"),
        Dense(1)
    ])
    model.compile(optimizer="adam", loss="mse", metrics=["mae"])
    model.fit(
        X_train, y_train, validation_data=(X_val, y_val),
        epochs=18, batch_size=64,
        callbacks=[EarlyStopping(patience=3, restore_best_weights=True)],
        verbose=1
    )
    OUT.parent.mkdir(parents=True, exist_ok=True)
    model.save(OUT)
    print(f"Saved optional LSTM model to {OUT}")

if __name__ == "__main__":
    main()

from pathlib import Path
import numpy as np
import pandas as pd
from ml.preprocessing import SEGMENTS

OUT = Path(__file__).resolve().parent / "data" / "traffic_data.csv"

def main():
    rng = np.random.default_rng(42)
    rows = []
    for _ in range(7000):
        segment = rng.choice(SEGMENTS)
        hour = int(rng.integers(0, 24))
        day = int(rng.integers(0, 7))
        peak = 1.0 if hour in [8, 9, 10, 17, 18, 19, 20] else 0.55
        weekday_factor = 1.0 if day < 5 else 0.78
        segment_factor = 1.0 + SEGMENTS.index(segment) * 0.09
        volume = max(40, rng.normal(420 * peak * weekday_factor * segment_factor, 95))
        speed = np.clip(62 - volume / 28 + rng.normal(0, 7), 7, 75)
        occupancy = np.clip(0.12 + volume / 1800 + rng.normal(0, 0.05), 0.03, 0.98)
        next_volume = max(20, volume * (1 + (peak - 0.6) * 0.18) + rng.normal(0, 55))
        rows.append([segment, hour, day, round(volume, 2), round(speed, 2),
                     round(occupancy, 3), round(next_volume, 2)])
    df = pd.DataFrame(rows, columns=[
        "segment", "hour", "day_of_week", "vehicle_count",
        "average_speed", "occupancy", "next_vehicle_count"
    ])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT, index=False)
    print(f"Generated {len(df)} sample traffic rows: {OUT}")

if __name__ == "__main__":
    main()

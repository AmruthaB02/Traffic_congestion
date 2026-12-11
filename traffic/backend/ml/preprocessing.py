import numpy as np
import pandas as pd

SEGMENTS = ["MG Road", "Silk Board", "Whitefield Main Road", "Outer Ring Road", "Bannerghatta Road"]

def segment_code(segment: str) -> int:
    try:
        return SEGMENTS.index(segment)
    except ValueError:
        raise ValueError(f"Unknown road segment: {segment}")

def build_features(frame: pd.DataFrame) -> pd.DataFrame:
    data = frame.copy()
    data["hour_sin"] = np.sin(2 * np.pi * data["hour"] / 24)
    data["hour_cos"] = np.cos(2 * np.pi * data["hour"] / 24)
    data["day_sin"] = np.sin(2 * np.pi * data["day_of_week"] / 7)
    data["day_cos"] = np.cos(2 * np.pi * data["day_of_week"] / 7)
    data["segment_code"] = data["segment"].apply(segment_code)
    return data[[
        "vehicle_count", "average_speed", "occupancy",
        "hour_sin", "hour_cos", "day_sin", "day_cos", "segment_code"
    ]].replace([np.inf, -np.inf], np.nan).fillna(0)

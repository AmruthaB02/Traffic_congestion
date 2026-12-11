# Traffic Flow and Congestion Prediction Using Deep Learning

A local full-stack academic prototype based on the supplied 4-page project synopsis.

## What is included
- React + Vite frontend dashboard
- Flask REST API backend
- SQLite database for prediction history
- Synthetic traffic dataset generator (so the project runs without external datasets)
- Data preprocessing and a CPU-friendly Random Forest baseline model
- Optional TensorFlow/Keras LSTM training script for temporal forecasting
- Congestion classification: Low, Moderate, High, Severe
- Dashboard charts, road-segment selection, prediction form, history and CSV export

> Academic honesty: the default runnable predictor is a Random Forest regression baseline trained on generated demonstration data. The optional LSTM is a separate deep-learning training path. The synopsis also mentions GRU, CNN and GNN; these are documented as extension points, not falsely claimed as fully implemented. No live IoT/GPS feed is connected.

## Requirements
- Python 3.10 or newer (3.11 recommended)
- Node.js 18 or newer
- VS Code recommended
- 8 GB RAM minimum; 16 GB recommended
- GPU is not required for the default project

## 1. Extract and open
Extract the ZIP. Open the `traffic_flow_congestion_prediction` folder in VS Code.

## 2. Start the backend (Windows PowerShell)
Open a terminal:

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python generate_dataset.py
python app.py
```

If `py -3.11` is unavailable, use `python -m venv .venv` with Python 3.10+.

The backend runs at: http://127.0.0.1:5000
Health check: http://127.0.0.1:5000/api/health

If PowerShell blocks activation, run this once in that terminal:
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

## 3. Start the frontend
Open a SECOND VS Code terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the URL printed by Vite, usually http://localhost:5173.

## 4. How to use
1. Open the dashboard.
2. Choose a road segment.
3. Enter vehicle count, average speed and occupancy.
4. Select forecast hour and click **Predict congestion**.
5. View predicted traffic volume, congestion tier and saved history.
6. Use **Export CSV** to download prediction history.

## 5. Train the default model again
From the backend folder with the virtual environment active:

```powershell
python train_model.py
```

The trained model is saved in `backend/models/traffic_model.joblib`. The API automatically loads it on restart.

## 6. Optional LSTM deep-learning model
The default app works without TensorFlow. To train an optional LSTM sequence model:

```powershell
pip install -r requirements-lstm.txt
python train_lstm.py
```

This creates `backend/models/lstm_traffic.keras`. It is a temporal demonstration model trained on generated records. To use an LSTM in production, replace the generated data with properly timestamped sensor observations and validate using chronological train/validation/test splits.

## API endpoints
- `GET /api/health` – backend status
- `GET /api/segments` – road segment list
- `GET /api/overview` – dashboard metrics and recent history
- `POST /api/predict` – create a traffic prediction
- `GET /api/history` – prediction history
- `GET /api/export` – download history as CSV

Example prediction request:
```json
{
  "segment": "MG Road",
  "vehicle_count": 850,
  "average_speed": 24,
  "occupancy": 0.72,
  "forecast_hour": 18,
  "day_of_week": 2
}
```

## Project structure
```text
traffic_flow_congestion_prediction/
├── backend/
│   ├── app.py
│   ├── database.py
│   ├── ml/
│   │   ├── predictor.py
│   │   └── preprocessing.py
│   ├── models/
│   ├── data/
│   ├── generate_dataset.py
│   ├── train_model.py
│   ├── train_lstm.py
│   ├── requirements.txt
│   └── requirements-lstm.txt
└── frontend/
    ├── src/
    │   ├── App.jsx
    │   ├── api.js
    │   ├── main.jsx
    │   └── styles.css
    ├── index.html
    ├── package.json
    └── vite.config.js
```

## Notes for project demonstration
- The supplied synopsis describes sensor logs, speed, volume, road topology, missing-value handling, scaling, temporal and graph features, model training, accuracy tuning and dashboard output.
- This runnable prototype demonstrates the ingestion/preprocessing/prediction/dashboard loop using a generated dataset.
- The synthetic dataset is for demonstration only and does not represent measured Bengaluru traffic.
- RMSE and MAE are calculated on a held-out test split during training. Results depend on the generated data and should not be described as real-world accuracy.

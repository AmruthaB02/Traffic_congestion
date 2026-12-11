from ml.predictor import train_model

if __name__ == "__main__":
    metrics = train_model()
    print("Model training completed.")
    print(f"MAE:  {metrics['mae']}")
    print(f"RMSE: {metrics['rmse']}")
    print(f"Test records: {metrics['test_rows']}")

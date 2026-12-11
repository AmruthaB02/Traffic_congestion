import axios from "axios";

const api = axios.create({ baseURL: "http://127.0.0.1:5000/api", timeout: 15000 });

export const getHealth = () => api.get("/health");
export const getSegments = () => api.get("/segments");
export const getOverview = () => api.get("/overview");
export const getHistory = () => api.get("/history");
export const createPrediction = (payload) => api.post("/predict", payload);
export const exportUrl = "http://127.0.0.1:5000/api/export";

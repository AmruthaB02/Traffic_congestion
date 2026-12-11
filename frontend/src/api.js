import axios from "axios";

const baseURL = import.meta.env.VITE_API_URL || "http://127.0.0.1:5000/api";
const TOKEN_KEY = "trafficiq_token";
let unauthorizedHandler = null;

const api = axios.create({ baseURL, timeout: 15000 });

export const getStoredToken = () => localStorage.getItem(TOKEN_KEY) || "";
export const setStoredToken = (token) => {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
};
export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";
    if (status === 401 && !url.includes("/auth/login") && !url.includes("/auth/register")) {
      setStoredToken("");
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
    }
    return Promise.reject(error);
  }
);

export const getHealth = () => api.get("/health");
export const loginUser = (payload) => api.post("/auth/login", payload);
export const registerUser = (payload) => api.post("/auth/register", payload);
export const getCurrentUser = () => api.get("/auth/me");
export const logoutUser = () => api.post("/auth/logout");
export const getSegments = () => api.get("/segments");
export const getOverview = () => api.get("/overview");
export const getHistory = () => api.get("/history");
export const createPrediction = (payload) => api.post("/predict", payload);
export const getAdminUsers = () => api.get("/admin/users");
export const getAdminPredictions = (userId) =>
  api.get("/admin/predictions", { params: userId ? { user_id: userId } : {} });
export const exportHistoryCsv = (userId) =>
  api.get("/export", { params: userId ? { user_id: userId } : {}, responseType: "blob" });
export const exportUrl = `${baseURL}/export`;

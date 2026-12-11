import { useState } from "react";
import {
  Activity, AlertTriangle, ArrowUpRight, CheckCircle2, Eye, EyeOff,
  FileSpreadsheet, Gauge, Lock, Mail, RefreshCw, Route, ShieldCheck, User
} from "lucide-react";
import { loginUser, registerUser, setStoredToken } from "../api";

const DEMO_EMAIL = "demo@trafficiq.local";
const DEMO_PASS = "traffic123";
const ADMIN_EMAIL = "admin@trafficiq.local";
const ADMIN_PASS = "admin123";

function LoginPage({ health, onCheckHealth, initialNotice, onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(initialNotice || "");

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
    setNotice("");
  }

  function fillCredentials(targetEmail, targetPassword, label) {
    setMode("login");
    setEmail(targetEmail);
    setPassword(targetPassword);
    setError("");
    setNotice(`${label} credentials filled. Click Sign in to continue.`);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }

    if (mode === "register") {
      if (name.trim().length < 2) {
        setError("Please enter your full name (at least 2 characters).");
        return;
      }
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setBusy(true);
    try {
      const response = mode === "register"
        ? await registerUser({ name: name.trim(), email: cleanEmail, password })
        : await loginUser({ email: cleanEmail, password });
      const { token, user } = response.data;
      setStoredToken(token);
      onAuthSuccess(user);
    } catch (err) {
      if (!err.response) {
        setError("Cannot reach backend at http://127.0.0.1:5000. Start the Flask API and retry.");
      } else {
        setError(err.response?.data?.error || "Authentication failed. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <section className="login-brand-panel">
        <div className="login-brand-top">
          <div className="brand login-brand-mark">
            <div className="brand-mark"><Activity size={22} /></div>
            <div><strong>TrafficIQ</strong><span>INTELLIGENT MOBILITY</span></div>
          </div>
          <div className="login-eyebrow">SPATIOTEMPORAL TRAFFIC INTELLIGENCE</div>
          <h1>Forecast corridor flow and congestion tiers.</h1>
          <p className="login-lead">
            Sign in to run near-term traffic predictions, inspect historical volume trends, and export road segment analytics.
          </p>

          <div className="login-specs">
            <div className="login-spec-item">
              <div className="login-spec-icon"><Route size={17} strokeWidth={1.75} /></div>
              <div>
                <strong>5 Demonstration Corridors</strong>
                <span>MG Road, Silk Board, Whitefield Main Road, Outer Ring Road, Bannerghatta Road</span>
              </div>
            </div>
            <div className="login-spec-item">
              <div className="login-spec-icon"><Gauge size={17} strokeWidth={1.75} /></div>
              <div>
                <strong>Random Forest Baseline</strong>
                <span>Predicts near-term vehicle counts and classifies Low, Moderate, High, and Severe tiers</span>
              </div>
            </div>
            <div className="login-spec-item">
              <div className="login-spec-icon"><FileSpreadsheet size={17} strokeWidth={1.75} /></div>
              <div>
                <strong>Persistent Forecast Log</strong>
                <span>SQLite-backed prediction history with instant dashboard analytics and CSV export</span>
              </div>
            </div>
          </div>
        </div>

        <div className="login-brand-footer">
          <div className="system-card login-status-card">
            <div className="login-status-row">
              <div className="system-heading">
                <span className={`status-dot ${health ? "online" : ""}`}></span>
                Backend service
              </div>
              <button type="button" className="login-retry-btn" onClick={onCheckHealth} title="Check API status">
                <RefreshCw size={13} />
              </button>
            </div>
            <strong>{health ? "API connected" : "API disconnected"}</strong>
            <small>{health ? "Flask server ready at 127.0.0.1:5000" : "Start python app.py in backend/"}</small>
          </div>
          <div className="sidebar-foot"><ShieldCheck size={15} /> Academic project prototype · Demonstration data</div>
        </div>
      </section>

      <section className="login-form-panel">
        <div className="login-card">
          <div className="login-card-header">
            <div className="eyebrow">{mode === "login" ? "OPERATOR ACCESS" : "NEW WORKSPACE ACCOUNT"}</div>
            <h2>{mode === "login" ? "Sign in to TrafficIQ" : "Create your account"}</h2>
            <p>
              {mode === "login"
                ? "Enter your credentials to open the forecasting dashboard."
                : "Register a local analyst account to access the dashboard."}
            </p>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Create account
            </button>
          </div>

          {error && <div className="alert error" role="alert"><AlertTriangle size={17} />{error}</div>}
          {notice && <div className="alert success" role="status"><CheckCircle2 size={17} />{notice}</div>}

          <form onSubmit={handleSubmit} noValidate>
            {mode === "register" && (
              <div className="field">
                <label htmlFor="auth-name">Full name</label>
                <div className="input-with-icon">
                  <User size={15} className="field-icon" />
                  <input
                    id="auth-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="Amrutha B"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="auth-email">Email address</label>
              <div className="input-with-icon">
                <Mail size={15} className="field-icon" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="demo@trafficiq.local"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="input-with-icon">
                <Lock size={15} className="field-icon" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder={mode === "login" ? "Enter your password" : "Minimum 6 characters"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <div className="field">
                <label htmlFor="auth-confirm">Confirm password</label>
                <div className="input-with-icon">
                  <Lock size={15} className="field-icon" />
                  <input
                    id="auth-confirm"
                    name="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
              </div>
            )}

            <button className="primary-button login-submit-btn" type="submit" disabled={busy}>
              {busy
                ? (mode === "login" ? "Signing in..." : "Creating account...")
                : <>{mode === "login" ? "Sign in to workspace" : "Create account & sign in"} <ArrowUpRight size={16} /></>}
            </button>
          </form>

          {mode === "login" && (
            <div className="demo-access-box">
              <div className="demo-access-meta">
                <span>QUICK ACCESS CREDENTIALS</span>
                <code>Member: {DEMO_EMAIL} / {DEMO_PASS}</code>
                <code>Admin: {ADMIN_EMAIL} / {ADMIN_PASS}</code>
              </div>
              <div className="demo-access-actions">
                <button type="button" className="demo-fill-btn" onClick={() => fillCredentials(DEMO_EMAIL, DEMO_PASS, "Member")}>
                  Fill member
                </button>
                <button type="button" className="demo-fill-btn admin" onClick={() => fillCredentials(ADMIN_EMAIL, ADMIN_PASS, "Admin")}>
                  Fill admin
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default LoginPage;

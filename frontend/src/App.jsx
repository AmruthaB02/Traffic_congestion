import { useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, ArrowUpRight, BarChart3, CarFront, CheckCircle2,
  Clock3, Download, Gauge, LogOut, MapPin, RefreshCw, Route, Shield, ShieldCheck, Zap
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";
import {
  createPrediction, exportHistoryCsv, getCurrentUser, getHealth, getHistory,
  getOverview, getSegments, getStoredToken, logoutUser, setStoredToken, setUnauthorizedHandler
} from "./api";
import AdminPanel from "./components/AdminPanel";
import LoginPage from "./components/LoginPage";

const tiers = {
  Low: { color: "#1c9b72", bg: "#e7f7f0" },
  Moderate: { color: "#c58a20", bg: "#fff5df" },
  High: { color: "#e47735", bg: "#fff0e7" },
  Severe: { color: "#d94c55", bg: "#ffeaec" }
};
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const initialForm = { segment: "MG Road", vehicle_count: 850, average_speed: 24, occupancy: 0.72, forecast_hour: 18, day_of_week: 2 };

function getTierStyle(level) {
  return tiers[level] || tiers.Low;
}

function formatTimestamp(value) {
  if (!value) return "—";
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const parsed = new Date(normalized.endsWith("Z") ? normalized : `${normalized}Z`);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

function getInitials(name) {
  if (!name) return "TI";
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}

function StatCard({ label, value, hint, icon: Icon, tone }) {
  return <div className="stat-card">
    <div className={`stat-icon ${tone}`}><Icon size={19} /></div>
    <div className="stat-label">{label}</div>
    <div className="stat-value">{value}</div>
    <div className="stat-hint">{hint}</div>
  </div>;
}

function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState(null);
  const [authNotice, setAuthNotice] = useState("");
  const [health, setHealth] = useState(false);
  const [segments, setSegments] = useState([]);
  const [overview, setOverview] = useState(null);
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeNav, setActiveNav] = useState("overview");
  const [view, setView] = useState("dashboard");
  const isAdmin = user?.role === "Admin";

  async function checkHealth() {
    try {
      const h = await getHealth();
      setHealth(h.data.status === "ok");
    } catch {
      setHealth(false);
    }
  }

  async function refresh() {
    try {
      const [h, s, o, hist] = await Promise.all([getHealth(), getSegments(), getOverview(), getHistory()]);
      const segmentList = Array.isArray(s.data.segments) ? s.data.segments : [];
      setHealth(h.data.status === "ok");
      setSegments(segmentList);
      setOverview(o.data);
      setHistory(hist.data.history || []);
      setError("");
      if (segmentList.length) {
        setForm((old) => (segmentList.includes(old.segment) ? old : { ...old, segment: segmentList[0] }));
      }
    } catch (err) {
      if (err.response?.status === 401) {
        return;
      }
      setHealth(false);
      setError("Cannot connect to backend. Start Flask at http://127.0.0.1:5000.");
    }
  }

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setView("dashboard");
      setActiveNav("overview");
      setOverview(null);
      setHistory([]);
      setResult(null);
      setAuthNotice("Your session expired. Please sign in again.");
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      await checkHealth();
      const token = getStoredToken();
      if (token) {
        try {
          const me = await getCurrentUser();
          if (active && me.data?.user) {
            setUser(me.data.user);
          }
        } catch {
          setStoredToken("");
        }
      }
      if (active) {
        setAuthReady(true);
      }
    }
    bootstrap();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (user) {
      refresh();
    }
  }, [user]);

  async function handleLogout() {
    try {
      await logoutUser();
    } catch {
      // Clear local session even if backend is unavailable.
    }
    setStoredToken("");
    setUser(null);
    setView("dashboard");
    setActiveNav("overview");
    setOverview(null);
    setHistory([]);
    setResult(null);
    setError("");
    setNotice("");
    setAuthNotice("Signed out successfully.");
  }

  const chartData = useMemo(() => [...history].reverse().slice(-12).map((item, index) => ({
    label: `#${index + 1}`, actual: Number(item.vehicle_count), predicted: Number(item.predicted_vehicle_count)
  })), [history]);

  const distribution = overview ? Object.entries(overview.congestion_distribution).map(([name, value]) => ({ name, value })) : [];
  const total = overview?.total_predictions ?? 0;
  const latestTier = result?.congestion_level || history[0]?.congestion_level || "Low";
  const tierStyle = getTierStyle(latestTier);
  const scorePercent = Math.min(100, Math.max(0, Number(result?.congestion_score) || 0));

  function updateField(event) {
    const { name, value } = event.target;
    setForm((old) => ({ ...old, [name]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError(""); setNotice("");
    const numericFields = ["vehicle_count", "average_speed", "occupancy", "forecast_hour", "day_of_week"];
    const payload = { ...form };
    for (const key of numericFields) {
      if (payload[key] === "" || payload[key] === null || payload[key] === undefined) {
        setError("Please fill in all numeric traffic observation fields.");
        return;
      }
      const parsed = Number(payload[key]);
      if (!Number.isFinite(parsed)) {
        setError("Please enter valid numbers for all traffic observation fields.");
        return;
      }
      payload[key] = parsed;
    }

    setBusy(true);
    try {
      const response = await createPrediction(payload);
      setResult(response.data);
      setNotice("Prediction generated and saved to your history.");
      await refresh();
    } catch (err) {
      setError(err.response?.data?.error || "Prediction request failed. Please check the backend.");
    } finally { setBusy(false); }
  }

  function openDashboardSection(section) {
    setView("dashboard");
    setActiveNav(section);
  }

  async function handleExport(filterUserId) {
    if (!isAdmin) {
      setError("Only administrators can export prediction history as CSV.");
      return;
    }
    if (!health) {
      setError("Cannot export CSV while backend is disconnected.");
      return;
    }
    setError("");
    try {
      const response = await exportHistoryCsv(filterUserId);
      const blobUrl = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filterUserId ? `traffic_predictions_user_${filterUserId}.csv` : "traffic_prediction_history.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to export prediction history CSV.");
    }
  }

  if (!authReady) {
    return (
      <div className="auth-loading">
        <div className="brand-mark"><Activity size={22} /></div>
        <span>Loading TrafficIQ workspace...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        health={health}
        onCheckHealth={checkHealth}
        initialNotice={authNotice}
        onAuthSuccess={(authenticatedUser) => {
          setAuthNotice("");
          setUser(authenticatedUser);
        }}
      />
    );
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Activity size={22} /></div>
        <div><strong>TrafficIQ</strong><span>INTELLIGENT MOBILITY</span></div>
      </div>
      <div className="side-caption">WORKSPACE</div>
      <a className={`nav-item ${view === "dashboard" && activeNav === "overview" ? "active" : ""}`} href="#overview" onClick={() => openDashboardSection("overview")}><BarChart3 size={18}/> Overview</a>
      <a className={`nav-item ${view === "dashboard" && activeNav === "predict" ? "active" : ""}`} href="#predict" onClick={() => openDashboardSection("predict")}><Gauge size={18}/> Congestion prediction</a>
      <a className={`nav-item ${view === "dashboard" && activeNav === "analytics" ? "active" : ""}`} href="#analytics" onClick={() => openDashboardSection("analytics")}><Route size={18}/> Traffic analytics</a>
      <a className={`nav-item ${view === "dashboard" && activeNav === "history" ? "active" : ""}`} href="#history" onClick={() => openDashboardSection("history")}><Clock3 size={18}/> Prediction history</a>
      {isAdmin && (
        <>
          <div className="side-caption admin-side-caption">ADMINISTRATION</div>
          <button type="button" className={`nav-item nav-button ${view === "admin" ? "active" : ""}`} onClick={() => setView("admin")}>
            <Shield size={18}/> Admin panel
          </button>
        </>
      )}
      <div className="sidebar-bottom">
        <div className="system-card">
          <div className="system-heading"><span className={`status-dot ${health ? "online" : ""}`}></span> System status</div>
          <strong>{health ? "API connected" : "API disconnected"}</strong>
          <small>{health ? "Prediction service is ready" : "Start the Flask backend"}</small>
        </div>
        <div className="sidebar-foot"><ShieldCheck size={15}/> Academic project prototype</div>
      </div>
    </aside>

    <main className="main-content">
      <header className="topbar">
        <div className="breadcrumb">Workspace <span>/</span> <b>{view === "admin" ? "Admin panel" : "Overview"}</b></div>
        <div className="top-actions">
          <span className="live-label"><span className={`status-dot ${health ? "online" : ""}`}></span>{health ? "SYSTEM ONLINE" : "OFFLINE"}</span>
          <button type="button" className="icon-button" onClick={refresh} title="Refresh dashboard"><RefreshCw size={17}/></button>
          <div className="user-badge" title={`${user.name} (${user.email})`}>
            <div className="avatar">{getInitials(user.name)}</div>
            <div className="user-meta"><strong>{user.name}</strong><span>{user.role}</span></div>
          </div>
          <button type="button" className="signout-button" onClick={handleLogout} title="Sign out">
            <LogOut size={15}/> <span>Sign out</span>
          </button>
        </div>
      </header>

      {error && <div className="alert error" style={{ marginTop: "16px" }}><AlertTriangle size={17}/>{error}</div>}
      {notice && <div className="alert success" style={{ marginTop: "16px" }}><CheckCircle2 size={17}/>{notice}</div>}

      {view === "admin" && isAdmin ? (
        <AdminPanel tiers={tiers} formatTimestamp={formatTimestamp} onExportCsv={handleExport} />
      ) : (
      <>
      <section className="page-heading" id="overview">
        <div>
          <div className="eyebrow">SPATIOTEMPORAL FORECASTING</div>
          <h1>Traffic intelligence overview</h1>
          <p>Monitor road conditions, forecast traffic flow and understand congestion patterns.</p>
        </div>
        {isAdmin && (
          <button type="button" className="export-button" onClick={() => handleExport()}><Download size={16}/> Export CSV</button>
        )}
      </section>

      <section className="stats-grid">
        <StatCard label="Total predictions" value={total.toLocaleString()} hint="Saved prediction records" icon={Activity} tone="blue"/>
        <StatCard label="Average forecast volume" value={`${overview?.average_predicted_volume ?? 0}`} hint="Vehicles per observation" icon={CarFront} tone="green"/>
        <StatCard label="Road segments" value={segments.length || "—"} hint="Available demo corridors" icon={MapPin} tone="purple"/>
        <StatCard label="Model test RMSE" value={overview?.model_metrics?.rmse ?? "—"} hint="Lower is better · demo data" icon={Zap} tone="amber"/>
      </section>

      <section className="content-grid">
        <div className="panel prediction-panel" id="predict">
          <div className="panel-heading">
            <div><div className="eyebrow">FORECAST ENGINE</div><h2>Predict congestion</h2><p>Enter current road observations to estimate near-term traffic.</p></div>
            <div className="heading-icon"><Gauge size={20}/></div>
          </div>
          <form onSubmit={submit}>
            <div className="field">
              <label>Road segment</label>
              <select name="segment" value={form.segment} onChange={updateField}>
                {(segments.length ? segments : ["MG Road"]).map((s) => <option value={s} key={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-row">
              <div className="field"><label>Vehicle count</label><input name="vehicle_count" type="number" min="0" max="10000" value={form.vehicle_count} onChange={updateField} required/><small>Vehicles observed</small></div>
              <div className="field"><label>Average speed (km/h)</label><input name="average_speed" type="number" min="0.1" max="150" step="0.1" value={form.average_speed} onChange={updateField} required/><small>Current average speed</small></div>
            </div>
            <div className="form-row">
              <div className="field"><label>Occupancy (0–1)</label><input name="occupancy" type="number" min="0" max="1" step="0.01" value={form.occupancy} onChange={updateField} required/><small>Road occupancy ratio</small></div>
              <div className="field"><label>Forecast hour</label><select name="forecast_hour" value={form.forecast_hour} onChange={updateField}>{Array.from({length:24},(_,i)=><option value={i} key={i}>{String(i).padStart(2,"0")}:00</option>)}</select><small>Hour to forecast</small></div>
            </div>
            <div className="field"><label>Day of week</label><select name="day_of_week" value={form.day_of_week} onChange={updateField}>{days.map((d,i)=><option value={i} key={d}>{d}</option>)}</select></div>
            <button className="primary-button" type="submit" disabled={busy || !health}>{busy ? "Generating prediction..." : <><Zap size={17}/> Predict congestion <ArrowUpRight size={16}/></>}</button>
          </form>
        </div>

        <div className="panel result-panel">
          <div className="panel-heading"><div><div className="eyebrow">LATEST FORECAST</div><h2>Prediction result</h2><p>Estimated condition for the selected road segment.</p></div><div className="heading-icon"><Activity size={20}/></div></div>
          {result ? <>
            <div className="result-tier" style={{background:tierStyle.bg,color:tierStyle.color}}>
              <span className="tier-dot" style={{background:tierStyle.color}}></span>{result.congestion_level} congestion
            </div>
            <div className="score-wrap"><div className="score-number">{result.congestion_score}<small>/100</small></div><div className="score-label">Congestion index</div></div>
            <div className="score-track"><span style={{width:`${scorePercent}%`,background:tierStyle.color}}/></div>
            <div className="result-metrics">
              <div><span>Predicted vehicle count</span><strong>{result.predicted_vehicle_count}</strong></div>
              <div><span>Estimated average speed</span><strong>{result.predicted_speed} <small>km/h</small></strong></div>
            </div>
            <div className="model-note"><CheckCircle2 size={15}/> Model: {result.model}</div>
          </> : <div className="empty-result">
            <div className="empty-graphic"><Gauge size={38}/></div>
            <strong>Your forecast will appear here</strong>
            <span>Submit the traffic observations to generate a congestion prediction.</span>
            <div className="tier-legend">{Object.entries(tiers).map(([name,style])=><span key={name}><i style={{background:style.color}}/>{name}</span>)}</div>
          </div>}
        </div>
      </section>

      <section className="analytics-grid" id="analytics">
        <div className="panel chart-panel">
          <div className="panel-heading compact"><div><div className="eyebrow">MODEL OUTPUT</div><h2>Traffic volume trend</h2><p>Observed versus predicted vehicle count</p></div></div>
          <div className="chart-legend"><span><i className="legend-blue"/> Observed</span><span><i className="legend-green"/> Predicted</span></div>
          <div className="chart-area">
            {chartData.length ? <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{top:10,right:12,left:-15,bottom:0}}>
                <defs><linearGradient id="actualFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4389d8" stopOpacity={0.2}/><stop offset="100%" stopColor="#4389d8" stopOpacity={0}/></linearGradient><linearGradient id="predFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#20a47a" stopOpacity={0.16}/><stop offset="100%" stopColor="#20a47a" stopOpacity={0}/></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e9eef3"/>
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{fontSize:11,fill:"#8290a0"}}/>
                <YAxis tickLine={false} axisLine={false} tick={{fontSize:11,fill:"#8290a0"}}/>
                <Tooltip/>
                <Area type="monotone" dataKey="actual" name="Observed" stroke="#4389d8" strokeWidth={2.3} fill="url(#actualFill)"/>
                <Area type="monotone" dataKey="predicted" name="Predicted" stroke="#20a47a" strokeWidth={2.3} fill="url(#predFill)"/>
              </AreaChart>
            </ResponsiveContainer> : <div className="chart-empty">Generate predictions to see traffic trends.</div>}
          </div>
        </div>
        <div className="panel distribution-panel">
          <div className="panel-heading compact"><div><div className="eyebrow">ROAD CONDITIONS</div><h2>Congestion distribution</h2><p>Saved predictions by severity</p></div></div>
          <div className="donut-wrap">
            {total ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={distribution} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} stroke="none">{distribution.map((entry)=><Cell key={entry.name} fill={getTierStyle(entry.name).color}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer> : <div className="donut-empty"><Activity size={28}/></div>}
            <div className="donut-center"><strong>{total}</strong><span>Records</span></div>
          </div>
          <div className="distribution-legend">{distribution.map((d)=><div key={d.name}><span><i style={{background:getTierStyle(d.name).color}}/>{d.name}</span><b>{d.value}</b></div>)}</div>
        </div>
      </section>

      <section className="panel history-panel" id="history">
        <div className="panel-heading compact history-heading">
          <div>
            <div className="eyebrow">RECENT ACTIVITY</div>
            <h2>Prediction history</h2>
            <p>{isAdmin ? "Latest forecasts across all members" : "Your previously generated traffic forecasts"}</p>
          </div>
          <button type="button" className="text-button" onClick={refresh}>Refresh <RefreshCw size={14}/></button>
        </div>
        <div className="table-scroll"><table><thead><tr>{isAdmin && <th>MEMBER</th>}<th>ROAD SEGMENT</th><th>OBSERVED VOLUME</th><th>PREDICTED VOLUME</th><th>AVG. SPEED</th><th>CONGESTION</th><th>TIME</th></tr></thead>
          <tbody>{history.slice(0,8).map((row)=><tr key={row.id}>{isAdmin && <td><b>{row.user_name || "Legacy record"}</b></td>}<td><div className="road-name"><span className="road-icon"><Route size={15}/></span>{row.segment}</div></td><td>{Number(row.vehicle_count).toFixed(0)}</td><td><b>{Number(row.predicted_vehicle_count).toFixed(0)}</b></td><td>{Number(row.predicted_speed).toFixed(1)} km/h</td><td><span className="table-tier" style={{color:getTierStyle(row.congestion_level).color,background:getTierStyle(row.congestion_level).bg}}>{row.congestion_level}</span></td><td>{formatTimestamp(row.created_at)}</td></tr>)}
          {!history.length && <tr><td colSpan={isAdmin ? 7 : 6} className="no-data">No predictions yet. Use the forecast engine to create your first record.</td></tr>}</tbody>
        </table></div>
      </section>
      </>
      )}
      <footer className="footer">TrafficIQ · Traffic Flow and Congestion Prediction <span>Demonstration data · Not a live traffic service</span></footer>
    </main>
  </div>;
}

export default App;

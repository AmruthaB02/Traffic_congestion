import { useEffect, useMemo, useState } from "react";
import {
  Activity, AlertTriangle, ArrowUpRight, BarChart3, CarFront, CheckCircle2,
  Clock3, Download, Gauge, MapPin, RefreshCw, Route, ShieldCheck, Zap
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";
import { createPrediction, exportUrl, getHealth, getHistory, getOverview, getSegments } from "./api";

const tiers = {
  Low: { color: "#1c9b72", bg: "#e7f7f0" },
  Moderate: { color: "#c58a20", bg: "#fff5df" },
  High: { color: "#e47735", bg: "#fff0e7" },
  Severe: { color: "#d94c55", bg: "#ffeaec" }
};
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const initialForm = { segment: "MG Road", vehicle_count: 850, average_speed: 24, occupancy: 0.72, forecast_hour: 18, day_of_week: 2 };

function StatCard({ label, value, hint, icon: Icon, tone }) {
  return <div className="stat-card">
    <div className={`stat-icon ${tone}`}><Icon size={19} /></div>
    <div className="stat-label">{label}</div>
    <div className="stat-value">{value}</div>
    <div className="stat-hint">{hint}</div>
  </div>;
}

function App() {
  const [health, setHealth] = useState(false);
  const [segments, setSegments] = useState([]);
  const [overview, setOverview] = useState(null);
  const [history, setHistory] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh() {
    try {
      const [h, s, o, hist] = await Promise.all([getHealth(), getSegments(), getOverview(), getHistory()]);
      setHealth(h.data.status === "ok");
      setSegments(s.data.segments);
      setOverview(o.data);
      setHistory(hist.data.history);
    } catch {
      setHealth(false);
      setError("Cannot connect to backend. Start Flask at http://127.0.0.1:5000.");
    }
  }

  useEffect(() => { refresh(); }, []);

  const chartData = useMemo(() => [...history].reverse().slice(-12).map((item, index) => ({
    label: `#${index + 1}`, actual: Number(item.vehicle_count), predicted: Number(item.predicted_vehicle_count)
  })), [history]);

  const distribution = overview ? Object.entries(overview.congestion_distribution).map(([name, value]) => ({ name, value })) : [];
  const total = overview?.total_predictions ?? 0;
  const latestTier = result?.congestion_level || history[0]?.congestion_level || "Low";
  const tierStyle = tiers[latestTier];

  function updateField(event) {
    const { name, value } = event.target;
    setForm((old) => ({ ...old, [name]: ["segment"].includes(name) ? value : Number(value) }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await createPrediction(form);
      setResult(response.data);
      setNotice("Prediction generated and saved to your history.");
      await refresh();
    } catch (err) {
      setError(err.response?.data?.error || "Prediction request failed. Please check the backend.");
    } finally { setBusy(false); }
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Activity size={22} /></div>
        <div><strong>TrafficIQ</strong><span>INTELLIGENT MOBILITY</span></div>
      </div>
      <div className="side-caption">WORKSPACE</div>
      <a className="nav-item active" href="#overview"><BarChart3 size={18}/> Overview</a>
      <a className="nav-item" href="#predict"><Gauge size={18}/> Congestion prediction</a>
      <a className="nav-item" href="#analytics"><Route size={18}/> Traffic analytics</a>
      <a className="nav-item" href="#history"><Clock3 size={18}/> Prediction history</a>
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
        <div className="breadcrumb">Workspace <span>/</span> <b>Overview</b></div>
        <div className="top-actions">
          <span className="live-label"><span className={`status-dot ${health ? "online" : ""}`}></span>{health ? "SYSTEM ONLINE" : "OFFLINE"}</span>
          <button className="icon-button" onClick={refresh} title="Refresh dashboard"><RefreshCw size={17}/></button>
          <div className="avatar">TI</div>
        </div>
      </header>

      <section className="page-heading" id="overview">
        <div>
          <div className="eyebrow">SPATIOTEMPORAL FORECASTING</div>
          <h1>Traffic intelligence overview</h1>
          <p>Monitor road conditions, forecast traffic flow and understand congestion patterns.</p>
        </div>
        <a className="export-button" href={exportUrl}><Download size={16}/> Export CSV</a>
      </section>

      {error && <div className="alert error"><AlertTriangle size={17}/>{error}</div>}
      {notice && <div className="alert success"><CheckCircle2 size={17}/>{notice}</div>}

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
                {(segments.length ? segments : ["MG Road"]).map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-row">
              <div className="field"><label>Vehicle count</label><input name="vehicle_count" type="number" min="0" max="10000" value={form.vehicle_count} onChange={updateField} required/><small>Vehicles observed</small></div>
              <div className="field"><label>Average speed (km/h)</label><input name="average_speed" type="number" min="1" max="150" step="0.1" value={form.average_speed} onChange={updateField} required/><small>Current average speed</small></div>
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
            <div className="score-track"><span style={{width:`${result.congestion_score}%`,background:tierStyle.color}}/></div>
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
            {total ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={distribution} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} stroke="none">{distribution.map((entry)=><Cell key={entry.name} fill={tiers[entry.name].color}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer> : <div className="donut-empty"><Activity size={28}/></div>}
            <div className="donut-center"><strong>{total}</strong><span>Records</span></div>
          </div>
          <div className="distribution-legend">{distribution.map((d)=><div key={d.name}><span><i style={{background:tiers[d.name].color}}/>{d.name}</span><b>{d.value}</b></div>)}</div>
        </div>
      </section>

      <section className="panel history-panel" id="history">
        <div className="panel-heading compact history-heading"><div><div className="eyebrow">RECENT ACTIVITY</div><h2>Prediction history</h2><p>Previously generated traffic forecasts</p></div><button className="text-button" onClick={refresh}>Refresh <RefreshCw size={14}/></button></div>
        <div className="table-scroll"><table><thead><tr><th>ROAD SEGMENT</th><th>OBSERVED VOLUME</th><th>PREDICTED VOLUME</th><th>AVG. SPEED</th><th>CONGESTION</th><th>TIME</th></tr></thead>
          <tbody>{history.slice(0,8).map((row)=><tr key={row.id}><td><div className="road-name"><span className="road-icon"><Route size={15}/></span>{row.segment}</div></td><td>{Number(row.vehicle_count).toFixed(0)}</td><td><b>{Number(row.predicted_vehicle_count).toFixed(0)}</b></td><td>{Number(row.predicted_speed).toFixed(1)} km/h</td><td><span className="table-tier" style={{color:tiers[row.congestion_level].color,background:tiers[row.congestion_level].bg}}>{row.congestion_level}</span></td><td>{new Date(row.created_at + (row.created_at.endsWith("Z") ? "" : "Z")).toLocaleString()}</td></tr>)}
          {!history.length && <tr><td colSpan="6" className="no-data">No predictions yet. Use the forecast engine to create your first record.</td></tr>}</tbody>
        </table></div>
      </section>
      <footer className="footer">TrafficIQ · Traffic Flow and Congestion Prediction <span>Demonstration data · Not a live traffic service</span></footer>
    </main>
  </div>;
}

export default App;

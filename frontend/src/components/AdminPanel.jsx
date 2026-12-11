import { useEffect, useState } from "react";
import {
  Activity, AlertTriangle, Download, Filter, RefreshCw, Route, Shield, Users
} from "lucide-react";
import { getAdminPredictions, getAdminUsers } from "../api";

function AdminPanel({ tiers, formatTimestamp, onExportCsv }) {
  const [users, setUsers] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadAdminData(userIdFilter = selectedUserId) {
    setLoading(true);
    setError("");
    try {
      const [usersRes, predsRes] = await Promise.all([
        getAdminUsers(),
        getAdminPredictions(userIdFilter || undefined)
      ]);
      setUsers(usersRes.data.users || []);
      setPredictions(predsRes.data.predictions || []);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to load admin records.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAdminData("");
  }, []);

  function handleSelectUser(userId) {
    const nextFilter = userId ? String(userId) : "";
    setSelectedUserId(nextFilter);
    loadAdminData(nextFilter);
  }

  const getTierStyle = (level) => tiers[level] || tiers.Low;
  const totalPredictions = users.reduce((sum, u) => sum + Number(u.prediction_count || 0), 0);
  const activeMembers = users.filter((u) => Number(u.prediction_count || 0) > 0).length;
  const selectedUser = users.find((u) => String(u.id) === String(selectedUserId));

  return (
    <div className="admin-panel">
      <section className="page-heading">
        <div>
          <div className="eyebrow">ADMINISTRATION</div>
          <h1>Users &amp; prediction audit</h1>
          <p>Inspect all registered members, review their forecast submissions, and export records as CSV.</p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="secondary-button" onClick={() => loadAdminData(selectedUserId)} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button
            type="button"
            className="export-button"
            onClick={() => onExportCsv(selectedUserId ? Number(selectedUserId) : undefined)}
          >
            <Download size={16} /> {selectedUser ? "Export user CSV" : "Export all CSV"}
          </button>
        </div>
      </section>

      {error && <div className="alert error"><AlertTriangle size={17} />{error}</div>}

      <section className="stats-grid admin-stats-grid">
        <div className="stat-card">
          <div className="stat-icon blue"><Users size={19} /></div>
          <div className="stat-label">Registered users</div>
          <div className="stat-value">{users.length}</div>
          <div className="stat-hint">All workspace accounts</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon green"><Activity size={19} /></div>
          <div className="stat-label">Member predictions</div>
          <div className="stat-value">{totalPredictions.toLocaleString()}</div>
          <div className="stat-hint">Attributed forecast records</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon purple"><Shield size={19} /></div>
          <div className="stat-label">Active predictors</div>
          <div className="stat-value">{activeMembers}</div>
          <div className="stat-hint">Accounts with 1+ prediction</div>
        </div>
      </section>

      <section className="panel admin-users-panel">
        <div className="panel-heading compact">
          <div>
            <div className="eyebrow">USER DIRECTORY</div>
            <h2>All registered accounts</h2>
            <p>Select a user to isolate their predicted traffic history.</p>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>USER</th>
                <th>EMAIL</th>
                <th>ROLE</th>
                <th>PREDICTIONS</th>
                <th>AVG. PREDICTED VOLUME</th>
                <th>LAST ACTIVITY</th>
                <th>FILTER</th>
              </tr>
            </thead>
            <tbody>
              {users.map((account) => {
                const isSelected = String(account.id) === String(selectedUserId);
                return (
                  <tr key={account.id} className={isSelected ? "selected-user-row" : ""}>
                    <td><strong>{account.name}</strong></td>
                    <td>{account.email}</td>
                    <td>
                      <span className={`role-badge ${account.role === "Admin" ? "admin" : "member"}`}>
                        {account.role}
                      </span>
                    </td>
                    <td><b>{account.prediction_count}</b></td>
                    <td>{account.prediction_count ? account.average_predicted_volume : "—"}</td>
                    <td>{account.last_prediction_at ? formatTimestamp(account.last_prediction_at) : "No predictions yet"}</td>
                    <td>
                      <button
                        type="button"
                        className={`inspect-btn ${isSelected ? "active" : ""}`}
                        onClick={() => handleSelectUser(isSelected ? "" : account.id)}
                      >
                        {isSelected ? "Showing" : "View predictions"}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!users.length && !loading && (
                <tr><td colSpan="7" className="no-data">No users registered yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel history-panel">
        <div className="panel-heading compact history-heading admin-audit-header">
          <div>
            <div className="eyebrow">PREDICTION AUDIT LOG</div>
            <h2>{selectedUser ? `Predictions by ${selectedUser.name}` : "All user predictions"}</h2>
            <p>
              {selectedUser
                ? `Filtered to ${selectedUser.email} (${predictions.length} record${predictions.length === 1 ? "" : "s"})`
                : "Complete prediction history across all members"}
            </p>
          </div>
          <div className="admin-filter-controls">
            <label className="filter-select-wrap" aria-label="Filter predictions by user">
              <Filter size={14} />
              <select value={selectedUserId} onChange={(e) => handleSelectUser(e.target.value)}>
                <option value="">All users</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.prediction_count})</option>
                ))}
              </select>
            </label>
            {selectedUserId && (
              <button type="button" className="text-button" onClick={() => handleSelectUser("")}>
                Clear filter
              </button>
            )}
          </div>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>MEMBER</th>
                <th>ROAD SEGMENT</th>
                <th>OBSERVED VOLUME</th>
                <th>PREDICTED VOLUME</th>
                <th>AVG. SPEED</th>
                <th>CONGESTION</th>
                <th>TIME</th>
              </tr>
            </thead>
            <tbody>
              {predictions.map((row) => {
                const tier = getTierStyle(row.congestion_level);
                return (
                  <tr key={row.id}>
                    <td>
                      <div className="member-cell">
                        <strong>{row.user_name || "Legacy record"}</strong>
                        {row.user_email && <small>{row.user_email}</small>}
                      </div>
                    </td>
                    <td>
                      <div className="road-name">
                        <span className="road-icon"><Route size={15} /></span>
                        {row.segment}
                      </div>
                    </td>
                    <td>{Number(row.vehicle_count).toFixed(0)}</td>
                    <td><b>{Number(row.predicted_vehicle_count).toFixed(0)}</b></td>
                    <td>{Number(row.predicted_speed).toFixed(1)} km/h</td>
                    <td>
                      <span className="table-tier" style={{ color: tier.color, background: tier.bg }}>
                        {row.congestion_level}
                      </span>
                    </td>
                    <td>{formatTimestamp(row.created_at)}</td>
                  </tr>
                );
              })}
              {!predictions.length && !loading && (
                <tr>
                  <td colSpan="7" className="no-data">
                    {selectedUser ? `${selectedUser.name} has not generated any predictions yet.` : "No predictions recorded yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default AdminPanel;

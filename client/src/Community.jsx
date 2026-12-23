import React, { useEffect, useMemo, useState } from "react";
import { Activity, MapPin, Search, Plus, ShieldCheck, Dumbbell, Clock3, Flag, UserRound, LogOut, Menu, X, ArrowUpRight, CheckCircle2, AlertCircle, Filter, Trash2, Pencil, Eye, HeartPulse, LocateFixed } from "lucide-react";

const API = "";
const getToken = () => localStorage.getItem("gymbuddy_token");
async function request(url, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (getToken()) headers.Authorization = `Bearer ${getToken()}`;
  const response = await fetch(`${API}/api${url}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed.");
  return data;
}
const ageText = date => {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(date)) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)} hr ago`;
  return `${Math.floor(mins / 1440)} days ago`;
};
const statusLabel = s => ({ available: "Available", busy: "Busy", unavailable: "Unavailable", hidden: "Hidden" }[s] || s);

function App() {
  const [user, setUser] = useState(null);
  const [spots, setSpots] = useState([]);
  const [page, setPage] = useState("discover");
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");
  const [status, setStatus] = useState("all");
  const [modal, setModal] = useState("");
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mySpots, setMySpots] = useState([]);
  const [adminData, setAdminData] = useState({ total: 0, pending: 0, flags: [], recent: [] });

  const flash = (message, isError = false) => {
    setNotice(isError ? "" : message); setError(isError ? message : "");
    setTimeout(() => { setNotice(""); setError(""); }, 3500);
  };
  async function loadSpots() {
    setLoading(true);
    try { setSpots(await request(`/workouts?search=${encodeURIComponent(search)}&area=${encodeURIComponent(area)}&status=${status}`)); }
    catch (e) { flash(e.message, true); }
    finally { setLoading(false); }
  }
  async function loadMine() { try { setMySpots(await request("/workouts/mine")); } catch (e) { flash(e.message, true); } }
  async function loadAdmin() { try { setAdminData(await request("/admin/overview")); } catch (e) { flash(e.message, true); } }
  useEffect(() => {
    const saved = localStorage.getItem("gymbuddy_user");
    if (saved && getToken()) setUser(JSON.parse(saved));
    request("/workouts").then(setSpots).catch(e => flash(e.message, true)).finally(() => setLoading(false));
    if (getToken()) request("/auth/me").then(d => { setUser(d.user); localStorage.setItem("gymbuddy_user", JSON.stringify(d.user)); }).catch(() => logout(false));
  }, []);
  useEffect(() => { if (page === "discover") loadSpots(); if (page === "mine" && user) loadMine(); if (page === "admin" && user?.role === "admin") loadAdmin(); }, [page, user]);
  function logout(show = true) {
    localStorage.removeItem("gymbuddy_token"); localStorage.removeItem("gymbuddy_user"); setUser(null); setPage("discover");
    if (show) flash("You have signed out.");
  }
  function loginSuccess(data) {
    localStorage.setItem("gymbuddy_token", data.token); localStorage.setItem("gymbuddy_user", JSON.stringify(data.user));
    setUser(data.user); setModal(""); flash(`Welcome, ${data.user.name.split(" ")[0]}!`);
  }
  const nav = [
    { id: "discover", label: "Discover spots", icon: MapPin },
    ...(user ? [{ id: "mine", label: "My reports", icon: Activity }] : []),
    ...(user?.role === "admin" ? [{ id: "admin", label: "Moderation", icon: ShieldCheck }] : [])
  ];
  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
      <div className="brand"><div className="brand-mark"><Dumbbell size={22}/></div><span>gym<span className="brand-light">buddy</span></span><button className="mobile-close" onClick={() => setMobileOpen(false)}><X/></button></div>
      <div className="side-label">WORKSPACE</div>
      <nav>{nav.map(item => <button key={item.id} className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => { setPage(item.id); setMobileOpen(false); }}><item.icon size={18}/>{item.label}{item.id === "admin" && adminData.pending > 0 && <span className="nav-count">{adminData.pending}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="side-card"><div className="side-card-icon"><HeartPulse size={18}/></div><strong>Move more, together.</strong><p>Find community workout spots and keep local fitness information fresh.</p><span>COMMUNITY POWERED</span></div><div className="side-footer">GYMBUDDY · VERSION 1.0</div></div>
    </aside>
    {mobileOpen && <div className="scrim" onClick={() => setMobileOpen(false)} />}
    <main className="main-area">
      <header className="topbar"><button className="hamburger" onClick={() => setMobileOpen(true)}><Menu/></button><div className="crumb">Workspace <span>/</span> <b>{nav.find(n => n.id === page)?.label || "Discover spots"}</b></div><div className="top-actions">{user ? <><div className="user-chip"><div className="avatar">{user.name?.[0]?.toUpperCase()}</div><div><b>{user.name}</b><small>{user.role === "admin" ? "Administrator" : "Member"}</small></div></div><button className="icon-btn" title="Sign out" onClick={() => logout()}><LogOut size={18}/></button></> : <><button className="btn btn-ghost" onClick={() => setModal("login")}>Sign in</button><button className="btn btn-dark" onClick={() => setModal("register")}>Create account</button></>}</div></header>
      <div className="content">
        {notice && <div className="toast success"><CheckCircle2 size={17}/>{notice}</div>}{error && <div className="toast danger"><AlertCircle size={17}/>{error}</div>}
        {page === "discover" && <Discover spots={spots} loading={loading} search={search} setSearch={setSearch} area={area} setArea={setArea} status={status} setStatus={setStatus} onSearch={loadSpots} onAdd={() => user ? setModal("report") : setModal("login")} onFlag={s => { setSelected(s); setModal("flag"); }} onDetails={s => { setSelected(s); setModal("details"); }} />}
        {page === "mine" && <Mine spots={mySpots} onAdd={() => setModal("report")} onEdit={s => { setSelected(s); setModal("edit"); }} onDelete={async s => { if (confirm("Withdraw this report?")) { try { await request(`/workouts/${s._id}`, { method: "DELETE" }); loadMine(); loadSpots(); flash("Report withdrawn."); } catch(e) { flash(e.message, true); } } }} />}
        {page === "admin" && <Admin data={adminData} onAction={async (id, action) => { try { await request(`/admin/flags/${id}`, { method: "PATCH", body: JSON.stringify({ action }) }); await loadAdmin(); await loadSpots(); flash("Moderation action completed."); } catch(e) { flash(e.message, true); } }} />}
      </div>
    </main>
    {modal && <Modal type={modal} selected={selected} onClose={() => setModal("")} onAuth={loginSuccess} onSuccess={async msg => { setModal(""); flash(msg); await loadSpots(); if (user) loadMine(); }} onError={msg => flash(msg, true)} />}
  </div>;
}

function Discover({ spots, loading, search, setSearch, area, setArea, status, setStatus, onSearch, onAdd, onFlag, onDetails }) {
  const areas = useMemo(() => [...new Set(spots.map(s => s.area).filter(Boolean))], [spots]);
  return <><section className="welcome-row"><div><div className="eyebrow"><span className="pulse"></span> COMMUNITY FITNESS NETWORK</div><h1>Find your next<br/><em>place to move.</em></h1><p className="intro">Discover outdoor workout spots shared by your community. Check the latest status before you go.</p></div><div className="welcome-art"><div className="art-orbit orbit-one"></div><div className="art-orbit orbit-two"></div><div className="art-icon"><Dumbbell size={58}/></div><span className="art-tag tag-one">STAY ACTIVE</span><span className="art-tag tag-two">LOCAL SPOTS</span></div></section>
    <div className="stats-strip"><div><span className="stat-icon green"><MapPin size={18}/></span><div><strong>{spots.length}</strong><small>Visible reports</small></div></div><div><span className="stat-icon orange"><Activity size={18}/></span><div><strong>{spots.filter(s => s.status === "available").length}</strong><small>Available now</small></div></div><div><span className="stat-icon purple"><UsersIcon/></span><div><strong>Community</strong><small>Powered updates</small></div></div></div>
    <div className="section-heading"><div><div className="eyebrow">EXPLORE YOUR AREA</div><h2>Nearby workout spots</h2><p>Browse reports, check details, and help keep information accurate.</p></div><button className="btn btn-primary" onClick={onAdd}><Plus size={17}/> Submit a spot</button></div>
    <div className="filter-bar"><div className="search-wrap"><Search size={18}/><input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === "Enter" && onSearch()} placeholder="Search spots, equipment or area..."/><button onClick={onSearch}>Search</button></div><div className="filter-select"><Filter size={16}/><input value={area} onChange={e => setArea(e.target.value)} onKeyDown={e => e.key === "Enter" && onSearch()} placeholder="Area / city"/></div><select value={status} onChange={e => { setStatus(e.target.value); setTimeout(onSearch, 0); }}><option value="all">All statuses</option><option value="available">Available</option><option value="busy">Busy</option><option value="unavailable">Unavailable</option></select></div>
    {loading ? <div className="loading"><div className="spinner"></div>Loading community spots...</div> : spots.length ? <div className="spot-grid">{spots.map(s => <SpotCard key={s._id} spot={s} onFlag={onFlag} onDetails={onDetails}/>)}</div> : <div className="empty-state"><div className="empty-icon"><MapPin size={28}/></div><h3>No spots found</h3><p>Try another search or submit the first report for your area.</p><button className="btn btn-primary" onClick={onAdd}><Plus size={16}/> Submit a spot</button></div>}
    <div className="bottom-note"><ShieldCheck size={16}/> GymBuddy reports possible availability only. It does not reserve a space or guarantee that it is still free.</div>
  </>;
}
function UsersIcon() { return <UserRound size={18}/>; }
function SpotCard({ spot, onFlag, onDetails }) {
  return <article className="spot-card"><div className={`spot-photo ${spot.photoUrl ? "has-photo" : ""}`} style={spot.photoUrl ? {backgroundImage:`linear-gradient(180deg,transparent,#101b1880),url(${spot.photoUrl})`} : {}}><div className="photo-top"><span className={`status-pill ${spot.status}` }><i></i>{statusLabel(spot.status)}</span><button className="photo-flag" onClick={() => onFlag(spot)} title="Flag incorrect information"><Flag size={16}/></button></div><div className="photo-bottom"><span><MapPin size={14}/>{spot.area}</span><span><Clock3 size={14}/>{ageText(spot.reportAge || spot.createdAt)}</span></div></div><div className="spot-info"><div className="spot-category">{spot.equipment || "COMMUNITY SPOT"}</div><h3>{spot.spotName}</h3><p className="spot-address">{spot.address}</p><p className="spot-description">{spot.description || spot.title}</p><div className="spot-footer"><span className="reporter"><span className="mini-avatar">{spot.reportedBy?.name?.[0] || "G"}</span>Reported by {spot.reportedBy?.name || "Community member"}</span><button className="text-link" onClick={() => onDetails(spot)}>View details <ArrowUpRight size={15}/></button></div></div></article>;
}

function Mine({ spots, onAdd, onEdit, onDelete }) {
  return <><div className="page-title-row"><div><div className="eyebrow">YOUR CONTRIBUTIONS</div><h1>My reports</h1><p>Manage the workout spot information you have shared.</p></div><button className="btn btn-primary" onClick={onAdd}><Plus size={17}/> New report</button></div>
    {spots.length ? <div className="table-card"><div className="table-head"><b>Your submitted spots</b><span>{spots.length} reports</span></div><div className="report-list">{spots.map(s => <div className="report-row" key={s._id}><div className="report-marker"><MapPin size={20}/></div><div className="report-main"><b>{s.spotName}</b><span>{s.area} · {s.address}</span></div><span className={`status-pill ${s.status}`}><i></i>{statusLabel(s.status)}</span><span className="report-time">{ageText(s.createdAt)}</span><div className="row-actions"><button onClick={() => onEdit(s)} title="Edit"><Pencil size={16}/></button><button onClick={() => onDelete(s)} title="Withdraw"><Trash2 size={16}/></button></div></div>)}</div></div> : <div className="empty-state"><div className="empty-icon"><Activity/></div><h3>No reports yet</h3><p>When you submit a workout spot, it will appear here.</p><button className="btn btn-primary" onClick={onAdd}><Plus size={16}/> Submit your first report</button></div>}
  </>;
}
function Admin({ data, onAction }) {
  return <><div className="page-title-row"><div><div className="eyebrow">TRUST & SAFETY</div><h1>Moderation queue</h1><p>Review flagged reports and keep community information reliable.</p></div><span className="admin-tag"><ShieldCheck size={16}/> ADMIN PANEL</span></div>
    <div className="admin-stats"><div><small>Visible spot reports</small><strong>{data.total}</strong></div><div><small>Pending flags</small><strong>{data.pending}</strong><span className="pending-dot">Needs review</span></div><div><small>Review process</small><strong>Community</strong><span>Flag · Review · Resolve</span></div></div>
    <div className="moderation-layout"><section className="table-card"><div className="table-head"><b>Pending flags</b><span>{data.flags.length} awaiting review</span></div>{data.flags.length ? data.flags.map(flag => <div className="flag-item" key={flag._id}><div className="flag-icon"><Flag size={17}/></div><div className="flag-content"><div className="flag-title">{flag.workout?.spotName || "Removed report"} <span className="flag-status">PENDING</span></div><p><b>Reason:</b> {flag.reason}</p><p>{flag.details || "No additional details were provided."}</p><small>Submitted {ageText(flag.createdAt)} · {flag.reporter?.name || "Community visitor"}</small><div className="moderation-actions"><button className="btn btn-small btn-primary" onClick={() => onAction(flag._id, "dismiss")}>Dismiss flag</button><button className="btn btn-small btn-warning" onClick={() => onAction(flag._id, "hide")}>Hide report</button><button className="btn btn-small btn-danger" onClick={() => onAction(flag._id, "remove")}>Remove report</button></div></div></div>) : <div className="empty-inline"><CheckCircle2 size={24}/><b>All clear</b><span>There are no pending reports to review.</span></div>}</section>
    <aside className="review-panel"><div className="review-panel-head"><ShieldCheck size={20}/><b>Review guidelines</b></div><div className="guideline"><span>01</span><div><b>Check the reason</b><p>Read the flag and any extra context before acting.</p></div></div><div className="guideline"><span>02</span><div><b>Choose a fair action</b><p>Dismiss incorrect flags or hide/remove problematic reports.</p></div></div><div className="guideline"><span>03</span><div><b>Keep information fresh</b><p>Hidden reports are no longer shown in discovery.</p></div></div></aside></div>
  </>;
}

function Modal({ type, selected, onClose, onAuth, onSuccess, onError }) {
  const [form, setForm] = useState(type === "edit" && selected ? { ...selected } : {});
  const [busy, setBusy] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const change = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  async function submit(e) {
    e.preventDefault(); setBusy(true);
    try {
      if (type === "login" || type === "register") {
        const data = await request(`/auth/${type}`, { method: "POST", body: JSON.stringify(form) }); onAuth(data);
      } else if (type === "report" || type === "edit") {
        const data = await request(type === "report" ? "/workouts" : `/workouts/${selected._id}`, { method: type === "report" ? "POST" : "PATCH", body: JSON.stringify(form) });
        onSuccess(type === "report" ? "Your spot report has been submitted." : "Your report has been updated.");
      } else if (type === "flag") {
        await request(`/workouts/${selected._id}/flags`, { method: "POST", body: JSON.stringify(form) }); onSuccess("Thanks. Your flag has been submitted.");
      }
    } catch (err) { onError(err.message); } finally { setBusy(false); }
  }
  const title = { login: "Welcome back", register: "Create your account", report: "Submit a spot report", edit: "Edit your report", flag: "Flag incorrect information", details: selected?.spotName }[type];
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className={`modal ${type === "details" ? "details-modal" : ""}`}><div className="modal-head"><div><div className="eyebrow">{type === "login" || type === "register" ? "GYMBUDDY ACCOUNT" : "COMMUNITY CONTRIBUTION"}</div><h2>{title}</h2></div><button className="close-btn" onClick={onClose}><X size={20}/></button></div>
    {type === "details" ? <div className="details-content"><span className={`status-pill ${selected.status}`}><i></i>{statusLabel(selected.status)}</span><h3>{selected.title}</h3><p>{selected.description || "No description provided."}</p><div className="detail-line"><MapPin size={17}/><div><b>{selected.address}</b><span>{selected.area}</span></div></div><div className="detail-line"><Dumbbell size={17}/><div><b>Equipment / type</b><span>{selected.equipment || "General"}</span></div></div><div className="detail-line"><Clock3 size={17}/><div><b>Last reported</b><span>{ageText(selected.reportAge || selected.createdAt)}</span></div></div><div className="notice-box"><AlertCircle size={17}/>Availability is community-reported and may have changed since the last update.</div><button className="btn btn-primary full-btn" onClick={onClose}>Done</button></div> :
    <form onSubmit={submit} className="modal-form">
      {type === "login" || type === "register" ? <>{type === "register" && <Field label="Full name" name="name" value={form.name || ""} onChange={change} placeholder="Your name" required/>}<Field label="Email address" name="email" type="email" value={form.email || ""} onChange={change} placeholder="you@example.com" required/><Field label="Password" name="password" type="password" value={form.password || ""} onChange={change} placeholder="At least 6 characters" required/><p className="form-hint">{type === "login" ? "Sign in to submit reports and manage your own spots." : "Your account lets you contribute and manage your reports."}</p></> :
      type === "flag" ? <><label className="field-label">Why are you flagging this report?<select name="reason" value={form.reason || ""} onChange={change} required><option value="">Choose a reason</option><option>Incorrect location</option><option>Outdated availability</option><option>Duplicate report</option><option>Unsafe or abusive content</option><option>Other incorrect information</option></select></label><Field label="Additional details (optional)" name="details" value={form.details || ""} onChange={change} placeholder="Tell moderators what is incorrect..."/></> :
      <><Field label="Report title" name="title" value={form.title || ""} onChange={change} placeholder="e.g. Outdoor strength station" required/><Field label="Spot name" name="spotName" value={form.spotName || ""} onChange={change} placeholder="Name of the workout spot" required/><Field label="Area / city" name="area" value={form.area || ""} onChange={change} placeholder="e.g. Islamgarh" required/><Field label="Address / directions" name="address" value={form.address || ""} onChange={change} placeholder="Nearby landmark or directions" required/><div className="field-grid"><Field label="Equipment / type" name="equipment" value={form.equipment || ""} onChange={change} placeholder="e.g. Pull-up bars"/><label className="field-label">Current status<select name="status" value={form.status || "available"} onChange={change}><option value="available">Available</option><option value="busy">Busy</option><option value="unavailable">Unavailable</option></select></label></div><Field label="Description" name="description" value={form.description || ""} onChange={change} placeholder="Share useful details about this spot..."/></>}
      <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? "Please wait..." : type === "login" ? "Sign in" : type === "register" ? "Create account" : type === "flag" ? "Submit flag" : type === "edit" ? "Save changes" : "Submit report"}</button></div>
      {type === "login" && <p className="switch-auth">New to GymBuddy? <button type="button" onClick={() => { onClose(); }}>Create an account from the top bar.</button></p>}
    </form>}
  </div></div>;
}
function Field({ label, name, value, onChange, placeholder, required, type = "text" }) {
  return <label className="field-label">{label}<input type={type} name={name} value={value} onChange={onChange} placeholder={placeholder} required={required}/></label>;
}
export default App;

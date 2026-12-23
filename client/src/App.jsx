import React, { useEffect, useState, useCallback, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { api, token } from "./api.js";
import Community from "./Community.jsx";
import "./directory.css";
import "./kotli.css";

const useRoute = () => {
  const [h, setH] = useState(location.hash.slice(1) || "/");
  useEffect(() => { const f = () => { setH(location.hash.slice(1) || "/"); window.scrollTo(0, 0); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return h;
};
const go = p => { location.hash = p; };
const rs = n => `Rs ${Number(n).toLocaleString("en-PK")}`;
const planNames = { monthly: "Monthly", quarterly: "3 months", halfYearly: "6 months", yearly: "Yearly" };

export default function App() {
  const route = useRoute(), [path, qs = ""] = route.split("?");
  const [user, setUser] = useState(() => { try { return token() ? JSON.parse(localStorage.getItem("gymbuddy_user")) : null; } catch { return null; } });
  const [meta, setMeta] = useState({ cities: [], sports: [], equipment: [], facilities: [], areas: [] });
  const [auth, setAuth] = useState(""), [toast, setToast] = useState("");
  const say = m => { setToast(m); setTimeout(() => setToast(""), 3500); };
  useEffect(() => { Promise.all([api("/cities"), api("/sports"), api("/equipment"), api("/meta")]).then(([cities, sports, equipment, m]) => setMeta({ cities, sports, equipment, facilities: m.facilities, areas: m.areas })).catch(e => say(e.message)); }, []);
  const logout = () => { localStorage.removeItem("gymbuddy_token"); localStorage.removeItem("gymbuddy_user"); setUser(null); go("/"); };
  if (path === "/community") return <><a className="gb-back" href="#/">← KotliFit directory</a><Community /></>;
  const need = () => { if (!user) { setAuth("login"); return false; } return true; };
  const ctx = { user, meta, say, need };
  const links = [["/", "Home"], ["/explore", "Gyms"], ["/map", "Map"], ...(user ? [["/favorites", "Saved gyms"], ["/submit", "Submit a gym"], ["/my-gyms", "My gyms"], ["/profile", "Profile"]] : []), ["/community", "Community spots"], ...(user?.role === "admin" ? [["/admin", "Admin"]] : [])];
    const gate = <Gate onLogin={() => setAuth("login")} />;
  return <div className="gb">
    <header className="gb-nav"><a className="gb-logo" href="#/"><span>K</span>kotli<b>fit</b></a>
      <nav aria-label="Main">{links.map(([p, l]) => <a key={p} href={`#${p}`} className={path === p ? "on" : ""}>{l}</a>)}</nav>
      <div>{user ? <><span className="gb-user">{user.name}</span><button className="gb-btn ghost" onClick={logout}>Sign out</button></> : <><button className="gb-btn ghost" onClick={() => setAuth("login")}>Sign in</button><button className="gb-btn" onClick={() => setAuth("register")}>Create account</button></>}</div></header>
    <div className="gb-main">
    {toast && <div className="gb-toast" role="status">{toast}</div>}
    <main>{path === "/" && <Home {...ctx} />}{path === "/explore" && <Explore key={qs} qs={qs} {...ctx} />}{path.startsWith("/gym/") && <GymPage key={path} slug={path.slice(5)} {...ctx} />}{path === "/favorites" && (user ? <Favorites {...ctx} /> : gate)}{path === "/submit" && (user ? <Submit {...ctx} /> : gate)}{path === "/map" && <MapPage {...ctx} />}{path === "/my-gyms" && (user ? <Owner {...ctx} /> : gate)}{path === "/profile" && (user ? <Profile {...ctx} /> : gate)}{path === "/admin" && (user?.role === "admin" ? <Admin {...ctx} /> : gate)}</main>
    <footer className="gb-foot"><div className="gb-cols"><div><b>KotliFit</b><p>The independent gym directory for Kotli, Azad Kashmir.</p></div><div><b>Explore</b><a href="#/explore">All gyms</a><a href="#/map">Gym map</a><a href="#/community">Community spots</a></div><div><b>Gym owners</b><a href="#/submit">Submit a gym</a><a href="#/my-gyms">My gyms</a></div></div><p className="gb-fine">Listings marked DEMO are samples, not real businesses. Prices and locations are shown only when verified.</p></footer></div>
    
    {auth && <Auth mode={auth} setMode={setAuth} onDone={u => { setUser(u); setAuth(""); say(`Welcome, ${u.name.split(" ")[0]}!`); }} />}
  </div>;
}

const Gate = ({ onLogin }) => <section className="gb-wrap gb-empty"><h2>Please sign in</h2><p>You need an account for this page.</p><button className="gb-btn" onClick={onLogin}>Sign in</button></section>;

function Auth({ mode, setMode, onDone }) {
  const [f, setF] = useState({}), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const set = e => setF({ ...f, [e.target.name]: e.target.value });
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr("");
    try { const d = await api(`/auth/${mode}`, { method: "POST", body: JSON.stringify(f) }); localStorage.setItem("gymbuddy_token", d.token); localStorage.setItem("gymbuddy_user", JSON.stringify(d.user)); onDone(d.user); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  return <div className="gb-auth"><div className="gb-authart"><a className="gb-logo" href="#/" onClick={() => setMode("")}><span>G</span>gym<b>buddy</b></a><div><h2>Know the gym<br />before you walk in.</h2><p>Find your gym in Kotli, share what you know and help others train with confidence.</p></div></div><div className="gb-authform"><button className="gb-link" onClick={() => setMode("")}>← Back to gyms</button><form onSubmit={submit} aria-label={mode}>
    <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
    {mode === "register" && <label>Full name<input name="name" onChange={set} required maxLength={80} /></label>}
    <label>Email<input name="email" type="email" onChange={set} required /></label>
    <label>Password<input name="password" type="password" onChange={set} required minLength={6} /></label>
    {err && <p className="gb-err" role="alert">{err}</p>}
    <button className="gb-btn" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
    <button type="button" className="gb-link" onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "New here? Create an account" : "Have an account? Sign in"}</button></form></div></div>;
}

function Home({ meta }) {
  const [q, setQ] = useState(""), [area, setArea] = useState(""), [feat, setFeat] = useState(null), [all, setAll] = useState([]);
  useEffect(() => { api("/gyms?sort=name").then(g => { setAll(g); setFeat(g.slice(0, 6)); }).catch(() => setFeat([])); }, []);
  const search = e => { e.preventDefault(); go(`/explore?${new URLSearchParams({ ...(q && { q }), ...(area && { q: area }) })}`); };
  const areas = meta.areas || [];
  const count = a => all.filter(g => (g.area || "").toLowerCase() === a.toLowerCase()).length;
  const paths = [["Strength & bodybuilding", "strength-training", "https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?auto=format&fit=crop&w=900&q=80", "Barbells, racks and machines"], ["Cardio", "cardio", "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&w=900&q=80", "Treadmills, bikes, conditioning"], ["Yoga", "yoga", "https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=900&q=80", "Stretch, breathe, recover"], ["Court sports", "badminton", "https://images.unsplash.com/photo-1546483875-ad9014c88eba?auto=format&fit=crop&w=900&q=80", "Badminton, squash, table tennis"]];
  return <>
    <section className="kt-hero" style={{ backgroundImage: "linear-gradient(90deg,#0a161ef2 8%,#0a161e88 55%,#0a161e22),url(https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=2000&q=85)" }}>
      <div className="kt-hero-in"><p className="kt-kicker">Kotli, Azad Jammu & Kashmir</p>
        <h1>Every gym in Kotli, <em>one honest list.</em></h1>
        <p className="kt-lead">Compare equipment, timings and sports, read what local members say, and call the gym straight from the page.</p>
        <form className="kt-search" onSubmit={search}><input value={q} onChange={e => setQ(e.target.value)} placeholder="Gym name, equipment, trainer…" aria-label="Search gyms" /><select value={area} onChange={e => setArea(e.target.value)} aria-label="Area"><option value="">Anywhere in Kotli</option>{areas.map(a => <option key={a}>{a}</option>)}</select><button className="kt-go">Find a gym</button></form>
        <div className="kt-trust"><span>{all.length ? `${all.length} gyms listed` : "Listings open soon"}</span><span>Owner-submitted, admin-checked</span><span>Prices shown only when verified</span></div></div></section>
    <section className="kt-wrap"><div className="kt-head"><h2>Browse by area</h2><p>Kotli is spread across ridges and roads, so we list gyms by neighbourhood.</p></div>
      <div className="kt-areas">{areas.map(a => <a key={a} href={`#/explore?q=${encodeURIComponent(a)}`}><b>{a}</b><span>{count(a) ? `${count(a)} gym${count(a) > 1 ? "s" : ""}` : "Be the first to list"}</span></a>)}</div></section>
    <section className="kt-wrap"><div className="kt-head"><h2>Pick how you train</h2></div>
      <div className="kt-paths">{paths.map(([n, slug, img, sub]) => <a key={slug} href={`#/explore?sport=${slug}`} style={{ backgroundImage: `linear-gradient(180deg,#0a161e00 20%,#0a161ef0),url(${img})` }}><b>{n}</b><span>{sub}</span></a>)}</div></section>
    <section className="kt-wrap"><div className="kt-head"><h2>Gyms in Kotli</h2><a className="kt-more" href="#/explore">See all</a></div>{feat === null ? <Skeleton /> : feat.length ? <div className="gb-grid">{feat.map(g => <GymCard key={g._id} g={g} />)}</div> : <Empty text="No gyms listed yet." />}</section>
    <section className="kt-wrap"><div className="kt-split"><div><h2>Why trust this list</h2><ul className="kt-checks"><li>Every new gym waits for administrator approval.</li><li>Phone numbers, prices and map pins appear only after verification.</li><li>Members can report wrong details in one tap.</li></ul></div>
      <div className="kt-own"><h3>Run a gym in Kotli?</h3><p>Add your gym, upload photos and keep your prices current. It is free.</p><a className="kt-go" href="#/submit">Submit your gym</a></div></div></section>
  </>;
}
const Skeleton = () => <div className="gb-grid">{[1, 2, 3].map(i => <div key={i} className="gb-card gb-skel" />)}</div>;
const Empty = ({ text }) => <div className="gb-empty"><p>{text}</p></div>;
function Badges({ g }) { return <div className="gb-badges">{g.isDemo && <span className="demo">DEMO DATA</span>}{g.verified ? <span className="ok">Verified</span> : !g.isDemo && <span>Unverified</span>}</div>; }
function GymCard({ g }) {
  return <a className="gb-card" href={`#/gym/${g.slug}`}><div className="gb-cover" style={{ backgroundImage: `url(${g.photos?.[0] || g.logoUrl || "https://images.unsplash.com/photo-1534258936925-c58bed479fcb?auto=format&fit=crop&w=1200&q=80"})` }}><Badges g={g} /></div>
    <div className="gb-body"><h3>{g.name}</h3><p className="gb-muted">{g.city?.name}{g.area ? ` · ${g.area}` : ""}</p>
      <p className="gb-row"><span>{g.ratingCount ? `★ ${g.ratingAvg} (${g.ratingCount})` : "No reviews yet"}</span><b>{g.pricesShown && g.plans.monthly != null ? `${rs(g.plans.monthly)}/mo` : "Contact gym for prices"}</b></p></div></a>;
}

function Explore({ qs, meta }) {
  const blank = { q: "", city: "", sport: "", equipment: "", verified: "", sort: "name" };
  const [f, setF] = useState({ ...blank, ...Object.fromEntries(new URLSearchParams(qs)) });
  const [list, setList] = useState(null), [total, setTotal] = useState(0), [page, setPage] = useState(1), [err, setErr] = useState(""), [more, setMore] = useState(false);
  const paged = f.sort !== "price";   // price sort needs the full set, so it is not paginated
  const fetchPage = async pg => {
    const params = new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), ...(paged ? { page: pg, limit: 12 } : {}) });
    const r = await fetch(`/api/gyms?${params}`), d = await r.json().catch(() => []);
    if (!r.ok) throw new Error(d.message || "Request failed.");
    return { d, total: +r.headers.get("X-Total-Count") || d.length };
  };
  useEffect(() => {
    const t = setTimeout(() => { setList(null); setPage(1); setErr(""); fetchPage(1).then(({ d, total }) => { setList(d); setTotal(total); }).catch(e => { setErr(e.message); setList([]); }); }, 300);
    return () => clearTimeout(t);
  }, [f]);
  const loadMore = async () => { setMore(true); try { const { d } = await fetchPage(page + 1); setList(l => [...l, ...d]); setPage(page + 1); } catch (e) { setErr(e.message); } finally { setMore(false); } };
  const on = k => e => setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target.checked ? "true" : "") : e.target.value });
  const opts = arr => arr.map(x => <option key={x._id} value={x.slug}>{x.name}</option>);
  return <section className="gb-wrap"><h1>Explore gyms</h1>
    <div className="gb-filters"><input value={f.q} onChange={on("q")} placeholder="Search name, area, trainer…" aria-label="Search" />
      <select value={f.city} onChange={on("city")} aria-label="City"><option value="">All cities</option>{opts(meta.cities)}</select>
      <select value={f.sport} onChange={on("sport")} aria-label="Sport"><option value="">Any sport</option>{opts(meta.sports)}</select>
      <select value={f.equipment} onChange={on("equipment")} aria-label="Equipment"><option value="">Any equipment</option>{opts(meta.equipment)}</select>
      <select value={f.sort} onChange={on("sort")} aria-label="Sort"><option value="name">Name</option><option value="newest">Newest</option><option value="rating">Top rated</option><option value="price">Price (verified only)</option></select>
      <label className="gb-check"><input type="checkbox" checked={f.verified === "true"} onChange={on("verified")} /> Verified only</label>
      <button className="gb-btn ghost" onClick={() => setF(blank)}>Clear filters</button></div>
    {err && <p className="gb-err">{err}</p>}
    {list === null ? <Skeleton /> : list.length ? <><p className="gb-muted">Showing {list.length} of {total}</p><div className="gb-grid">{list.map(g => <GymCard key={g._id} g={g} />)}</div>
      {paged && list.length < total && <p style={{ textAlign: "center", marginTop: 20 }}><button className="gb-btn" onClick={loadMore} disabled={more}>{more ? "Loading…" : "Load more"}</button></p>}</> : <Empty text="No gyms match these filters. Try clearing some." />}</section>;
}

function GymPage({ slug, user, meta, say, need }) {
  const [g, setG] = useState(null), [revs, setRevs] = useState([]), [fav, setFav] = useState(false), [rv, setRv] = useState({ rating: 5, text: "" }), [rep, setRep] = useState(null);
  const load = useCallback(() => { api(`/gyms/${slug}`).then(setG).catch(() => setG(false)); api(`/gyms/${slug}/reviews`).then(setRevs).catch(() => {}); }, [slug]);
  useEffect(load, [load]);
  useEffect(() => { if (user && g?._id) api("/me/favorites").then(l => setFav(l.some(x => x._id === g._id))).catch(() => {}); }, [user, g?._id]);
  if (g === false) return <section className="gb-wrap"><Empty text="This gym was not found." /></section>;
  if (!g) return <section className="gb-wrap"><div className="gb-card gb-skel" /></section>;
  const act = async (fn, ok) => { if (!need()) return; try { await fn(); if (ok) say(ok); load(); } catch (e) { say(e.message); } };
  const label = (arr, list) => (arr || []).map(s => list.find(x => x.slug === s)?.name || list.find(x => x.slug === s)?.label || s);
  const digits = (g.phone || "").replace(/\D/g, "");
  const dir = g.coordsVerified && g.latitude != null ? `https://www.google.com/maps/dir/?api=1&destination=${g.latitude},${g.longitude}` : g.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${g.name} ${g.address} ${g.city?.name || ""}`)}`;
  const chips = arr => arr.length ? <div className="gb-chips static">{arr.map(x => <span key={x}>{x}</span>)}</div> : <p className="gb-muted">Not provided</p>;
  return <section className="gb-wrap gb-detail">
    <div className="gb-cover big" style={{ backgroundImage: `url(${g.photos?.[0] || "https://images.unsplash.com/photo-1534258936925-c58bed479fcb?auto=format&fit=crop&w=1200&q=80"})` }}><Badges g={g} /></div>
    <div className="gb-head"><div><h1>{g.name}</h1><p className="gb-muted">{g.address}, {g.city?.name}</p><p>{g.ratingCount ? `★ ${g.ratingAvg} · ${g.ratingCount} review${g.ratingCount > 1 ? "s" : ""}` : "No reviews yet"}</p></div>
      <div className="gb-actions">{g.phone && <a className="gb-btn" href={`tel:${g.phone}`}>Call now</a>}{digits && <a className="gb-btn ghost" href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer">WhatsApp</a>}<a className="gb-btn ghost" href={dir} target="_blank" rel="noreferrer">{g.coordsVerified ? "Get directions" : "Search on Google Maps"}</a>
        <button className="gb-btn ghost" onClick={() => act(() => api(`/gyms/${g._id}/favorite`, { method: fav ? "DELETE" : "POST" }).then(() => setFav(!fav)), fav ? "Removed from favorites." : "Saved to favorites.")}>{fav ? "♥ Saved" : "♡ Save"}</button></div></div>
    {g.photos?.length > 1 && <div className="gb-thumbs">{g.photos.slice(1).map(u => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`${g.name} photo`} loading="lazy" /></a>)}</div>}
    {g.isDemo && <p className="gb-note">This is a DEMO record used to preview the layout. It is not a real gym.</p>}
    <div className="gb-two"><div>
      <h2>About</h2><p>{g.description || "No description provided."}</p>
      <h2>Facilities</h2>{chips(label(g.facilities, meta.facilities))}<h2>Equipment</h2>{chips(label(g.equipment, meta.equipment))}<h2>Sports</h2>{chips(label(g.sports, meta.sports))}
      <h2>Trainers</h2>{g.trainers?.length ? <ul>{g.trainers.map((t, i) => <li key={i}>{t.name}{t.speciality && ` – ${t.speciality}`}</li>)}</ul> : <p className="gb-muted">Not provided</p>}</div>
      <aside><div className="gb-panel"><h3>Opening hours</h3><p>{g.openingTime && g.closingTime ? `${g.openingTime} – ${g.closingTime}` : "Not provided"}</p>{g.hoursNote && <p className="gb-muted">{g.hoursNote}</p>}</div>
        <div className="gb-panel"><h3>Membership</h3>{g.pricesShown ? Object.entries(planNames).map(([k, n]) => <p key={k} className="gb-row"><span>{n}</span><b>{g.plans[k] != null ? rs(g.plans[k]) : "Not provided"}</b></p>) : <p className="gb-muted">Prices not verified. Contact gym for details.</p>}</div>
        <div className="gb-panel"><h3>Contact</h3><p>{g.phone || "Not provided"}</p><button className="gb-link" onClick={() => need() && setRep({ reason: "", details: "" })}>Report incorrect information</button></div></aside></div>
    <h2>Reviews</h2>
    <form className="gb-review" onSubmit={e => { e.preventDefault(); act(() => api(`/gyms/${g._id}/reviews`, { method: "POST", body: JSON.stringify(rv) }).then(() => setRv({ rating: 5, text: "" })), "Review posted."); }}>
      <select value={rv.rating} onChange={e => setRv({ ...rv, rating: +e.target.value })} aria-label="Rating">{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{"★".repeat(n)}</option>)}</select>
      <input value={rv.text} onChange={e => setRv({ ...rv, text: e.target.value })} placeholder={user ? "Share your experience (min 5 characters)" : "Sign in to write a review"} minLength={5} maxLength={1000} required /><button className="gb-btn">Post</button></form>
    {revs.length ? revs.map(r => <div key={r._id} className="gb-panel"><p className="gb-row"><b>{r.user?.name || "Member"} · {"★".repeat(r.rating)}</b><span className="gb-muted">{new Date(r.createdAt).toLocaleDateString()}</span></p><p>{r.text}</p>
      <p>{user && r.user?._id === user.id && <button className="gb-link" onClick={() => act(() => api(`/reviews/${r._id}`, { method: "DELETE" }), "Review deleted.")}>Delete</button>}<button className="gb-link" onClick={() => act(() => api(`/reviews/${r._id}/report`, { method: "POST" }), "Reported to moderators.")}>Report</button></p></div>) : <Empty text="No reviews yet. Be the first." />}
    {rep && <div className="gb-modal" onMouseDown={e => e.target === e.currentTarget && setRep(null)}><form onSubmit={e => { e.preventDefault(); act(() => api(`/gyms/${g._id}/reports`, { method: "POST", body: JSON.stringify(rep) }).then(() => setRep(null)), "Report sent. Thank you."); }}><h2>Report incorrect information</h2>
      <label>Reason<select required value={rep.reason} onChange={e => setRep({ ...rep, reason: e.target.value })}><option value="">Choose…</option>{["Wrong phone number", "Wrong address or location", "Wrong prices", "Wrong equipment or facilities", "Gym closed or moved", "Other incorrect information"].map(r => <option key={r}>{r}</option>)}</select></label>
      <label>Details<input value={rep.details} onChange={e => setRep({ ...rep, details: e.target.value })} maxLength={1000} /></label><button className="gb-btn">Send report</button></form></div>}
  </section>;
}

function Favorites() {
  const [l, setL] = useState(null);
  useEffect(() => { api("/me/favorites").then(setL).catch(() => setL([])); }, []);
  return <section className="gb-wrap"><h1>My favorites</h1>{l === null ? <Skeleton /> : l.length ? <div className="gb-grid">{l.map(g => <GymCard key={g._id} g={g} />)}</div> : <Empty text="No saved gyms yet." />}</section>;
}

function Submit({ meta, say }) {
  const [f, setF] = useState({ name: "", city: "kotli", address: "", area: "", phone: "", description: "", ownerClaim: false }), [busy, setBusy] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  async function submit(e) { e.preventDefault(); setBusy(true); try { const d = await api("/gyms", { method: "POST", body: JSON.stringify(f) }); say(d.message); go("/"); } catch (x) { say(x.message); } finally { setBusy(false); } }
  return <section className="gb-wrap narrow"><h1>Submit a gym</h1><p className="gb-muted">New listings stay pending until an administrator approves them. Only provide information you know to be correct.</p>
    <form className="gb-form" onSubmit={submit}><label>Gym name<input value={f.name} onChange={set("name")} required maxLength={120} /></label>
      
      <label>Area<select value={f.area} onChange={set("area")}><option value="">Choose…</option>{(meta.areas || []).map(a => <option key={a}>{a}</option>)}</select></label><label>Full address<input value={f.address} onChange={set("address")} required maxLength={250} /></label>
      <label>Phone (optional)<input value={f.phone} onChange={set("phone")} inputMode="tel" /></label><label>Description<input value={f.description} onChange={set("description")} maxLength={2000} /></label>
      <label className="gb-check"><input type="checkbox" checked={f.ownerClaim} onChange={set("ownerClaim")} /> I am the owner or manager of this gym</label>
      <button className="gb-btn" disabled={busy}>{busy ? "Submitting…" : "Submit for review"}</button></form></section>;
}

function Admin({ say }) {
  const [st, setSt] = useState(null), [pend, setPend] = useState([]), [reps, setReps] = useState([]);
  const load = useCallback(() => { api("/admin/stats").then(setSt).catch(e => say(e.message)); api("/admin/gyms?status=pending").then(setPend).catch(() => {}); api("/admin/gym-reports").then(setReps).catch(() => {}); }, []);
  useEffect(load, [load]);
  const run = (path, method, body, ok, ask) => async () => { if (ask && !confirm(ask)) return; try { await api(path, { method, body: body && JSON.stringify(body) }); say(ok); load(); } catch (e) { say(e.message); } };
  const cards = st ? [["Approved gyms", st.gyms], ["Pending gyms", st.pendingGyms], ["Users", st.users], ["Reviews", st.reviews], ["Reported reviews", st.reportedReviews], ["Pending reports", st.pendingGymReports]] : [];
  return <section className="gb-wrap"><h1>Admin overview</h1><p className="gb-muted">Live counts from the database. Destructive actions ask for confirmation.</p>
    {st ? <div className="gb-stats">{cards.map(([k, v]) => <div key={k} className="gb-panel"><small>{k}</small><strong>{v}</strong></div>)}</div> : <Skeleton />}
    <h2>Pending gym approvals</h2>{pend.length ? pend.map(g => <div key={g._id} className="gb-panel gb-queue"><div><b>{g.name}</b><p className="gb-muted">{g.city?.name} · {g.address}<br />Submitted by {g.submittedBy?.name || "unknown"} ({g.submittedBy?.email || "-"}){g.ownerClaim ? ` · claims ownership${g.submittedBy?.ownerVerified ? " (verified owner)" : ""}` : ""}</p></div>
      <div className="gb-actions"><button className="gb-btn" onClick={run(`/admin/gyms/${g._id}`, "PATCH", { status: "approved" }, "Gym approved.")}>Approve</button>
        {g.submittedBy && !g.submittedBy.ownerVerified && <button className="gb-btn ghost" onClick={run(`/admin/users/${g.submittedBy._id}/verify-owner`, "PATCH", { verified: true }, "Owner verified.")}>Verify owner</button>}
        <button className="gb-btn ghost" onClick={run(`/admin/gyms/${g._id}`, "PATCH", { status: "rejected" }, "Gym rejected.", `Reject "${g.name}"?`)}>Reject</button>
        <button className="gb-btn danger" onClick={run(`/admin/gyms/${g._id}`, "DELETE", null, "Gym deleted.", `Permanently delete "${g.name}"?`)}>Delete</button></div></div>) : <Empty text="No gyms waiting for approval." />}
    <h2>Incorrect-information reports</h2>{reps.length ? reps.map(r => <div key={r._id} className="gb-panel gb-queue"><div><b>{r.gym?.name || "Removed gym"} · {r.reason}</b><p className="gb-muted">{r.details || "No details."} — {r.reporter?.name}</p></div>
      <div className="gb-actions"><button className="gb-btn" onClick={run(`/admin/gym-reports/${r._id}`, "PATCH", { status: "resolved" }, "Marked resolved.")}>Resolve</button><button className="gb-btn ghost" onClick={run(`/admin/gym-reports/${r._id}`, "PATCH", { status: "dismissed" }, "Dismissed.")}>Dismiss</button></div></div>) : <Empty text="No pending reports." />}
    <AdminTools say={say} reload={load} />
    <p className="gb-muted">Community-spot flags are still moderated under <a href="#/community"><u>Community spots</u></a>.</p></section>;
}

function distanceKm(a, b) {
  const rad = n => n * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function MapPage() {
  const box = useRef(null), mapRef = useRef(null);
  const [pts, setPts] = useState(null), [userPos, setUserPos] = useState(null);
  const [msg, setMsg] = useState("Allow location access to see how far each Kotli gym is from you.");
  const [locating, setLocating] = useState(false);

  // This page is intentionally limited to Kotli. Other cities are not requested from the API.
  useEffect(() => {
    let live = true;
    api("/map/gyms?city=kotli")
      .then(rows => { if (live) setPts(rows); })
      .catch(e => { if (live) { setMsg(e.message); setPts([]); } });
    return () => { live = false; };
  }, []);

  const locateMe = () => {
    if (!navigator.geolocation) {
      setMsg("Location is not supported by this browser. You can still browse Kotli gym pins.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      p => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        setUserPos(pos);
        setMsg(`Your location is available. Accuracy: about ${Math.round(p.coords.accuracy)} metres.`);
        setLocating(false);
      },
      err => {
        setMsg(err.code === 1
          ? "Location permission was not allowed. Enable location permission in your browser to calculate distances."
          : "Could not get your location. Check device location services and try again.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  };

  const ranked = (pts || []).map(g => ({
    ...g,
    distance: userPos ? distanceKm(userPos, { lat: Number(g.latitude), lng: Number(g.longitude) }) : null
  })).sort((a, b) => a.distance == null ? 0 : b.distance == null ? -1 : a.distance - b.distance);

  useEffect(() => {
    if (pts === null || !box.current) return;
    let map;
    try {
      map = L.map(box.current).setView(userPos ? [userPos.lat, userPos.lng] : [33.515, 73.902], userPos ? 13 : 12);
      mapRef.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: "© OpenStreetMap contributors"
      }).addTo(map);

      const bounds = [];
      if (userPos) {
        L.circleMarker([userPos.lat, userPos.lng], {
          radius: 10, color: "#ffffff", weight: 3, fillColor: "#2563eb", fillOpacity: 1
        }).addTo(map).bindPopup("<b>Your current location</b>");
        bounds.push([userPos.lat, userPos.lng]);
      }
      ranked.forEach(g => {
        const pop = document.createElement("div");
        const h = document.createElement("b"), p = document.createElement("p");
        const a = document.createElement("a"), d = document.createElement("a");
        h.textContent = g.name;
        p.textContent = `${g.address}${g.distance != null ? ` · ${g.distance.toFixed(1)} km away (straight-line)` : ""}`;
        a.textContent = "View gym"; a.href = `#/gym/${g.slug}`; a.style.marginRight = "12px";
        d.textContent = "Road directions"; d.target = "_blank"; d.rel = "noreferrer";
        d.href = userPos
          ? `https://www.google.com/maps/dir/?api=1&origin=${userPos.lat},${userPos.lng}&destination=${g.latitude},${g.longitude}&travelmode=driving`
          : `https://www.google.com/maps/dir/?api=1&destination=${g.latitude},${g.longitude}`;
        pop.append(h, p, a, d);
        L.circleMarker([g.latitude, g.longitude], {
          radius: 9, color: "#0a161e", weight: 2, fillColor: "#a3e635", fillOpacity: 1
        }).addTo(map).bindPopup(pop);
        bounds.push([g.latitude, g.longitude]);
      });
      if (bounds.length > 1) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    } catch {
      setMsg("The map could not be loaded. Check your internet connection; the gym list is still available below.");
    }
    return () => { if (map) map.remove(); mapRef.current = null; };
  }, [pts, userPos]);

  return <section className="gb-wrap kt-map-page">
    <div className="kt-head"><div><p className="kt-kicker">KOTLI, AZAD KASHMIR</p><h1>Find a gym near you</h1>
      <p>Only Kotli gyms are shown. Share your current location to calculate distances from where you are.</p></div></div>
    <div className="kt-map-tools">
      <button className="gb-btn" onClick={locateMe} disabled={locating}>
        {locating ? "Finding your location…" : userPos ? "Refresh my location" : "Use my current location"}
      </button>
      {userPos && <span className="kt-location-ok">Location enabled for this visit</span>}
    </div>
    {msg && <p className="gb-muted kt-map-message" role="status">{msg}</p>}
    {pts !== null && pts.length === 0 && <div className="gb-note">No approved Kotli gyms with verified map coordinates are listed yet. Gym owners or an administrator need to add and verify each gym's exact pin.</div>}
    <div ref={box} className="gb-map kt-map-canvas" role="application" aria-label="Map showing gyms in Kotli" />
    <div className="kt-head kt-nearby-head"><h2>{userPos ? "Nearest Kotli gyms" : "Kotli gyms"}</h2>
      <p>{userPos ? "Sorted by straight-line distance from your current location." : "Enable your location to see distance from you."}</p></div>
    {pts === null ? <Skeleton /> : ranked.length ? <div className="kt-nearby-list">
      {ranked.map(g => <a key={g._id} className="kt-nearby-card" href={`#/gym/${g.slug}`}>
        <span className="kt-nearby-pin">⌖</span><span className="kt-nearby-info"><b>{g.name}</b><small>{g.address}</small></span>
        <span className="kt-nearby-distance">{g.distance == null ? "Distance unavailable" : `${g.distance.toFixed(1)} km`}<small>{g.distance == null ? "Enable location" : "Straight-line"}</small></span>
      </a>)}
    </div> : null}
    <p className="kt-map-footnote">Distance on this page is measured in a straight line. Select “Road directions” on a map pin to see the driving route and road distance in Google Maps. Your location is requested from your browser and is not saved by this page.</p>
  </section>;
}

async function uploadImage(id, file, kind) {
  const fd = new FormData(); fd.append("kind", kind); fd.append("image", file);
  const r = await fetch(`/api/gyms/${id}/photos`, { method: "POST", headers: { Authorization: `Bearer ${token()}` }, body: fd });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.message || "Upload failed."); return d;
}
function Owner({ meta, say }) {
  const [gyms, setGyms] = useState(null), [sel, setSel] = useState(null), [f, setF] = useState(null);
  const load = useCallback(() => api("/me/gyms").then(setGyms).catch(e => { say(e.message); setGyms([]); }), []);
  useEffect(() => { load(); }, [load]);
  const pick = g => { setSel(g); setF({ description: g.description || "", phone: g.phone || "", openingTime: g.openingTime || "", closingTime: g.closingTime || "", hoursNote: g.hoursNote || "", mapsUrl: g.mapsUrl || "", facilities: g.facilities || [], equipment: g.equipment || [], sports: g.sports || [], plans: { ...g.plans } }); };
  const toggle = (k, v) => setF(x => ({ ...x, [k]: x[k].includes(v) ? x[k].filter(i => i !== v) : [...x[k], v] }));
  const save = async e => { e.preventDefault(); try { const d = await api(`/me/gyms/${sel._id}`, { method: "PATCH", body: JSON.stringify(f) }); say(d.message); await load(); } catch (x) { say(x.message); } };
  const up = (kind) => async e => { const file = e.target.files[0]; e.target.value = ""; if (!file) return; try { const d = await uploadImage(sel._id, file, kind); say(d.message); const l = await api("/me/gyms"); setGyms(l); setSel(l.find(x => x._id === sel._id)); } catch (x) { say(x.message); } };
  const rm = async url => { if (!confirm("Remove this photo?")) return; try { await api(`/gyms/${sel._id}/photos`, { method: "DELETE", body: JSON.stringify({ url }) }); const l = await api("/me/gyms"); setGyms(l); setSel(l.find(x => x._id === sel._id)); say("Photo removed."); } catch (x) { say(x.message); } };
  const labels = { pending: "Pending review", approved: "Approved", rejected: "Rejected", hidden: "Hidden" };
  const checks = (k, list) => <div className="gb-chips">{list.map(x => <label key={x.slug} className="gb-check"><input type="checkbox" checked={f[k].includes(x.slug)} onChange={() => toggle(k, x.slug)} />{x.name || x.label}</label>)}</div>;
  if (gyms === null) return <section className="gb-wrap"><Skeleton /></section>;
  return <section className="gb-wrap"><div className="gb-head"><div><h1>My gyms</h1><p className="gb-muted">Track approval status and keep your information up to date. Changes may need administrator review.</p></div><a className="gb-btn" href="#/submit">Add a new gym</a></div>
    {!gyms.length ? <Empty text="You have not submitted any gyms yet." /> : <div className="gb-two"><div>{gyms.map(g => <button key={g._id} className={`gb-panel gb-pick ${sel?._id === g._id ? "on" : ""}`} onClick={() => pick(g)}><b>{g.name}</b><p className="gb-muted">{g.city?.name} · {labels[g.status]}{g.verified ? " · Verified" : ""}</p></button>)}</div>
      {sel && f ? <form className="gb-form" onSubmit={save}><h2>{sel.name}</h2>
        <label>Description<input value={f.description} onChange={e => setF({ ...f, description: e.target.value })} maxLength={2000} /></label>
        <label>Phone<input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} inputMode="tel" /></label>
        <div className="gb-pair"><label>Opens<input type="time" value={f.openingTime} onChange={e => setF({ ...f, openingTime: e.target.value })} /></label><label>Closes<input type="time" value={f.closingTime} onChange={e => setF({ ...f, closingTime: e.target.value })} /></label></div>
        <label>Google Maps link (optional)<input value={f.mapsUrl} onChange={e => setF({ ...f, mapsUrl: e.target.value })} placeholder="https://…" /></label>
        <h3>Membership prices (Rs)</h3><div className="gb-pair">{Object.entries(planNames).map(([k, n]) => <label key={k}>{n}<input type="number" min="0" value={f.plans[k] ?? ""} onChange={e => setF({ ...f, plans: { ...f.plans, [k]: e.target.value } })} /></label>)}</div>
        <p className="gb-muted">Prices are shown publicly only after an administrator verifies them.</p>
        <h3>Facilities</h3>{checks("facilities", meta.facilities)}<h3>Equipment</h3>{checks("equipment", meta.equipment)}<h3>Sports</h3>{checks("sports", meta.sports)}
        <button className="gb-btn">Save changes</button>
        <h3>Photos</h3><p className="gb-muted">JPG, PNG or WebP, up to 5 MB. Photos are resized and re-encoded for safety.</p>
        <div className="gb-thumbs">{[sel.logoUrl, ...(sel.photos || [])].filter(Boolean).map(u => <div key={u}><img src={u} alt="" loading="lazy" /><button type="button" className="gb-link" onClick={() => rm(u)}>Remove</button></div>)}</div>
        <div className="gb-actions"><label className="gb-btn ghost">Upload photo<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={up("photo")} /></label><label className="gb-btn ghost">Upload logo<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={up("logo")} /></label></div></form> : <Empty text="Select a gym to edit it." />}</div>}</section>;
}

function Profile({ user, say }) {
  const [pw, setPw] = useState({ current: "", next: "" }), [reps, setReps] = useState([]);
  useEffect(() => { api("/me/gym-reports").then(setReps).catch(() => {}); }, []);
  const change = async e => { e.preventDefault(); try { const d = await api("/auth/password", { method: "PATCH", body: JSON.stringify(pw) }); say(d.message); setPw({ current: "", next: "" }); } catch (x) { say(x.message); } };
  return <section className="gb-wrap narrow"><h1>Profile</h1><div className="gb-panel"><b>{user.name}</b><p className="gb-muted">{user.email} · {user.role === "admin" ? "Administrator" : "Member"}</p></div>
    <h2>Change password</h2><form className="gb-form" onSubmit={change}><label>Current password<input type="password" value={pw.current} onChange={e => setPw({ ...pw, current: e.target.value })} required /></label><label>New password (min 6)<input type="password" value={pw.next} onChange={e => setPw({ ...pw, next: e.target.value })} minLength={6} required /></label><button className="gb-btn">Update password</button></form>
    <h2>My reports</h2>{reps.length ? reps.map(r => <div key={r._id} className="gb-panel gb-row"><span><b>{r.gym?.name || "Removed gym"}</b> · {r.reason}</span><span className="gb-muted">{r.status}</span></div>) : <Empty text="You have not reported anything." />}</section>;
}

function AdminTools({ say, reload }) {
  const [text, setText] = useState(""), [res, setRes] = useState(null), [all, setAll] = useState([]), [sel, setSel] = useState(""), [e, setE] = useState(null);
  const loadAll = useCallback(() => api("/admin/gyms").then(setAll).catch(() => {}), []);
  useEffect(() => { loadAll(); }, [loadAll]);
  const parse = t => { t = t.trim(); if (t.startsWith("[")) return JSON.parse(t); const [h, ...ls] = t.split(/\r?\n/).filter(Boolean); const keys = h.split(",").map(k => k.trim()); return ls.map(l => Object.fromEntries(l.split(",").map((v, i) => [keys[i], v.trim()]))); };
  const doImport = async () => { try { const rows = parse(text); const d = await api("/admin/import", { method: "POST", body: JSON.stringify({ rows }) }); setRes(d); say(d.message); reload(); loadAll(); } catch (x) { say(x.message.includes("JSON") ? "Could not read the data. Check the format." : x.message); } };
  const pick = id => { setSel(id); const g = all.find(x => x._id === id); setE(g ? { latitude: g.latitude ?? "", longitude: g.longitude ?? "", coordsVerified: !!g.coordsVerified, verified: !!g.verified, priceVerified: !!g.priceVerified, status: g.status, phone: g.phone || "", address: g.address } : null); };
  const save = async ev => { ev.preventDefault(); try { await api(`/admin/gyms/${sel}`, { method: "PATCH", body: JSON.stringify(e) }); say("Gym updated."); loadAll(); reload(); } catch (x) { say(x.message); } };
  return <><h2>Import gyms in bulk</h2><p className="gb-muted">Paste CSV (first line: name,city,address,area,phone,latitude,longitude) or a JSON array. City must be a city slug such as kotli or mirpur. Everything imports as <b>pending and unverified</b>. Only add information you have checked.</p>
    <textarea className="gb-text" rows={6} value={text} onChange={ev => setText(ev.target.value)} placeholder={"name,city,address,area,phone\nExample Gym,kotli,Main Road,Center,03xx..."} />
    <p><button className="gb-btn" onClick={doImport} disabled={!text.trim()}>Import as pending</button></p>
    {res?.skipped?.length > 0 && <div className="gb-note">{res.skipped.map((x, i) => <div key={i}>{x}</div>)}</div>}
    <h2>Edit gym: location and verification</h2>
    <select className="gb-sel" value={sel} onChange={ev => pick(ev.target.value)} aria-label="Gym"><option value="">Choose a gym…</option>{all.map(g => <option key={g._id} value={g._id}>{g.name} ({g.city?.name}) – {g.status}</option>)}</select>
    {e && <form className="gb-form" onSubmit={save}><div className="gb-pair"><label>Latitude<input value={e.latitude} onChange={ev => setE({ ...e, latitude: ev.target.value })} /></label><label>Longitude<input value={e.longitude} onChange={ev => setE({ ...e, longitude: ev.target.value })} /></label></div>
      <label>Address<input value={e.address} onChange={ev => setE({ ...e, address: ev.target.value })} /></label><label>Phone<input value={e.phone} onChange={ev => setE({ ...e, phone: ev.target.value })} /></label>
      <label>Status<select value={e.status} onChange={ev => setE({ ...e, status: ev.target.value })}>{["pending", "approved", "rejected", "hidden"].map(x => <option key={x}>{x}</option>)}</select></label>
      {[["coordsVerified", "Coordinates verified (shows on map)"], ["verified", "Gym verified"], ["priceVerified", "Prices verified (shows publicly)"]].map(([k, l]) => <label key={k} className="gb-check"><input type="checkbox" checked={e[k]} onChange={ev => setE({ ...e, [k]: ev.target.checked })} />{l}</label>)}
      <button className="gb-btn">Save</button></form>}</>;
}

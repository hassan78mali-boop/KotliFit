// GymBuddy Azad Kashmir – gym directory models and API (Stage 1).
// Mounted from server.js: require("./gymRoutes")(app, { auth, adminOnly, asyncRoute, User })
const mongoose = require("mongoose");
const crypto = require("crypto");
const { upload, saveImage, removeImage, isLocal } = require("./uploads");
const { Schema, model } = mongoose;

/* ---------- constants ---------- */
const FACILITIES = [
  ["parking", "Parking"], ["showers", "Showers"], ["lockers", "Lockers"], ["air-conditioning", "Air conditioning"],
  ["personal-training", "Personal training"], ["ladies-section", "Ladies section"], ["supplements", "Supplements counter"],
  ["drinking-water", "Drinking water"], ["prayer-area", "Prayer area"], ["wifi", "Wi-Fi"]
].map(([slug, label]) => ({ slug, label }));
const PLAN_KEYS = ["monthly", "quarterly", "halfYearly", "yearly"];
const REPORT_REASONS = ["Wrong phone number", "Wrong address or location", "Wrong prices", "Wrong equipment or facilities", "Gym closed or moved", "Other incorrect information"];
const SEED_CITIES = ["Kotli"];
const KOTLI_AREAS = ["Main Bazaar", "Thorar", "Sehnsa Road", "Fatehpur Thakyala", "Naar", "Gulpur Road"];
const SEED_SPORTS = ["Bodybuilding", "Strength training", "Cardio", "Weight training", "Badminton", "Table tennis", "Basketball", "Squash", "Football", "Cricket", "Yoga", "Swimming"];
const SEED_EQUIPMENT = ["Treadmills", "Dumbbells", "Barbells", "Bench press", "Exercise bikes", "Cable machines", "Weight machines", "Squat racks", "Cardio equipment", "Strength training equipment"];

/* ---------- helpers ---------- */
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const str = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const httpUrl = v => /^https?:\/\/[^\s<>"']+$/i.test(v) || /^\/uploads\/[\w-]+\.webp$/.test(v);
const isId = v => typeof v === "string" && mongoose.isValidObjectId(v);
const strList = (v, maxItems = 30, max = 60) => Array.isArray(v) ? [...new Set(v.map(x => str(x, max)).filter(Boolean))].slice(0, maxItems) : [];
const bad = message => { throw Object.assign(new Error(message), { status: 400 }); };
// returns null (empty), a number, or undefined (invalid)
const price = v => { if (v === "" || v == null) return null; const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 10000000 ? n : undefined; };
const timeOk = v => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/* ---------- models ---------- */
const City = model("City", new Schema({
  name: { type: String, required: true, trim: true, unique: true },
  slug: { type: String, required: true, unique: true },
  active: { type: Boolean, default: true }
}, { timestamps: true }));
const catalog = () => new Schema({ name: { type: String, required: true, trim: true, unique: true }, slug: { type: String, required: true, unique: true } }, { timestamps: true });
const Sport = model("Sport", catalog());
const Equipment = model("Equipment", catalog());

const planField = { type: Number, default: null, min: 0 };
const Gym = model("Gym", new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  slug: { type: String, required: true, unique: true },
  city: { type: Schema.Types.ObjectId, ref: "City", required: true },
  area: { type: String, default: "" },
  address: { type: String, required: true, trim: true },
  phone: { type: String, default: "" },
  mapsUrl: { type: String, default: "" },
  logoUrl: { type: String, default: "" },
  photos: [String],
  latitude: { type: Number, default: null, min: -90, max: 90 },
  longitude: { type: Number, default: null, min: -180, max: 180 },
  coordsVerified: { type: Boolean, default: false },   // map markers are shown only when true
  openingTime: { type: String, default: "" },           // "HH:MM" 24h, empty = not provided
  closingTime: { type: String, default: "" },
  hoursNote: { type: String, default: "" },
  plans: { monthly: planField, quarterly: planField, halfYearly: planField, yearly: planField },
  priceVerified: { type: Boolean, default: false },     // prices are hidden publicly unless true
  facilities: [String],
  equipment: [String],                                   // Equipment slugs
  sports: [String],                                      // Sport slugs
  trainers: [{ name: String, speciality: String, _id: false }],
  description: { type: String, default: "" },
  status: { type: String, enum: ["pending", "approved", "rejected", "hidden"], default: "pending" },
  verified: { type: Boolean, default: false },          // only an admin can set this
  isDemo: { type: Boolean, default: false },
  ownerClaim: { type: Boolean, default: false },
  submittedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  moderatedAt: { type: Date, default: null },
  ratingAvg: { type: Number, default: 0 },
  ratingCount: { type: Number, default: 0 }
}, { timestamps: true }));

const reviewSchema = new Schema({
  gym: { type: Schema.Types.ObjectId, ref: "Gym", required: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  text: { type: String, required: true, trim: true, minlength: 5, maxlength: 1000 },
  status: { type: String, enum: ["visible", "hidden"], default: "visible" },
  reportedBy: [{ type: Schema.Types.ObjectId, ref: "User" }]
}, { timestamps: true });
reviewSchema.index({ gym: 1, user: 1 }, { unique: true });   // one review per user per gym
const Review = model("Review", reviewSchema);

const favSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: "User", required: true }, gym: { type: Schema.Types.ObjectId, ref: "Gym", required: true } }, { timestamps: true });
favSchema.index({ user: 1, gym: 1 }, { unique: true });
const Favorite = model("Favorite", favSchema);

const GymReport = model("GymReport", new Schema({
  gym: { type: Schema.Types.ObjectId, ref: "Gym", required: true },
  reporter: { type: Schema.Types.ObjectId, ref: "User", required: true },
  reason: { type: String, enum: REPORT_REASONS, required: true },
  details: { type: String, default: "", maxlength: 1000 },
  status: { type: String, enum: ["pending", "resolved", "dismissed"], default: "pending" }
}, { timestamps: true }));

/* ---------- gym input validation ---------- */
async function knownSlugs(Model, list, label) {
  const wanted = strList(list, 40, 80);
  if (!wanted.length) return [];
  const found = new Set((await Model.find({ slug: { $in: wanted } }).select("slug")).map(x => x.slug));
  const missing = wanted.filter(x => !found.has(x));
  if (missing.length) bad(`Unknown ${label}: ${missing.join(", ")}`);
  return wanted;
}
const coord = (v, lo, hi, label) => { if (v === "" || v == null) return null; const n = Number(v); if (!Number.isFinite(n) || n < lo || n > hi) bad(`${label} is not valid.`); return n; };

// Returns a flat map of path -> value (dotted paths allowed) to apply with doc.set()
async function readGym(b, { admin = false, partial = false } = {}) {
  const d = {}, has = k => b[k] !== undefined;
  if (!partial || has("name")) { d.name = str(b.name, 120); if (d.name.length < 2) bad("Gym name is required."); }
  if (!partial || has("address")) { d.address = str(b.address, 250); if (!d.address) bad("Address is required."); }
  if (!partial || has("city")) {
    const key = str(String(b.city ?? ""), 60);
    const c = isId(key) ? await City.findOne({ _id: key, active: true }) : await City.findOne({ slug: key, active: true });
    if (!c) bad("Please choose a valid city."); d.city = c._id;
  }
  for (const [k, max] of [["area", 80], ["description", 2000], ["hoursNote", 200]]) if (has(k)) d[k] = str(b[k], max);
  for (const k of ["openingTime", "closingTime"]) if (has(k)) { d[k] = str(b[k], 5); if (!timeOk(d[k])) bad("Times must look like 09:30 (24-hour)."); }
  if (has("phone")) { d.phone = str(b.phone, 30); if (d.phone && !/^[0-9+\-\s()]{6,30}$/.test(d.phone)) bad("Phone number format is not valid."); }
  for (const k of ["mapsUrl", "logoUrl"]) if (has(k)) { d[k] = str(b[k], 500); if (d[k] && !httpUrl(d[k])) bad(`${k} must be a valid http(s) link.`); }
  if (has("photos")) { d.photos = strList(b.photos, 8, 500); if (d.photos.some(u => !httpUrl(u))) bad("Photo links must be valid http(s) URLs."); }
  if (has("facilities")) { d.facilities = strList(b.facilities); const ok = new Set(FACILITIES.map(f => f.slug)); if (d.facilities.some(x => !ok.has(x))) bad("Unknown facility selected."); }
  if (has("equipment")) d.equipment = await knownSlugs(Equipment, b.equipment, "equipment");
  if (has("sports")) d.sports = await knownSlugs(Sport, b.sports, "sports");
  if (has("trainers")) d.trainers = (Array.isArray(b.trainers) ? b.trainers : []).slice(0, 10).map(t => ({ name: str(t?.name, 80), speciality: str(t?.speciality, 80) })).filter(t => t.name);
  if (has("plans") && b.plans && typeof b.plans === "object") for (const k of PLAN_KEYS) if (b.plans[k] !== undefined) {
    const v = price(b.plans[k]); if (v === undefined) bad(`The ${k} price is not valid.`); d[`plans.${k}`] = v;
  }
  if (has("latitude") || has("longitude")) {
    const lat = coord(b.latitude, -90, 90, "Latitude"), lng = coord(b.longitude, -180, 180, "Longitude");
    if ((lat === null) !== (lng === null)) bad("Provide both latitude and longitude, or neither.");
    d.latitude = lat; d.longitude = lng; if (lat === null) d.coordsVerified = false;
  }
  if (admin) {
    for (const k of ["verified", "priceVerified", "coordsVerified", "isDemo"]) if (has(k)) d[k] = b[k] === true;
    if (has("status")) { if (!["pending", "approved", "rejected", "hidden"].includes(b.status)) bad("Invalid status."); d.status = b.status; }
  }
  return d;
}
const applyTo = (doc, d) => { Object.entries(d).forEach(([k, v]) => doc.set(k, v)); return doc; };

function publicGym(g, full = false) {
  const o = g.toObject ? g.toObject() : { ...g };
  o.pricesShown = !!o.priceVerified;
  if (!o.priceVerified && !full) o.plans = { monthly: null, quarterly: null, halfYearly: null, yearly: null };
  if (!full) { delete o.moderatedAt; delete o.submittedBy; delete o.ownerClaim; }
  return o;
}
const findGym = key => isId(key) ? Gym.findById(key) : Gym.findOne({ slug: str(String(key), 160) });
async function recalc(gymId) {
  const [r] = await Review.aggregate([{ $match: { gym: new mongoose.Types.ObjectId(String(gymId)), status: "visible" } }, { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } }]);
  await Gym.findByIdAndUpdate(gymId, { ratingAvg: r ? Math.round(r.avg * 10) / 10 : 0, ratingCount: r ? r.n : 0 });
}

/* ---------- routes ---------- */
module.exports = function mount(app, { auth, adminOnly, asyncRoute: A, User }) {
  app.get("/api/meta", (req, res) => res.json({ areas: KOTLI_AREAS, facilities: FACILITIES, planKeys: PLAN_KEYS, reportReasons: REPORT_REASONS }));

  app.get("/api/cities", A(async (req, res) => {
    const counts = Object.fromEntries((await Gym.aggregate([{ $match: { status: "approved" } }, { $group: { _id: "$city", n: { $sum: 1 } } }])).map(x => [String(x._id), x.n]));
    const cities = await City.find({ active: true }).sort({ name: 1 });
    res.json(cities.map(c => ({ ...c.toObject(), gymCount: counts[String(c._id)] || 0 })));
  }));
  app.get("/api/sports", A(async (req, res) => res.json(await Sport.find().sort({ name: 1 }))));
  app.get("/api/equipment", A(async (req, res) => res.json(await Equipment.find().sort({ name: 1 }))));

  app.get("/api/gyms", A(async (req, res) => {
    const q = req.query, f = { status: "approved" };
    if (q.city) { const c = await City.findOne({ slug: str(q.city, 60) }); if (!c) return res.json([]); f.city = c._id; }
    const list = v => strList(typeof v === "string" ? v.split(",") : v);
    for (const [param, field] of [["sport", "sports"], ["equipment", "equipment"], ["facility", "facilities"]]) { const l = list(q[param]); if (l.length) f[field] = { $all: l }; }
    if (q.verified === "true") f.verified = true;
    const range = {}, min = price(q.minPrice), max = price(q.maxPrice);
    if (typeof min === "number") range.$gte = min; if (typeof max === "number") range.$lte = max;
    if (Object.keys(range).length) { f.priceVerified = true; f["plans.monthly"] = range; }
    if (q.q) {
      const r = new RegExp(esc(str(q.q, 80)), "i");
      const cityIds = (await City.find({ name: r }).select("_id")).map(c => c._id);
      f.$or = [...["name", "area", "address", "description", "trainers.name", "sports", "equipment", "facilities"].map(k => ({ [k]: r })), { city: { $in: cityIds } }];
    }
    const sorters = { name: { name: 1 }, newest: { createdAt: -1 }, rating: { ratingAvg: -1, ratingCount: -1 } };
    const page = Math.max(1, parseInt(q.page) || 1), per = Math.min(48, Math.max(1, parseInt(q.limit) || 200));
    const total = await Gym.countDocuments(f);
    res.set("X-Total-Count", String(total)).set("Access-Control-Expose-Headers", "X-Total-Count");
    let gyms = await Gym.find(f).populate("city", "name slug").sort(sorters[q.sort] || sorters.name).skip((page - 1) * per).limit(per);
    if (q.sort === "price" || q.sort === "-price") {
      const p = g => (g.priceVerified && g.plans?.monthly != null ? g.plans.monthly : null), dir = q.sort === "price" ? 1 : -1;
      gyms.sort((a, b) => (p(a) === null) - (p(b) === null) || (p(a) !== null && dir * (p(a) - p(b))) || 0);   // gyms without a verified price go last
    }
    res.json(gyms.map(g => publicGym(g)));
  }));
  app.get("/api/gyms/:key", A(async (req, res) => {
    const g = await findGym(req.params.key);
    if (!g || g.status !== "approved") return res.status(404).json({ message: "Gym not found." });
    res.json(publicGym(await g.populate("city", "name slug")));
  }));
  app.get("/api/gyms/:key/reviews", A(async (req, res) => {
    const g = await findGym(req.params.key); if (!g || g.status !== "approved") return res.status(404).json({ message: "Gym not found." });
    res.json(await Review.find({ gym: g._id, status: "visible" }).select("-reportedBy").populate("user", "name").sort({ createdAt: -1 }).limit(100));
  }));

  // --- signed-in users
  app.post("/api/gyms", auth, A(async (req, res) => {   // owner / community submission: always pending, never verified
    const d = await readGym(req.body, { admin: false });
    const gym = applyTo(new Gym({ slug: `${slugify(d.name) || "gym"}-${crypto.randomBytes(3).toString("hex")}` }), d);
    gym.status = "pending"; gym.verified = false; gym.priceVerified = false; gym.coordsVerified = false; gym.isDemo = false;
    gym.ownerClaim = req.body.ownerClaim === true; gym.submittedBy = req.user._id;
    await gym.save();
    res.status(201).json({ message: "Thanks! Your gym is pending review by an administrator.", id: gym._id });
  }));
  app.get("/api/me/gyms", auth, A(async (req, res) => {
    res.json((await Gym.find({ submittedBy: req.user._id }).populate("city", "name slug").sort({ createdAt: -1 })).map(g => publicGym(g, true)));
  }));
  app.patch("/api/me/gyms/:id", auth, A(async (req, res) => {
    const g = isId(req.params.id) ? await Gym.findOne({ _id: req.params.id, submittedBy: req.user._id }) : null;
    if (!g) return res.status(404).json({ message: "Gym not found." });
    const allowed = ["description", "phone", "openingTime", "closingTime", "hoursNote", "mapsUrl", "logoUrl", "photos", "facilities", "equipment", "sports", "trainers", "plans"];
    const body = Object.fromEntries(allowed.filter(k => req.body[k] !== undefined).map(k => [k, req.body[k]]));
    applyTo(g, await readGym(body, { partial: true }));
    if (!req.user.ownerVerified) { g.status = g.status === "approved" ? "pending" : g.status; if (body.plans) g.priceVerified = false; }   // unverified owners' edits need re-approval
    await g.save();
    res.json({ message: g.status === "pending" ? "Saved. Changes are pending administrator review." : "Gym updated." });
  }));
  app.post("/api/gyms/:id/reviews", auth, A(async (req, res) => {
    const g = await findGym(req.params.id); if (!g || g.status !== "approved") return res.status(404).json({ message: "Gym not found." });
    const rating = Number(req.body.rating), text = str(req.body.text, 1000);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ message: "Rating must be 1 to 5 stars." });
    if (text.length < 5) return res.status(400).json({ message: "Please write at least 5 characters." });
    if (await Review.exists({ gym: g._id, user: req.user._id })) return res.status(409).json({ message: "You have already reviewed this gym." });
    const r = await Review.create({ gym: g._id, user: req.user._id, rating, text });
    await recalc(g._id);
    res.status(201).json({ message: "Thanks for your review.", id: r._id });
  }));
  app.delete("/api/reviews/:id", auth, A(async (req, res) => {
    const r = isId(req.params.id) ? await Review.findById(req.params.id) : null;
    if (!r) return res.status(404).json({ message: "Review not found." });
    if (String(r.user) !== String(req.user._id) && req.user.role !== "admin") return res.status(403).json({ message: "You can only delete your own review." });
    await r.deleteOne(); await recalc(r.gym); res.json({ message: "Review deleted." });
  }));
  app.post("/api/reviews/:id/report", auth, A(async (req, res) => {
    const r = isId(req.params.id) ? await Review.findById(req.params.id) : null;
    if (!r || r.status !== "visible") return res.status(404).json({ message: "Review not found." });
    if (!r.reportedBy.some(u => String(u) === String(req.user._id))) { r.reportedBy.push(req.user._id); await r.save(); }
    res.json({ message: "Thanks. Moderators will take a look." });
  }));
  app.post("/api/gyms/:id/favorite", auth, A(async (req, res) => {
    const g = await findGym(req.params.id); if (!g || g.status !== "approved") return res.status(404).json({ message: "Gym not found." });
    await Favorite.updateOne({ user: req.user._id, gym: g._id }, { $setOnInsert: { user: req.user._id, gym: g._id } }, { upsert: true });
    res.status(201).json({ message: "Saved to favorites." });
  }));
  app.delete("/api/gyms/:id/favorite", auth, A(async (req, res) => {
    const g = await findGym(req.params.id); if (g) await Favorite.deleteOne({ user: req.user._id, gym: g._id });
    res.json({ message: "Removed from favorites." });
  }));
  app.get("/api/me/favorites", auth, A(async (req, res) => {
    const favs = await Favorite.find({ user: req.user._id }).populate({ path: "gym", populate: { path: "city", select: "name slug" } }).sort({ createdAt: -1 });
    res.json(favs.map(f => f.gym).filter(g => g && g.status === "approved").map(g => publicGym(g)));
  }));
  app.post("/api/gyms/:id/reports", auth, A(async (req, res) => {
    const g = await findGym(req.params.id); if (!g || g.status !== "approved") return res.status(404).json({ message: "Gym not found." });
    if (!REPORT_REASONS.includes(req.body.reason)) return res.status(400).json({ message: "Please choose a reason." });
    if (await GymReport.exists({ gym: g._id, reporter: req.user._id, status: "pending" })) return res.status(409).json({ message: "You already have a pending report for this gym." });
    await GymReport.create({ gym: g._id, reporter: req.user._id, reason: req.body.reason, details: str(req.body.details, 1000) });
    res.status(201).json({ message: "Thanks. Your report was sent to the moderators." });
  }));
  app.get("/api/me/gym-reports", auth, A(async (req, res) => {
    res.json(await GymReport.find({ reporter: req.user._id }).populate("gym", "name slug").sort({ createdAt: -1 }));
  }));

  // --- photos (owner of the gym, or admin)
  const ownGym = async (req, id) => {
    const g = isId(id) ? await Gym.findById(id) : null;
    if (!g) return null;
    return (req.user.role === "admin" || String(g.submittedBy) === String(req.user._id)) ? g : false;
  };
  app.post("/api/gyms/:id/photos", auth, upload.single("image"), A(async (req, res) => {
    const g = await ownGym(req, req.params.id);
    if (g === null) return res.status(404).json({ message: "Gym not found." });
    if (g === false) return res.status(403).json({ message: "You can only manage photos of your own gym." });
    if (!req.file) return res.status(400).json({ message: "Please choose an image file." });
    const kind = req.body.kind === "logo" ? "logo" : "photo";
    if (kind === "photo" && g.photos.length >= 8) return res.status(400).json({ message: "A gym can have up to 8 photos." });
    const url = await saveImage(req.file.buffer, { width: kind === "logo" ? 400 : 1600 });
    if (kind === "logo") { removeImage(g.logoUrl); g.logoUrl = url; } else g.photos.push(url);
    if (req.user.role !== "admin" && g.status === "approved") g.status = "pending";   // new media from non-admins is re-reviewed
    await g.save();
    res.status(201).json({ url, message: g.status === "pending" ? "Photo saved. It will show after an administrator reviews it." : "Photo saved." });
  }));
  app.delete("/api/gyms/:id/photos", auth, A(async (req, res) => {
    const g = await ownGym(req, req.params.id);
    if (g === null) return res.status(404).json({ message: "Gym not found." });
    if (g === false) return res.status(403).json({ message: "You can only manage photos of your own gym." });
    const url = str(req.body.url, 300);
    if (g.logoUrl === url) g.logoUrl = ""; else g.photos = g.photos.filter(p => p !== url);
    await g.save(); removeImage(url);
    res.json({ message: "Photo removed." });
  }));

  // --- map: only approved gyms with admin-verified coordinates
  app.get("/api/map/gyms", A(async (req, res) => {
    const f = { status: "approved", coordsVerified: true, latitude: { $ne: null }, longitude: { $ne: null } };
    if (req.query.city) { const c = await City.findOne({ slug: str(req.query.city, 60) }); if (!c) return res.json([]); f.city = c._id; }
    res.json(await Gym.find(f).select("name slug latitude longitude address phone verified isDemo city").populate("city", "name slug").limit(500));
  }));

  // --- bulk import: admin pastes rows (JSON array); every gym is created PENDING, unverified, coordinates unverified
  app.post("/api/admin/import", auth, adminOnly, A(async (req, res) => {
    const rows = Array.isArray(req.body.rows) ? req.body.rows.slice(0, 500) : null;
    if (!rows) return res.status(400).json({ message: "Send rows as a JSON array." });
    const out = { created: 0, skipped: [] };
    for (const [i, r] of rows.entries()) {
      try {
        const b = { name: r.name, address: r.address, city: r.city, area: r.area, phone: r.phone, mapsUrl: r.mapsUrl, description: r.description, latitude: r.latitude, longitude: r.longitude };
        for (const k of Object.keys(b)) if (b[k] === undefined || b[k] === "") delete b[k];
        const d = await readGym(b, { admin: false });
        if (await Gym.exists({ name: new RegExp(`^${esc(d.name)}$`, "i"), city: d.city })) { out.skipped.push(`Row ${i + 1}: "${d.name}" already exists in that city`); continue; }
        const gym = applyTo(new Gym({ slug: `${slugify(d.name) || "gym"}-${crypto.randomBytes(3).toString("hex")}` }), d);
        gym.status = "pending"; gym.verified = false; gym.priceVerified = false; gym.coordsVerified = false; gym.isDemo = false; gym.submittedBy = req.user._id;
        await gym.save(); out.created++;
      } catch (e) { out.skipped.push(`Row ${i + 1}: ${e.message}`); }
    }
    res.json({ message: `${out.created} gyms imported as pending. Review and approve them in the admin dashboard.`, ...out });
  }));

  // --- admin
  const adm = [auth, adminOnly];
  app.get("/api/admin/stats", ...adm, A(async (req, res) => {
    const [gyms, pending, users, reviews, reportedReviews, gymReports] = await Promise.all([
      Gym.countDocuments({ status: "approved" }), Gym.countDocuments({ status: "pending" }), User.countDocuments(), Review.countDocuments(),
      Review.countDocuments({ "reportedBy.0": { $exists: true } }), GymReport.countDocuments({ status: "pending" })]);
    res.json({ gyms, pendingGyms: pending, users, reviews, reportedReviews, pendingGymReports: gymReports });
  }));
  app.get("/api/admin/gyms", ...adm, A(async (req, res) => {
    const f = ["pending", "approved", "rejected", "hidden"].includes(req.query.status) ? { status: req.query.status } : {};
    res.json((await Gym.find(f).populate("city", "name slug").populate("submittedBy", "name email ownerVerified").sort({ createdAt: -1 }).limit(300)).map(g => publicGym(g, true)));
  }));
  app.post("/api/admin/gyms", ...adm, A(async (req, res) => {
    const d = await readGym(req.body, { admin: true });
    const gym = applyTo(new Gym({ slug: `${slugify(d.name) || "gym"}-${crypto.randomBytes(3).toString("hex")}`, status: "approved", submittedBy: req.user._id }), d);
    await gym.save(); res.status(201).json(publicGym(gym, true));
  }));
  app.patch("/api/admin/gyms/:id", ...adm, A(async (req, res) => {
    const g = isId(req.params.id) ? await Gym.findById(req.params.id) : null; if (!g) return res.status(404).json({ message: "Gym not found." });
    applyTo(g, await readGym(req.body, { admin: true, partial: true }));
    if (req.body.status) g.moderatedAt = new Date();
    await g.save(); res.json(publicGym(g, true));
  }));
  app.delete("/api/admin/gyms/:id", ...adm, A(async (req, res) => {
    const g = isId(req.params.id) ? await Gym.findById(req.params.id) : null; if (!g) return res.status(404).json({ message: "Gym not found." });
    await Promise.all([Review.deleteMany({ gym: g._id }), Favorite.deleteMany({ gym: g._id }), GymReport.deleteMany({ gym: g._id })]);
    await g.deleteOne(); res.json({ message: "Gym deleted." });
  }));
  app.get("/api/admin/reviews", ...adm, A(async (req, res) => {
    const f = req.query.reported === "true" ? { "reportedBy.0": { $exists: true } } : {};
    res.json(await Review.find(f).populate("user", "name email").populate("gym", "name slug").sort({ createdAt: -1 }).limit(200));
  }));
  app.patch("/api/admin/reviews/:id", ...adm, A(async (req, res) => {
    const r = isId(req.params.id) ? await Review.findById(req.params.id) : null; if (!r) return res.status(404).json({ message: "Review not found." });
    const a = req.body.action;
    if (a === "delete") await r.deleteOne();
    else if (a === "hide" || a === "show") { r.status = a === "hide" ? "hidden" : "visible"; await r.save(); }
    else if (a === "dismiss") { r.reportedBy = []; await r.save(); }
    else return res.status(400).json({ message: "Unknown action." });
    await recalc(r.gym); res.json({ message: "Review updated." });
  }));
  app.get("/api/admin/gym-reports", ...adm, A(async (req, res) => {
    res.json(await GymReport.find({ status: "pending" }).populate("gym", "name slug").populate("reporter", "name email").sort({ createdAt: -1 }));
  }));
  app.patch("/api/admin/gym-reports/:id", ...adm, A(async (req, res) => {
    if (!["resolved", "dismissed"].includes(req.body.status)) return res.status(400).json({ message: "Status must be resolved or dismissed." });
    const r = isId(req.params.id) ? await GymReport.findByIdAndUpdate(req.params.id, { status: req.body.status }) : null;
    if (!r) return res.status(404).json({ message: "Report not found." }); res.json({ message: "Report updated." });
  }));
  app.get("/api/admin/users", ...adm, A(async (req, res) => res.json(await User.find().select("name email role ownerVerified createdAt").sort({ createdAt: -1 }).limit(300))));
  app.patch("/api/admin/users/:id/verify-owner", ...adm, A(async (req, res) => {
    const u = isId(req.params.id) ? await User.findByIdAndUpdate(req.params.id, { ownerVerified: req.body.verified === true }, { new: true }).select("name email role ownerVerified") : null;
    if (!u) return res.status(404).json({ message: "User not found." }); res.json(u);
  }));
  // cities, sports, equipment: admin can add / remove
  const catalogAdmin = (path, Model, label, inUse) => {
    app.post(`/api/admin/${path}`, ...adm, A(async (req, res) => {
      const name = str(req.body.name, 60); if (name.length < 2) return res.status(400).json({ message: `${label} name is required.` });
      const slug = slugify(name); if (!slug || await Model.exists({ $or: [{ slug }, { name: new RegExp(`^${esc(name)}$`, "i") }] })) return res.status(409).json({ message: `${label} already exists.` });
      res.status(201).json(await Model.create({ name, slug }));
    }));
    app.delete(`/api/admin/${path}/:id`, ...adm, A(async (req, res) => {
      const x = isId(req.params.id) ? await Model.findById(req.params.id) : null; if (!x) return res.status(404).json({ message: `${label} not found.` });
      if (await inUse(x)) return res.status(409).json({ message: `${label} is in use by existing gyms. Remove it from those gyms first.` });
      await x.deleteOne(); res.json({ message: `${label} removed.` });
    }));
  };
  catalogAdmin("cities", City, "City", x => Gym.exists({ city: x._id }));
  catalogAdmin("sports", Sport, "Sport", x => Gym.exists({ sports: x.slug }));
  catalogAdmin("equipment", Equipment, "Equipment", x => Gym.exists({ equipment: x.slug }));
};

/* ---------- seed (idempotent; demo gyms only when explicitly allowed) ---------- */
module.exports.seedDirectory = async function seedDirectory() {
  const fill = async (Model, names) => { if (await Model.countDocuments() === 0) await Model.insertMany(names.map(name => ({ name, slug: slugify(name) }))); };
  await fill(City, SEED_CITIES); await fill(Sport, SEED_SPORTS); await fill(Equipment, SEED_EQUIPMENT);
  if (process.env.SEED_DEMO === "false" || await Gym.countDocuments() > 0) return;
  const cities = Object.fromEntries((await City.find()).map(c => [c.slug, c._id]));
  // DEMO DATA ONLY: invented placeholders, not real businesses. No phone, prices, hours or coordinates are claimed.
  const demo = [["kotli", "DEMO Gym A (sample record)"], ["kotli", "DEMO Gym B (sample record)"], ["kotli", "DEMO Gym C (sample record)"]];
  await Gym.insertMany(demo.map(([city, name], i) => ({
    name, slug: `demo-gym-${i + 1}`, city: cities[city], address: "Not provided", status: "approved", isDemo: true, verified: false,
    description: "DEMO DATA. This is a sample listing used to preview the layout. It is not a real gym."
  })));
  console.log("Directory seeded: cities, sports, equipment and 3 DEMO gyms.");
};

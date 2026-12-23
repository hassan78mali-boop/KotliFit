require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const morgan = require("morgan");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 5000;
if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) { console.error("JWT_SECRET must be set in production."); process.exit(1); }
const JWT_SECRET = process.env.JWT_SECRET || "gymbuddy_development_secret_change_me";
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
app.set("trust proxy", 1);
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: { useDefaults: true, directives: {
    "img-src": ["'self'", "data:", "blob:", "https://*.tile.openstreetmap.org", "https://unpkg.com", "https:"],
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://unpkg.com"],
    "font-src": ["'self'", "https://fonts.gstatic.com"],
    "script-src": ["'self'"], "connect-src": ["'self'"]
  } }
}));
// CORS: in production only the origins listed in CLIENT_ORIGIN (comma-separated). In development anything on localhost.
const allowed = (process.env.CLIENT_ORIGIN || "").split(",").map(x => x.trim()).filter(Bool => Bool);
app.use(cors({ origin: (origin, cb) => {
  if (!origin) return cb(null, true);
  if (allowed.includes(origin)) return cb(null, true);
  if (process.env.NODE_ENV !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return cb(null, true);
  cb(null, false);
} }));
app.use(express.json({ limit: "2mb" }));
app.use(morgan("dev"));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false, message: { message: "Too many attempts. Please try again later." } }));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["member", "admin"], default: "member" },
  ownerVerified: { type: Boolean, default: false }
}, { timestamps: true });

const workoutSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: "" },
  spotName: { type: String, required: true, trim: true },
  address: { type: String, required: true, trim: true },
  area: { type: String, required: true, trim: true },
  latitude: { type: Number, default: null },
  longitude: { type: Number, default: null },
  equipment: { type: String, default: "General" },
  status: { type: String, enum: ["available", "busy", "unavailable", "hidden"], default: "available" },
  photoUrl: { type: String, default: "" },
  reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  reportAge: { type: Date, default: Date.now },
  moderatedAt: { type: Date, default: null }
}, { timestamps: true });

const flagSchema = new mongoose.Schema({
  workout: { type: mongoose.Schema.Types.ObjectId, ref: "Workout", required: true },
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  reason: { type: String, required: true },
  details: { type: String, default: "" },
  status: { type: String, enum: ["pending", "resolved", "dismissed"], default: "pending" }
}, { timestamps: true });

const User = mongoose.model("User", userSchema);
const Workout = mongoose.model("Workout", workoutSchema);
const Flag = mongoose.model("Flag", flagSchema);

function tokenFor(user) {
  return jwt.sign({ id: user._id, name: user.name, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
}
async function auth(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return res.status(401).json({ message: "Please sign in to continue." });
  try {
    const data = jwt.verify(header.slice(7), JWT_SECRET);
    req.user = await User.findById(data.id).select("-password");
    if (!req.user) return res.status(401).json({ message: "Account not found." });
    next();
  } catch { return res.status(401).json({ message: "Your session has expired. Please sign in again." }); }
}
function adminOnly(req, res, next) {
  if (req.user?.role !== "admin") return res.status(403).json({ message: "Administrator access is required." });
  next();
}
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get("/api/health", (req, res) => res.json({ status: "ok", app: "GymBuddy API" }));

app.post("/api/auth/register", asyncRoute(async (req, res) => {
  const { name, email, password } = req.body;
  if (![name, email, password].every(v => typeof v === "string")) return res.status(400).json({ message: "Name, email and password are required." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || name.length > 80 || password.length > 128) return res.status(400).json({ message: "Please enter a valid name, email and password." });
  if (!name?.trim() || !email?.trim() || !password) return res.status(400).json({ message: "Name, email and password are required." });
  if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters." });
  if (await User.findOne({ email: email.trim().toLowerCase() })) return res.status(409).json({ message: "An account with this email already exists." });
  const user = await User.create({ name: name.trim(), email: email.trim(), password: await bcrypt.hash(password, 10) });
  res.status(201).json({ token: tokenFor(user), user: { id: user._id, name: user.name, email: user.email, role: user.role } });
}));
app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email || "").trim().toLowerCase() });
  if (!user || !(await bcrypt.compare(String(req.body.password || ""), user.password))) return res.status(401).json({ message: "Email or password is incorrect." });
  res.json({ token: tokenFor(user), user: { id: user._id, name: user.name, email: user.email, role: user.role } });
}));
app.get("/api/auth/me", auth, (req, res) => res.json({ user: req.user }));

app.patch("/api/auth/password", auth, asyncRoute(async (req, res) => {
  const { current, next } = req.body;
  if (typeof current !== "string" || typeof next !== "string" || next.length < 6 || next.length > 128) return res.status(400).json({ message: "New password must be 6 to 128 characters." });
  const u = await User.findById(req.user._id);
  if (!(await bcrypt.compare(current, u.password))) return res.status(401).json({ message: "Current password is incorrect." });
  u.password = await bcrypt.hash(next, 10); await u.save();
  res.json({ message: "Password updated." });
}));

app.get("/api/workouts", asyncRoute(async (req, res) => {
  const { area, status, search } = req.query;
  const filter = { status: { $ne: "hidden" } };
  if (area) filter.area = new RegExp(String(area).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (status && status !== "all") filter.status = status;
  if (search) filter.$or = ["title", "spotName", "address", "area", "equipment"].map(k => ({ [k]: new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") }));
  const workouts = await Workout.find(filter).populate("reportedBy", "name").sort({ createdAt: -1 }).limit(100);
  res.json(workouts);
}));
app.get("/api/workouts/mine", auth, asyncRoute(async (req, res) => {
  res.json(await Workout.find({ reportedBy: req.user._id }).sort({ createdAt: -1 }));
}));
app.post("/api/workouts", auth, asyncRoute(async (req, res) => {
  const { title, spotName, address, area } = req.body;
  if (![title, spotName, address, area].every(v => typeof v === "string" && v.trim())) return res.status(400).json({ message: "Please complete the title, spot name, address and area." });
  const workout = await Workout.create({
    title, spotName, address, area,
    description: req.body.description || "",
    equipment: req.body.equipment || "General",
    status: ["available", "busy", "unavailable"].includes(req.body.status) ? req.body.status : "available",
    photoUrl: req.body.photoUrl || "",
    latitude: req.body.latitude === "" ? null : req.body.latitude,
    longitude: req.body.longitude === "" ? null : req.body.longitude,
    reportedBy: req.user._id
  });
  res.status(201).json(await workout.populate("reportedBy", "name"));
}));
app.patch("/api/workouts/:id", auth, asyncRoute(async (req, res) => {
  const workout = await Workout.findById(req.params.id);
  if (!workout) return res.status(404).json({ message: "Spot report not found." });
  if (String(workout.reportedBy) !== String(req.user._id) && req.user.role !== "admin") return res.status(403).json({ message: "You can only edit your own reports." });
  const allowed = ["title", "description", "spotName", "address", "area", "equipment", "status", "photoUrl"];
  allowed.forEach(key => { if (req.body[key] !== undefined) workout[key] = req.body[key]; });
  await workout.save();
  res.json(workout);
}));
app.delete("/api/workouts/:id", auth, asyncRoute(async (req, res) => {
  const workout = await Workout.findById(req.params.id);
  if (!workout) return res.status(404).json({ message: "Spot report not found." });
  if (String(workout.reportedBy) !== String(req.user._id) && req.user.role !== "admin") return res.status(403).json({ message: "You can only withdraw your own reports." });
  await Flag.deleteMany({ workout: workout._id });
  await workout.deleteOne();
  res.json({ message: "Your report has been withdrawn." });
}));
app.post("/api/workouts/:id/flags", asyncRoute(async (req, res) => {
  const workout = await Workout.findById(req.params.id);
  if (!workout || workout.status === "hidden") return res.status(404).json({ message: "This report is no longer available." });
  if (!req.body.reason?.trim()) return res.status(400).json({ message: "Please choose a reason." });
  const reporter = req.headers.authorization?.startsWith("Bearer ") ? await (async () => {
    try { return (await User.findById(jwt.verify(req.headers.authorization.slice(7), JWT_SECRET).id))?._id || null; } catch { return null; }
  })() : null;
  await Flag.create({ workout: workout._id, reporter, reason: req.body.reason, details: req.body.details || "" });
  res.status(201).json({ message: "Thanks. Your report has been sent to the moderation queue." });
}));

app.get("/api/admin/overview", auth, adminOnly, asyncRoute(async (req, res) => {
  const [total, pending, flags, recent] = await Promise.all([
    Workout.countDocuments({ status: { $ne: "hidden" } }),
    Flag.countDocuments({ status: "pending" }),
    Flag.find({ status: "pending" }).populate({ path: "workout", populate: { path: "reportedBy", select: "name" } }).populate("reporter", "name").sort({ createdAt: -1 }),
    Workout.find().populate("reportedBy", "name").sort({ createdAt: -1 }).limit(6)
  ]);
  res.json({ total, pending, flags, recent });
}));
app.patch("/api/admin/flags/:id", auth, adminOnly, asyncRoute(async (req, res) => {
  const flag = await Flag.findById(req.params.id).populate("workout");
  if (!flag) return res.status(404).json({ message: "Flag not found." });
  const action = req.body.action;
  if (action === "hide" && flag.workout) {
    flag.workout.status = "hidden"; flag.workout.moderatedAt = new Date(); await flag.workout.save();
    flag.status = "resolved";
  } else if (action === "remove" && flag.workout) {
    await flag.workout.deleteOne(); flag.status = "resolved";
  } else if (action === "dismiss") flag.status = "dismissed";
  else return res.status(400).json({ message: "Unknown moderation action." });
  await flag.save();
  res.json({ message: "Moderation action completed." });
}));
app.get("/api/admin/reports", auth, adminOnly, asyncRoute(async (req, res) => {
  res.json(await Workout.find().populate("reportedBy", "name email").sort({ createdAt: -1 }));
}));

require("./gymRoutes")(app, { auth, adminOnly, asyncRoute, User });

// Serve the built React app (run "npm run build" first). API and uploads are handled above.
const DIST = path.join(__dirname, "client", "dist");
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { maxAge: "1h" }));
  app.get(/^\/(?!api\/|uploads\/).*/, (req, res) => res.sendFile(path.join(DIST, "index.html")));
}
app.use("/api", (req, res) => res.status(404).json({ message: "Not found." }));

app.use((err, req, res, next) => {
  if (err.code === "LIMIT_FILE_SIZE") return res.status(400).json({ message: "Image is too large (max 5 MB)." });
  if (err.status && err.status < 500) return res.status(err.status).json({ message: err.message });
  if (err.name === "ValidationError" || err.name === "CastError") return res.status(400).json({ message: "Some of the submitted information is not valid." });
  console.error(err);
  if (err.code === 11000) return res.status(409).json({ message: "This email is already registered." });
  res.status(500).json({ message: "Something went wrong on the server." });
});

async function seed() {
  await require("./gymRoutes").seedDirectory();
  const email = (process.env.ADMIN_EMAIL || "admin@gymbuddy.com").toLowerCase();
  if (!(await User.findOne({ email }))) {
    await User.create({ name: "GymBuddy Admin", email, password: await bcrypt.hash(process.env.ADMIN_PASSWORD || "Admin123!", 10), role: "admin" });
    console.log(`Admin account created: ${email}`);
  }
  if (await Workout.countDocuments() === 0) {
    const demo = await User.findOne({ email });
    await Workout.insertMany([
      { title: "Outdoor strength station", spotName: "Valencia Strength Park", address: "Main park entrance, Valencia Town", area: "Valencia", equipment: "Pull-up bars, parallel bars", description: "Community report for an outdoor strength-training spot.", status: "available", reportedBy: demo._id, reportAge: new Date(Date.now() - 25 * 60000) },
      { title: "Community workout area", spotName: "Riverside Fitness Corner", address: "Riverside walking track", area: "Islamgarh", equipment: "Open space, benches", description: "A shared outdoor area suitable for a basic workout.", status: "busy", reportedBy: demo._id, reportAge: new Date(Date.now() - 2 * 3600000) },
      { title: "Fitness equipment spot", spotName: "Central Community Ground", address: "Near the main ground", area: "Islamgarh", equipment: "Fitness equipment", description: "Please check the equipment condition before use.", status: "available", reportedBy: demo._id, reportAge: new Date(Date.now() - 5 * 3600000) }
    ]);
  }
}
mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/gymbuddy")
  .then(async () => { console.log("MongoDB connected"); await seed(); app.listen(PORT, () => console.log(`GymBuddy API running at http://localhost:${PORT}`)); })
  .catch(err => { console.error("MongoDB connection failed:", err.message); process.exit(1); });

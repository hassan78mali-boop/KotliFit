// Secure image upload: memory storage, type sniffing by magic bytes, re-encoding with sharp (strips metadata).
const multer = require("multer");
const sharp = require("sharp");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");

const DIR = path.join(__dirname, "uploads");
const MAX_BYTES = 5 * 1024 * 1024;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } });

function sniff(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.length > 12 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.length > 12 && buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP") return "webp";
  return null;
}

// Returns the public URL path of a stored, re-encoded image.
async function saveImage(buffer, { width = 1600 } = {}) {
  if (!sniff(buffer)) { const e = new Error("Only JPG, PNG or WebP images are allowed."); e.status = 400; throw e; }
  fs.mkdirSync(DIR, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.webp`;
  try {
    await sharp(buffer).rotate().resize({ width, height: width, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(DIR, name));
  } catch { const e = new Error("That file could not be read as an image."); e.status = 400; throw e; }
  return `/uploads/${name}`;
}
function removeImage(url) {
  if (typeof url !== "string" || !/^\/uploads\/[\w-]+\.webp$/.test(url)) return;   // never touch anything else
  fs.promises.unlink(path.join(DIR, path.basename(url))).catch(() => {});
}
const isLocal = u => typeof u === "string" && /^\/uploads\/[\w-]+\.webp$/.test(u);
module.exports = { upload, saveImage, removeImage, isLocal };

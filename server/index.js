import cors from "cors";
import express from "express";
import multer from "multer";
import Papa from "papaparse";
import path from "path";
import sharp from "sharp";
import { fileURLToPath } from "url";
import fs from "fs/promises";
import Database from "better-sqlite3";
import {
  CsvImportError,
  PERSON_FIELDS as personFields,
  normalizePerson,
  parsePeopleCsv,
} from "../shared/people.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "data");
const uploadsDir = path.join(dataDir, "uploads");
const dbPath = path.join(dataDir, "family-map.db");
const distDir = path.join(__dirname, "..", "dist");
let db;

// Other websites that may call this API, e.g. when the UI is hosted elsewhere.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const ensureDir = async () => {
  await fs.mkdir(uploadsDir, { recursive: true });
};

const run = (sql, params = []) =>
  Promise.resolve(db.prepare(sql).run(...params));
const all = (sql, params = []) =>
  Promise.resolve(db.prepare(sql).all(...params));

const initDb = async () => {
  await run(
    `CREATE TABLE IF NOT EXISTS people (
      id TEXT PRIMARY KEY,
      name TEXT,
      birth_day TEXT,
      death_day TEXT,
      birth_place TEXT,
      father TEXT,
      mother TEXT,
      avatar_url TEXT,
      info TEXT
    )`,
  );
};

const insertSql = `INSERT OR REPLACE INTO people (${personFields.join(
  ", ",
)}) VALUES (${personFields.map(() => "?").join(", ")})`;

const insertPerson = async (person) => {
  const values = personFields.map((field) => person[field] ?? "");
  await run(insertSql, values);
};

const importPeople = (people, mode) =>
  db.transaction(() => {
    if (mode === "replace") {
      db.prepare("DELETE FROM people").run();
    }
    const insert = db.prepare(insertSql);
    people.forEach((person) => {
      insert.run(...personFields.map((field) => person[field]));
    });
  })();

const memoryUpload = multer({ storage: multer.memoryStorage() });
const avatarUpload = multer({ storage: multer.memoryStorage() });

const formalizeFilename = (originalName) => {
  const baseName = path.parse(originalName || "").name;
  const normalized = baseName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "avatar";
};

// Without CORS headers browsers stop other sites from reading responses, but
// they still send simple form posts, so writes also need an origin check.
const isTrustedOrigin = (req) => {
  const origin = req.get("origin");
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (req.get("sec-fetch-site") === "same-origin") return true;
  try {
    const { host } = new URL(origin);
    return host === req.get("host") || host === req.get("x-forwarded-host");
  } catch {
    return false;
  }
};

if (allowedOrigins.length) {
  app.use(cors({ origin: allowedOrigins }));
}
app.use((req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) || isTrustedOrigin(req)) {
    next();
    return;
  }
  res.status(403).json({ error: "Requests from this website are not allowed" });
});
app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(uploadsDir));
app.use(express.static(distDir));

app.get("/api/people", async (_req, res) => {
  try {
    const rows = await all("SELECT * FROM people ORDER BY name");
    res.json(rows.map(normalizePerson));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/people", async (req, res) => {
  try {
    const person = normalizePerson(req.body || {});
    if (!person.id) {
      res.status(400).json({ error: "id is required" });
      return;
    }
    await insertPerson(person);
    res.json(person);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put("/api/people/:id", async (req, res) => {
  try {
    const person = normalizePerson({ ...req.body, id: req.params.id });
    if (!person.id) {
      res.status(400).json({ error: "id is required" });
      return;
    }
    await insertPerson(person);
    res.json(person);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/people/:id", async (req, res) => {
  try {
    await run("DELETE FROM people WHERE id = ?", [req.params.id]);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/import", memoryUpload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "CSV file is required" });
      return;
    }
    const mode = req.query.mode === "merge" ? "merge" : "replace";
    const text = req.file.buffer.toString("utf8");
    const people = parsePeopleCsv(text);
    importPeople(people, mode);
    res.json({ count: people.length, mode });
  } catch (error) {
    if (error instanceof CsvImportError) {
      res.status(400).json({ error: error.message, code: error.code });
      return;
    }
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/export", async (_req, res) => {
  try {
    const rows = await all("SELECT * FROM people ORDER BY name");
    const csv = Papa.unparse(rows, { columns: personFields });
    res.set("Content-Type", "text/csv");
    res.set("Content-Disposition", "attachment; filename=people.csv");
    res.send(csv);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/uploads", avatarUpload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "Image file is required" });
      return;
    }
    if (!req.file.mimetype?.startsWith("image/")) {
      res.status(400).json({ error: "Only image uploads are supported" });
      return;
    }
    const name = formalizeFilename(req.body?.name || req.file.originalname);
    const filename = `${Date.now()}-${name}.jpg`;
    const outputPath = path.join(uploadsDir, filename);

    await sharp(req.file.buffer).rotate().jpeg({ quality: 90 }).toFile(outputPath);

    res.json({ url: `/uploads/${filename}` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/{*splat}", (req, res, next) => {
  if (req.path.startsWith("/api") || req.path.startsWith("/uploads")) {
    next();
    return;
  }
  res.sendFile("index.html", { root: distDir });
});

const start = async () => {
  await ensureDir();
  db = new Database(dbPath);
  await initDb();
  app.listen(PORT, () => {
    console.log(`Geo Family API listening on ${PORT}`);
  });
};

start().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});

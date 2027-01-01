import cors from "cors";
import express from "express";
import multer from "multer";
import path from "path";
import sharp from "sharp";
import { randomUUID } from "crypto";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { fileURLToPath } from "url";
import fs from "fs/promises";
import Database from "better-sqlite3";
import {
  KEPT_CHANGES,
  mergeChanges,
  peopleImported,
  personDeleted,
  personSaved,
  photoAdded,
  photoDeleted,
  photoPersonId,
  photoSaved,
} from "../shared/changes.js";
import { EXPORT_FILENAME, makeExportZip } from "../shared/export.js";
import {
  CsvImportError,
  PERSON_FIELDS as personFields,
  normalizePerson,
  parsePeopleCsv,
} from "../shared/people.js";
import { normalizePhotoDetails } from "../shared/photos.js";
import { MAX_TEXT, canEnhance, enhance, pickExamples } from "./enhance.js";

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
      partners TEXT,
      unions TEXT,
      avatar_url TEXT,
      info TEXT
    )`,
  );
  // Databases made by earlier versions lack these columns.
  const columns = await all("PRAGMA table_info(people)");
  for (const added of ["partners", "unions"]) {
    if (!columns.some(({ name }) => name === added)) {
      await run(`ALTER TABLE people ADD COLUMN ${added} TEXT`);
    }
  }
  await run(
    `CREATE TABLE IF NOT EXISTS photos (
      id TEXT PRIMARY KEY,
      file TEXT NOT NULL,
      thumb TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      taken_on TEXT NOT NULL DEFAULT '',
      place TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )`,
  );
  const photoColumns = await all("PRAGMA table_info(photos)");
  if (!photoColumns.some(({ name }) => name === "place")) {
    await run("ALTER TABLE photos ADD COLUMN place TEXT NOT NULL DEFAULT ''");
  }
  await run(
    `CREATE TABLE IF NOT EXISTS photo_tags (
      photo_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      box TEXT,
      PRIMARY KEY (photo_id, person_id)
    )`,
  );
  await run(
    `CREATE TABLE IF NOT EXISTS changes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      change TEXT NOT NULL
    )`,
  );
};

const insertSql = `INSERT OR REPLACE INTO people (${personFields.join(
  ", ",
)}) VALUES (${personFields.map(() => "?").join(", ")})`;

const readChanges = (limit) =>
  db
    .prepare("SELECT * FROM changes ORDER BY id DESC LIMIT ?")
    .all(limit)
    .map(({ id, change }) => ({ ...JSON.parse(change), id }));

// Call it in the same transaction as the change itself.
const logChange = (change) => {
  if (!change) return;
  const next = { ...change, at: new Date().toISOString() };
  const [last] = readChanges(1);
  const merged = mergeChanges(last, next);
  if (merged) {
    db.prepare("UPDATE changes SET change = ? WHERE id = ?").run(JSON.stringify(merged), last.id);
    return;
  }
  const { lastInsertRowid } = db
    .prepare("INSERT INTO changes (change) VALUES (?)")
    .run(JSON.stringify(next));
  db.prepare("DELETE FROM changes WHERE id <= ?").run(Number(lastInsertRowid) - KEPT_CHANGES);
};

const findPerson = (id) => db.prepare("SELECT * FROM people WHERE id = ?").get(id);

const insertPerson = (person) =>
  db.transaction(() => {
    const stored = findPerson(person.id);
    db.prepare(insertSql).run(...personFields.map((field) => person[field] ?? ""));
    logChange(personSaved(stored, person));
  })();

const importPeople = (people, mode) =>
  db.transaction(() => {
    if (mode === "replace") {
      db.prepare("DELETE FROM people").run();
    }
    const insert = db.prepare(insertSql);
    people.forEach((person) => {
      insert.run(...personFields.map((field) => person[field]));
    });
    logChange(peopleImported(people.length));
  })();

const readPhotos = (where = "", params = []) => {
  const tagsByPhoto = new Map();
  db.prepare("SELECT * FROM photo_tags ORDER BY rowid").all().forEach((tag) => {
    const list = tagsByPhoto.get(tag.photo_id) || [];
    list.push({ person_id: tag.person_id, box: tag.box ? JSON.parse(tag.box) : null });
    tagsByPhoto.set(tag.photo_id, list);
  });
  return db
    .prepare(`SELECT * FROM photos ${where} ORDER BY created_at, rowid`)
    .all(...params)
    .map(({ file, thumb, created_at: _createdAt, ...photo }) => ({
      ...photo,
      url: `/uploads/${file}`,
      thumb_url: `/uploads/${thumb}`,
      tags: tagsByPhoto.get(photo.id) || [],
    }));
};

const replaceTags = (photoId, tags) => {
  db.prepare("DELETE FROM photo_tags WHERE photo_id = ?").run(photoId);
  const insert = db.prepare("INSERT INTO photo_tags (photo_id, person_id, box) VALUES (?, ?, ?)");
  tags.forEach((tag) =>
    insert.run(photoId, tag.person_id, tag.box ? JSON.stringify(tag.box) : null),
  );
};

const removePhotoRows = (rows) => {
  rows.forEach(({ id }) => {
    db.prepare("DELETE FROM photo_tags WHERE photo_id = ?").run(id);
    db.prepare("DELETE FROM photos WHERE id = ?").run(id);
  });
};

const removePhotoFiles = (rows) =>
  Promise.all(
    rows
      .flatMap(({ file, thumb }) => [file, thumb])
      .map((name) => fs.rm(path.join(uploadsDir, path.basename(name)), { force: true })),
  );

const readUpload = async (url) => {
  if (!url.startsWith("/uploads/")) return null;
  try {
    return await fs.readFile(path.join(uploadsDir, path.basename(url)));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};

const memoryUpload = multer({ storage: multer.memoryStorage() });
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 40 * 1024 * 1024 },
});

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
    // Photos that only showed this person go with them; shared ones stay.
    const orphans = db.transaction(() => {
      logChange(personDeleted(findPerson(req.params.id)));
      db.prepare("DELETE FROM people WHERE id = ?").run(req.params.id);
      const rows = db
        .prepare(
          `SELECT * FROM photos WHERE
            id IN (SELECT photo_id FROM photo_tags WHERE person_id = ?) AND
            id NOT IN (SELECT photo_id FROM photo_tags WHERE person_id <> ?)`,
        )
        .all(req.params.id, req.params.id);
      db.prepare("DELETE FROM photo_tags WHERE person_id = ?").run(req.params.id);
      removePhotoRows(rows);
      return rows;
    })();
    await removePhotoFiles(orphans);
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
    const zip = makeExportZip(rows.map(normalizePerson), readPhotos(), readUpload);
    res.set("Content-Type", "application/zip");
    res.set("Content-Disposition", `attachment; filename=${EXPORT_FILENAME}`);
    await pipeline(Readable.fromWeb(zip), res);
  } catch (error) {
    // The download has started: `pipeline` cut it, so it is not taken as complete.
    if (res.headersSent || res.destroyed) {
      if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") console.error(error);
      return;
    }
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/uploads", imageUpload.single("file"), async (req, res) => {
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

app.get("/api/photos", (_req, res) => {
  res.json(readPhotos());
});

app.post("/api/photos", imageUpload.single("file"), async (req, res) => {
  const personId = req.body?.person_id?.trim();
  if (!req.file || !personId) {
    res.status(400).json({ error: "An image and a person_id are required" });
    return;
  }
  const id = randomUUID();
  const photo = { id, file: `photo-${id}.jpg`, thumb: `photo-${id}-thumb.jpg` };
  let info;
  try {
    const image = sharp(req.file.buffer).rotate();
    info = await image
      .clone()
      .resize(2560, 2560, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toFile(path.join(uploadsDir, photo.file));
    await image
      .clone()
      .resize(480, 480, { fit: "outside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toFile(path.join(uploadsDir, photo.thumb));
  } catch (error) {
    await removePhotoFiles([photo]);
    res.status(400).json({ error: "This image cannot be read", code: "image" });
    return;
  }
  db.transaction(() => {
    db.prepare(
      "INSERT INTO photos (id, file, thumb, width, height, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(id, photo.file, photo.thumb, info.width, info.height, new Date().toISOString());
    const tags = [{ person_id: personId, box: null }];
    replaceTags(id, tags);
    logChange(photoAdded({ id, tags }, findPerson(personId)?.name));
  })();
  res.json(readPhotos("WHERE id = ?", [id])[0]);
});

app.put("/api/photos/:id", (req, res) => {
  const { caption, taken_on: takenOn, place, tags } = normalizePhotoDetails(req.body);
  const updated = db.transaction(() => {
    const [stored] = readPhotos("WHERE id = ?", [req.params.id]);
    const result = db
      .prepare("UPDATE photos SET caption = ?, taken_on = ?, place = ? WHERE id = ?")
      .run(caption, takenOn, place, req.params.id);
    if (result.changes) {
      replaceTags(req.params.id, tags);
      const saved = { id: req.params.id, caption, taken_on: takenOn, place, tags };
      logChange(photoSaved(stored, saved, findPerson(photoPersonId(saved, stored))?.name));
    }
    return result.changes;
  })();
  if (!updated) {
    res.status(404).json({ error: "Photo not found" });
    return;
  }
  res.json(readPhotos("WHERE id = ?", [req.params.id])[0]);
});

app.delete("/api/photos/:id", async (req, res) => {
  const rows = db.prepare("SELECT * FROM photos WHERE id = ?").all(req.params.id);
  db.transaction(() => {
    const [stored] = readPhotos("WHERE id = ?", [req.params.id]);
    logChange(photoDeleted(stored, findPerson(photoPersonId(stored))?.name));
    removePhotoRows(rows);
  })();
  await removePhotoFiles(rows);
  res.json({ ok: true });
});

app.get("/api/changes", (_req, res) => {
  res.json(readChanges(KEPT_CHANGES));
});

// What this server can do, so the app only offers what works.
app.get("/api/features", (_req, res) => {
  res.json({ enhance: canEnhance() });
});

app.post("/api/enhance", async (req, res) => {
  if (!canEnhance()) {
    res.status(503).json({ error: "ANTHROPIC_API_KEY is not set", code: "enhance-off" });
    return;
  }
  const { text, id, name } = req.body || {};
  if (typeof text !== "string" || !text.trim()) {
    res.status(400).json({ error: "text is required" });
    return;
  }
  if (text.length > MAX_TEXT) {
    res.status(413).json({ error: "The text is too long", code: "enhance-long" });
    return;
  }
  // Cancelling in the browser closes the connection.
  const cancel = new AbortController();
  res.on("close", () => cancel.abort());
  try {
    const people = (await all("SELECT * FROM people ORDER BY id")).map(normalizePerson);
    const examples = pickExamples(people, id);
    const details = { text, name: String(name || ""), examples, cancelled: cancel.signal };
    res.json({ text: await enhance(details) });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message, code: error.code });
  }
});

app.get("/{*splat}", (req, res, next) => {
  if (req.path.startsWith("/api") || req.path.startsWith("/uploads")) {
    next();
    return;
  }
  res.sendFile("index.html", { root: distDir });
});

app.use((error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const tooLarge = error.code === "LIMIT_FILE_SIZE";
  const status = tooLarge ? 413 : error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: error.message, code: tooLarge ? "too-large" : undefined });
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

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import Papa from "papaparse";
import sharp from "sharp";
import { makeExportZip } from "../shared/export.js";
import { normalizePerson, parsePeopleCsv } from "../shared/people.js";

const PORT = 38219;
const base = `http://127.0.0.1:${PORT}`;
const dataDir = mkdtempSync(path.join(tmpdir(), "family-map-export-"));
let server;

before(async () => {
  server = spawn(process.execPath, ["server/index.js"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT, DATA_DIR: dataDir },
  });
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(new Error("server did not start")));
  });
});

after(() => {
  server.kill();
  rmSync(dataDir, { recursive: true, force: true });
});

// Reads a ZIP of uncompressed files through its central directory.
const unzip = (zip) => {
  const files = new Map();
  const end = zip.lastIndexOf(Buffer.from("PK\x05\x06"));
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left -= 1) {
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    files.set(
      zip.toString("utf8", at + 46, at + 46 + nameLength),
      zip.subarray(start, start + size),
    );
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
};
const readCsv = (bytes) => Papa.parse(bytes.toString(), { header: true }).data;

const post = async (url, fields) => {
  const body = new FormData();
  Object.entries(fields).forEach(([key, value]) => body.append(key, value));
  const response = await fetch(base + url, { method: "POST", body });
  assert.equal(response.status, 200);
  return response.json();
};

test("the server exports people, photos and portraits in one ZIP", async () => {
  const image = new File(
    [await sharp({ create: { width: 60, height: 40, channels: 3, background: "#7a5" } }).png().toBuffer()],
    "photo.png",
    { type: "image/png" },
  );
  const portrait = await post("/api/uploads", { name: "Ana", file: image });
  const csv = `id,name,avatar_url,partners\nana,Ana Peña,${portrait.url},bob\nbob,Bob,/uploads/../family-map.db,`;
  await post("/api/import", { file: new File([csv], "people.csv") });
  const first = await post("/api/photos", { person_id: "ana", file: image });
  const second = await post("/api/photos", { person_id: "ana", file: image });
  const tags = [
    { person_id: "ana", box: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 } },
    { person_id: "bob", box: null },
  ];
  await fetch(`${base}/api/photos/${first.id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ caption: "Summer, by the sea", taken_on: "1962", place: "Roses", tags }),
  });

  const response = await fetch(`${base}/api/export`);
  assert.equal(response.headers.get("content-type"), "application/zip");
  assert.match(response.headers.get("content-disposition"), /family-map\.zip/);
  const files = unzip(Buffer.from(await response.arrayBuffer()));
  assert.deepEqual([...files.keys()].sort(), [
    "people.csv",
    "photos.csv",
    "photos/ana-pena-2.jpg",
    "photos/ana-pena.jpg",
    "portraits/ana.jpg",
  ]);
  const stored = async (url) => Buffer.from(await (await fetch(base + url)).arrayBuffer());
  assert.deepEqual(files.get("photos/ana-pena.jpg"), await stored(first.url));
  assert.deepEqual(files.get("portraits/ana.jpg"), await stored(portrait.url));

  // people.csv can be imported again as it is.
  const people = await (await fetch(`${base}/api/people`)).json();
  assert.equal(people.find(({ id }) => id === "ana").partners, "bob");
  assert.deepEqual(parsePeopleCsv(files.get("people.csv").toString()), people);

  const [row] = readCsv(files.get("photos.csv"));
  assert.equal(row.file, "photos/ana-pena.jpg");
  assert.equal(row.caption, "Summer, by the sea");
  assert.equal(row.taken_on, "1962");
  assert.equal(row.place, "Roses");
  assert.equal(row.people, "Ana Peña; Bob");
  assert.deepEqual(JSON.parse(row.tags), tags);

  // A lost image does not stop the rest from being exported.
  const lost = path.basename(second.url);
  assert.ok(readdirSync(path.join(dataDir, "uploads")).includes(lost));
  rmSync(path.join(dataDir, "uploads", lost));
  const partial = unzip(
    Buffer.from(await (await fetch(`${base}/api/export`)).arrayBuffer()),
  );
  assert.deepEqual(readCsv(partial.get("photos.csv")).map(({ file }) => file), [
    "photos/ana-pena.jpg",
    "",
  ]);
});

test("portraits kept as data URLs become files, and equal names do not clash", async () => {
  const people = [
    { id: "a b", name: "A", avatar_url: "data:image/png;base64,AQID" },
    { id: "a-b", name: "B", avatar_url: "data:image/jpeg;base64,BAUG" },
    { id: "李", name: "C", avatar_url: "data:image/jpeg;base64,Bw==" },
    { id: "d", name: "D", avatar_url: "https://example.org/d.jpg" },
    { id: "e", name: "E", avatar_url: "data:broken" },
  ].map(normalizePerson);
  const zip = await new Response(makeExportZip(people, [], () => null)).arrayBuffer();
  const files = unzip(Buffer.from(zip));
  assert.deepEqual([...files.keys()], [
    "portraits/a-b.png",
    "portraits/a-b-2.jpg",
    "portraits/unnamed.jpg",
    "photos.csv",
    "people.csv",
  ]);
  assert.deepEqual([...files.get("portraits/a-b.png")], [1, 2, 3]);
});

test("an image that cannot be read breaks the export instead of being left out", async () => {
  const photos = [{ url: "x", caption: "", taken_on: "", tags: [] }];
  const zip = makeExportZip([], photos, () => Promise.reject(new Error("disk")));
  await assert.rejects(new Response(zip).arrayBuffer());
});

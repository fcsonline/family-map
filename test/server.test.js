import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import Database from "better-sqlite3";

const PORT = 38217;
const base = `http://127.0.0.1:${PORT}`;
const dataDir = mkdtempSync(path.join(tmpdir(), "family-map-test-"));
let server;

before(async () => {
  // A database from before partners and photo places were stored.
  const old = new Database(path.join(dataDir, "family-map.db"));
  old.exec(`CREATE TABLE people (id TEXT PRIMARY KEY, name TEXT, birth_day TEXT, death_day TEXT,
    birth_place TEXT, father TEXT, mother TEXT, avatar_url TEXT, info TEXT);
    INSERT INTO people (id, name, info) VALUES ('old', 'Old', 'kept');
    CREATE TABLE photos (id TEXT PRIMARY KEY, file TEXT NOT NULL, thumb TEXT NOT NULL,
    width INTEGER NOT NULL, height INTEGER NOT NULL, caption TEXT NOT NULL DEFAULT '',
    taken_on TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
    INSERT INTO photos VALUES ('p', 'p.jpg', 'p-thumb.jpg', 4, 3, 'Kept', '1962', '2026-01-01')`);
  old.close();
  server = spawn(process.execPath, ["server/index.js"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT, DATA_DIR: dataDir, ALLOWED_ORIGINS: "https://ui.example" },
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

const importCsv = (text) => {
  const body = new FormData();
  body.append("file", new Blob([text], { type: "text/csv" }), "people.csv");
  return fetch(`${base}/api/import`, { method: "POST", body });
};
const ids = async () =>
  (await (await fetch(`${base}/api/people`)).json()).map((person) => person.id);

// fetch() does not let us set browser-controlled headers, so use raw requests.
const send = (method, headers) =>
  new Promise((resolve, reject) => {
    http
      .request(`${base}/api/people/nobody`, { method, headers }, (res) => {
        res.resume();
        resolve(res);
      })
      .on("error", reject)
      .end();
  });

test("a database from an earlier version keeps its people and gains partners and unions", async () => {
  const [old] = await (await fetch(`${base}/api/people`)).json();
  assert.deepEqual([old.id, old.info, old.partners, old.unions], ["old", "kept", "", ""]);
  const unions = '[{"partner":"x","date":"1965","place":"Roses"}]';
  const response = await fetch(`${base}/api/people/old`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...old, partners: "x;y", unions }),
  });
  assert.equal((await response.json()).partners, "x;y");
  const [stored] = await (await fetch(`${base}/api/people`)).json();
  assert.deepEqual([stored.partners, stored.unions], ["x;y", unions]);
});

test("photos from an earlier version are kept and can get a place", async () => {
  const [photo] = await (await fetch(`${base}/api/photos`)).json();
  assert.deepEqual([photo.caption, photo.taken_on, photo.place], ["Kept", "1962", ""]);
  const response = await fetch(`${base}/api/photos/p`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...photo, place: "Roses" }),
  });
  assert.equal((await response.json()).place, "Roses");
});

test("a rejected import keeps the existing people", async () => {
  assert.equal((await importCsv("id,name\na,Ana\nb,Bob")).status, 200);
  const response = await importCsv("garbage\nnothing");
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "columns");
  assert.deepEqual(await ids(), ["a", "b"]);
  assert.equal((await importCsv("id,name\nc,Cal")).status, 200);
  assert.deepEqual(await ids(), ["c"]);
});

test("other websites cannot read or change data", async () => {
  const evil = { origin: "https://evil.example", "sec-fetch-site": "cross-site" };
  assert.equal((await send("DELETE", evil)).statusCode, 403);
  assert.equal((await send("POST", { origin: "null" })).statusCode, 403);
  const read = await send("GET", evil);
  assert.notEqual(read.headers["access-control-allow-origin"], "https://evil.example");
  assert.notEqual(read.headers["access-control-allow-origin"], "*");
});

test("the app itself, allowed sites and scripts still work", async () => {
  assert.equal((await send("DELETE", { origin: base })).statusCode, 200);
  assert.equal((await send("DELETE", {})).statusCode, 200);
  const proxied = { origin: "https://home.example", "x-forwarded-host": "home.example" };
  assert.equal((await send("DELETE", proxied)).statusCode, 200);
  const allowed = await send("DELETE", { origin: "https://ui.example" });
  assert.equal(allowed.statusCode, 200);
  assert.equal(allowed.headers["access-control-allow-origin"], "https://ui.example");
});

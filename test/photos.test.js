import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import sharp from "sharp";

const PORT = 38218;
const base = `http://127.0.0.1:${PORT}`;
const dataDir = mkdtempSync(path.join(tmpdir(), "family-map-photos-"));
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
  const body = new FormData();
  body.append("file", new Blob(["id,name\nana,Ana\nbob,Bob"]), "people.csv");
  assert.equal((await fetch(`${base}/api/import`, { method: "POST", body })).status, 200);
});

after(() => {
  server.kill();
  rmSync(dataDir, { recursive: true, force: true });
});

const picture = () =>
  sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#7a5" } })
    .png()
    .toBuffer();
const upload = (bytes, personId, headers = {}) => {
  const body = new FormData();
  body.append("person_id", personId);
  body.append("file", new Blob([bytes], { type: "image/png" }), "photo.png");
  return fetch(`${base}/api/photos`, { method: "POST", body, headers });
};
const update = (id, photo) =>
  fetch(`${base}/api/photos/${id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(photo),
  });
const list = async () => (await fetch(`${base}/api/photos`)).json();
const files = () =>
  readdirSync(dataDir, { recursive: true }).filter((name) => /\.jpe?g$/.test(name)).length;

test("photos are stored, tagged and cleaned up with their people", async () => {
  const response = await upload(await picture(), "ana");
  assert.ok(response.ok);
  const photo = await response.json();
  assert.equal(photo.width / photo.height, 2);
  assert.ok(photo.width <= 2560);
  assert.deepEqual(photo.tags, [{ person_id: "ana", box: null }]);
  assert.equal((await fetch(base + photo.url)).status, 200);
  assert.equal((await fetch(base + photo.thumb_url)).status, 200);

  const box = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 };
  const saved = await update(photo.id, {
    caption: "Summer",
    taken_on: "1962",
    place: " Roses ",
    tags: [{ person_id: "ana", box }, { person_id: "bob", box: null }],
  });
  assert.equal(saved.status, 200);
  const [stored] = await list();
  assert.equal(stored.caption, "Summer");
  assert.equal(stored.place, "Roses");
  assert.equal(stored.tags.length, 2);
  assert.deepEqual(stored.tags.find((tag) => tag.person_id === "ana").box, box);

  // Bob is still in it, so the photo survives Ana; then it goes with Bob.
  assert.equal((await fetch(`${base}/api/people/ana`, { method: "DELETE" })).status, 200);
  assert.deepEqual((await list())[0].tags.map((tag) => tag.person_id), ["bob"]);
  assert.equal(files(), 2);
  await fetch(`${base}/api/people/bob`, { method: "DELETE" });
  assert.deepEqual(await list(), []);
  assert.equal(files(), 0);
});

test("bad photo requests are refused", async () => {
  const bad = await upload(Buffer.from("not a picture"), "ana");
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).code, "image");
  assert.equal((await update("missing", { tags: [] })).status, 404);
  const evil = await upload(await picture(), "ana", {
    origin: "https://evil.example",
  });
  assert.equal(evil.status, 403);
  assert.deepEqual(await list(), []);
  assert.equal(files(), 0);
});

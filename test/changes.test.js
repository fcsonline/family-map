import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import sharp from "sharp";
import { KEPT_CHANGES, mergeChanges, personSaved } from "../shared/changes.js";
import { normalizePerson } from "../shared/people.js";

const PORT = 38231;
const base = `http://127.0.0.1:${PORT}`;
const dataDir = mkdtempSync(path.join(tmpdir(), "family-map-changes-"));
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

const call = async (method, url, body) => {
  const isForm = body instanceof FormData;
  const response = await fetch(`${base}${url}`, {
    method,
    headers: body && !isForm ? { "content-type": "application/json" } : {},
    body: isForm || !body ? body : JSON.stringify(body),
  });
  assert.equal(response.status, 200);
  return response.json();
};
const save = (person) => call("PUT", `/api/people/${person.id}`, person);
const changes = () => call("GET", "/api/changes");
const kinds = async () => (await changes()).map(({ kind }) => kind);

test("saving a person tells what changed, or nothing", () => {
  const ana = normalizePerson({ id: "ana", name: "Ana" });
  assert.equal(personSaved(undefined, ana).kind, "person-added");
  assert.equal(personSaved(ana, ana), null);
  // Databases made by earlier versions have empty columns.
  assert.equal(personSaved({ ...ana, partners: null, unions: null }, ana), null);
  assert.deepEqual(personSaved(ana, { ...ana, birth_day: "1950", info: "x" }).fields, [
    "birth_day",
    "info",
  ]);
});

test("only close edits of the same person or photo are joined", () => {
  const at = (minute) => new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
  const edit = (id, minute, ...fields) => ({
    kind: "person-edited",
    person_id: id,
    name: id,
    fields,
    at: at(minute),
  });
  const joined = mergeChanges(edit("a", 0, "name"), edit("a", 5, "name", "info"));
  assert.deepEqual([joined.fields, joined.at], [["name", "info"], at(5)]);
  assert.equal(mergeChanges(undefined, edit("a", 0, "name")), null);
  assert.equal(mergeChanges(edit("a", 0, "name"), edit("a", 11, "name")), null);
  assert.equal(mergeChanges(edit("a", 0, "name"), edit("b", 1, "name")), null);
  const deleted = { kind: "person-deleted", person_id: "a", name: "a", at: at(1) };
  assert.equal(mergeChanges(edit("a", 0, "name"), deleted), null);
  assert.equal(mergeChanges(deleted, { ...edit("a", 2), kind: "person-added" }), null);
});

test("the server logs people, photos and imports, latest first", async () => {
  assert.deepEqual(await changes(), []);
  await save({ id: "ana", name: "Ana" });
  await save({ id: "bob", name: "Bob" });
  await save({ id: "ana", name: "Ana", birth_day: "1950" });
  await save({ id: "ana", name: "Ana", birth_day: "1950" });
  const [edited] = await changes();
  assert.deepEqual([edited.kind, edited.name, edited.fields], ["person-edited", "Ana", ["birth_day"]]);
  assert.deepEqual(await kinds(), ["person-edited", "person-added", "person-added"]);

  const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#7a5" } })
    .png()
    .toBuffer();
  const upload = () => {
    const body = new FormData();
    body.append("person_id", "ana");
    body.append("file", new Blob([image], { type: "image/png" }), "a.png");
    return call("POST", "/api/photos", body);
  };
  const first = await upload();
  const second = await upload();
  await call("PUT", `/api/photos/${second.id}`, { ...second, caption: "Beach" });
  const [added] = await changes();
  assert.deepEqual([added.kind, added.name, added.count], ["photo-added", "Ana", 2]);
  await call("PUT", `/api/photos/${first.id}`, { ...first, place: "Roses" });
  assert.deepEqual((await changes())[0].fields, ["place"]);
  await call("DELETE", `/api/photos/${first.id}`);
  await call("DELETE", "/api/people/bob");
  await call("DELETE", "/api/people/nobody");
  const body = new FormData();
  body.append("file", new Blob(["id,name\nc,Cal\nd,Dan"]), "people.csv");
  await call("POST", "/api/import", body);
  assert.deepEqual((await kinds()).slice(0, 5), [
    "people-imported",
    "person-deleted",
    "photo-deleted",
    "photo-edited",
    "photo-added",
  ]);
  assert.equal((await changes())[0].count, 2);
});

test("only the latest changes are kept", async () => {
  for (let index = 0; index < KEPT_CHANGES + 5; index += 1) {
    await save({ id: `p${index}`, name: `P${index}` });
  }
  const list = await changes();
  assert.equal(list.length, KEPT_CHANGES);
  assert.equal(list[0].name, `P${KEPT_CHANGES + 4}`);
});

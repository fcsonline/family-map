import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

const PORT = 38217;
const base = `http://127.0.0.1:${PORT}`;
const dataDir = mkdtempSync(path.join(tmpdir(), "family-map-test-"));
let server;

before(async () => {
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

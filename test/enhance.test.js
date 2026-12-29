import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { MAX_TEXT, pickExamples } from "../server/enhance.js";

// Stands in for the Claude API.
let reply;
let received;
const claude = http.createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  received.push({ key: req.headers.authorization, body: JSON.parse(body) });
  res.writeHead(reply.status || 200, { "content-type": "application/json" });
  res.end(JSON.stringify(reply.body));
});
const says = (text, stop_reason = "end_turn") => ({
  body: {
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-6",
    content: [
      { type: "thinking", thinking: "", signature: "x" },
      { type: "text", text },
    ],
    stop_reason,
    usage: { input_tokens: 1, output_tokens: 1 },
  },
});

const started = [];
const startServer = async (port, env) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), "family-map-enhance-"));
  const server = spawn(process.execPath, ["server/index.js"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: port, DATA_DIR: dataDir, ...env },
  });
  started.push({ server, dataDir });
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(new Error("server did not start")));
  });
  return `http://127.0.0.1:${port}`;
};
let on;
let off;

const post = (url, value, method = "POST") =>
  fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(value),
  });

before(async () => {
  await new Promise((resolve) => claude.listen(0, "127.0.0.1", resolve));
  const ANTHROPIC_BASE_URL = `http://127.0.0.1:${claude.address().port}`;
  on = await startServer(38227, { ANTHROPIC_BASE_URL, ANTHROPIC_API_KEY: "test-key" });
  off = await startServer(38228, { ANTHROPIC_BASE_URL, ANTHROPIC_API_KEY: "" });
  await post(`${on}/api/people/ann`, { name: "Ann", info: "Old text of Ann" }, "PUT");
  await post(`${on}/api/people/bob`, { name: "Bob", info: "Bob was a **baker**." }, "PUT");
});

after(() => {
  claude.close();
  started.forEach(({ server, dataDir }) => {
    server.kill();
    rmSync(dataDir, { recursive: true, force: true });
  });
});

test("the text is enhanced with the other descriptions as examples", async () => {
  received = [];
  reply = says(" Ann was a teacher.\n");
  const response = await post(`${on}/api/enhance`, { id: "ann", name: "Ann", text: "ann teacher" });
  assert.deepEqual(await response.json(), { text: "Ann was a teacher." });
  assert.equal(received.length, 1);
  assert.equal(received[0].key, "Bearer test-key");
  assert.deepEqual(JSON.parse(received[0].body.messages[0].content), {
    examples: ["Bob was a **baker**."],
    person: "Ann",
    draft: "ann teacher",
  });
});

test("without a key it is off and nothing is sent", async () => {
  received = [];
  assert.deepEqual(await (await fetch(`${on}/api/features`)).json(), { enhance: true });
  assert.deepEqual(await (await fetch(`${off}/api/features`)).json(), { enhance: false });
  assert.equal((await post(`${off}/api/enhance`, { text: "a" })).status, 503);
  assert.equal(received.length, 0);
});

test("empty and very long texts are not sent", async () => {
  received = [];
  for (const text of ["  ", undefined, 5]) {
    assert.equal((await post(`${on}/api/enhance`, { text })).status, 400);
  }
  const long = await post(`${on}/api/enhance`, { text: "a".repeat(MAX_TEXT + 1) });
  assert.equal((await long.json()).code, "enhance-long");
  assert.equal(received.length, 0);
});

test("cut or declined answers are never used as the text", async () => {
  for (const stop of ["max_tokens", "refusal"]) {
    received = [];
    reply = says("Half a sen", stop);
    const response = await post(`${on}/api/enhance`, { text: "a" });
    assert.equal(response.status, 502);
    assert.equal((await response.json()).code, "enhance");
  }
});

test("a rejected key is told apart, without details of the answer", async () => {
  received = [];
  reply = {
    status: 401,
    body: { type: "error", error: { type: "authentication_error", message: "secret detail" } },
  };
  const response = await post(`${on}/api/enhance`, { text: "a" });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), {
    error: "The Claude API key was rejected",
    code: "enhance-key",
  });
});

test("examples are the longest descriptions of other people", () => {
  const people = Array.from({ length: 9 }, (_, index) => ({
    id: `p${index}`,
    info: "x".repeat(index),
  }));
  const lengths = pickExamples([...people, { id: "big", info: "x".repeat(5000) }], "p8").map(
    (info) => info.length,
  );
  assert.deepEqual(lengths, [7, 6, 5, 4, 3, 2]);
});

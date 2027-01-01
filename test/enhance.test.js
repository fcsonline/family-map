import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { MAX_TEXT, checkLinks, pickExamples } from "../server/enhance.js";
import { parseRichText } from "../shared/richText.js";

// Stands in for the Claude API. Several replies are given in order.
let reply;
let received;
const claude = http.createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  received.push({ key: req.headers.authorization, body: JSON.parse(body) });
  const next = Array.isArray(reply) ? reply.shift() : reply;
  if (next.hangs) {
    next.hangs(res);
    return;
  }
  res.writeHead(next.status || 200, { "content-type": "application/json" });
  res.end(JSON.stringify(next.body));
});
const answers = (content, stop_reason = "end_turn") => ({
  body: {
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-6",
    content: [{ type: "thinking", thinking: "", signature: "x" }, ...content],
    stop_reason,
    usage: { input_tokens: 1, output_tokens: 1 },
  },
});
const write = (text) => ({ type: "text", text: `<description>${text}</description>` });
const says = (text, stop_reason) => answers([write(text)], stop_reason);
const search = (id, query) => ({ type: "server_tool_use", id, name: "web_search", input: { query } });
const results = (id, ...urls) => ({
  type: "web_search_tool_result",
  tool_use_id: id,
  content: urls.map((url) => ({
    type: "web_search_result",
    url,
    title: "A page",
    encrypted_content: "x",
    page_age: null,
  })),
});
const enhanced = async (text) => {
  received = [];
  const response = await post(`${on}/api/enhance`, { text });
  return (await response.json()).text;
};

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

test("an answer without the marks of a whole description is never used", async () => {
  for (const text of ["I could not find it.", "<description>Half a sen"]) {
    reply = answers([{ type: "text", text }]);
    assert.equal(await enhanced("a"), undefined);
  }
});

test("links from the results are kept and invented ones become plain text", async () => {
  reply = answers([
    { type: "text", text: "Let me look for the school." },
    search("s1", "Escola Exemple Vic"),
    results("s1", "https://escola.example/", "https://ca.wikipedia.org/wiki/Exemple_(Vic)"),
    // Citations split the text into several blocks.
    { type: "text", text: "<description>She taught at [Escola Exemple](https://escola.example), " },
    { type: "text", text: "near [Exemple](https://ca.wikipedia.org/wiki/Exemple_(Vic)), and " },
    { type: "text", text: "at [**Invented**](https://invented.example/a_(b)).</description>" },
  ]);
  assert.equal(
    await enhanced("taught at Escola Exemple, Exemple, Invented"),
    "She taught at [Escola Exemple](https://escola.example/), near " +
      "[Exemple](https://ca.wikipedia.org/wiki/Exemple_%28Vic%29), and at **Invented**.",
  );
  const [tool] = received[0].body.tools;
  assert.equal(tool.name, "web_search");
  assert.ok(tool.max_uses <= 5);
});

test("the links of the author survive", () => {
  const draft = "Worked at [Acme *Ltd*](https://acme.example/us). See https://blog.example/ann.";
  const link = "[Acme *Ltd*](https://acme.example/us)";
  const check = (text, found = []) => checkLinks(text, draft, found);
  // The marks may be written in another order, but they read the same.
  assert.deepEqual(parseRichText(check(`At ${link}.`)), parseRichText(`At ${link}.`));
  // Lost, changed and replaced by a wider link from a search.
  assert.equal(check("At Acme Ltd."), "At [Acme Ltd](https://acme.example/us).");
  assert.equal(
    check("At [Acme Ltd](https://acme.example/)."),
    "At [Acme Ltd](https://acme.example/us).",
  );
  assert.equal(
    check("At [the Acme Ltd shop](https://other.example/).", ["https://other.example/"]),
    "At the [Acme Ltd](https://acme.example/us) shop.",
  );
  // An address that was typed as text can become a link.
  const both = "[Acme](https://acme.example/us), [blog](https://blog.example/ann)";
  assert.equal(check(both), both);
});

test("a paused answer is continued, with the results of every part", async () => {
  const first = [search("s1", "One"), results("s1", "https://one.example/"), search("s2", "Two")];
  reply = [
    answers(first, "pause_turn"),
    answers([
      results("s2", "https://two.example/"),
      write("[One](https://one.example/) and [Two](https://two.example/)"),
    ]),
  ];
  assert.equal(
    await enhanced("One, Two"),
    "[One](https://one.example/) and [Two](https://two.example/)",
  );
  assert.equal(received.length, 2);
  const [asked, paused, ...rest] = received[1].body.messages;
  assert.deepEqual(asked, received[0].body.messages[0]);
  assert.equal(paused.role, "assistant");
  assert.deepEqual(paused.content.slice(1), first);
  assert.equal(rest.length, 0);
  assert.deepEqual(received[1].body.tools, received[0].body.tools);
});

test("an answer that never stops pausing is asked for without searching", async () => {
  reply = [
    ...Array.from({ length: 5 }, () => answers([search("s1", "One")], "pause_turn")),
    says("One."),
  ];
  assert.equal(await enhanced("one"), "One.");
  assert.deepEqual(received.at(-1).body.tools, []);
  assert.equal(received.at(-1).body.messages.length, 1);
});

test("a failed search still returns the text", async () => {
  const content = { type: "web_search_tool_result_error", error_code: "unavailable" };
  reply = answers([
    search("s1", "One"),
    { type: "web_search_tool_result", tool_use_id: "s1", content },
    write("At [One](https://one.example/)."),
  ]);
  assert.equal(await enhanced("one"), "At One.");
});

test("when web search is not allowed the text is enhanced without it", async () => {
  const error = { type: "invalid_request_error", message: "Web search is not enabled" };
  reply = [{ status: 400, body: { type: "error", error } }, says("Better.")];
  assert.equal(await enhanced("a"), "Better.");
  assert.equal(received.length, 2);
  assert.deepEqual(received[1].body.tools, []);
});

test("cancelling in the browser also stops the request to Claude", async () => {
  received = [];
  const waiting = new Promise((resolve) => {
    reply = { hangs: resolve };
  });
  const cancel = new AbortController();
  const response = fetch(`${on}/api/enhance`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "a" }),
    signal: cancel.signal,
  });
  const upstream = await waiting;
  const closed = new Promise((resolve) => upstream.on("close", resolve));
  cancel.abort();
  await assert.rejects(response, { name: "AbortError" });
  await closed;
  assert.equal(received.length, 1);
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

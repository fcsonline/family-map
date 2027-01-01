import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanUrl, parseRichText, writeRichText } from "../shared/richText.js";

const run = (text, format = {}) => ({ text, bold: false, italic: false, href: "", ...format });

test("bold, italic and links are read", () => {
  assert.deepEqual(parseRichText("A **b** *c* [d *e*](https://x.org/)"), [
    run("A "),
    run("b", { bold: true }),
    run(" "),
    run("c", { italic: true }),
    run(" "),
    run("d ", { href: "https://x.org/" }),
    run("e", { href: "https://x.org/", italic: true }),
  ]);
});

test("ordinary text stays as it was written", () => {
  ["5 * 3 * 2", "* a list", "a * footnote*", "**open", "[sic] (x)", "C:\\dir", "a\n\nb", "****"].forEach(
    (text) => assert.equal(parseRichText(text).map((part) => part.text).join(""), text),
  );
  assert.ok(parseRichText("5 * 3 * 2").every((part) => !part.italic));
});

test("whatever is written reads back the same", () => {
  const words = ["a", "b*c", "[d]", "\\", " ", "  e ", "f\ng", "**", "(h)", "ñ", "👵"];
  let seed = 7;
  const next = (max) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * max);
  };
  for (let round = 0; round < 3000; round += 1) {
    const runs = Array.from({ length: 1 + next(6) }, () =>
      run(words[next(words.length)], {
        bold: next(2) === 1,
        italic: next(2) === 1,
        href: next(4) === 0 ? "https://x.org/a" : "",
      }),
    );
    const written = writeRichText(runs);
    const read = parseRichText(written);
    assert.equal(
      read.map((part) => part.text).join(""),
      runs.map((part) => part.text).join("").trim(),
      written,
    );
    assert.equal(writeRichText(read), written);
    const marked = (parts, key) =>
      parts.flatMap((part) => (part[key] ? [...part.text.replace(/\s/g, "")] : [])).join("");
    ["bold", "italic", "href"].forEach((key) =>
      assert.equal(marked(read, key), marked(runs, key), written),
    );
  }
});

test("only safe addresses become links", () => {
  assert.equal(cleanUrl("example.org/a b"), "https://example.org/a%20b");
  assert.equal(cleanUrl("ana@example.org"), "mailto:ana@example.org");
  assert.equal(cleanUrl("https://ca.wikipedia.org/wiki/Vic_(Osona)"), "https://ca.wikipedia.org/wiki/Vic_%28Osona%29");
  ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "hello", ""].forEach((url) =>
    assert.equal(cleanUrl(url), "", url),
  );
  assert.ok(parseRichText("[x](javascript:alert)").every((part) => !part.href));
});

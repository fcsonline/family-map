import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import Papa from "papaparse";
import sharp from "sharp";
import { normalizePerson, parsePeopleCsv } from "../shared/people.js";
import { LOCALES, REGIONS } from "../src/events.js";
import { buildFamily } from "../src/family.js";
import { makeTranslate, messages } from "../src/i18n.js";
import { pdfDocument, treeSvg } from "../src/pdfDocument.js";

const require = createRequire(import.meta.url);

const people = [
  { id: "joan", name: "Joan <Puig> & Fills", birth_day: "1880", death_day: "1950-03-02", birth_place: "Roses" },
  { id: "ana", name: "Ana Peña", birth_day: "1885-05", partners: "eve", unions: '[{"partner":"joan","date":"1908-06","place":"Cadaqués"}]' },
  { id: "bob", name: "Bob", birth_day: "1910-01-31", father: "joan", mother: "ana", info: "A **sailor**.\nSee [his ship](https://example.org/ship)." },
  { id: "eve", name: "Eve", avatar_url: "https://example.org/eve.jpg", father: "nobody" },
].map(normalizePerson);
const photos = [
  { id: "a", caption: "Undated", taken_on: "", place: "", tags: [{ person_id: "gone", box: null }] },
  {
    id: "b",
    caption: "At the port",
    taken_on: "summer 1920",
    place: "Roses",
    tags: [
      { person_id: "ana", box: { x: 0.6, y: 0.1, w: 0.2, h: 0.2 } },
      { person_id: "eve", box: null },
      { person_id: "bob", box: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 } },
    ],
  },
];
const build = (options = {}) =>
  pdfDocument({
    family: buildFamily(people),
    photos,
    regions: REGIONS,
    locale: "en-US",
    t: makeTranslate("en-US"),
    now: new Date(2026, 5, 1),
    ...options,
  });

// All the text of a piece of the document, in reading order.
const textOf = (node) => {
  if (node === null || node === undefined || node === false) return "";
  if (typeof node !== "object") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("\n");
  if (node.text !== undefined) return [node.text].flat().map(textOf).join("");
  return [node.stack, node.columns, node.ul, node.table?.body].map(textOf).join("\n");
};
const attached = ({ files }, name) => Buffer.from(files[name].src.split(",")[1], "base64").toString();

const render = async (definition) => {
  const pdfmake = require("pdfmake");
  pdfmake.setUrlAccessPolicy(() => false);
  pdfmake.setLocalAccessPolicy(() => true);
  pdfmake.addFonts(require("pdfmake/fonts/Roboto.js"));
  return pdfmake.createPdf(definition).getBuffer();
};

test("the PDF tells everything that is stored", () => {
  const text = textOf(build().content);
  for (const expected of [
    "Joan <Puig> & Fills",
    "Birth date: 1880",
    "Death date: Mar 2, 1950",
    "Birth place: Roses",
    "Age: 70 years",
    "Father: Joan <Puig> & Fills (1880 – 1950)",
    "Father: nobody (no record)",
    "Partners: Joan <Puig> & Fills (1880 – 1950) (union: Jun 1908 · Cadaqués), Eve",
    "Jun 1908\nUnion with Ana Peña · Cadaqués",
    "Union of Ana Peña and Joan <Puig> & Fills · Cadaqués",
    "Mar 2, 1950\nJoan <Puig> & Fills dies, their parent\nage 40",
    "A sailor.\nSee his ship.",
    "Portrait address (URL): https://example.org/eve.jpg",
    "Photo 1: At the port",
    "Date: summer 1920",
    "In this photo, from left to right: Bob, Ana Peña, Eve (not marked yet)",
    "In this photo: gone (no record)",
    "Missing: Birth date (1): Eve",
    "Eve: the father “nobody” does not exist",
  ]) {
    assert.ok(text.includes(expected), expected);
  }
});

test("the chronology mixes family, photos and history by year", () => {
  const { content } = build();
  const start = content.findIndex((node) => node.outlineId === "pdfChronology");
  const rows = content[start + 1].table.body.map((row) => row.map(textOf).join(" | ").replaceAll("\n", ""));
  const find = (piece) => rows.findIndex((row) => row.includes(piece));
  assert.equal(rows[0], "1880 | Joan <Puig> & Fills is born · Roses");
  assert.ok(find("Titanic") > find("Bob is born"));
  assert.ok(find("summer 1920 | Photo 1 · At the port · Roses") > find("Titanic"));
  assert.equal(find("Undated"), -1);
});

test("the attached CSV files hold the same data", () => {
  const definition = build();
  assert.deepEqual(parsePeopleCsv(attached(definition, "people")), people);
  const rows = Papa.parse(attached(definition, "photos"), { header: true }).data;
  assert.deepEqual(rows.map(({ file, caption }) => [file, caption]), [
    ["#photo-1", "At the port"],
    ["#photo-2", "Undated"],
  ]);
  assert.deepEqual(JSON.parse(rows[0].tags), photos[1].tags);
});

test("every text of the PDF is translated", () => {
  const used = [];
  LOCALES.forEach((locale) => {
    const t = makeTranslate(locale);
    build({ locale, t: (key, values) => used.push(key) && t(key, values) });
  });
  assert.deepEqual([...new Set(used)].filter((key) => messages[key]?.length !== 4), []);
});

test("names cannot break the drawing of the tree", () => {
  const { svg } = treeSvg(buildFamily(people));
  assert.match(svg, /Joan &lt;Puig&gt; &amp; Fills/);
  assert.doesNotMatch(svg, /NaN|undefined/);
});

test("it becomes a PDF, with and without images", async () => {
  const jpeg = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#7a5" } }).jpeg().toBuffer();
  const url = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  const full = await render(
    build({ images: new Map([["b", url]]), portraits: new Map([["ana", url]]) }),
  );
  assert.equal(full.subarray(0, 5).toString(), "%PDF-");
  assert.ok(full.includes("/EmbeddedFile"));
  assert.ok(full.includes("/DCTDecode"));

  const single = buildFamily([normalizePerson({ id: "x", name: "X" })]);
  const small = await render(build({ family: single, photos: [] }));
  assert.equal(small.subarray(0, 5).toString(), "%PDF-");
});

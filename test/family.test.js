import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { normalizePerson, parsePeopleCsv, withUnion } from "../shared/people.js";
import { normalizePhotoDetails } from "../shared/photos.js";
import { historyBetween, lifeEvents, LOCALES, REGIONS } from "../src/events.js";
import { buildFamily, peopleToFill, searchPeople } from "../src/family.js";
import { CARD, layoutFamily } from "../src/familyLayout.js";
import { messages } from "../src/i18n.js";
import { familyStats } from "../src/stats.js";

const person = (id, extra = {}) => normalizePerson({ id, name: id, ...extra });
const sample = buildFamily(parsePeopleCsv(readFileSync("public/people.csv", "utf8")));
const remarried = buildFamily([
  person("dad", { birth_day: "1940-01-01" }),
  person("mum"),
  person("second"),
  person("ann", { father: "dad", mother: "mum", birth_day: "1965-01-01" }),
  person("ben", { father: "dad", mother: "second", birth_day: "1980-01-01" }),
  person("cat", { father: "dad", birth_day: "1990-01-01" }),
  person("loner"),
]);

test("the tree never overlaps cards and keeps children below their parents", () => {
  for (const family of [sample, remarried]) {
    const { positions } = layoutFamily(family);
    assert.equal(positions.size, family.people.length);
    const cards = [...positions.values()];
    cards.forEach((a, index) =>
      cards.slice(index + 1).forEach((b) =>
        assert.ok(
          Math.abs(a.x - b.x) >= CARD.width || Math.abs(a.y - b.y) >= CARD.height,
          "cards overlap",
        ),
      ),
    );
    family.people.forEach((child) =>
      [child.father, child.mother].forEach((id) => {
        if (positions.has(id)) assert.ok(positions.get(id).y < positions.get(child.id).y);
      }),
    );
  }
});

const couple = (name, childNames, extra = {}) => [
  person(`${name}-dad`, extra),
  person(`${name}-mum`),
  ...childNames.map((child) => person(child, { father: `${name}-dad`, mother: `${name}-mum` })),
];
const boxOf = (positions, ids) => {
  const cards = ids.map((id) => positions.get(id));
  const xs = cards.map(({ x }) => x);
  const ys = cards.map(({ y }) => y);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs) + CARD.width,
    top: Math.min(...ys),
    bottom: Math.max(...ys) + CARD.height,
  };
};

test("families that are not related never share the same part of the canvas", () => {
  const families = ["a", "b", "c", "d"].map((name) => [
    ...couple(name, [`${name}1`, `${name}2`, `${name}3`]),
    person(`${name}4`, { father: `${name}1` }),
    person(`${name}5`, { father: `${name}3` }),
  ]);
  // Mixed up on purpose: the order of the records must not matter.
  const people = families[0].flatMap((_person, index) => families.map((list) => list[index]));
  const { positions } = layoutFamily(buildFamily(people));
  const boxes = families.map((list) => boxOf(positions, list.map(({ id }) => id)));
  boxes.forEach((a, index) =>
    boxes.slice(index + 1).forEach((b) => {
      const apart = Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom);
      assert.ok(apart >= 200, `only ${apart} between two unrelated families`);
    }),
  );
});

test("families joined by a marriage stay on their own side", () => {
  const people = [
    ...couple("a", ["a1", "a2", "a3"]),
    ...couple("b", ["b1", "b2", "b3"]),
    person("kid", { father: "a2", mother: "b2" }),
  ];
  const { positions } = layoutFamily(buildFamily(people));
  const a = boxOf(positions, ["a1", "a2", "a3"]);
  const b = boxOf(positions, ["b1", "b2", "b3"]);
  assert.ok(a.right <= b.left || b.right <= a.left, "brothers and sisters are mixed up");
});

test("parents of someone who married in sit right above them", () => {
  const people = [
    ...couple("old", ["son"]),
    person("grandson", { father: "son" }),
    ...couple("new", ["wife", "sister"]),
    person("kid", { father: "grandson", mother: "wife" }),
  ];
  const { positions } = layoutFamily(buildFamily(people));
  assert.equal(positions.get("new-dad").y, positions.get("son").y);
  assert.equal(positions.get("sister").y, positions.get("wife").y);
});

test("any mix of records gets a tree without overlapping cards", () => {
  let seed = 7;
  const random = (limit) => {
    seed = (seed * 48271) % 2147483647;
    return seed % limit;
  };
  for (let round = 0; round < 60; round += 1) {
    // Every third round has loops: people who are their own ancestors.
    const size = 5 + random(40);
    const people = Array.from({ length: size }, (_item, index) => {
      const limit = round % 3 ? index : size;
      const parent = () => (limit && random(3) ? `p${random(limit)}` : "");
      const partners = random(4) ? "" : `p${random(size)}`;
      return person(`p${index}`, { father: parent(), mother: parent(), partners });
    });
    const { positions, lines, meetings } = layoutFamily(buildFamily(people));
    assert.equal(positions.size, size);
    const cards = [...positions.values()];
    cards.forEach((a, index) => {
      assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y));
      cards.slice(index + 1).forEach((b) =>
        assert.ok(Math.abs(a.x - b.x) >= CARD.width || Math.abs(a.y - b.y) >= CARD.height),
      );
    });
    const known = new Set([...positions.keys(), ...meetings.map(({ id }) => id)]);
    assert.ok(lines.every(({ source, target }) => known.has(source) && known.has(target)));
  }
});

test("records that point at themselves do not break the tree", () => {
  const loop = buildFamily([
    person("a", { father: "b" }),
    person("b", { father: "a" }),
    person("c", { father: "c", mother: "ghost" }),
  ]);
  assert.equal(layoutFamily(loop).positions.size, 3);
  assert.ok(loop.issues.some((issue) => issue.role === "mother"));
  loop.descendantsOf("a");
});

test("relatives include half-siblings and every partner", () => {
  const ids = (list) => list.map((entry) => entry.id).sort();
  assert.deepEqual(ids(remarried.relativesOf("ann").siblings), ["ben", "cat"]);
  assert.deepEqual(ids(remarried.relativesOf("dad").partners), ["mum", "second"]);
  assert.deepEqual(ids(remarried.relativesOf("dad").children), ["ann", "ben", "cat"]);
});

test("partners do not need children, and one record is enough", () => {
  const ids = (list) => list.map((entry) => entry.id).sort();
  const family = buildFamily([
    ...couple("a", ["son", "daughter"]),
    person("wife", { partners: " son ; son; wife; ghost" }),
    person("ex", { partners: "son" }),
    person("a-friend", { partners: "a-mum;a-dad" }),
  ]);
  assert.equal(family.byId.get("wife").partners, "son;ghost");
  assert.deepEqual(ids(family.relativesOf("son").partners), ["ex", "wife"]);
  assert.deepEqual(ids(family.relativesOf("wife").partners), ["son"]);
  assert.deepEqual(ids(family.relativesOf("a-dad").partners), ["a-friend", "a-mum"]);
  assert.deepEqual(family.couples.get("a-dad__a-mum").children.length, 2);
  assert.deepEqual(ids(family.partnerOptionsOf("son")), ["a-friend", "daughter", "ex", "wife"]);
  const { positions, meetings } = layoutFamily(family);
  assert.equal(positions.get("wife").y, positions.get("son").y);
  assert.ok(meetings.some(({ partners }) => ids(partners.map((id) => ({ id }))).join() === "son,wife"));
});

test("search ignores accents and capitals", () => {
  const people = [person("1", { name: "Núria Solé" }), person("2", { name: "Joan" })];
  assert.deepEqual(searchPeople(people, "nuria so").map((entry) => entry.id), ["1"]);
});

test("a life only includes what happened while the person lived", () => {
  const family = buildFamily([
    person("a", { birth_day: "1930-05-01", death_day: "1970-02-01" }),
    person("b", { father: "a", birth_day: "1955-01-01" }),
    person("c", { father: "a", birth_day: "1975-01-01" }),
  ]);
  const events = lifeEvents(family.byId.get("a"), family, REGIONS, "en-US");
  assert.equal(events[0].kind, "born");
  assert.equal(events.at(-1).kind, "died");
  assert.deepEqual(
    events.filter((event) => event.kind === "childBorn").map((event) => event.person.id),
    ["b"],
  );
  const titles = events.map((event) => event.title);
  assert.ok(titles.includes("First people on the Moon"));
  assert.ok(!titles.includes("Barcelona Olympic Games"));
  assert.ok(!titles.includes("The Titanic sinks"));
});

test("the quick editor finds the people who lack a detail", () => {
  const full = { birth_day: "1940", birth_place: "Vic", avatar_url: "a.png", info: "Baker" };
  const people = [
    person("full", full),
    person("undated", { ...full, birth_day: "" }),
    person("faceless", { ...full, avatar_url: "" }),
  ];
  const ids = (detail) => peopleToFill(people, detail).map(({ id }) => id);
  assert.deepEqual(ids("any"), ["undated", "faceless"]);
  assert.deepEqual(ids("birthDate"), ["undated"]);
  assert.deepEqual(ids("description"), []);
  assert.equal(ids("all").length, 3);
});

test("every text and event exists in all languages", () => {
  Object.entries(messages).forEach(([key, texts]) => {
    assert.equal(texts.length, LOCALES.length, key);
    const variables = texts.map((text) => (text.match(/\{\w+\}/g) || []).sort().join());
    assert.equal(new Set(variables).size, 1, key);
    assert.ok(texts.every(Boolean), key);
  });
  LOCALES.forEach((locale) =>
    historyBetween(0, 3000, REGIONS, locale).forEach((event) => {
      assert.ok(event.title);
      assert.match(event.article?.url || "", /^https:\/\/(en|es|ca|pt)\.wikipedia\.org\/wiki\/.+/, event.title);
    }),
  );
});

test("photo tags are kept inside the picture, one per person", () => {
  const { tags } = normalizePhotoDetails({
    tags: [
      { person_id: "a", box: { x: 0.9, y: -1, w: 0.5, h: 0.2 } },
      { person_id: "a", box: null },
      { person_id: "" },
    ],
  });
  assert.equal(tags.length, 1);
  if (tags[0].box) {
    const { x, y, w, h } = tags[0].box;
    assert.ok(x >= 0 && y >= 0 && x + w <= 1.0001 && y + h <= 1.0001);
  }
});

test("family stats add up", () => {
  const family = buildFamily([
    person("old", { name: "Joan A", birth_day: "1900-06-01", death_day: "1980-05-01", birth_place: "Vic" }),
    person("kid", { name: "joan B", father: "old", birth_day: "1925-01-01", death_day: "1985-01-01", birth_place: "vic" }),
    person("now", { name: "Pau", father: "kid", mother: "mum", birth_day: "1990-01-01", info: "x" }),
    person("mum", { name: "Mar" }),
  ]);
  const tag = (id) => ({ person_id: id, box: null });
  const stats = familyStats(family, [
    { tags: [tag("now"), tag("kid")] },
    { tags: [tag("now")] },
    { tags: [tag("gone")] },
  ]);
  assert.deepEqual(
    [stats.people, stats.living, stats.generations, stats.couples, stats.photos],
    [4, 1, 3, 1, 2],
  );
  assert.equal(stats.averageAge, 70); // 79 and 60
  assert.equal(stats.longestLife.person.id, "old");
  assert.deepEqual([stats.mostPhotographed.person.id, stats.mostPhotographed.count], ["now", 2]);
  assert.equal(stats.decades.length, 10);
  assert.deepEqual(stats.places, [{ label: "Vic", count: 2 }]);
  assert.deepEqual(stats.names, [{ label: "Joan", count: 2 }]);
  assert.equal(stats.missing.description.length, 3);

  const empty = familyStats(buildFamily([]), []);
  assert.deepEqual([empty.people, empty.generations, empty.decades.length], [0, 0, 0]);
  const loop = buildFamily([person("a", { father: "b" }), person("b", { father: "a" })]);
  assert.ok(familyStats(loop, []).generations > 0);
});

test("a union is known from either record, only while the two are a couple", () => {
  const unions = (partner, date, place = "") => JSON.stringify([{ partner, date, place }]);
  const people = [
    person("dad", { birth_day: "1940", unions: unions("mum", "1964-05-02", "Roses") }),
    person("mum", { birth_day: "1942" }),
    person("kid", { father: "dad", mother: "mum", unions: unions("friend", "1990") }),
    person("friend"),
  ];
  const family = buildFamily(people);
  assert.equal(family.unionOf("mum", "dad").place, "Roses");
  assert.equal(family.unionOf("kid", "friend"), null);
  assert.equal(family.unions.length, 1);
  const event = lifeEvents(family.byId.get("mum"), family, [], "en-US").find(
    ({ kind }) => kind === "union",
  );
  assert.deepEqual([event.year, event.age, event.person.id], [1964, 22, "dad"]);

  const changed = withUnion(people[0], "mum", { date: "1965", place: "" });
  assert.equal(buildFamily([changed, ...people.slice(1)]).unionOf("dad", "mum").date, "1965");
  assert.equal(withUnion(changed, "mum", { date: "", place: "" }).unions, "");
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parsePeopleCsv, slugifyId } from "../shared/people.js";
import { formatDate, getAgeYears, getLifeRange, getYearFromDate, isBefore, isIsoDate } from "../src/dates.js";
import { alignGenerations, buildPartnerGroups } from "../src/familyLayout.js";

test("CSV import accepts the sample file and rejects files it cannot trust", () => {
  const sample = readFileSync(new URL("../public/people.csv", import.meta.url), "utf8");
  assert.equal(parsePeopleCsv(sample).length, 16);
  assert.equal(parsePeopleCsv("\ufeffid;name\r\na;Ana\r\n;\r\n").length, 1);
  const rejects = (text, code) =>
    assert.throws(() => parsePeopleCsv(text), { code });
  rejects("garbage\nnothing", "columns");
  rejects("", "columns");
  rejects("id,name\n", "empty");
  rejects("id,name\na,Ana\n,Bob", "missing-id");
  rejects("id,name\na,Ana\na,Bob", "duplicate-id");
  rejects('id,name\na,"Ana\nb,Bob', "malformed");
  rejects("id,name,unions\na,Ana,1965 in Roses", "unions");
});

test("generated IDs keep accented letters", () => {
  assert.equal(slugifyId("Núria Pérez"), "nuria-perez");
});

test("partial dates are valid and compared by what they state", () => {
  assert.ok(["1865", "1865-03", "1865-03-21"].every(isIsoDate));
  assert.ok(!["1865-13", "21/3/1865", "about 1865"].some(isIsoDate));
  assert.ok(isBefore("1864", "1865-03-21"));
  assert.ok(!isBefore("1865", "1865-03-21"));
});

test("dates do not depend on the time zone", () => {
  const original = process.env.TZ;
  for (const zone of ["America/New_York", "Europe/Madrid", "Pacific/Auckland"]) {
    process.env.TZ = zone;
    assert.equal(formatDate("1940-03-04", "en-US"), "Mar 4, 1940");
    assert.equal(formatDate("1890-03-04", "en-US"), "Mar 4, 1890");
    assert.equal(formatDate("1865", "en-US"), "1865");
    assert.equal(formatDate("1960-04", "en-US"), "Apr 1960");
    assert.equal(getYearFromDate("1900-01-01"), 1900);
    assert.equal(getAgeYears("1900-01-01", "1950-01-01"), 50);
    assert.equal(getAgeYears("1900-01-02", "1950-01-01"), 49);
  }
  if (original === undefined) delete process.env.TZ;
  else process.env.TZ = original;
  assert.equal(formatDate("unknown", "en-US"), "unknown");
  assert.equal(getAgeYears("", ""), null);
});

const couples = (...pairs) =>
  new Map(pairs.map((partners) => [partners.join("__"), { id: partners.join("__"), partners }]));

test("following someone goes from their birth to their death, or today", () => {
  const range = (birth_day, death_day = "") => getLifeRange({ birth_day, death_day }, 2026);
  assert.deepEqual(range("1940-03-04", "2005"), { min: 1940, max: 2005 });
  assert.deepEqual(range("1990"), { min: 1990, max: 2026 });
  assert.deepEqual(range("1850"), { min: 1850, max: 1940 });
  assert.equal(range(""), null);
});

test("remarried people appear once, next to their partners", () => {
  assert.deepEqual(buildPartnerGroups(couples(["a", "b"]))[0].members, ["a", "b"]);
  const two = buildPartnerGroups(couples(["a", "p"], ["b", "p"]));
  assert.deepEqual(two.map((group) => group.members), [["a", "p", "b"]]);
  const three = buildPartnerGroups(couples(["a", "p"], ["b", "p"], ["c", "p"], ["p"]));
  assert.deepEqual(three[0].members, ["a", "p", "b", "c"]);
  assert.equal(three[0].couples.length, 4);
});

test("children stay below a parent who remarried into a later generation", () => {
  const people = new Map(
    [
      { id: "p" }, { id: "w1" }, { id: "w2", father: "g" }, { id: "g", father: "gg" },
      { id: "gg" }, { id: "kid", father: "p", mother: "w1" },
    ].map((person) => [person.id, person]),
  );
  const base = new Map([["p", 0], ["w1", 0], ["w2", 2], ["g", 1], ["gg", 0], ["kid", 1]]);
  const groups = buildPartnerGroups(couples(["p", "w1"], ["p", "w2"]));
  const result = alignGenerations(people, groups, base);
  assert.equal(result.get("p"), 2);
  assert.equal(result.get("kid"), 3);
  const impossible = buildPartnerGroups(couples(["p", "kid"]));
  assert.deepEqual(alignGenerations(people, impossible, base), base);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizePerson } from "../shared/people.js";
import { comingUp } from "../src/comingUp.js";
import { buildFamily } from "../src/family.js";

const person = (id, birth_day = "", extra = {}) =>
  normalizePerson({ id, name: id, birth_day, ...extra });
const union = (partner, date) => JSON.stringify([{ partner, date }]);
const at = (year, month, day, hour = 12) => new Date(year, month - 1, day, hour);
const list = (people, now) =>
  comingUp(buildFamily(people), now).months.flatMap(({ events }) =>
    events.map(({ kind, date, years, people: who, isToday }) =>
      [kind, who.map(({ id }) => id).join("+"), date, years, ...(isToday ? ["today"] : [])].join(" "),
    ),
  );

test("in December, January comes next", () => {
  const people = [
    person("jan", "1990-01-05"),
    person("dec", "1980-12-20"),
    person("past", "1970-12-09"),
    person("now", "2000-12-10"),
  ];
  assert.deepEqual(list(people, at(2026, 12, 10)), [
    "birthday now 2026-12-10 26 today",
    "birthday dec 2026-12-20 46",
    "birthday jan 2027-01-05 37",
    "birthday past 2027-12-09 57",
  ]);
  const { months } = comingUp(buildFamily(people), at(2026, 12, 10));
  assert.deepEqual(
    months.map(({ month, events }) => [month, events.length]),
    [["2026-12", 2], ["2027-01", 1], ["2027-12", 1]],
  );
});

test("29 February is on the 28th in years without it", () => {
  const people = [person("leap", "2000-02-29")];
  assert.deepEqual(list(people, at(2027, 1, 1)), ["birthday leap 2027-02-28 27"]);
  assert.deepEqual(list(people, at(2027, 2, 28)), ["birthday leap 2027-02-28 27 today"]);
  assert.deepEqual(list(people, at(2027, 3, 1)), ["birthday leap 2028-02-29 28"]);
  assert.deepEqual(list(people, at(2028, 2, 28)), ["birthday leap 2028-02-29 28"]);
  assert.deepEqual(list(people, at(2028, 2, 29)), ["birthday leap 2028-02-29 28 today"]);
});

test("today is the viewer's day, and stored dates do not move", () => {
  const original = process.env.TZ;
  const people = [person("eve", "1990-12-31"), person("new", "1990-01-01")];
  const now = new Date("2027-01-01T03:00:00Z");
  try {
    process.env.TZ = "America/New_York"; // Still 31 December.
    assert.deepEqual(list(people, now), [
      "birthday eve 2026-12-31 36 today",
      "birthday new 2027-01-01 37",
    ]);
    for (const zone of ["Europe/Madrid", "Pacific/Auckland"]) {
      process.env.TZ = zone;
      assert.deepEqual(list(people, now), [
        "birthday new 2027-01-01 37 today",
        "birthday eve 2027-12-31 37",
      ]);
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test("a union on one or both records is one anniversary, while both live", () => {
  const ann = (extra) => person("ann", "1960-03-01", { partners: "bob", ...extra });
  const bob = (extra) => person("bob", "1961-04-01", extra);
  const anniversaries = (people) =>
    list(people, at(2027, 1, 1)).filter((line) => line.startsWith("anniversary"));
  const expected = ["anniversary ann+bob 2027-06-12 42"];
  const ofAnn = { unions: union("bob", "1985-06-12") };
  const ofBob = { unions: union("ann", "1985-06-12") };
  assert.deepEqual(anniversaries([ann(ofAnn), bob()]), expected);
  assert.deepEqual(anniversaries([ann(), bob(ofBob)]), expected);
  assert.deepEqual(anniversaries([ann(ofAnn), bob(ofBob)]), expected);
  assert.deepEqual(anniversaries([ann(ofAnn), bob({ death_day: "2020" })]), []);
  assert.deepEqual(anniversaries([ann({ unions: union("bob", "1985-06") }), bob()]), []);
});

test("only full dates of living people count, and the rest is told", () => {
  const family = buildFamily([
    person("full", "1990-05-01"),
    person("year", "1990"),
    person("month", "1990-05"),
    person("impossible", "1990-02-31"),
    person("unknown"),
    person("dead", "1990-05-01", { death_day: "2020-01-01" }),
    person("dead-unknown", "", { death_day: "2020" }),
    person("ancient", "1850"),
  ]);
  const { months, leftOut } = comingUp(family, at(2027, 1, 1));
  assert.deepEqual(months.flatMap(({ events }) => events.map((e) => e.people[0].id)), ["full"]);
  assert.equal(leftOut, 4);
  assert.deepEqual(comingUp(buildFamily([]), at(2027, 1, 1)), { months: [], leftOut: 0 });
});

test("the day of birth itself and dates to come are not anniversaries", () => {
  const people = [person("born", "2027-01-01"), person("unborn", "2027-08-01")];
  assert.deepEqual(list(people, at(2027, 1, 1)), []);
  assert.deepEqual(list(people, at(2027, 1, 2)), ["birthday born 2028-01-01 1"]);
});

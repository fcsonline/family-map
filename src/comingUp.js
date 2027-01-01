import { getLife, isFullDate } from "./dates.js";

// Numbers taken from the text itself, so no time zone can move the day. Null
// unless the date is complete and exists in the calendar.
const readDate = (value) => {
  if (!isFullDate(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const isReal =
    month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
  return isReal ? { year, month, day } : null;
};

const pad = (value, length = 2) => String(value).padStart(length, "0");
const isLeapYear = (year) => new Date(Date.UTC(year, 2, 0)).getUTCDate() === 29;

// The day it is celebrated that year: 29 February moves to the 28th when the
// year has no such day.
const dayInYear = ({ month, day }, year) =>
  `${pad(year, 4)}-${pad(month)}-${pad(month === 2 && day === 29 && !isLeapYear(year) ? 28 : day)}`;

// Birthdays and union anniversaries of living people in the next 12 months,
// today included, soonest first. Each one comes once, as it is yearly.
export const comingUp = (family, now = new Date()) => {
  const thisYear = now.getFullYear();
  const today = `${pad(thisYear, 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const isAlive = (person) => getLife(person, thisYear).isAlive;

  const events = [];
  const add = (kind, value, people) => {
    const start = readDate(value);
    if (!start) return;
    const year = dayInYear(start, thisYear) < today ? thisYear + 1 : thisYear;
    const years = year - start.year;
    // The day itself is not an anniversary, nor is a date still to come.
    if (years < 1) return;
    const date = dayInYear(start, year);
    events.push({ kind, date, years, people, isToday: date === today });
  };
  family.people
    .filter(isAlive)
    .forEach((person) => add("birthday", person.birth_day, [person]));
  family.unions.forEach((union) => {
    const partners = union.partners.map((id) => family.byId.get(id));
    if (partners.every(isAlive)) add("anniversary", union.date, partners);
  });
  events.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      b.kind.localeCompare(a.kind) || // Birthdays first.
      a.people[0].name.localeCompare(b.people[0].name),
  );

  const months = [];
  events.forEach((event) => {
    const month = event.date.slice(0, 7);
    if (months.at(-1)?.month !== month) months.push({ month, events: [] });
    months.at(-1).events.push(event);
  });

  // Without a birth date nobody can tell who is alive: count those who have no
  // death date.
  const leftOut = family.people.filter(
    (person) =>
      !readDate(person.birth_day) &&
      (isAlive(person) || (!person.death_day && getLife(person, thisYear).birth === null)),
  ).length;
  return { months, leftOut };
};

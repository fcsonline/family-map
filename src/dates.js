// Date-only ISO values are parsed by JavaScript as UTC, so they must be read
// back as UTC or they shift by a day depending on the viewer's time zone.
const isoDatePattern = /^\d{4}(-\d{2}(-\d{2})?)?$/;

const getDateParts = (value) => {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  if (typeof value === "string" && isoDatePattern.test(value.trim())) {
    return {
      year: parsed.getUTCFullYear(),
      month: parsed.getUTCMonth(),
      day: parsed.getUTCDate(),
    };
  }
  return {
    year: parsed.getFullYear(),
    month: parsed.getMonth(),
    day: parsed.getDate(),
  };
};

export const isFullDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);
export const isIsoDate = (value) => isoDatePattern.test(value) && getDateParts(value) !== null;

// Compares only what both dates state: "1865" is not before "1865-03-01".
export const isBefore = (left, right) => {
  const length = Math.min(left.length, right.length);
  return left.slice(0, length) < right.slice(0, length);
};

export const formatDate = (value, locale) => {
  if (!value) return "";
  const parts = getDateParts(value);
  if (!parts) return value;
  const date = new Date(0);
  date.setUTCFullYear(parts.year, parts.month, parts.day);
  // Show only what is known: "1865" is a year, not January 1.
  const [, month, day] = value.trim().match(isoDatePattern) || [null, true, true];
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: month && "short",
    day: day && "numeric",
    timeZone: "UTC",
  }).format(date);
};

export const getAgeYears = (birthDate, endDate) => {
  const start = getDateParts(birthDate);
  const end = getDateParts(endDate || new Date());
  if (!start || !end) return null;
  let years = end.year - start.year;
  if (
    end.month < start.month ||
    (end.month === start.month && end.day < start.day)
  ) {
    years -= 1;
  }
  return years >= 0 ? years : null;
};

export const getYearFromDate = (value) => getDateParts(value)?.year ?? null;

const OLDEST_PLAUSIBLE_AGE = 110;

// Years someone lived. People without a death date count as alive unless that
// would make them implausibly old.
export const getLife = (person, currentYear = new Date().getFullYear()) => {
  const birth = getYearFromDate(person.birth_day);
  const death = getYearFromDate(person.death_day);
  const isDeceased = Boolean(person.death_day);
  const isAlive =
    !isDeceased && birth !== null && currentYear - birth <= OLDEST_PLAUSIBLE_AGE;
  const end = death ?? (isAlive ? currentYear : null);
  return { birth, death, isDeceased, isAlive, end };
};

// The years to travel through when following one person, from their birth to
// their death, or to today. Null when their birth is unknown.
export const getLifeRange = (person, currentYear = new Date().getFullYear()) => {
  const { birth, end } = getLife(person, currentYear);
  if (birth === null) return null;
  return { min: birth, max: Math.max(birth, end ?? Math.min(birth + 90, currentYear)) };
};

export const formatLifespan = (person) => {
  const { birth, death, isDeceased, isAlive } = getLife(person);
  if (birth === null && !isDeceased) return "";
  if (isAlive) return String(birth);
  return `${birth ?? "?"} – ${death ?? "?"}`;
};

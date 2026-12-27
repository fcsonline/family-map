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

export const formatDate = (value, locale) => {
  if (!value) return "";
  const parts = getDateParts(value);
  if (!parts) return value;
  const date = new Date(0);
  date.setUTCFullYear(parts.year, parts.month, parts.day);
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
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

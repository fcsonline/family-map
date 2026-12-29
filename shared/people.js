// Data rules shared by the browser app and the API server.
import Papa from "papaparse";

export const PERSON_FIELDS = [
  "id",
  "name",
  "birth_day",
  "death_day",
  "birth_place",
  "father",
  "mother",
  "partners",
  "unions",
  "avatar_url",
  "info",
];

const normalizeId = (value) => (value ? value.trim() : "");

// Partners are stored as text, their IDs separated by semicolons: "ann;eve".
export const splitIds = (value) => [
  ...new Set((value || "").split(";").map(normalizeId).filter(Boolean)),
];
export const joinIds = (ids) => ids.join(";");

// Unions tell when and where someone joined a partner. They are stored as JSON:
// [{"partner":"ann","date":"1965-06-12","place":"Roses"}]. Null if unreadable.
const parseUnions = (value) => {
  if (!value?.trim()) return [];
  try {
    const list = JSON.parse(value);
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
};
const unionText = (value) => String(value ?? "").trim();
export const readUnions = (value) => {
  const seen = new Set();
  return (parseUnions(value) || [])
    .map((union) => ({
      partner: unionText(union?.partner),
      date: unionText(union?.date),
      place: unionText(union?.place),
    }))
    .filter(({ partner, date, place }) => {
      if (!partner || seen.has(partner) || (!date && !place)) return false;
      seen.add(partner);
      return true;
    });
};
export const writeUnions = (unions) => (unions.length ? JSON.stringify(unions) : "");

// The same person with these details of their union; empty details remove it.
export const withUnion = (person, partner, details) => ({
  ...person,
  unions: writeUnions([
    ...readUnions(person.unions).filter((union) => union.partner !== partner),
    ...(details?.date || details?.place
      ? [{ partner, date: details.date, place: details.place }]
      : []),
  ]),
});

export const normalizePerson = (row) => ({
  id: normalizeId(row.id),
  name: row.name?.trim() || "Unknown",
  birth_day: row.birth_day?.trim() || "",
  death_day: row.death_day?.trim() || "",
  birth_place: row.birth_place?.trim() || "",
  father: normalizeId(row.father),
  mother: normalizeId(row.mother),
  partners: joinIds(splitIds(row.partners).filter((id) => id !== normalizeId(row.id))),
  unions: writeUnions(
    readUnions(row.unions).filter(({ partner }) => partner !== normalizeId(row.id)),
  ),
  avatar_url: row.avatar_url?.trim() || "",
  info: row.info?.trim() || "",
});

export const slugifyId = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// `code` is one of: columns, malformed, empty, missing-id, duplicate-id, unions.
export class CsvImportError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "CsvImportError";
    this.code = code;
  }
}

// Throws instead of returning partial data: imports replace everything, so a
// file we cannot fully understand must never reach the database.
export const parsePeopleCsv = (text) => {
  const parsed = Papa.parse(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim(),
  });
  const columns = parsed.meta.fields || [];
  if (!columns.includes("id") || !columns.includes("name")) {
    throw new CsvImportError("columns", "The CSV needs id and name columns");
  }
  if (parsed.errors.some((error) => error.type === "Quotes")) {
    throw new CsvImportError("malformed", "The CSV has unbalanced quotes");
  }
  if (parsed.data.some((row) => parseUnions(row.unions) === null)) {
    throw new CsvImportError("unions", "The unions column has unreadable values");
  }
  const people = parsed.data.map(normalizePerson);
  if (!people.length) {
    throw new CsvImportError("empty", "The CSV has no people");
  }
  if (people.some((person) => !person.id)) {
    throw new CsvImportError("missing-id", "Every row needs an id");
  }
  if (new Set(people.map((person) => person.id)).size !== people.length) {
    throw new CsvImportError("duplicate-id", "The CSV has repeated ids");
  }
  return people;
};

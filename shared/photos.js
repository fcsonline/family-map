// Photo rules shared by the browser app and the API server.
// A tag says a person is in the photo. Its box holds fractions (0-1) of the
// image size, or null when we know they are in it but not where.
const text = (value) => (typeof value === "string" ? value.trim() : "");

const normalizeBox = (box) => {
  const numbers = ["x", "y", "w", "h"].map((key) => box?.[key]);
  if (!numbers.every((value) => typeof value === "number" && Number.isFinite(value))) {
    return null;
  }
  const clamp = (value, max) => Math.min(Math.max(value, 0), max);
  const w = clamp(numbers[2], 1);
  const h = clamp(numbers[3], 1);
  if (!w || !h) return null;
  return { x: clamp(numbers[0], 1 - w), y: clamp(numbers[1], 1 - h), w, h };
};

export const normalizeTags = (tags) => {
  const byPerson = new Map();
  (Array.isArray(tags) ? tags : []).forEach((tag) => {
    const personId = text(tag?.person_id);
    if (personId) byPerson.set(personId, { person_id: personId, box: normalizeBox(tag.box) });
  });
  return [...byPerson.values()];
};

export const normalizePhotoDetails = (photo) => ({
  caption: text(photo?.caption),
  taken_on: text(photo?.taken_on),
  place: text(photo?.place),
  tags: normalizeTags(photo?.tags),
});

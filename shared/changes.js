// The log of recent changes, shared by the browser app and the API server.
// A change is { kind, at, person_id, name } plus, depending on its kind:
// `fields` (what was edited), `photo_id` and `count` (photos or people).
import { PERSON_FIELDS, normalizePerson } from "./people.js";
import { normalizePhotoDetails } from "./photos.js";

export const KEPT_CHANGES = 50;
const MERGE_WINDOW = 10 * 60 * 1000;

const differing = (fields, before, after) =>
  fields.filter((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]));

// These return null when nothing has changed.
export const personSaved = (stored, saved) => {
  const change = { person_id: saved.id, name: saved.name };
  if (!stored) return { kind: "person-added", ...change };
  const fields = differing(PERSON_FIELDS, normalizePerson(stored), saved);
  return fields.length ? { kind: "person-edited", ...change, fields } : null;
};

export const personDeleted = (stored) =>
  stored ? { kind: "person-deleted", person_id: stored.id, name: stored.name } : null;

export const peopleImported = (count) => ({
  kind: "people-imported",
  person_id: "",
  name: "",
  count,
});

// The person a photo is listed under: the first one tagged in it.
export const photoPersonId = (...photos) =>
  photos.map((photo) => photo?.tags?.[0]?.person_id).find(Boolean) || "";

export const photoAdded = (photo, name = "") => ({
  kind: "photo-added",
  photo_id: photo.id,
  person_id: photoPersonId(photo),
  name,
  count: 1,
});

export const photoSaved = (stored, saved, name = "") => {
  const before = normalizePhotoDetails(stored);
  const fields = differing(Object.keys(before), before, normalizePhotoDetails(saved));
  if (!fields.length) return null;
  const person_id = photoPersonId(saved, stored);
  return { kind: "photo-edited", photo_id: saved.id, person_id, name, fields };
};

export const photoDeleted = (stored, name = "") =>
  stored
    ? { kind: "photo-deleted", photo_id: stored.id, person_id: photoPersonId(stored), name }
    : null;

// Joins a change to the latest one when they are steps of the same task, such
// as tagging face after face, so they do not push everything else off the list.
// Null when they are separate changes.
export const mergeChanges = (last, next) => {
  if (!last || Date.parse(next.at) - Date.parse(last.at) > MERGE_WINDOW) return null;
  if (next.kind === "photo-added") {
    return last.kind === next.kind && last.person_id === next.person_id
      ? { ...next, count: last.count + next.count }
      : null;
  }
  const [subject, action] = next.kind.split("-");
  const key = subject === "photo" ? "photo_id" : "person_id";
  if (action !== "edited" || last[key] !== next[key]) return null;
  if (last.kind === `${subject}-added`) {
    // Keep who the photo was added to, even if the tags are now others.
    return subject === "photo" ? { ...last, at: next.at } : { ...last, at: next.at, name: next.name };
  }
  if (last.kind !== next.kind) return null;
  return { ...next, fields: [...new Set([...last.fields, ...next.fields])] };
};

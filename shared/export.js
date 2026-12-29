// The export ZIP, built the same way in the browser app and the API server:
//   people.csv   everyone; this is the file the import accepts
//   photos.csv   caption, date, place and tagged people of each photo
//   photos/      the photos
//   portraits/   the portraits stored with the app
import { makeZip } from "client-zip";
import Papa from "papaparse";
import { PERSON_FIELDS, slugifyId } from "./people.js";

const PHOTO_FIELDS = ["file", "caption", "taken_on", "place", "people", "tags"];

export const peopleCsv = (people) => Papa.unparse({ fields: PERSON_FIELDS, data: people });
export const photosCsv = (rows) => Papa.unparse({ fields: PHOTO_FIELDS, data: rows });

// `names` maps the ID of each person to their name.
export const photoRow = ({ caption, taken_on, place, tags }, file, names) => ({
  file,
  caption,
  taken_on,
  place,
  people: tags.map((tag) => names.get(tag.person_id) || tag.person_id).join("; "),
  tags: JSON.stringify(tags),
});

const makeNamer = (folder) => {
  const used = new Set();
  return (label, extension) => {
    const base = slugifyId(label).slice(0, 80) || "unnamed";
    let name = base;
    for (let count = 2; used.has(name); count += 1) name = `${base}-${count}`;
    used.add(name);
    return `${folder}/${name}.${extension}`;
  };
};

const EXTENSIONS = { "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" };

const readPortrait = async (url, readImage) => {
  if (!url.startsWith("data:")) return { input: await readImage(url), extension: "jpg" };
  try {
    const input = await (await fetch(url)).blob();
    return { input, extension: EXTENSIONS[input.type] || "jpg" };
  } catch {
    return { input: null };
  }
};

// `readImage(url)` gives the bytes of a stored image, or null when there is no
// such file. Images are read one by one, while the ZIP is being written.
async function* exportFiles(people, photos, readImage) {
  const namePortrait = makeNamer("portraits");
  for (const { id, avatar_url: url } of people) {
    if (!url) continue;
    const { input, extension } = await readPortrait(url, readImage);
    if (input) yield { name: namePortrait(id, extension), input };
  }

  const names = new Map(people.map((person) => [person.id, person.name]));
  const namePhoto = makeNamer("photos");
  const rows = [];
  for (const photo of photos) {
    const first = photo.tags[0]?.person_id || "";
    const input = await readImage(photo.url);
    const file = input ? namePhoto(names.get(first) || first, "jpg") : "";
    if (input) yield { name: file, input };
    rows.push(photoRow(photo, file, names));
  }

  // Last, so a photo whose file is missing is listed with an empty `file`.
  yield { name: "photos.csv", input: photosCsv(rows) };
  yield { name: "people.csv", input: peopleCsv(people) };
}

export const EXPORT_FILENAME = "family-map.zip";

export const makeExportZip = (people, photos, readImage) =>
  makeZip(exportFiles(people, photos, readImage));

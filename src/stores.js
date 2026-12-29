// The two places data can live. Both stores offer the same functions.
import {
  KEPT_CHANGES,
  mergeChanges,
  peopleImported,
  personDeleted,
  personSaved,
  photoAdded,
  photoDeleted,
  photoPersonId,
  photoSaved,
} from "../shared/changes.js";
import { makeExportZip } from "../shared/export.js";
import {
  CsvImportError,
  normalizePerson,
  parsePeopleCsv,
} from "../shared/people.js";
import { normalizePhotoDetails } from "../shared/photos.js";
import { apiUrl, withBasePath } from "./config";
import { shrinkImage, toDataUrl } from "./images";

const request = async (path, options) => {
  const response = await fetch(apiUrl(path), options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(body.error || `Request failed (${response.status})`);
    error.code = body.code;
    throw error;
  }
  return response;
};
const requestJson = async (path, options) => (await request(path, options)).json();
const jsonBody = (method, value) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(value),
});
const formBody = (fields) => {
  const body = new FormData();
  Object.entries(fields).forEach(([key, value]) => body.append(key, value));
  return { method: "POST", body };
};

export const apiStore = {
  loadPeople: async () => (await requestJson("/api/people")).map(normalizePerson),
  loadPhotos: () => requestJson("/api/photos"),
  savePerson: async (person) =>
    normalizePerson(
      await requestJson(
        `/api/people/${encodeURIComponent(person.id)}`,
        jsonBody("PUT", person),
      ),
    ),
  deletePerson: (id) => request(`/api/people/${encodeURIComponent(id)}`, { method: "DELETE" }),
  importPeople: async (file) => {
    try {
      await request("/api/import?mode=replace", formBody({ file }));
    } catch (error) {
      throw error.code ? new CsvImportError(error.code, error.message) : error;
    }
  },
  exportData: async () => (await request("/api/export")).blob(),
  uploadPortrait: async (blob, name) =>
    (
      await requestJson(
        "/api/uploads",
        formBody({ name, file: new File([blob], "portrait.jpg", { type: blob.type }) }),
      )
    ).url,
  addPhoto: (file, personId) =>
    requestJson("/api/photos", formBody({ person_id: personId, file })),
  updatePhoto: (photo) => requestJson(`/api/photos/${photo.id}`, jsonBody("PUT", photo)),
  deletePhoto: (id) => request(`/api/photos/${id}`, { method: "DELETE" }),
  loadChanges: () => requestJson("/api/changes"),
  loadFeatures: () => requestJson("/api/features"),
  enhanceText: async (details, signal) =>
    (await requestJson("/api/enhance", { ...jsonBody("POST", details), signal })).text,
};

let connection = null;
const openDb = () => {
  connection ||= new Promise((resolve, reject) => {
    const opening = indexedDB.open("family-map", 3);
    opening.onupgradeneeded = () => {
      const db = opening.result;
      ["people", "photos"].forEach((name) => {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
      });
      if (!db.objectStoreNames.contains("changes")) {
        db.createObjectStore("changes", { keyPath: "id", autoIncrement: true });
      }
    };
    opening.onblocked = () => {
      const error = new Error("Another tab is using an older version");
      error.code = "blocked";
      reject(error);
    };
    opening.onsuccess = () => {
      const db = opening.result;
      const forget = () => {
        connection = null;
      };
      db.onclose = forget;
      db.onversionchange = () => {
        db.close();
        forget();
      };
      resolve(db);
    };
    opening.onerror = () => reject(opening.error);
  });
  connection.catch(() => {
    connection = null;
  });
  return connection;
};

const readAll = async (name) => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const reading = db.transaction(name).objectStore(name).getAll();
    reading.onsuccess = () => resolve(reading.result);
    reading.onerror = () => reject(reading.error);
  });
};

// Runs `work` in one transaction: either all of its changes are kept or none.
const write = async (work) => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["people", "photos", "changes"], "readwrite");
    let result;
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
    result = work(
      transaction.objectStore("people"),
      transaction.objectStore("photos"),
      transaction.objectStore("changes"),
    );
  });
};

// Reads one record inside a `write`; `use` gets undefined when there is none.
const find = (records, id, use) => {
  records.get(id).onsuccess = (event) => use(event.target.result);
};

const logChange = (changes, change) => {
  if (!change) return;
  const next = { ...change, at: new Date().toISOString() };
  changes.openCursor(null, "prev").onsuccess = (event) => {
    const last = event.target.result?.value;
    const merged = mergeChanges(last, next);
    if (merged) {
      changes.put({ ...merged, id: last.id });
      return;
    }
    changes.add(next).onsuccess = ({ target }) =>
      changes.delete(IDBKeyRange.upperBound(target.result - KEPT_CHANGES));
  };
};

const replacePeople = (list, change = null) =>
  write((people, _photos, changes) => {
    people.clear();
    list.forEach((person) => people.put(person));
    logChange(changes, change);
  });

const readPhotos = async () =>
  (await readAll("photos")).sort((left, right) =>
    left.created_at.localeCompare(right.created_at),
  );

const objectUrls = new Map();
const toPhoto = ({ blob, ...photo }) => {
  if (!objectUrls.has(photo.id)) objectUrls.set(photo.id, URL.createObjectURL(blob));
  const url = objectUrls.get(photo.id);
  // Photos added by earlier versions have no place.
  return { place: "", ...photo, url, thumb_url: url };
};
const forgetPhoto = (id) => {
  URL.revokeObjectURL(objectUrls.get(id));
  objectUrls.delete(id);
};

export const localStore = {
  loadPeople: async () => {
    const stored = await readAll("people");
    if (stored.length) return stored.map(normalizePerson);
    const response = await fetch(withBasePath("/people.csv"));
    const sample = parsePeopleCsv(await response.text());
    await replacePeople(sample);
    return sample;
  },
  loadPhotos: async () => (await readPhotos()).map(toPhoto),
  savePerson: async (person) => {
    const saved = normalizePerson(person);
    await write((people, _photos, changes) =>
      find(people, saved.id, (stored) => {
        people.put(saved);
        logChange(changes, personSaved(stored, saved));
      }),
    );
    return saved;
  },
  deletePerson: async (id) => {
    const tagged = (await readAll("photos")).filter((photo) =>
      photo.tags.some((tag) => tag.person_id === id),
    );
    await write((people, photos, changes) => {
      find(people, id, (stored) => logChange(changes, personDeleted(stored)));
      people.delete(id);
      tagged.forEach((photo) => {
        const tags = photo.tags.filter((tag) => tag.person_id !== id);
        if (tags.length) photos.put({ ...photo, tags });
        else photos.delete(photo.id);
      });
    });
  },
  importPeople: async (file) => {
    const list = parsePeopleCsv(await file.text());
    await replacePeople(list, peopleImported(list.length));
  },
  exportData: async (people) => {
    const photos = (await readPhotos()).map(({ blob, ...photo }) => ({ place: "", ...photo, url: blob }));
    // Portraits that are links to other websites are not stored here.
    const zip = makeExportZip(people, photos, (image) => (image instanceof Blob ? image : null));
    return new Response(zip, { headers: { "Content-Type": "application/zip" } }).blob();
  },
  uploadPortrait: (blob) => toDataUrl(blob),
  addPhoto: async (file, personId) => {
    const image = await shrinkImage(file, 2048).catch(() => {
      const error = new Error("This image cannot be read");
      error.code = "image";
      throw error;
    });
    const photo = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      ...image,
      caption: "",
      taken_on: "",
      place: "",
      created_at: new Date().toISOString(),
      tags: [{ person_id: personId, box: null }],
    };
    await write((people, photos, changes) => {
      photos.put(photo);
      find(people, personId, (person) => logChange(changes, photoAdded(photo, person?.name)));
    });
    return toPhoto(photo);
  },
  updatePhoto: async (photo) => {
    const stored = (await readAll("photos")).find((entry) => entry.id === photo.id);
    if (!stored) throw new Error("Photo not found");
    const saved = { ...stored, ...normalizePhotoDetails(photo) };
    await write((people, photos, changes) => {
      photos.put(saved);
      find(people, photoPersonId(saved, stored), (person) =>
        logChange(changes, photoSaved(stored, saved, person?.name)),
      );
    });
    return toPhoto(saved);
  },
  deletePhoto: async (id) => {
    await write((people, photos, changes) =>
      find(photos, id, (stored) => {
        photos.delete(id);
        find(people, photoPersonId(stored), (person) =>
          logChange(changes, photoDeleted(stored, person?.name)),
        );
      }),
    );
    forgetPhoto(id);
  },
  loadChanges: async () => (await readAll("changes")).reverse(),
  // Enhancing needs a server that keeps the Claude key secret.
  loadFeatures: async () => ({ enhance: false }),
};

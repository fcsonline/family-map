import { useCallback, useEffect, useMemo, useState } from "react";
import { dataMode } from "./config";
import { apiStore, localStore } from "./stores";

const store = dataMode === "api" ? apiStore : localStore;

const upsert = (list, item) =>
  list.some((entry) => entry.id === item.id)
    ? list.map((entry) => (entry.id === item.id ? item : entry))
    : [...list, item];

export const useFamilyData = () => {
  const [people, setPeople] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [features, setFeatures] = useState({ enhance: false });

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [nextPeople, nextPhotos] = await Promise.all([
        store.loadPeople(),
        store.loadPhotos(),
      ]);
      setPeople(nextPeople);
      setPhotos(nextPhotos);
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);
  useEffect(() => {
    // Older servers do not have this address; the app works without it.
    store.loadFeatures().then(setFeatures, () => {});
  }, []);

  const actions = useMemo(
    () => ({
      reload,
      savePerson: async (person) => {
        const saved = await store.savePerson(person);
        setPeople((prev) => upsert(prev, saved));
        return saved;
      },
      deletePerson: async (id) => {
        await store.deletePerson(id);
        setPeople((prev) => prev.filter((person) => person.id !== id));
        setPhotos((prev) =>
          prev
            .map((photo) => ({
              ...photo,
              tags: photo.tags.filter((tag) => tag.person_id !== id),
            }))
            .filter((photo) => photo.tags.length),
        );
      },
      importPeople: async (file) => {
        await store.importPeople(file);
        await reload();
      },
      exportData: store.exportData,
      loadChanges: store.loadChanges,
      enhanceText: store.enhanceText,
      uploadPortrait: store.uploadPortrait,
      addPhoto: async (file, personId) => {
        const photo = await store.addPhoto(file, personId);
        setPhotos((prev) => [...prev, photo]);
        return photo;
      },
      updatePhoto: async (photo) => {
        const saved = await store.updatePhoto(photo);
        setPhotos((prev) => upsert(prev, saved));
        return saved;
      },
      deletePhoto: async (id) => {
        await store.deletePhoto(id);
        setPhotos((prev) => prev.filter((photo) => photo.id !== id));
      },
    }),
    [reload],
  );

  return { people, photos, loading, loadError, features, ...actions };
};

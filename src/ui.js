import { createContext, useContext, useEffect, useState } from "react";

// Shared by every component: translate function, locale and family helpers.
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

export const useStoredState = (key, initial, isValid) => {
  const [value, setValue] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key));
      return isValid(stored) ? stored : initial;
    } catch {
      return initial;
    }
  });
  const store = (next) => {
    setValue(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  return [value, store];
};

export const useMediaQuery = (query) => {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
};

// The open person lives in the address, so Back and shared links work.
export const readRoute = () => {
  const match = window.location.hash.match(/^#\/person\/(.+)$/);
  try {
    return match ? decodeURIComponent(match[1]) : "";
  } catch {
    return "";
  }
};
export const writeRoute = (id, { replace = false } = {}) =>
  window.history[replace ? "replaceState" : "pushState"](
    null,
    "",
    id ? `#/person/${encodeURIComponent(id)}` : window.location.pathname + window.location.search,
  );

export const mapUrl = (place) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;

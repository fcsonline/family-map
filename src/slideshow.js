import { formatDate, isIsoDate } from "./dates.js";

// Photo dates are free text ("summer 1962"), so the year in them gives the order.
export const sortKey = ({ taken_on: date }) =>
  isIsoDate(date) ? date : (date.match(/(?<!\d)(?:1\d|20)\d{2}(?!\d)/)?.[0] ?? "");

// Oldest first; photos without a known year go last, in the order they were added.
export const sortByDate = (photos) =>
  photos
    .map((photo) => ({ photo, key: sortKey(photo) }))
    .sort((left, right) => {
      if (left.key === right.key) return 0;
      if (!left.key || !right.key) return left.key ? -1 : 1;
      return left.key < right.key ? -1 : 1;
    })
    .map(({ photo }) => photo);

export const formatPhotoDate = (date, locale) =>
  isIsoDate(date) ? formatDate(date, locale) : date;

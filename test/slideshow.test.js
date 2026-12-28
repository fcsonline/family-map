import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPhotoDate, sortByDate } from "../src/slideshow.js";

test("the slideshow goes from the oldest photo to the newest, undated ones last", () => {
  const dates = ["", "summer 1962", "1950-03-21", "long ago", "1962-07", "c. 1899", "photo 12345"];
  const photos = dates.map((taken_on) => ({ taken_on }));
  assert.deepEqual(
    sortByDate(photos).map((photo) => photo.taken_on),
    ["c. 1899", "1950-03-21", "summer 1962", "1962-07", "", "long ago", "photo 12345"],
  );
});

test("photo dates are formatted only when they are plain dates", () => {
  assert.equal(formatPhotoDate("1950-03-21", "en-US"), "Mar 21, 1950");
  assert.equal(formatPhotoDate("summer 1962", "en-US"), "summer 1962");
  assert.equal(formatPhotoDate("", "en-US"), "");
});

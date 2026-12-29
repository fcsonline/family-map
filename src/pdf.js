import { commitSha, mediaUrl, repoUrl } from "./config";
import { shrinkImage, toDataUrl } from "./images";
import { pdfDocument } from "./pdfDocument";

export const PDF_FILENAME = "family-map.pdf";

// Enough to print a photo across an A4 page, without a huge file.
const PHOTO_SIDE = 1600;
const PORTRAIT_SIDE = 320;

// The image as a JPEG data URL, or null when there is no such image. Rejects
// when it may exist but could not be fetched.
const readImage = async (url, maxSide) => {
  const response = await fetch(mediaUrl(url));
  if (response.status >= 500) throw new Error(`Request failed (${response.status})`);
  if (!response.ok) return null;
  const file = await response.blob();
  const image = await shrinkImage(file, maxSide).catch(() => null);
  return image && toDataUrl(image.blob);
};

// One by one: decoding many large photos at once can exhaust the memory.
const readImages = async (entries, maxSide, read = readImage) => {
  const images = new Map();
  for (const [id, url] of entries) {
    const image = url && (await read(url, maxSide));
    if (image) images.set(id, image);
  }
  return images;
};

export const makePdf = async ({ family, photos, ...options }) => {
  // Large, so only loaded by those who export.
  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
  ]);
  pdfMake.addVirtualFileSystem(fonts);

  // Portraits on other websites often cannot be read; the PDF has their address.
  const portraits = await readImages(
    family.people.map((person) => [person.id, person.avatar_url]),
    PORTRAIT_SIDE,
    (url, side) =>
      readImage(url, side).catch((error) => {
        if (/^https?:/i.test(url)) return null;
        throw error;
      }),
  );
  const images = await readImages(
    photos.map((photo) => [photo.id, photo.url]),
    PHOTO_SIDE,
  );
  const definition = pdfDocument({
    ...options,
    family,
    photos,
    portraits,
    images,
    source: { url: repoUrl, commit: commitSha },
  });
  return pdfMake.createPdf(definition).getBlob();
};

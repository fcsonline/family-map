// Browser-side image helpers. Everything is stored as JPEG.
const decode = (blob) => createImageBitmap(blob, { imageOrientation: "from-image" });

const toJpeg = (canvas, quality) =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Image encoding failed"))),
      "image/jpeg",
      quality,
    ),
  );

const draw = (bitmap, source, width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, source.x, source.y, source.w, source.h, 0, 0, width, height);
  return canvas;
};

export const shrinkImage = async (file, maxSide) => {
  const bitmap = await decode(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const whole = { x: 0, y: 0, w: bitmap.width, h: bitmap.height };
  return { blob: await toJpeg(draw(bitmap, whole, width, height), 0.86), width, height };
};

// Square portrait around a tagged face, or the middle of the image.
export const cropPortrait = async (source, box) => {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  const bitmap = await decode(blob);
  const { width, height } = bitmap;
  const side = Math.min(
    width,
    height,
    box ? Math.max(box.w * width, box.h * height) * 1.35 : Infinity,
  );
  const centerX = box ? (box.x + box.w / 2) * width : width / 2;
  const centerY = box ? (box.y + box.h / 2) * height : height / 2;
  const x = Math.min(Math.max(centerX - side / 2, 0), width - side);
  const y = Math.min(Math.max(centerY - side / 2, 0), height - side);
  return toJpeg(draw(bitmap, { x, y, w: side, h: side }, 320, 320), 0.85);
};

export const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

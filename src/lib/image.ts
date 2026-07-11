"use client";

import { FastAverageColor } from "fast-average-color";
import { encode } from "blurhash";
import exifr from "exifr";

export interface MediaMeta {
  dominantColor: string; // "#rrggbb"
  blurhash: string;
  width: number;
  height: number;
  /** ISO-8601 date extracted from EXIF (image) or undefined. */
  takenAt?: string;
  /** Video only — seconds. */
  duration?: number;
  /** Video only — JPEG blob of the best captured frame. */
  posterBlob?: Blob;
}

// ---------- helpers ----------

function toHex(n: number) {
  return n.toString(16).padStart(2, "0");
}

function meanBrightness(data: ImageData): number {
  let s = 0;
  const px = data.data;
  const stride = 16; // sample every 4th pixel
  let count = 0;
  for (let i = 0; i < px.length; i += stride) {
    // Perceptual luma
    s += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    count++;
  }
  return s / count;
}

function drawToCanvas(
  source: HTMLImageElement | HTMLVideoElement,
  maxDim = 128
): { canvas: HTMLCanvasElement; imageData: ImageData } {
  const sw =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const sh =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source.naturalHeight;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unsupported");
  ctx.drawImage(source, 0, 0, w, h);
  return { canvas, imageData: ctx.getImageData(0, 0, w, h) };
}

function encodeBlurhash(data: ImageData): string {
  const maxHashDim = 32;
  if (data.width <= maxHashDim && data.height <= maxHashDim) {
    return encode(data.data, data.width, data.height, 4, 3);
  }
  const scale = maxHashDim / Math.max(data.width, data.height);
  const w = Math.max(1, Math.round(data.width * scale));
  const h = Math.max(1, Math.round(data.height * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const src = document.createElement("canvas");
  src.width = data.width;
  src.height = data.height;
  src.getContext("2d")!.putImageData(data, 0, 0);
  ctx.drawImage(src, 0, 0, w, h);
  const smaller = ctx.getImageData(0, 0, w, h);
  return encode(smaller.data, smaller.width, smaller.height, 4, 3);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image."));
    img.src = src;
  });
}

function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    const bail = () => {
      video.removeEventListener("error", bail);
      reject(new Error("Could not seek video."));
    };
    video.addEventListener("seeked", done, { once: true });
    video.addEventListener("error", bail, { once: true });
    try {
      video.currentTime = time;
    } catch {
      bail();
    }
  });
}

function loadVideoMetadata(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = "anonymous";
    video.src = src;

    let done = false;
    const finish = (err?: Error) => {
      if (done) return;
      done = true;
      if (err) reject(err);
      else resolve(video);
    };
    video.addEventListener("loadedmetadata", () => finish());
    video.addEventListener("error", () =>
      finish(new Error("Could not decode video."))
    );
    setTimeout(() => finish(new Error("Video probe timed out.")), 20000);
  });
}

// ---------- HEIC detection ----------

export function isHeic(file: File): boolean {
  const t = file.type?.toLowerCase() ?? "";
  const n = file.name?.toLowerCase() ?? "";
  return (
    t === "image/heic" ||
    t === "image/heif" ||
    n.endsWith(".heic") ||
    n.endsWith(".heif")
  );
}

// ---------- Public API ----------

export async function extractImageMeta(file: File): Promise<MediaMeta> {
  const objectUrl = URL.createObjectURL(file);

  // EXIF date runs in parallel with image decode.
  const exifPromise = exifr
    .parse(file, { pick: ["DateTimeOriginal", "CreateDate", "DateTimeDigitized"] })
    .catch(() => null);

  try {
    const img = await loadImage(objectUrl);
    const fac = new FastAverageColor();
    const color = await fac.getColorAsync(img, { algorithm: "dominant" });
    fac.destroy();
    const [r, g, b] = color.value;
    const dominantColor = `#${toHex(r)}${toHex(g)}${toHex(b)}`;

    const { imageData } = drawToCanvas(img, 128);
    const blurhash = encodeBlurhash(imageData);

    const exif = await exifPromise;
    const takenDate: Date | undefined =
      exif?.DateTimeOriginal ?? exif?.CreateDate ?? exif?.DateTimeDigitized;
    const takenAt =
      takenDate instanceof Date && !isNaN(takenDate.getTime())
        ? takenDate.toISOString()
        : undefined;

    return {
      dominantColor,
      blurhash,
      width: img.naturalWidth,
      height: img.naturalHeight,
      takenAt
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * For videos: sample several candidate frames and pick the brightest one
 * (avoids capturing black intro frames).
 */
export async function extractVideoMeta(file: File): Promise<MediaMeta> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const video = await loadVideoMetadata(objectUrl);
    const duration = video.duration || 0;

    // Candidate timestamps — early frames first, then further in.
    const candidates =
      duration > 0
        ? [
            Math.min(0.1, duration * 0.05),
            duration * 0.15,
            duration * 0.35,
            duration * 0.6
          ]
        : [0.1];

    let bestData: ImageData | null = null;
    let bestCanvas: HTMLCanvasElement | null = null;
    let bestBrightness = -1;

    for (const t of candidates) {
      try {
        await seekVideo(video, t);
        const drawn = drawToCanvas(video, 640);
        const brightness = meanBrightness(drawn.imageData);
        if (brightness > bestBrightness) {
          bestBrightness = brightness;
          bestData = drawn.imageData;
          bestCanvas = drawn.canvas;
        }
        // Early exit: if a frame is comfortably bright, use it.
        if (brightness > 60) break;
      } catch {
        // ignore seek failures, try next candidate
      }
    }

    if (!bestCanvas || !bestData) {
      throw new Error("Could not capture any video frame.");
    }

    // Dominant color from the winning frame.
    let dominantColor = "#F59E0B";
    try {
      const fac = new FastAverageColor();
      const color = await fac.getColorAsync(bestCanvas, {
        algorithm: "dominant"
      });
      fac.destroy();
      const [r, g, b] = color.value;
      dominantColor = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    } catch {
      /* keep fallback */
    }

    const blurhash = encodeBlurhash(bestData);

    const posterBlob: Blob = await new Promise((resolve, reject) => {
      bestCanvas!.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Poster encode failed."))),
        "image/jpeg",
        0.85
      );
    });

    return {
      dominantColor,
      blurhash,
      width: video.videoWidth,
      height: video.videoHeight,
      duration,
      posterBlob
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractMediaMeta(file: File): Promise<MediaMeta> {
  return file.type.startsWith("video/")
    ? extractVideoMeta(file)
    : extractImageMeta(file);
}

export function isVideo(file: File | { type?: string }): boolean {
  return !!file.type && file.type.startsWith("video/");
}

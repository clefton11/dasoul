"use client";

import { decode } from "blurhash";

/**
 * Turn a blurhash string into a data URL usable as CSS background.
 * Cached so we don't decode the same hash twice.
 */
const cache = new Map<string, string>();

export function blurhashToDataURL(hash: string, w = 32, h = 32): string {
  const key = `${hash}:${w}:${h}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const pixels = decode(hash, w, h);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    const imgData = ctx.createImageData(w, h);
    imgData.data.set(pixels);
    ctx.putImageData(imgData, 0, 0);
    const url = canvas.toDataURL();
    cache.set(key, url);
    return url;
  } catch {
    return "";
  }
}

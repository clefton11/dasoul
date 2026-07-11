"use client";

/**
 * A stable per-browser id used to deduplicate reactions and to soft-limit
 * upload spam. Not a security control — just enough for a friends site.
 */
const FP_KEY = "dasoul.fingerprint";
const UPLOADS_KEY = "dasoul.uploads";

export function getFingerprint(): string {
  if (typeof window === "undefined") return "";
  let fp = localStorage.getItem(FP_KEY);
  if (!fp) {
    fp = crypto.randomUUID();
    localStorage.setItem(FP_KEY, fp);
  }
  return fp;
}

/** Rolling per-hour upload counter stored locally. */
export function recordUpload(): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const raw = localStorage.getItem(UPLOADS_KEY);
  const arr: number[] = raw ? JSON.parse(raw) : [];
  const kept = arr.filter((t) => now - t < 60 * 60 * 1000);
  kept.push(now);
  localStorage.setItem(UPLOADS_KEY, JSON.stringify(kept));
}

export function uploadsInLastHour(): number {
  if (typeof window === "undefined") return 0;
  const raw = localStorage.getItem(UPLOADS_KEY);
  if (!raw) return 0;
  const now = Date.now();
  const arr: number[] = JSON.parse(raw);
  return arr.filter((t) => now - t < 60 * 60 * 1000).length;
}

/** Trigger a browser download of a remote file with a nice filename. */
export async function downloadFile(url: string, filename: string): Promise<void> {
  const res = await fetch(url, { mode: "cors" });
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

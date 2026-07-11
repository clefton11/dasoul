"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import toast from "react-hot-toast";
import { supabaseBrowser } from "@/lib/supabase/client";
import { extractMediaMeta, isHeic, isVideo } from "@/lib/image";
import { slugifyFilename } from "@/lib/format";
import { recordUpload, uploadsInLastHour } from "@/lib/browser";
import { geocode } from "@/lib/geocode";
import type { Folder } from "@/types";

interface Props {
  open: boolean;
  onClose: () => void;
  /** If true, upload as 'approved' (admin flow). Otherwise 'pending'. */
  autoApprove?: boolean;
  onUploaded?: () => void;
  /** Available folders (for the dropdown). If empty, dropdown is hidden. */
  folders?: Folder[];
  /** Pre-select this folder in the dropdown. */
  defaultFolderId?: string | null;
}

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string;
  kind: "image" | "video";
  progress: number;
  status: "idle" | "processing" | "uploading" | "done" | "error";
  error?: string;
}

const ACCEPTED_IMAGE = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif"
];
const ACCEPTED_VIDEO = ["video/mp4", "video/webm", "video/quicktime"];
const ACCEPTED_ALL = [...ACCEPTED_IMAGE, ...ACCEPTED_VIDEO];

const IMAGE_MAX_MB = 20;
const VIDEO_MAX_MB = 50;
const HOURLY_UPLOAD_CAP = 30;

export function UploadModal({
  open,
  onClose,
  autoApprove,
  onUploaded,
  folders = [],
  defaultFolderId = null
}: Props) {
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [caption, setCaption] = useState("");
  const [takenAt, setTakenAt] = useState("");
  const [location, setLocation] = useState("");
  const [folderId, setFolderId] = useState<string | null>(defaultFolderId);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [honeypot, setHoneypot] = useState(""); // must stay empty
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setFolderId(defaultFolderId);
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open, defaultFolderId]);

  useEffect(() => {
    return () => {
      queue.forEach((q) => URL.revokeObjectURL(q.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    queue.forEach((q) => URL.revokeObjectURL(q.previewUrl));
    setQueue([]);
    setCaption("");
    setTakenAt("");
    setLocation("");
    setSubmitting(false);
    setHoneypot("");
  };

  const handleClose = () => {
    if (submitting) return;
    reset();
    onClose();
  };

  const addFiles = useCallback((files: FileList | File[]) => {
    const list = Array.from(files);
    const next: QueuedFile[] = [];
    for (const f of list) {
      if (isHeic(f)) {
        toast.error(
          `${f.name || "This photo"} is a HEIC file. Please export it as JPEG from your Photos app first.`,
          { duration: 7000 }
        );
        continue;
      }
      const asVideo = isVideo(f);
      if (!ACCEPTED_ALL.includes(f.type)) {
        toast.error(`${f.name}: unsupported format.`);
        continue;
      }
      const maxMB = asVideo ? VIDEO_MAX_MB : IMAGE_MAX_MB;
      if (f.size > maxMB * 1024 * 1024) {
        toast.error(`${f.name}: over ${maxMB}MB.`);
        continue;
      }
      next.push({
        id: crypto.randomUUID(),
        file: f,
        previewUrl: URL.createObjectURL(f),
        kind: asVideo ? "video" : "image",
        progress: 0,
        status: "idle"
      });
    }
    setQueue((q) => [...q, ...next]);
  }, []);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };

  const remove = (id: string) => {
    setQueue((q) => {
      const target = q.find((x) => x.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return q.filter((x) => x.id !== id);
    });
  };

  const submit = async () => {
    if (submitting || queue.length === 0) return;

    // Honeypot: bots fill hidden fields. Silently pretend success.
    if (honeypot.trim() !== "") {
      toast.success(
        "Thank you. Your memory has been submitted to the curator and is awaiting approval."
      );
      reset();
      onClose();
      return;
    }

    // Soft, browser-local rate limit (not real security — just spam guard).
    if (!autoApprove) {
      const already = uploadsInLastHour();
      if (already + queue.length > HOURLY_UPLOAD_CAP) {
        toast.error(
          `Please slow down — up to ${HOURLY_UPLOAD_CAP} uploads per hour.`,
          { duration: 6000 }
        );
        return;
      }
    }

    setSubmitting(true);
    const supabase = supabaseBrowser();
    const status = autoApprove ? "approved" : "pending";

    // Geocode the location once (up-front), so every uploaded file
    // shares the same coordinates. If it fails, we still save the text.
    const locName = location.trim() || null;
    let locLat: number | null = null;
    let locLng: number | null = null;
    if (locName) {
      const geo = await geocode(locName);
      if (geo) {
        locLat = geo.latitude;
        locLng = geo.longitude;
      }
    }

    let successes = 0;

    for (const item of queue) {
      try {
        setQueue((q) =>
          q.map((x) =>
            x.id === item.id ? { ...x, status: "processing", progress: 10 } : x
          )
        );

        const meta = await extractMediaMeta(item.file);

        setQueue((q) =>
          q.map((x) => (x.id === item.id ? { ...x, progress: 35 } : x))
        );

        // Fallback taken_at cascade: form field → EXIF → file lastModified
        const takenAtIso =
          (takenAt && new Date(takenAt).toISOString()) ||
          meta.takenAt ||
          (item.file.lastModified
            ? new Date(item.file.lastModified).toISOString()
            : null);

        // 1. Upload main media file
        const mediaPath = `${item.kind}s/${slugifyFilename(item.file.name)}`;
        const { error: upErr } = await supabase.storage
          .from("media")
          .upload(mediaPath, item.file, {
            cacheControl: "31536000",
            upsert: false,
            contentType: item.file.type
          });
        if (upErr) throw upErr;
        const { data: pub } = supabase.storage
          .from("media")
          .getPublicUrl(mediaPath);

        setQueue((q) =>
          q.map((x) =>
            x.id === item.id ? { ...x, status: "uploading", progress: 65 } : x
          )
        );

        // 2. Upload poster (video only)
        let posterUrl: string | null = null;
        let posterPath: string | null = null;
        if (item.kind === "video" && meta.posterBlob) {
          posterPath = `posters/${slugifyFilename(
            item.file.name.replace(/\.[^.]+$/, "") + ".jpg"
          )}`;
          const { error: pErr } = await supabase.storage
            .from("media")
            .upload(posterPath, meta.posterBlob, {
              cacheControl: "31536000",
              upsert: false,
              contentType: "image/jpeg"
            });
          if (pErr) throw pErr;
          const { data: pubPoster } = supabase.storage
            .from("media")
            .getPublicUrl(posterPath);
          posterUrl = pubPoster.publicUrl;
        }

        setQueue((q) =>
          q.map((x) => (x.id === item.id ? { ...x, progress: 85 } : x))
        );

        // 3. Insert row
        const { error: insErr } = await supabase.from("media").insert({
          url: pub.publicUrl,
          storage_path: mediaPath,
          media_type: item.kind,
          poster_url: posterUrl,
          poster_path: posterPath,
          status,
          caption: caption.trim() || null,
          dominant_color: meta.dominantColor,
          blurhash: meta.blurhash,
          width: meta.width,
          height: meta.height,
          duration: meta.duration ?? null,
          taken_at: takenAtIso,
          folder_id: folderId,
          location_name: locName,
          latitude: locLat,
          longitude: locLng
        });
        if (insErr) throw insErr;

        recordUpload();

        setQueue((q) =>
          q.map((x) =>
            x.id === item.id ? { ...x, status: "done", progress: 100 } : x
          )
        );
        successes++;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Upload failed.";
        setQueue((q) =>
          q.map((x) =>
            x.id === item.id ? { ...x, status: "error", error: message } : x
          )
        );
      }
    }

    setSubmitting(false);

    if (successes > 0) {
      if (autoApprove) {
        toast.success(
          successes === 1
            ? "Published to the gallery."
            : `${successes} memories published.`
        );
      } else {
        toast.success(
          "Thank you. Your memory has been submitted to the curator and is awaiting approval."
        );
      }
      onUploaded?.();
      setTimeout(handleClose, 900);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
          className="fixed inset-0 z-40 flex items-center justify-center bg-canvas/80 backdrop-blur-md"
          onClick={handleClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="relative m-4 w-full max-w-2xl overflow-hidden border border-canvas-hairline bg-canvas-soft"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-canvas-hairline px-10 pb-6 pt-10">
              <p className="text-[10px] font-medium uppercase tracking-editorial text-gilt">
                {autoApprove ? "Curator Upload" : "Share a memory"}
              </p>
              <h2 className="serif-display mt-3 text-3xl md:text-4xl">
                {autoApprove
                  ? "Publish directly to the gallery."
                  : "Share a happy moment."}
              </h2>
              <p className="mt-3 text-sm font-light leading-relaxed text-ink-muted">
                {autoApprove
                  ? "Files you add here bypass approval and appear instantly."
                  : "Your memory will appear in the gallery once the curator gives it a look."}
              </p>
            </div>

            <div className="max-h-[65vh] overflow-y-auto px-10 py-8">
              <label
                onDragEnter={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={`flex cursor-pointer flex-col items-center justify-center border border-dashed py-12 text-center transition-colors duration-500 ${
                  dragging
                    ? "border-gilt bg-gilt/[0.06]"
                    : "border-canvas-hairline hover:border-ink/30"
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept={ACCEPTED_ALL.join(",")}
                  multiple
                  className="hidden"
                  onChange={(e) => e.target.files && addFiles(e.target.files)}
                />
                <div className="mb-4 h-[1px] w-10 bg-gilt/60" />
                <p className="serif-display text-xl italic text-ink">
                  Drop photos or videos here
                </p>
                <p className="mt-2 text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
                  or click to browse
                </p>
                <p className="mt-1 text-[10px] font-light uppercase tracking-editorial text-ink-faint/70">
                  JPG · PNG · WEBP · MP4 · MOV · WEBM · {IMAGE_MAX_MB}MB images · {VIDEO_MAX_MB}MB videos
                </p>
              </label>

              {/* Mobile-only quick capture */}
              <div className="mt-3 grid grid-cols-2 gap-2 md:hidden">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*,video/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => e.target.files && addFiles(e.target.files)}
                />
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="border border-canvas-hairline py-2.5 text-[10px] font-medium uppercase tracking-editorial text-ink transition-colors hover:border-gilt hover:text-gilt-bright"
                >
                  Take a photo
                </button>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="border border-canvas-hairline py-2.5 text-[10px] font-medium uppercase tracking-editorial text-ink transition-colors hover:border-gilt hover:text-gilt-bright"
                >
                  Choose files
                </button>
              </div>

              {queue.length > 0 && (
                <ul className="mt-8 space-y-3">
                  {queue.map((q) => (
                    <li
                      key={q.id}
                      className="flex items-center gap-4 border border-canvas-hairline bg-canvas/40 px-4 py-3"
                    >
                      <QueueThumbnail item={q} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-light text-ink">
                            {q.file.name}
                          </p>
                          <span className="border border-canvas-hairline px-1.5 py-[1px] text-[8px] font-medium uppercase tracking-editorial text-ink-muted">
                            {q.kind}
                          </span>
                        </div>
                        <div className="mt-2 h-[1px] w-full bg-canvas-hairline">
                          <div
                            className="h-full bg-gilt transition-all duration-500 ease-silk"
                            style={{ width: `${q.progress}%` }}
                          />
                        </div>
                        {q.error && (
                          <p className="mt-1 text-[10px] font-medium uppercase tracking-editorial text-red-400">
                            {q.error}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => remove(q.id)}
                        disabled={submitting}
                        className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint transition-colors hover:text-ink disabled:opacity-30"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
                    Caption (optional)
                  </label>
                  <input
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    maxLength={140}
                    placeholder="A quiet Tuesday in Kyoto…"
                    className="mt-2 w-full border-b border-canvas-hairline bg-transparent pb-2 font-light text-ink placeholder:text-ink-faint focus:border-gilt focus:outline-none"
                  />
                </div>
                {folders.length > 0 && (
                  <div className="md:col-span-2">
                    <label className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
                      Add to collection <span className="text-gilt">*</span>
                    </label>
                    <select
                      value={folderId ?? ""}
                      onChange={(e) => setFolderId(e.target.value || null)}
                      className={`mt-2 w-full border-b bg-transparent pb-2 font-light focus:border-gilt focus:outline-none [color-scheme:dark] ${
                        folderId
                          ? "border-canvas-hairline text-ink"
                          : "border-gilt/40 text-ink-muted"
                      }`}
                    >
                      <option
                        value=""
                        style={{ background: "#141C33", color: "#F1F5F9" }}
                      >
                        Choose a collection…
                      </option>
                      {folders.map((f) => (
                        <option
                          key={f.id}
                          value={f.id}
                          style={{ background: "#141C33", color: "#F1F5F9" }}
                        >
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="md:col-span-2">
                  <label className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
                    Where? (optional)
                  </label>
                  <input
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    maxLength={80}
                    placeholder="Pangasinan, Philippines"
                    className="mt-2 w-full border-b border-canvas-hairline bg-transparent pb-2 font-light text-ink placeholder:text-ink-faint focus:border-gilt focus:outline-none"
                  />
                  <p className="mt-1 text-[9px] font-light uppercase tracking-editorial text-ink-faint/70">
                    A place name — we&rsquo;ll drop it on the map.
                  </p>
                </div>
                <div className="md:col-span-2">
                  <label className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
                    Date taken (auto-detected)
                  </label>
                  <input
                    type="date"
                    value={takenAt}
                    onChange={(e) => setTakenAt(e.target.value)}
                    className="mt-2 w-full border-b border-canvas-hairline bg-transparent pb-2 font-light text-ink focus:border-gilt focus:outline-none [color-scheme:dark]"
                  />
                </div>

                {/* Honeypot — hidden from users, filled by bots */}
                <div
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: "-10000px",
                    width: "1px",
                    height: "1px",
                    overflow: "hidden"
                  }}
                >
                  <label>
                    Website
                    <input
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-canvas-hairline px-10 py-6">
              <button
                onClick={handleClose}
                disabled={submitting}
                className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint transition-colors hover:text-ink disabled:opacity-30"
              >
                Cancel
              </button>
              <div className="flex items-center gap-4">
                {folders.length > 0 && !folderId && queue.length > 0 && (
                  <p className="text-[10px] font-medium uppercase tracking-editorial text-gilt">
                    Pick a collection first
                  </p>
                )}
                <button
                  onClick={submit}
                  disabled={
                    submitting ||
                    queue.length === 0 ||
                    (folders.length > 0 && !folderId)
                  }
                  className="group relative overflow-hidden border border-gilt/40 px-8 py-3 text-[10px] font-medium uppercase tracking-editorial text-gilt-bright transition-all duration-500 hover:border-gilt disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <span className="relative z-10">
                    {submitting
                      ? "Sending…"
                      : autoApprove
                        ? "Publish"
                        : "Send to Curator"}
                  </span>
                  <span className="absolute inset-0 -translate-x-full bg-gilt/10 transition-transform duration-700 ease-silk group-hover:translate-x-0" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function QueueThumbnail({ item }: { item: QueuedFile }) {
  if (item.kind === "video") {
    return (
      <video
        src={item.previewUrl}
        muted
        playsInline
        preload="metadata"
        className="h-12 w-12 object-cover"
      />
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={item.previewUrl} alt="" className="h-12 w-12 object-cover" />;
}

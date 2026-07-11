"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { MediaItem } from "@/types";
import { formatLongDate } from "@/lib/format";
import { downloadFile } from "@/lib/browser";
import { Reactions } from "./Reactions";

interface Props {
  media: MediaItem | null;
  list: MediaItem[];
  onClose: () => void;
  onNavigate: (m: MediaItem) => void;
}

export function Lightbox({ media, list, onClose, onNavigate }: Props) {
  const currentIndex = media ? list.findIndex((p) => p.id === media.id) : -1;
  const [slideshow, setSlideshow] = useState(false);
  const [slideProgress, setSlideProgress] = useState(0);

  const SLIDE_MS = 6000;

  const goNext = useCallback(() => {
    if (currentIndex < 0) return;
    const next = list[(currentIndex + 1) % list.length];
    if (next) onNavigate(next);
  }, [currentIndex, list, onNavigate]);

  const goPrev = useCallback(() => {
    if (currentIndex < 0) return;
    const prev = list[(currentIndex - 1 + list.length) % list.length];
    if (prev) onNavigate(prev);
  }, [currentIndex, list, onNavigate]);

  // Stop slideshow whenever the lightbox closes.
  useEffect(() => {
    if (!media) setSlideshow(false);
  }, [media]);

  // Slideshow ticker — advances every SLIDE_MS while active.
  useEffect(() => {
    if (!slideshow || !media || list.length < 2) return;
    setSlideProgress(0);
    const stepMs = 60;
    let elapsed = 0;
    const t = window.setInterval(() => {
      elapsed += stepMs;
      const pct = Math.min(100, (elapsed / SLIDE_MS) * 100);
      setSlideProgress(pct);
      if (elapsed >= SLIDE_MS) {
        window.clearInterval(t);
        goNext();
      }
    }, stepMs);
    return () => window.clearInterval(t);
  }, [slideshow, media, goNext, list.length]);

  useEffect(() => {
    if (!media) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        setSlideshow((s) => !s);
      }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [media, onClose, goNext, goPrev]);

  return (
    <AnimatePresence>
      {media && (
        <motion.div
          key="lightbox"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-md"
          style={{ background: "rgba(11, 11, 12, 0.85)" }}
          onClick={onClose}
        >
          {/* Dominant-color glow */}
          {media.dominant_color && (
            <motion.div
              key={media.id + "-glow"}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.35 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(60% 55% at 50% 50%, ${media.dominant_color}55 0%, transparent 70%)`
              }}
            />
          )}

          {/* Slideshow progress bar */}
          {slideshow && list.length > 1 && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] bg-white/10">
              <div
                className="h-full bg-gradient-to-r from-gilt via-fuchsia-500 to-blue-500 transition-[width] duration-75 ease-linear"
                style={{ width: `${slideProgress}%` }}
              />
            </div>
          )}

          {/* Top-right action bar */}
          <div className="absolute right-4 top-4 z-30 flex items-center gap-2 md:right-10 md:top-10">
            {/* Download */}
            <button
              onClick={async (e) => {
                e.stopPropagation();
                const ext = media.media_type === "video" ? "mp4" : "jpg";
                const stub =
                  (media.caption ?? "dasoul-memory")
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-|-$/g, "")
                    .slice(0, 40) || "memory";
                try {
                  await downloadFile(media.url, `${stub}.${ext}`);
                } catch {
                  window.open(media.url, "_blank", "noopener,noreferrer");
                }
              }}
              className="flex h-11 w-11 items-center justify-center border border-white/25 bg-black/40 text-white/85 backdrop-blur-md transition-all duration-500 hover:border-gilt hover:text-gilt-bright"
              aria-label="Download"
              title="Download"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path
                  d="M7 1V9M7 9L4 6M7 9L10 6M1 12H13"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            {/* Slideshow toggle */}
            {list.length > 1 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideshow((s) => !s);
                }}
                className={`flex h-11 w-11 items-center justify-center border backdrop-blur-md transition-all duration-500 ${
                  slideshow
                    ? "border-gilt bg-black/40 text-gilt-bright"
                    : "border-white/25 bg-black/40 text-white/85 hover:border-gilt hover:text-gilt-bright"
                }`}
                aria-label={slideshow ? "Pause slideshow" : "Start slideshow"}
                title={slideshow ? "Pause slideshow (Space)" : "Slideshow (Space)"}
              >
                {slideshow ? (
                  <svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor">
                    <rect x="0" y="0" width="4" height="14" />
                    <rect x="8" y="0" width="4" height="14" />
                  </svg>
                ) : (
                  <svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor">
                    <path d="M0 0L12 7L0 14V0Z" />
                  </svg>
                )}
              </button>
            )}

            {/* Close */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="flex h-11 w-11 items-center justify-center border border-white/25 bg-black/40 text-white/85 backdrop-blur-md transition-all duration-500 hover:border-gilt hover:text-gilt-bright"
              aria-label="Close"
              title="Close (Esc)"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M1 1L13 13M13 1L1 13" stroke="currentColor" strokeWidth="1" />
              </svg>
            </button>
          </div>

          {/* Prev / next */}
          {list.length > 1 && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                className="absolute left-3 top-1/2 z-30 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-white/25 bg-black/40 text-white/85 backdrop-blur-md transition-colors hover:border-gilt hover:text-gilt-bright md:left-10"
                aria-label="Previous"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M8 1L3 6L8 11"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                className="absolute right-3 top-1/2 z-30 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-white/25 bg-black/40 text-white/85 backdrop-blur-md transition-colors hover:border-gilt hover:text-gilt-bright md:right-10"
                aria-label="Next"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M4 1L9 6L4 11"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </>
          )}

          <motion.figure
            key={media.id}
            initial={{ opacity: 0, scale: 0.98, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -12 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex max-h-[96vh] max-w-[92vw] flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {media.media_type === "video" ? (
              <VideoStage media={media} />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={media.url}
                alt={media.caption ?? "A memory"}
                className="w-auto max-w-full max-h-[calc(100vh-280px)] object-contain shadow-[0_60px_120px_-20px_rgba(0,0,0,0.7)] md:max-h-[calc(100vh-220px)]"
              />
            )}

            <figcaption className="mt-4 flex max-w-2xl flex-col items-center gap-3 text-center md:mt-6 md:gap-5">
              {media.caption && (
                <p className="serif-display text-2xl italic leading-snug text-white md:text-3xl">
                  &ldquo;{media.caption}&rdquo;
                </p>
              )}

              <div className="flex flex-col items-center gap-2">
                <div className="flex items-center gap-4">
                  <span className="h-[1px] w-10 bg-gilt/70" />
                  <p className="text-[10px] font-medium uppercase tracking-editorial text-white">
                    {formatLongDate(media.taken_at ?? media.created_at)}
                  </p>
                  <span className="h-[1px] w-10 bg-gilt/70" />
                </div>
                {media.location_name && (
                  <p className="flex items-center gap-1.5 text-[11px] font-light text-white/70">
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                      <path
                        d="M6 1C3.79 1 2 2.79 2 5c0 3 4 6 4 6s4-3 4-6c0-2.21-1.79-4-4-4z"
                        stroke="currentColor"
                        strokeWidth="1.2"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx="6"
                        cy="5"
                        r="1.3"
                        stroke="currentColor"
                        strokeWidth="1"
                      />
                    </svg>
                    {media.location_name}
                  </p>
                )}
              </div>

              {/* Reactions */}
              <Reactions mediaId={media.id} />
            </figcaption>
          </motion.figure>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/*  Elegant, minimal custom video controls                             */
/* ------------------------------------------------------------------ */

function VideoStage({ media }: { media: MediaItem }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(media.duration ?? 0);
  const [scrubbing, setScrubbing] = useState(false);
  const [showChrome, setShowChrome] = useState(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const wakeChrome = () => {
    setShowChrome(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (playing && !scrubbing) setShowChrome(false);
    }, 2400);
  };

  useEffect(() => {
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!videoRef.current) return;
    // Autoplay on open, unmuted by default for the immersive moment.
    videoRef.current.currentTime = 0;
    videoRef.current
      .play()
      .then(() => setPlaying(true))
      .catch(() => {
        // Autoplay with sound may be blocked; retry muted.
        if (videoRef.current) {
          videoRef.current.muted = true;
          setMuted(true);
          videoRef.current.play().then(() => setPlaying(true)).catch(() => {});
        }
      });
    wakeChrome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media.id]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setPlaying(false);
    }
    wakeChrome();
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    wakeChrome();
  };

  const onSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = videoRef.current;
    if (!v) return;
    const pct = Number(e.target.value);
    setProgress(pct);
    const t = (pct / 100) * (v.duration || duration || 0);
    setCurrent(t);
    v.currentTime = t;
  };

  return (
    <div
      className="group/video relative"
      onMouseMove={wakeChrome}
      onMouseLeave={() => {
        if (playing) setShowChrome(false);
      }}
    >
      <video
        ref={videoRef}
        src={media.url}
        poster={media.poster_url ?? undefined}
        playsInline
        onClick={togglePlay}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrent(v.currentTime);
          setProgress(v.duration ? (v.currentTime / v.duration) * 100 : 0);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        className="w-auto max-w-[92vw] max-h-[calc(100vh-280px)] cursor-pointer object-contain shadow-[0_60px_120px_-20px_rgba(0,0,0,0.7)] md:max-h-[calc(100vh-220px)]"
      />

      {/* Center play button (only when paused) */}
      {!playing && (
        <button
          onClick={togglePlay}
          aria-label="Play"
          className="absolute inset-0 z-10 flex items-center justify-center"
        >
          <span className="flex h-20 w-20 items-center justify-center rounded-full border border-white/40 bg-black/40 backdrop-blur-md transition-all duration-500 hover:border-gilt hover:bg-black/60">
            <svg width="22" height="24" viewBox="0 0 22 24" fill="none">
              <path d="M0 0L22 12L0 24V0Z" fill="#FBBF24" />
            </svg>
          </span>
        </button>
      )}

      {/* Chrome bar */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 transition-opacity duration-500 ${
          showChrome ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="pointer-events-auto flex items-center gap-4 bg-gradient-to-t from-black via-black/70 to-transparent px-5 pb-4 pt-10 md:px-8 md:pb-6">
          <button
            onClick={togglePlay}
            aria-label={playing ? "Pause" : "Play"}
            className="flex h-8 w-8 items-center justify-center text-white transition-colors hover:text-gilt-bright"
          >
            {playing ? (
              <svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor">
                <rect x="0" y="0" width="4" height="14" />
                <rect x="8" y="0" width="4" height="14" />
              </svg>
            ) : (
              <svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor">
                <path d="M0 0L12 7L0 14V0Z" />
              </svg>
            )}
          </button>

          <span className="tabular-nums text-[10px] font-medium uppercase tracking-editorial text-white/70">
            {fmt(current)}
          </span>

          <input
            type="range"
            min={0}
            max={100}
            step={0.1}
            value={progress}
            onChange={onSeek}
            onMouseDown={() => setScrubbing(true)}
            onMouseUp={() => {
              setScrubbing(false);
              wakeChrome();
            }}
            onTouchStart={() => setScrubbing(true)}
            onTouchEnd={() => {
              setScrubbing(false);
              wakeChrome();
            }}
            className="flex-1 accent-gilt"
            style={{ background: "transparent" }}
            aria-label="Seek"
          />

          <span className="tabular-nums text-[10px] font-medium uppercase tracking-editorial text-white/70">
            {fmt(duration)}
          </span>

          <button
            onClick={toggleMute}
            aria-label={muted ? "Unmute" : "Mute"}
            className="flex h-8 w-8 items-center justify-center text-white transition-colors hover:text-gilt-bright"
          >
            {muted ? (
              <svg width="18" height="14" viewBox="0 0 18 14" fill="currentColor">
                <path d="M0 4v6h3l4 4V0L3 4H0z" />
                <path
                  d="M11 4l6 6M17 4l-6 6"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  fill="none"
                />
              </svg>
            ) : (
              <svg width="18" height="14" viewBox="0 0 18 14" fill="currentColor">
                <path d="M0 4v6h3l4 4V0L3 4H0z" />
                <path
                  d="M11 3c1.5 1 2 2.5 2 4s-.5 3-2 4M14 1c2.5 1.5 3.5 3.5 3.5 6s-1 4.5-3.5 6"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  fill="none"
                />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function fmt(sec: number): string {
  if (!Number.isFinite(sec)) return "0:00";
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

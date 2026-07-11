"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { MediaItem } from "@/types";
import { blurhashToDataURL } from "@/lib/blurhash";
import { formatMonthYear } from "@/lib/format";
import { downloadFile } from "@/lib/browser";

interface Props {
  media: MediaItem;
  index: number;
  onOpen: (m: MediaItem) => void;
}

export function MediaCard({ media, index, onOpen }: Props) {
  const [loaded, setLoaded] = useState(false);
  const [placeholder, setPlaceholder] = useState<string>("");
  const [inView, setInView] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const isVideo = media.media_type === "video";
  const aspect =
    media.width && media.height ? media.height / media.width : 1.25;

  useEffect(() => {
    if (media.blurhash) {
      setPlaceholder(blurhashToDataURL(media.blurhash, 32, 32));
    }
  }, [media.blurhash]);

  // Cached-media fix: if the browser served the file before React
  // attached its onLoad listener, `loaded` would stay false and the
  // element would sit at opacity-0. Detect that on mount.
  useEffect(() => {
    if (isVideo) {
      const v = videoRef.current;
      if (v && v.readyState >= 2) setLoaded(true);
    } else {
      const img = imgRef.current;
      if (img && img.complete && img.naturalWidth > 0) setLoaded(true);
    }
  }, [isVideo, media.url]);

  // Autoplay videos only while visible — keeps 20+ videos on a page silky.
  useEffect(() => {
    if (!isVideo || !containerRef.current) return;
    const el = containerRef.current;
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting && entry.intersectionRatio > 0.35),
      { threshold: [0, 0.35, 0.75] }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [isVideo]);

  useEffect(() => {
    if (!isVideo || !videoRef.current) return;
    if (inView) {
      videoRef.current.play().catch(() => {
        /* autoplay blocked — ignore */
      });
    } else {
      videoRef.current.pause();
    }
  }, [inView, isVideo]);

  return (
    <motion.figure
      layout
      ref={containerRef}
      initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={{ opacity: 0, y: -12, filter: "blur(8px)" }}
      transition={{
        duration: 0.9,
        delay: Math.min(index * 0.03, 0.4),
        ease: [0.22, 1, 0.36, 1]
      }}
      className="group relative cursor-zoom-in"
      onClick={() => onOpen(media)}
    >
      <div
        className="relative w-full overflow-hidden bg-canvas-soft"
        style={{
          paddingTop: `${aspect * 100}%`,
          backgroundImage: placeholder ? `url(${placeholder})` : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center"
        }}
      >
        {isVideo ? (
          <video
            ref={videoRef}
            src={media.url}
            poster={media.poster_url ?? undefined}
            muted
            loop
            playsInline
            preload="metadata"
            onLoadedData={() => setLoaded(true)}
            className={`absolute inset-0 h-full w-full object-cover transition-all duration-1000 ease-silk ${
              loaded ? "opacity-100 blur-0" : "opacity-0 blur-md"
            } group-hover:scale-[1.025]`}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={media.url}
            alt={media.caption ?? "A memory"}
            loading="lazy"
            onLoad={() => setLoaded(true)}
            className={`absolute inset-0 h-full w-full object-cover transition-all duration-1000 ease-silk ${
              loaded ? "opacity-100 blur-0" : "opacity-0 blur-md"
            } group-hover:scale-[1.025]`}
          />
        )}

        {/* Video indicator */}
        {isVideo && (
          <div className="pointer-events-none absolute right-4 top-4 flex items-center gap-2 border border-ink/25 bg-canvas/50 px-2.5 py-1 backdrop-blur-md">
            <span className="h-1.5 w-1.5 animate-breathe rounded-full bg-gilt-bright" />
            <span className="text-[9px] font-light uppercase tracking-editorial text-ink">
              Motion
            </span>
          </div>
        )}

        {/* Download button (visible on hover) */}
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
          className="absolute left-4 top-4 z-10 flex h-8 w-8 items-center justify-center border border-white/25 bg-black/40 text-white/85 opacity-0 backdrop-blur-md transition-all duration-500 hover:border-gilt hover:text-gilt-bright group-hover:opacity-100"
          aria-label="Download"
          title="Download"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path
              d="M6 1V8M6 8L3 5M6 8L9 5M1 10.5H11"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </svg>
        </button>

        {/* Vignette + metadata reveal */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas/80 via-transparent to-transparent opacity-0 transition-opacity duration-700 ease-silk group-hover:opacity-100" />

        <div className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-4 p-6 opacity-0 transition-all duration-700 ease-silk group-hover:translate-y-0 group-hover:opacity-100">
          <div className="flex items-end justify-between gap-4">
            <div>
              {media.caption && (
                <p className="serif-display text-lg italic leading-snug text-ink md:text-xl">
                  &ldquo;{media.caption}&rdquo;
                </p>
              )}
              <p className="mt-2 text-[10px] font-medium uppercase tracking-editorial text-ink-muted">
                {formatMonthYear(media.taken_at ?? media.created_at)}
              </p>
            </div>
            <span className="h-[1px] w-8 bg-gilt/70" />
          </div>
        </div>
      </div>
    </motion.figure>
  );
}

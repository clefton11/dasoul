"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useMemo } from "react";
import type { Folder, MediaItem } from "@/types";

interface Props {
  folders: Folder[];
  items: MediaItem[];
  activeSlug?: string;
}

/**
 * Horizontal row of folder cover tiles. Each cover is derived from the
 * folder's chosen cover_media_id if set, otherwise the most recent
 * approved memory that belongs to the folder. Empty folders show a
 * gradient placeholder.
 */
export function FolderTiles({ folders, items, activeSlug }: Props) {
  const covers = useMemo(() => {
    const byFolder = new Map<string, MediaItem[]>();
    for (const m of items) {
      if (!m.folder_id) continue;
      const arr = byFolder.get(m.folder_id) ?? [];
      arr.push(m);
      byFolder.set(m.folder_id, arr);
    }
    const out = new Map<
      string,
      { url: string | null; type: "image" | "video" | null; count: number }
    >();
    for (const f of folders) {
      const list = byFolder.get(f.id) ?? [];
      const explicit = f.cover_media_id
        ? list.find((m) => m.id === f.cover_media_id) ?? null
        : null;
      const cover = explicit ?? list[0] ?? null;
      out.set(f.id, {
        url: cover
          ? cover.media_type === "video"
            ? cover.poster_url ?? cover.url
            : cover.url
          : null,
        type: cover?.media_type ?? null,
        count: list.length
      });
    }
    return out;
  }, [folders, items]);

  if (folders.length === 0) return null;

  return (
    <section className="mb-20 md:mb-28">
      <div className="mb-6 flex items-baseline justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-editorial text-gilt">
            Collections
          </p>
          <h2 className="serif-display mt-2 text-3xl md:text-4xl">
            Sorted by moment.
          </h2>
        </div>
        <span className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
          {folders.length}{" "}
          {folders.length === 1 ? "collection" : "collections"}
        </span>
      </div>

      <div className="-mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-4 md:-mx-16 md:gap-6 md:px-16">
        {folders.map((f, i) => {
          const c = covers.get(f.id);
          const active = activeSlug === f.slug;
          return (
            <motion.div
              key={f.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.6,
                delay: Math.min(i * 0.04, 0.3),
                ease: [0.22, 1, 0.36, 1]
              }}
              className="snap-start shrink-0"
            >
              <Link
                href={`/f/${f.slug}`}
                className={`group relative block w-64 overflow-hidden border transition-colors duration-500 md:w-72 ${
                  active
                    ? "border-gilt"
                    : "border-canvas-hairline hover:border-ink/30"
                }`}
              >
                <div className="relative aspect-[4/5] w-full bg-canvas-soft">
                  {c?.url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={c.url}
                      alt={f.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-1000 ease-silk group-hover:scale-[1.05]"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-gilt/25 via-fuchsia-500/20 to-blue-500/20" />
                  )}

                  {/* Vignette */}
                  <div className="absolute inset-0 bg-gradient-to-t from-canvas via-canvas/30 to-transparent" />

                  {/* Label */}
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <p className="serif-display text-xl leading-tight text-ink md:text-2xl">
                      {f.name}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="h-[1px] w-6 bg-gilt/70 transition-all duration-500 group-hover:w-10" />
                      <span className="text-[10px] font-medium uppercase tracking-editorial text-ink-muted">
                        {c?.count ?? 0}{" "}
                        {(c?.count ?? 0) === 1 ? "memory" : "memories"}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import toast from "react-hot-toast";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Folder, MediaItem } from "@/types";
import { MediaCard } from "./MediaCard";
import { Lightbox } from "./Lightbox";
import { TimelineNav } from "./TimelineNav";
import { SkeletonGrid } from "./SkeletonGrid";
import { Header } from "./Header";
import { UploadModal } from "./UploadModal";
import { FolderTiles } from "./FolderTiles";
import { yearOf } from "@/lib/format";
import { downloadFile } from "@/lib/browser";

// Leaflet needs `window` and can't be SSR'd.
const MapView = dynamic(
  () => import("./MapView").then((m) => m.MapView),
  { ssr: false, loading: () => (
    <div className="flex h-[70vh] items-center justify-center border border-canvas-hairline bg-canvas-soft/40">
      <div className="h-[1px] w-16 animate-breathe bg-gilt" />
    </div>
  )}
);

interface Props {
  initial: MediaItem[];
  folders?: Folder[];
  /**
   * When present, the gallery is scoped to a single folder — realtime
   * updates are filtered, hero is folder-specific, uploads default to it.
   */
  activeFolder?: Folder;
  /**
   * When `activeFolder` is set, this can be the full media list (across
   * all folders) so the folder tiles can still show accurate covers.
   */
  allItemsForTiles?: MediaItem[];
}

export function Gallery({
  initial,
  folders = [],
  activeFolder,
  allItemsForTiles
}: Props) {
  const [items, setItems] = useState<MediaItem[]>(initial);
  const [tilesSource, setTilesSource] = useState<MediaItem[]>(
    allItemsForTiles ?? (activeFolder ? [] : initial)
  );
  const [loading, setLoading] = useState(initial.length === 0);
  const [activeYear, setActiveYear] = useState<number | null>(null);
  const [lightbox, setLightbox] = useState<MediaItem | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "map">("grid");
  const yearRefs = useRef<Record<number, HTMLElement | null>>({});

  useEffect(() => {
    const supabase = supabaseBrowser();
    const hadInitial = initial.length > 0;

    const load = async () => {
      let q = supabase
        .from("media")
        .select("*")
        .eq("status", "approved")
        .order("taken_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(500);
      if (activeFolder) q = q.eq("folder_id", activeFolder.id);
      const { data, error } = await q;
      if (!error && data) setItems(data as MediaItem[]);
      setLoading(false);
    };
    if (!hadInitial) {
      load();
    } else {
      setLoading(false);
    }

    // For folder tiles on a folder page — fetch full media list once
    // so we can compute accurate cover images for siblings.
    if (activeFolder && !allItemsForTiles) {
      supabase
        .from("media")
        .select("*")
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .limit(500)
        .then(({ data }) => {
          if (data) setTilesSource(data as MediaItem[]);
        });
    }

    const channel = supabase
      .channel(activeFolder ? `media-folder-${activeFolder.id}` : "media-public")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "media" },
        (payload) => {
          setItems((prev) => {
            const applyToScoped = (row: MediaItem) => {
              if (activeFolder && row.folder_id !== activeFolder.id) return prev;
              if (row.status !== "approved") return prev;
              if (prev.some((p) => p.id === row.id)) return prev;
              return [row, ...prev];
            };
            if (payload.eventType === "INSERT") {
              return applyToScoped(payload.new as MediaItem);
            }
            if (payload.eventType === "UPDATE") {
              const row = payload.new as MediaItem;
              const belongs = !activeFolder || row.folder_id === activeFolder.id;
              if (row.status === "approved" && belongs) {
                if (prev.some((p) => p.id === row.id)) {
                  return prev.map((p) => (p.id === row.id ? row : p));
                }
                return [row, ...prev];
              }
              return prev.filter((p) => p.id !== row.id);
            }
            if (payload.eventType === "DELETE") {
              const row = payload.old as MediaItem;
              return prev.filter((p) => p.id !== row.id);
            }
            return prev;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFolder?.id]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = q
      ? items.filter((m) => (m.caption ?? "").toLowerCase().includes(q))
      : items;
    const map = new Map<number, MediaItem[]>();
    for (const p of source) {
      const y = yearOf(p.taken_at ?? p.created_at);
      const arr = map.get(y) ?? [];
      arr.push(p);
      map.set(y, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [items, query]);

  const years = useMemo(() => grouped.map(([y]) => y), [grouped]);

  const filtered = useMemo(
    () =>
      activeYear === null
        ? grouped
        : grouped.filter(([y]) => y === activeYear),
    [grouped, activeYear]
  );

  const jumpToYear = (year: number | null) => {
    setActiveYear(year);
    if (year && yearRefs.current[year]) {
      yearRefs.current[year]?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const downloadAll = async (year: number, list: MediaItem[]) => {
    if (list.length === 0) return;
    const toastId = `dl-${year}`;
    toast.loading(`Downloading ${list.length} memories from ${year}…`, {
      id: toastId
    });
    let done = 0;
    for (const item of list) {
      const ext = item.media_type === "video" ? "mp4" : "jpg";
      const stub =
        (item.caption ?? "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 30) || `memory-${done + 1}`;
      try {
        await downloadFile(item.url, `dasoul-${year}-${stub}.${ext}`);
      } catch {
        /* keep going even if one fails */
      }
      done++;
      await new Promise((r) => setTimeout(r, 400));
    }
    toast.success(`Downloaded ${done} memories from ${year}.`, { id: toastId });
  };

  const flat = useMemo(() => filtered.flatMap(([, arr]) => arr), [filtered]);

  return (
    <>
      <Header onSubmit={() => setUploadOpen(true)} />
      <TimelineNav years={years} active={activeYear} onSelect={jumpToYear} />

      <main className="relative mx-auto max-w-[1600px] px-6 pb-32 pt-16 md:px-16 md:pt-24">
        {/* Ambient celebratory orbs behind the hero */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[640px] overflow-hidden"
          aria-hidden="true"
        >
          <div className="absolute left-[12%] top-24 h-80 w-80 rounded-full bg-gilt/20 blur-[120px]" />
          <div className="absolute right-[12%] top-40 h-80 w-80 rounded-full bg-fuchsia-500/20 blur-[120px]" />
          <div className="absolute left-1/2 -top-12 h-72 w-72 -translate-x-1/2 rounded-full bg-blue-500/15 blur-[120px]" />
        </div>

        {activeFolder ? (
          <FolderHero folder={activeFolder} count={items.length} />
        ) : (
          <HomeHero />
        )}

        {/* Folder tiles — on the home page, tile counts follow the live
            `items` list so newly approved memories show up instantly. On a
            folder page, `items` is scoped to one folder, so fall back to
            the pre-fetched full media list. */}
        <FolderTiles
          folders={folders}
          items={activeFolder ? tilesSource : items}
          activeSlug={activeFolder?.slug}
        />

        {/* Search + view toggle */}
        {items.length > 0 && (
          <div className="mb-16 flex flex-col items-center gap-6 md:mb-20 md:flex-row md:justify-center md:gap-10">
            <div className="relative w-full max-w-xl">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search a caption…"
                className="w-full border-b border-canvas-hairline bg-transparent py-3 pl-8 pr-4 text-sm font-light text-ink placeholder:text-ink-faint focus:border-gilt focus:outline-none"
              />
              <svg
                className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 text-ink-faint"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
              >
                <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.2" />
                <path
                  d="M11 11L14 14"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div className="inline-flex items-center border border-canvas-hairline">
              <button
                onClick={() => setViewMode("grid")}
                className={`px-4 py-2 text-[10px] font-medium uppercase tracking-editorial transition-colors ${
                  viewMode === "grid"
                    ? "bg-gilt/15 text-gilt-bright"
                    : "text-ink-faint hover:text-ink"
                }`}
              >
                Grid
              </button>
              <button
                onClick={() => setViewMode("map")}
                className={`px-4 py-2 text-[10px] font-medium uppercase tracking-editorial transition-colors ${
                  viewMode === "map"
                    ? "bg-gilt/15 text-gilt-bright"
                    : "text-ink-faint hover:text-ink"
                }`}
              >
                Map
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <SkeletonGrid />
        ) : viewMode === "map" ? (
          <MapView items={items} onOpen={setLightbox} />
        ) : filtered.length === 0 ? (
          query ? (
            <NoResults query={query} onClear={() => setQuery("")} />
          ) : activeYear !== null ? (
            <NoYearResults year={activeYear} onClear={() => jumpToYear(null)} />
          ) : (
            <EmptyState
              onUpload={() => setUploadOpen(true)}
              folderName={activeFolder?.name}
            />
          )
        ) : (
          <div className="space-y-24">
            <AnimatePresence mode="wait">
              {filtered.map(([year, list]) => (
                <motion.section
                  key={year}
                  ref={(el) => {
                    yearRefs.current[year] = el;
                  }}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6 }}
                >
                  <div className="mb-10 flex flex-wrap items-baseline gap-5 md:mb-14">
                    <h2 className="serif-display text-5xl md:text-6xl">
                      {year}
                    </h2>
                    <span className="inline-flex items-center rounded-full border border-gilt/30 bg-gilt/10 px-3 py-1 text-[10px] font-medium uppercase tracking-editorial text-gilt-bright">
                      {list.length}{" "}
                      {list.length === 1 ? "memory" : "memories"}
                    </span>
                    <button
                      onClick={() => downloadAll(year, list)}
                      className="inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-editorial text-ink-faint transition-colors hover:text-gilt-bright"
                      aria-label={`Download all memories from ${year}`}
                    >
                      <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                        <path
                          d="M6 1V8M6 8L3 5M6 8L9 5M1 10.5H11"
                          stroke="currentColor"
                          strokeWidth="1.2"
                          strokeLinecap="round"
                        />
                      </svg>
                      Download all
                    </button>
                    <span className="ml-auto hidden h-[1px] flex-1 bg-gradient-to-r from-transparent via-canvas-hairline to-transparent md:block" />
                  </div>
                  <div className="masonry">
                    {list.map((m, i) => (
                      <MediaCard
                        key={m.id}
                        media={m}
                        index={i}
                        onOpen={setLightbox}
                      />
                    ))}
                  </div>
                </motion.section>
              ))}
            </AnimatePresence>
          </div>
        )}
      </main>

      <footer className="border-t border-canvas-hairline">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-8 py-10 md:px-16">
          <p className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
            DA&apos;SOUL · MMXXVI
          </p>
          <p className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
            Made together.
          </p>
        </div>
      </footer>

      <Lightbox
        media={lightbox}
        list={flat}
        onClose={() => setLightbox(null)}
        onNavigate={setLightbox}
      />

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        defaultFolderId={activeFolder?.id ?? null}
        folders={folders}
      />
    </>
  );
}

function HomeHero() {
  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto mb-24 max-w-3xl text-center md:mb-32"
    >
      <p className="text-[11px] font-medium uppercase tracking-editorial text-gilt">
        Our core memories
      </p>
      <h1 className="serif-display mt-6 text-5xl leading-[1.05] md:text-7xl">
        The moments we lived,
        <br />
        <em className="gradient-text">saved together.</em>
      </h1>
      <p className="mx-auto mt-8 max-w-xl text-base font-light leading-relaxed text-ink-muted md:text-lg">
        A living folder for the photos and clips we don&rsquo;t want to
        forget. Add whatever feels worth keeping — the curator sees it
        first.
      </p>
      <div className="mx-auto mt-10 h-[1px] w-16 bg-gradient-to-r from-transparent via-gilt to-transparent" />
    </motion.section>
  );
}

function FolderHero({ folder, count }: { folder: Folder; count: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto mb-20 max-w-3xl text-center md:mb-24"
    >
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-editorial text-ink-faint transition-colors hover:text-gilt-bright"
      >
        <span>←</span> All collections
      </Link>
      <p className="mt-6 text-[11px] font-medium uppercase tracking-editorial text-gilt">
        Collection
      </p>
      <h1 className="serif-display mt-4 text-5xl leading-[1.05] md:text-6xl">
        {folder.name}
      </h1>
      {folder.description && (
        <p className="mx-auto mt-6 max-w-xl text-base font-light leading-relaxed text-ink-muted md:text-lg">
          {folder.description}
        </p>
      )}
      <p className="mt-6 text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
        {count} {count === 1 ? "memory" : "memories"}
      </p>
      <div className="mx-auto mt-8 h-[1px] w-16 bg-gradient-to-r from-transparent via-gilt to-transparent" />
    </motion.section>
  );
}

function EmptyState({
  onUpload,
  folderName
}: {
  onUpload: () => void;
  folderName?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto flex max-w-lg flex-col items-center py-24 text-center"
    >
      <div className="h-[1px] w-12 bg-gradient-to-r from-transparent via-gilt to-transparent" />
      <h3 className="serif-display mt-8 text-3xl italic">
        {folderName ? `${folderName} is empty.` : "Waiting for the first one."}
      </h3>
      <p className="mt-4 text-sm font-light leading-relaxed text-ink-muted">
        Drop a photo or clip below. Once the curator gives it a look, it will
        appear right here for everyone.
      </p>
      <button
        onClick={onUpload}
        className="mt-10 border border-gilt/40 px-8 py-3 text-[10px] font-medium uppercase tracking-editorial text-gilt-bright transition-colors hover:border-gilt hover:text-ink"
      >
        Add a memory
      </button>
    </motion.div>
  );
}

function NoResults({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-24 text-center">
      <div className="h-[1px] w-12 bg-gradient-to-r from-transparent via-gilt to-transparent" />
      <h3 className="serif-display mt-8 text-3xl italic">
        Nothing matches &ldquo;{query}&rdquo;.
      </h3>
      <p className="mt-4 text-sm font-light leading-relaxed text-ink-muted">
        Try a different word, or clear the search.
      </p>
      <button
        onClick={onClear}
        className="mt-10 border border-gilt/40 px-8 py-3 text-[10px] font-medium uppercase tracking-editorial text-gilt-bright transition-colors hover:border-gilt"
      >
        Clear search
      </button>
    </div>
  );
}

function NoYearResults({
  year,
  onClear
}: {
  year: number;
  onClear: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-24 text-center">
      <div className="h-[1px] w-12 bg-gradient-to-r from-transparent via-gilt to-transparent" />
      <h3 className="serif-display mt-8 text-3xl italic">
        No memories from {year} yet.
      </h3>
      <p className="mt-4 text-sm font-light leading-relaxed text-ink-muted">
        Come back to all eras to see the rest.
      </p>
      <button
        onClick={onClear}
        className="mt-10 border border-gilt/40 px-8 py-3 text-[10px] font-medium uppercase tracking-editorial text-gilt-bright transition-colors hover:border-gilt"
      >
        Show all years
      </button>
    </div>
  );
}

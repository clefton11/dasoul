"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import toast from "react-hot-toast";
import type { Folder, MediaItem } from "@/types";
import { supabaseBrowser } from "@/lib/supabase/client";
import { UploadModal } from "@/components/UploadModal";
import { formatLongDate, slugify } from "@/lib/format";

type Tab = "pending" | "approved";

export default function AdminDashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("pending");
  const [items, setItems] = useState<MediaItem[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [uploadOpen, setUploadOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{
    ids: string[];
    label: string;
  } | null>(null);
  const [pendingFolderDelete, setPendingFolderDelete] = useState<Folder | null>(
    null
  );

  // Auth guard
  useEffect(() => {
    const supabase = supabaseBrowser();
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) router.replace("/admin-portal");
      else setUserEmail(data.user.email ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (!session) router.replace("/admin-portal");
    });
    return () => sub.subscription.unsubscribe();
  }, [router]);

  // Fetch + realtime
  useEffect(() => {
    const supabase = supabaseBrowser();
    const load = async () => {
      setLoading(true);
      const [mediaRes, foldersRes] = await Promise.all([
        supabase
          .from("media")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase
          .from("folders")
          .select("*")
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false })
      ]);
      if (mediaRes.data) setItems(mediaRes.data as MediaItem[]);
      if (foldersRes.data) setFolders(foldersRes.data as Folder[]);
      setLoading(false);
    };
    load();

    const mediaChannel = supabase
      .channel("media-admin")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "media" },
        (payload) => {
          setItems((prev) => {
            if (payload.eventType === "INSERT") {
              const row = payload.new as MediaItem;
              if (prev.some((p) => p.id === row.id)) return prev;
              return [row, ...prev];
            }
            if (payload.eventType === "UPDATE") {
              const row = payload.new as MediaItem;
              return prev.map((p) => (p.id === row.id ? row : p));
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

    const foldersChannel = supabase
      .channel("folders-admin")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "folders" },
        (payload) => {
          setFolders((prev) => {
            if (payload.eventType === "INSERT") {
              const row = payload.new as Folder;
              if (prev.some((f) => f.id === row.id)) return prev;
              return [...prev, row].sort(
                (a, b) =>
                  a.sort_order - b.sort_order ||
                  b.created_at.localeCompare(a.created_at)
              );
            }
            if (payload.eventType === "UPDATE") {
              const row = payload.new as Folder;
              return prev.map((f) => (f.id === row.id ? row : f));
            }
            if (payload.eventType === "DELETE") {
              const row = payload.old as Folder;
              return prev.filter((f) => f.id !== row.id);
            }
            return prev;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(mediaChannel);
      supabase.removeChannel(foldersChannel);
    };
  }, []);

  // ---- Folder CRUD ----
  const createFolder = async (name: string, description: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const supabase = supabaseBrowser();
    // Ensure unique slug — append -2, -3 if needed.
    const base = slugify(trimmed);
    let slug = base;
    let n = 2;
    while (folders.some((f) => f.slug === slug)) {
      slug = `${base}-${n++}`;
    }
    const { error } = await supabase.from("folders").insert({
      name: trimmed,
      slug,
      description: description.trim() || null,
      sort_order: folders.length
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Created "${trimmed}".`);
  };

  const deleteFolder = async (folder: Folder) => {
    const supabase = supabaseBrowser();
    const { error } = await supabase
      .from("folders")
      .delete()
      .eq("id", folder.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Deleted "${folder.name}".`);
    setPendingFolderDelete(null);
  };

  // Move a memory into a folder (or clear it).
  const moveToFolder = async (mediaId: string, folderId: string | null) => {
    const supabase = supabaseBrowser();
    // Optimistic update — realtime will reconcile.
    setItems((prev) =>
      prev.map((p) => (p.id === mediaId ? { ...p, folder_id: folderId } : p))
    );
    const { error } = await supabase
      .from("media")
      .update({ folder_id: folderId })
      .eq("id", mediaId);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(
      folderId
        ? `Moved to "${folders.find((f) => f.id === folderId)?.name ?? "folder"}".`
        : "Removed from folder."
    );
  };

  // Pin a specific memory as its folder's cover.
  const setFolderCover = async (folderId: string, mediaId: string) => {
    const supabase = supabaseBrowser();
    setFolders((prev) =>
      prev.map((f) =>
        f.id === folderId ? { ...f, cover_media_id: mediaId } : f
      )
    );
    const { error } = await supabase
      .from("folders")
      .update({ cover_media_id: mediaId })
      .eq("id", folderId);
    if (error) {
      toast.error(error.message);
      return;
    }
    const folder = folders.find((f) => f.id === folderId);
    toast.success(
      folder ? `Set as cover for "${folder.name}".` : "Folder cover updated."
    );
  };

  // Edit a memory's caption.
  const updateCaption = async (mediaId: string, caption: string | null) => {
    const supabase = supabaseBrowser();
    setItems((prev) =>
      prev.map((p) => (p.id === mediaId ? { ...p, caption } : p))
    );
    const { error } = await supabase
      .from("media")
      .update({ caption })
      .eq("id", mediaId);
    if (error) {
      toast.error(error.message);
    }
  };

  const folderCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const item of items) {
      if (item.folder_id) {
        m.set(item.folder_id, (m.get(item.folder_id) ?? 0) + 1);
      }
    }
    return m;
  }, [items]);

  const list = useMemo(() => {
    const base = items.filter((p) => p.status === tab);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter((p) => (p.caption ?? "").toLowerCase().includes(q));
  }, [items, tab, query]);

  const pendingCount = items.filter((p) => p.status === "pending").length;
  const approvedCount = items.filter((p) => p.status === "approved").length;

  useEffect(() => {
    setSelected(new Set());
  }, [tab]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () => {
    if (selected.size === list.length) setSelected(new Set());
    else setSelected(new Set(list.map((p) => p.id)));
  };

  const approve = async (ids: string[]) => {
    if (ids.length === 0) return;
    const supabase = supabaseBrowser();
    const { error } = await supabase
      .from("media")
      .update({ status: "approved" })
      .in("id", ids);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(
      ids.length === 1 ? "Memory approved." : `${ids.length} memories approved.`
    );
    setSelected(new Set());
  };

  const remove = async (ids: string[]) => {
    if (ids.length === 0) return;
    const supabase = supabaseBrowser();
    const toDelete = items.filter((p) => ids.includes(p.id));
    // Remove both the media file and its poster (if any).
    const paths = toDelete
      .flatMap((p) => [p.storage_path, p.poster_path])
      .filter((p): p is string => Boolean(p));

    if (paths.length) {
      await supabase.storage.from("media").remove(paths);
    }
    const { error } = await supabase.from("media").delete().in("id", ids);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(
      ids.length === 1 ? "Removed." : `${ids.length} memories removed.`
    );
    setSelected(new Set());
    setPendingDelete(null);
  };

  const confirmRemove = (ids: string[]) => {
    if (ids.length === 0) return;
    const label =
      ids.length === 1
        ? "this memory"
        : `${ids.length} memories`;
    setPendingDelete({ ids, label });
  };

  const signOut = async () => {
    const supabase = supabaseBrowser();
    await supabase.auth.signOut();
    router.replace("/admin-portal");
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-canvas-hairline bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-8 py-6 md:px-16">
          <div className="flex items-center gap-6">
            <Link href="/" className="group flex items-center gap-3">
              <span className="h-[1px] w-6 bg-gilt/60 transition-all duration-500 group-hover:w-10" />
              <span className="serif-display text-lg">DA&apos;SOUL</span>
            </Link>
            <span className="hidden text-[10px] font-light uppercase tracking-editorial text-ink-faint md:inline">
              · Curator Dashboard
            </span>
          </div>
          <div className="flex items-center gap-6">
            {userEmail && (
              <span className="hidden text-[10px] font-light uppercase tracking-editorial text-ink-faint md:inline">
                {userEmail}
              </span>
            )}
            <button
              onClick={() => setUploadOpen(true)}
              className="border border-gilt/40 px-5 py-2 text-[10px] font-light uppercase tracking-editorial text-gilt-bright transition-colors hover:border-gilt"
            >
              Publish
            </button>
            <button
              onClick={signOut}
              className="text-[10px] font-light uppercase tracking-editorial text-ink-faint transition-colors hover:text-ink"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-8 py-16 md:px-16 md:py-24">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        >
          <p className="text-[10px] font-light uppercase tracking-editorial text-gilt-deep">
            Curation
          </p>
          <h1 className="serif-display mt-3 text-5xl md:text-6xl">
            {pendingCount === 0
              ? "All caught up."
              : pendingCount === 1
                ? "One memory needs your eye."
                : `${pendingCount} memories need your eye.`}
          </h1>
        </motion.div>

        {/* Folder management */}
        <FolderPanel
          folders={folders}
          counts={folderCounts}
          onCreate={createFolder}
          onRequestDelete={setPendingFolderDelete}
        />

        <div className="mt-16 flex items-center gap-10 border-b border-canvas-hairline">
          {(["pending", "approved"] as Tab[]).map((t) => {
            const active = tab === t;
            const count = t === "pending" ? pendingCount : approvedCount;
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`relative pb-4 text-[11px] font-light uppercase tracking-editorial transition-colors duration-500 ${
                  active ? "text-ink" : "text-ink-faint hover:text-ink-muted"
                }`}
              >
                {t} <span className="ml-1 text-ink-faint">({count})</span>
                {active && (
                  <motion.span
                    layoutId="tab-underline"
                    className="absolute -bottom-[1px] left-0 right-0 h-[1px] bg-gilt"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative mt-8 max-w-md">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by caption…"
            className="w-full border-b border-canvas-hairline bg-transparent py-2 pl-6 pr-2 text-sm font-light text-ink placeholder:text-ink-faint focus:border-gilt focus:outline-none"
          />
          <svg
            className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 text-ink-faint"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
          >
            <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.2" />
            <path d="M11 11L14 14" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </div>

        <AnimatePresence>
          {selected.size > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="sticky top-[97px] z-20 mt-8 flex items-center justify-between border border-gilt/30 bg-canvas-soft/90 px-6 py-4 backdrop-blur-md"
            >
              <p className="text-[10px] font-light uppercase tracking-editorial text-ink">
                {selected.size} selected
              </p>
              <div className="flex items-center gap-6">
                <button
                  onClick={() => setSelected(new Set())}
                  className="text-[10px] font-light uppercase tracking-editorial text-ink-faint hover:text-ink"
                >
                  Clear
                </button>
                {tab === "pending" && (
                  <button
                    onClick={() => approve(Array.from(selected))}
                    className="border border-gilt/40 px-5 py-2 text-[10px] font-light uppercase tracking-editorial text-gilt-bright transition-colors hover:border-gilt"
                  >
                    Approve all
                  </button>
                )}
                <button
                  onClick={() => confirmRemove(Array.from(selected))}
                  className="border border-ink/20 px-5 py-2 text-[10px] font-light uppercase tracking-editorial text-ink transition-colors hover:border-red-400 hover:text-red-400"
                >
                  Delete all
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {list.length > 0 && (
          <div className="mt-10 flex items-center justify-between">
            <button
              onClick={toggleAll}
              className="text-[10px] font-light uppercase tracking-editorial text-ink-faint hover:text-ink"
            >
              {selected.size === list.length ? "Deselect all" : "Select all"}
            </button>
            <p className="text-[10px] font-light uppercase tracking-editorial text-ink-faint">
              {list.length} {list.length === 1 ? "item" : "items"}
            </p>
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {loading ? (
            Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="shimmer aspect-[4/5] rounded-[2px] bg-canvas-soft/60"
              />
            ))
          ) : list.length === 0 ? (
            <div className="col-span-full py-32 text-center">
              <div className="mx-auto h-[1px] w-10 bg-gilt/50" />
              <p className="serif-display mt-6 text-2xl italic text-ink-muted">
                {tab === "pending"
                  ? "No memories await approval."
                  : "Nothing published yet."}
              </p>
            </div>
          ) : (
            <AnimatePresence>
              {list.map((m) => {
                const folder = folders.find((f) => f.id === m.folder_id);
                const isCover = !!(folder && folder.cover_media_id === m.id);
                return (
                  <AdminCard
                    key={m.id}
                    media={m}
                    selected={selected.has(m.id)}
                    onToggle={() => toggle(m.id)}
                    onApprove={() => approve([m.id])}
                    onReject={() => confirmRemove([m.id])}
                    showApprove={tab === "pending"}
                    folders={folders}
                    onMoveToFolder={(fid) => moveToFolder(m.id, fid)}
                    onUpdateCaption={(caption) =>
                      updateCaption(m.id, caption)
                    }
                    isCover={isCover}
                    onSetAsCover={
                      m.folder_id
                        ? () => setFolderCover(m.folder_id!, m.id)
                        : undefined
                    }
                  />
                );
              })}
            </AnimatePresence>
          )}
        </div>
      </main>

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        autoApprove
        folders={folders}
      />

      {/* Delete confirmation */}
      <AnimatePresence>
        {pendingDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/85 backdrop-blur-md"
            onClick={() => setPendingDelete(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="m-4 w-full max-w-md border border-canvas-hairline bg-canvas-soft p-8"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="text-[10px] font-medium uppercase tracking-editorial text-red-400">
                Confirm deletion
              </p>
              <h3 className="serif-display mt-3 text-2xl md:text-3xl">
                Delete {pendingDelete.label}?
              </h3>
              <p className="mt-3 text-sm font-light leading-relaxed text-ink-muted">
                This removes the file and any poster from storage. It cannot be
                undone.
              </p>
              <div className="mt-8 flex items-center justify-end gap-4">
                <button
                  onClick={() => setPendingDelete(null)}
                  className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  onClick={() => remove(pendingDelete.ids)}
                  className="border border-red-400/50 px-6 py-2 text-[10px] font-medium uppercase tracking-editorial text-red-400 transition-colors hover:border-red-400 hover:bg-red-400/10"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Folder delete confirmation */}
      <AnimatePresence>
        {pendingFolderDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-canvas/85 backdrop-blur-md"
            onClick={() => setPendingFolderDelete(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="m-4 w-full max-w-md border border-canvas-hairline bg-canvas-soft p-8"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="text-[10px] font-medium uppercase tracking-editorial text-red-400">
                Delete collection
              </p>
              <h3 className="serif-display mt-3 text-2xl md:text-3xl">
                Delete &ldquo;{pendingFolderDelete.name}&rdquo;?
              </h3>
              <p className="mt-3 text-sm font-light leading-relaxed text-ink-muted">
                The memories inside won&rsquo;t be deleted &mdash; they stay in
                the gallery, just uncategorized.
              </p>
              <div className="mt-8 flex items-center justify-end gap-4">
                <button
                  onClick={() => setPendingFolderDelete(null)}
                  className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  onClick={() => deleteFolder(pendingFolderDelete)}
                  className="border border-red-400/50 px-6 py-2 text-[10px] font-medium uppercase tracking-editorial text-red-400 transition-colors hover:border-red-400 hover:bg-red-400/10"
                >
                  Delete collection
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FolderPanel({
  folders,
  counts,
  onCreate,
  onRequestDelete
}: {
  folders: Folder[];
  counts: Map<string, number>;
  onCreate: (name: string, description: string) => Promise<void>;
  onRequestDelete: (f: Folder) => void;
}) {
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    await onCreate(name, description);
    setBusy(false);
    setName("");
    setDescription("");
    setShowNew(false);
  };

  return (
    <div className="mt-12 border border-canvas-hairline bg-canvas-soft/40 p-6 md:p-8">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-editorial text-gilt-deep">
            Collections
          </p>
          <h2 className="serif-display mt-1 text-2xl md:text-3xl">
            Folders {folders.length > 0 && (
              <span className="ml-2 text-base font-light text-ink-faint">
                ({folders.length})
              </span>
            )}
          </h2>
        </div>
        <button
          onClick={() => setShowNew((v) => !v)}
          className="border border-gilt/40 px-4 py-2 text-[10px] font-medium uppercase tracking-editorial text-gilt-bright transition-colors hover:border-gilt"
        >
          {showNew ? "Cancel" : "+ New folder"}
        </button>
      </div>

      <AnimatePresence>
        {showNew && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={submit}
            className="overflow-hidden"
          >
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
                  Name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  autoFocus
                  placeholder="Pangasinan trip"
                  className="mt-2 w-full border-b border-canvas-hairline bg-transparent pb-2 font-light text-ink placeholder:text-ink-faint focus:border-gilt focus:outline-none"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-[10px] font-medium uppercase tracking-editorial text-ink-faint">
                  Description (optional)
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={140}
                  placeholder="A weekend at the coast."
                  className="mt-2 w-full border-b border-canvas-hairline bg-transparent pb-2 font-light text-ink placeholder:text-ink-faint focus:border-gilt focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                disabled={!name.trim() || busy}
                className="border border-gilt/40 px-6 py-2 text-[10px] font-medium uppercase tracking-editorial text-gilt-bright transition-colors hover:border-gilt disabled:opacity-30"
              >
                {busy ? "Creating…" : "Create folder"}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {folders.length > 0 && (
        <ul className="mt-6 flex flex-wrap gap-2">
          {folders.map((f) => {
            const count = counts.get(f.id) ?? 0;
            return (
              <li
                key={f.id}
                className="group flex items-center gap-2 border border-canvas-hairline bg-canvas/40 px-3 py-1.5"
              >
                <Link
                  href={`/f/${f.slug}`}
                  className="text-sm font-light text-ink transition-colors hover:text-gilt-bright"
                  target="_blank"
                >
                  {f.name}
                </Link>
                <span className="text-[9px] font-medium uppercase tracking-editorial text-ink-faint">
                  {count}
                </span>
                <button
                  onClick={() => onRequestDelete(f)}
                  aria-label={`Delete ${f.name}`}
                  className="ml-1 text-ink-faint transition-colors hover:text-red-400"
                >
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path
                      d="M1 1L9 9M9 1L1 9"
                      stroke="currentColor"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {folders.length === 0 && !showNew && (
        <p className="mt-6 text-sm font-light italic text-ink-faint">
          No folders yet. Create one to group memories into a collection.
        </p>
      )}
    </div>
  );
}

function AdminCard({
  media,
  selected,
  onToggle,
  onApprove,
  onReject,
  showApprove,
  folders,
  onMoveToFolder,
  onUpdateCaption,
  isCover,
  onSetAsCover
}: {
  media: MediaItem;
  selected: boolean;
  onToggle: () => void;
  onApprove: () => void;
  onReject: () => void;
  showApprove: boolean;
  folders: Folder[];
  onMoveToFolder: (folderId: string | null) => void;
  onUpdateCaption: (caption: string | null) => void;
  isCover: boolean;
  onSetAsCover?: () => void;
}) {
  const isVid = media.media_type === "video";
  const currentFolderName =
    folders.find((f) => f.id === media.folder_id)?.name ?? null;
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(media.caption ?? "");
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className={`group relative overflow-hidden border transition-colors ${
        selected ? "border-gilt" : "border-canvas-hairline hover:border-ink/30"
      }`}
    >
      <button
        onClick={onToggle}
        className="absolute left-3 top-3 z-10 flex h-6 w-6 items-center justify-center border border-ink/40 bg-canvas/70 backdrop-blur"
        aria-label="Select"
      >
        {selected && (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <path
              d="M1 5L4 8L9 1"
              stroke="#FBBF24"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>

      {isVid && (
        <span className="absolute right-3 top-3 z-10 border border-ink/25 bg-canvas/70 px-1.5 py-[2px] text-[8px] font-light uppercase tracking-editorial text-ink backdrop-blur">
          Video
        </span>
      )}

      {isCover && (
        <span className="absolute right-3 top-3 z-10 flex items-center gap-1 border border-gilt/60 bg-gilt/20 px-1.5 py-[2px] text-[8px] font-medium uppercase tracking-editorial text-gilt-bright backdrop-blur">
          <svg width="8" height="8" viewBox="0 0 12 12" fill="currentColor">
            <path
              d="M6 1L7.545 4.13 11 4.635 8.5 7.07l.59 3.435L6 8.885 2.91 10.505 3.5 7.07 1 4.635 4.455 4.13z"
              strokeLinejoin="round"
            />
          </svg>
          Cover
        </span>
      )}

      <div className="relative aspect-[4/5] w-full bg-canvas-soft">
        {isVid ? (
          media.poster_url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={media.poster_url}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <video
              src={media.url}
              muted
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
          )
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={media.url}
            alt={media.caption ?? ""}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        )}
      </div>

      <div className="space-y-3 border-t border-canvas-hairline bg-canvas-soft px-4 py-4">
        {/* Editable caption */}
        {editingCaption ? (
          <input
            autoFocus
            value={captionDraft}
            onChange={(e) => setCaptionDraft(e.target.value)}
            onBlur={() => {
              const trimmed = captionDraft.trim();
              const next = trimmed || null;
              if (next !== (media.caption ?? null)) onUpdateCaption(next);
              setEditingCaption(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                (e.currentTarget as HTMLInputElement).blur();
              }
              if (e.key === "Escape") {
                setCaptionDraft(media.caption ?? "");
                setEditingCaption(false);
              }
            }}
            maxLength={140}
            placeholder="Add a caption…"
            className="w-full border-b border-gilt/40 bg-transparent pb-1 text-sm font-light text-ink placeholder:text-ink-faint focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setCaptionDraft(media.caption ?? "");
              setEditingCaption(true);
            }}
            className="group/cap block w-full text-left"
            title="Click to edit"
          >
            {media.caption ? (
              <p className="line-clamp-2 text-sm font-light text-ink transition-colors group-hover/cap:text-gilt-bright">
                &ldquo;{media.caption}&rdquo;
              </p>
            ) : (
              <p className="text-sm font-light italic text-ink-faint transition-colors group-hover/cap:text-gilt-bright">
                + Add caption
              </p>
            )}
          </button>
        )}

        <p className="text-[9px] font-medium uppercase tracking-editorial text-ink-faint">
          {formatLongDate(media.taken_at ?? media.created_at)}
        </p>

        {/* Folder assignment */}
        <div>
          <label className="text-[9px] font-medium uppercase tracking-editorial text-ink-faint">
            Collection
          </label>
          <select
            value={media.folder_id ?? ""}
            onChange={(e) => onMoveToFolder(e.target.value || null)}
            className={`mt-1 w-full border-b border-canvas-hairline bg-transparent pb-1 text-xs font-light focus:border-gilt focus:outline-none [color-scheme:dark] ${
              currentFolderName ? "text-gilt-bright" : "text-ink-faint"
            }`}
          >
            <option
              value=""
              style={{ background: "#141C33", color: "#F1F5F9" }}
            >
              — Uncategorized —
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

        <div className="flex items-center gap-2 pt-1">
          {showApprove && (
            <button
              onClick={onApprove}
              className="flex-1 border border-gilt/40 py-2 text-[9px] font-light uppercase tracking-editorial text-gilt-bright transition-colors hover:border-gilt"
            >
              Approve
            </button>
          )}
          {onSetAsCover && (
            <button
              onClick={onSetAsCover}
              disabled={isCover}
              title={
                isCover
                  ? "This is the folder cover"
                  : "Set as folder cover"
              }
              aria-label={isCover ? "Folder cover" : "Set as folder cover"}
              className={`flex h-[30px] w-[30px] items-center justify-center border transition-colors ${
                isCover
                  ? "border-gilt bg-gilt/15 text-gilt-bright"
                  : "border-ink/15 text-ink-muted hover:border-gilt hover:text-gilt-bright"
              }`}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill={isCover ? "currentColor" : "none"}>
                <path
                  d="M6 1L7.545 4.13 11 4.635 8.5 7.07l.59 3.435L6 8.885 2.91 10.505 3.5 7.07 1 4.635 4.455 4.13z"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}
          <button
            onClick={onReject}
            className="flex-1 border border-ink/15 py-2 text-[9px] font-light uppercase tracking-editorial text-ink-muted transition-colors hover:border-red-400 hover:text-red-400"
          >
            {showApprove ? "Reject" : "Delete"}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

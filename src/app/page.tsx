import { Gallery } from "@/components/Gallery";
import { supabaseServer } from "@/lib/supabase/server";
import type { Folder, MediaItem } from "@/types";

export const revalidate = 0;

export default async function HomePage() {
  let initial: MediaItem[] = [];
  let folders: Folder[] = [];

  try {
    const supabase = supabaseServer();
    const [mediaRes, foldersRes] = await Promise.all([
      supabase
        .from("media")
        .select("*")
        .eq("status", "approved")
        .order("taken_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("folders")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false })
        .limit(50)
    ]);
    if (mediaRes.data) initial = mediaRes.data as MediaItem[];
    if (foldersRes.data) folders = foldersRes.data as Folder[];
  } catch {
    // Env not yet configured — client-side load will handle it.
  }

  return <Gallery initial={initial} folders={folders} />;
}

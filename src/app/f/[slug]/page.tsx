import { notFound } from "next/navigation";
import { Gallery } from "@/components/Gallery";
import { supabaseServer } from "@/lib/supabase/server";
import type { Folder, MediaItem } from "@/types";

export const revalidate = 0;

export async function generateMetadata({
  params
}: {
  params: { slug: string };
}) {
  try {
    const supabase = supabaseServer();
    const { data } = await supabase
      .from("folders")
      .select("name, description")
      .eq("slug", params.slug)
      .maybeSingle();
    if (data) {
      return {
        title: `${data.name} — DA'SOUL`,
        description: data.description ?? `Memories from ${data.name}.`
      };
    }
  } catch {
    /* fall through */
  }
  return { title: "DA'SOUL" };
}

export default async function FolderPage({
  params
}: {
  params: { slug: string };
}) {
  const supabase = supabaseServer();

  const { data: folder } = await supabase
    .from("folders")
    .select("*")
    .eq("slug", params.slug)
    .maybeSingle();

  if (!folder) notFound();

  const [mediaRes, allFoldersRes, allApprovedRes] = await Promise.all([
    supabase
      .from("media")
      .select("*")
      .eq("status", "approved")
      .eq("folder_id", folder.id)
      .order("taken_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("folders")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .limit(50),
    // Small sample for computing sibling folder covers on the tile row.
    supabase
      .from("media")
      .select("*")
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(200)
  ]);

  const initial = (mediaRes.data ?? []) as MediaItem[];
  const folders = (allFoldersRes.data ?? []) as Folder[];
  const allItemsForTiles = (allApprovedRes.data ?? []) as MediaItem[];

  return (
    <Gallery
      initial={initial}
      folders={folders}
      activeFolder={folder as Folder}
      allItemsForTiles={allItemsForTiles}
    />
  );
}

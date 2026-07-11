export type MediaType = "image" | "video";
export type MediaStatus = "pending" | "approved";

export interface MediaItem {
  id: string;
  url: string;
  storage_path: string;
  media_type: MediaType;
  poster_url: string | null;
  poster_path: string | null;
  status: MediaStatus;
  caption: string | null;
  dominant_color: string | null;
  blurhash: string | null;
  width: number | null;
  height: number | null;
  duration: number | null;
  taken_at: string | null;
  created_at: string;
  folder_id: string | null;
  location_name: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface Folder {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  cover_media_id: string | null;
  sort_order: number;
  created_at: string;
}

export interface Reaction {
  id: string;
  media_id: string;
  emoji: string;
  fingerprint: string;
  created_at: string;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import { supabaseBrowser } from "@/lib/supabase/client";
import { getFingerprint } from "@/lib/browser";
import type { Reaction } from "@/types";

const EMOJIS = ["❤️", "🙌", "🔥", "😂", "😍"] as const;

interface Props {
  mediaId: string;
}

/**
 * Merge two lists of reactions, deduped by the DB unique key
 * (media_id, fingerprint, emoji). Real (UUID) rows always win over
 * optimistic (`tmp-…`) rows so late-arriving fetches and realtime
 * events never wipe out an optimistic click.
 */
function mergeReactions(current: Reaction[], incoming: Reaction[]): Reaction[] {
  const key = (r: Reaction) => `${r.media_id}|${r.fingerprint}|${r.emoji}`;
  const map = new Map<string, Reaction>();
  for (const r of current) map.set(key(r), r);
  for (const r of incoming) {
    const k = key(r);
    const existing = map.get(k);
    if (!existing || existing.id.startsWith("tmp-")) {
      map.set(k, r);
    }
  }
  return Array.from(map.values());
}

export function Reactions({ mediaId }: Props) {
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const fingerprint = useMemo(() => getFingerprint(), []);

  useEffect(() => {
    const supabase = supabaseBrowser();
    let cancelled = false;

    supabase
      .from("reactions")
      .select("*")
      .eq("media_id", mediaId)
      .then(({ data }) => {
        if (cancelled || !data) return;
        setReactions((prev) => mergeReactions(prev, data as Reaction[]));
      });

    const channel = supabase
      .channel(`reactions-${mediaId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "reactions",
          filter: `media_id=eq.${mediaId}`
        },
        (payload) => {
          setReactions((prev) => {
            if (payload.eventType === "INSERT") {
              return mergeReactions(prev, [payload.new as Reaction]);
            }
            if (payload.eventType === "DELETE") {
              const row = payload.old as Reaction;
              return prev.filter((r) => r.id !== row.id);
            }
            return prev;
          });
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [mediaId]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of reactions) m.set(r.emoji, (m.get(r.emoji) ?? 0) + 1);
    return m;
  }, [reactions]);

  const myReactions = useMemo(
    () =>
      new Set(
        reactions
          .filter((r) => r.fingerprint === fingerprint)
          .map((r) => r.emoji)
      ),
    [reactions, fingerprint]
  );

  const toggle = async (emoji: string) => {
    const supabase = supabaseBrowser();
    const mine = reactions.find(
      (r) => r.emoji === emoji && r.fingerprint === fingerprint
    );

    if (mine) {
      // Optimistic removal — remember for rollback
      const snapshot = mine;
      setReactions((prev) => prev.filter((r) => r.id !== snapshot.id));
      const { error } = await supabase
        .from("reactions")
        .delete()
        .eq("id", snapshot.id);
      if (error) {
        // rollback
        setReactions((prev) => mergeReactions(prev, [snapshot]));
      }
      return;
    }

    // Optimistic insert
    const optimistic: Reaction = {
      id: `tmp-${crypto.randomUUID()}`,
      media_id: mediaId,
      emoji,
      fingerprint,
      created_at: new Date().toISOString()
    };
    setReactions((prev) => mergeReactions(prev, [optimistic]));

    const { data, error } = await supabase
      .from("reactions")
      .insert({ media_id: mediaId, emoji, fingerprint })
      .select()
      .single();

    if (error) {
      console.error("[reactions] insert failed", error);
      setReactions((prev) => prev.filter((r) => r.id !== optimistic.id));
      const missing =
        /does not exist|relation .* does not exist|404|Not Found/i.test(
          error.message ?? ""
        ) || error.code === "42P01" || error.code === "PGRST205";
      toast.error(
        missing
          ? "Reactions aren't set up yet — run supabase/migration-002.sql in Supabase and refresh."
          : `Couldn't react: ${error.message ?? "unknown error"}`,
        { duration: 6000 }
      );
    } else if (data) {
      // Replace the tmp row with the real one (matched by content key)
      setReactions((prev) => mergeReactions(prev, [data as Reaction]));
    }
  };

  return (
    <div className="flex items-center gap-2">
      {EMOJIS.map((e) => {
        const count = counts.get(e) ?? 0;
        const active = myReactions.has(e);
        return (
          <motion.button
            key={e}
            whileTap={{ scale: 0.85 }}
            whileHover={{ y: -2 }}
            onClick={(ev) => {
              ev.stopPropagation();
              toggle(e);
            }}
            className={`flex h-10 items-center gap-2 rounded-full border px-3 text-sm transition-colors duration-300 ${
              active
                ? "border-gilt/60 bg-gilt/15 text-white"
                : "border-white/20 bg-black/30 text-white/85 hover:border-white/40 hover:bg-black/50"
            }`}
            aria-pressed={active}
            aria-label={`React with ${e}`}
          >
            <span className="text-base leading-none">{e}</span>
            {count > 0 && (
              <span className="tabular-nums text-[11px] font-medium">
                {count}
              </span>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}

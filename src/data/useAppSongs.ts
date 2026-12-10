import { useCallback, useEffect, useRef, useState } from "react";
import type { LyricLine, ResolvedOuenPoint } from "../types";
import { loadAppData, probeAllAudio, type AppData } from "./load";

/**
 * Loads the setlist and song payloads, probes audio availability in batches,
 * and exposes an immutable updater for dev-mode edits.
 */
export function useAppSongs(prioritySongId: string | null) {
  const [data, setData] = useState<AppData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const initialPriorityIdRef = useRef(prioritySongId);

  useEffect(() => {
    let cancelled = false;
    loadAppData()
      .then((loaded) => {
        if (!cancelled) {
          setData(loaded);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const hasLoaded = data !== null;
  useEffect(() => {
    if (!hasLoaded || !data) return;
    let cancelled = false;
    void probeAllAudio(
      data.songs,
      initialPriorityIdRef.current,
      (results) => {
        const byId = new Map(results.map((r) => [r.id, r]));
        setData((prev) => {
          if (!prev) return prev;
          let changed = false;
          const nextSongs = prev.songs.map((entry) => {
            const res = byId.get(entry.meta.id);
            if (!res) return entry;
            if (entry.audioMissing === res.audioMissing && entry.song.audio === res.audio) {
              return entry;
            }
            changed = true;
            return {
              ...entry,
              audioMissing: res.audioMissing,
              song: entry.song.audio === res.audio ? entry.song : { ...entry.song, audio: res.audio },
            };
          });
          return changed ? { ...prev, songs: nextSongs } : prev;
        });
      },
      () => cancelled,
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLoaded]);

  const updateSong = useCallback(
    (songId: string, lyrics: LyricLine[], lockedLines: number[], ouenPoints: ResolvedOuenPoint[]) => {
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          songs: prev.songs.map((entry) =>
            entry.meta.id === songId
              ? { ...entry, song: { ...entry.song, lyrics, lockedLines, ouenPoints } }
              : entry,
          ),
        };
      });
    },
    [],
  );

  return { data, error, updateSong };
}

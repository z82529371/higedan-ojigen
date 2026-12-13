import { useCallback, useEffect, useRef, useState } from "react";
import type { LyricLine, ResolvedOuenPoint } from "../types";
import { loadAppData, probeAllAudio, type AppData } from "./load";
import { saveSongsOrder } from "./save";

/**
 * Loads the setlist and song payloads, probes audio availability in batches,
 * and exposes an immutable updater for dev-mode edits.
 */
export function useAppSongs(prioritySongId: string | null) {
  const [data, setData] = useState<AppData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const initialPriorityIdRef = useRef(prioritySongId);
  const dataRef = useRef<AppData | null>(null);
  dataRef.current = data;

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

  const commitSongOrder = useCallback((fromIdx: number, toIdx: number) => {
    const current = dataRef.current;
    if (
      !current ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= current.songs.length ||
      toIdx >= current.songs.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    const nextSongs = [...current.songs];
    const [moved] = nextSongs.splice(fromIdx, 1);
    nextSongs.splice(toIdx, 0, moved);
    const nextData = { ...current, songs: nextSongs };
    dataRef.current = nextData;
    setData(nextData);
    void saveSongsOrder(nextSongs.map((s) => s.meta.id)).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : String(err));
    });
  }, []);

  const moveSong = useCallback(
    (songId: string, direction: "up" | "down") => {
      const current = dataRef.current;
      if (!current) return;
      const idx = current.songs.findIndex((entry) => entry.meta.id === songId);
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      commitSongOrder(idx, targetIdx);
    },
    [commitSongOrder],
  );

  const reorderSong = useCallback(
    (fromId: string, toId: string) => {
      const current = dataRef.current;
      if (!current) return;
      const fromIdx = current.songs.findIndex((entry) => entry.meta.id === fromId);
      const toIdx = current.songs.findIndex((entry) => entry.meta.id === toId);
      commitSongOrder(fromIdx, toIdx);
    },
    [commitSongOrder],
  );

  return { data, error, updateSong, moveSong, reorderSong };
}

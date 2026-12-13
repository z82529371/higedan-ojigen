import type { SetlistEntry } from "../types";
import type { LoadedSong } from "./load";

export type DevFilter = "all" | "wip" | "done";
export type FanFilter = "all" | "ouen" | "my";

export interface SongLockProgress {
  total: number;
  locked: number;
  pct: number;
  isDone: boolean;
}

export function getSongLockProgress(totalLines: number, lockedCount: number): SongLockProgress {
  const pct = totalLines > 0 ? Math.round((lockedCount / totalLines) * 100) : 0;
  return {
    total: totalLines,
    locked: lockedCount,
    pct,
    isDone: totalLines > 0 && lockedCount >= totalLines,
  };
}

export function computeOuenStats(songs: readonly LoadedSong[]): {
  withOuen: number;
  playable: LoadedSong[];
} {
  let withOuen = 0;
  const playable: LoadedSong[] = [];
  for (const item of songs) {
    if (item.song.ouenPoints.length > 0) withOuen++;
    if (!item.audioMissing) playable.push(item);
  }
  return { withOuen, playable };
}

export function computeDevStats(songs: readonly LoadedSong[]): {
  emptyCount: number;
  doneCount: number;
  wipCount: number;
} {
  let emptyCount = 0;
  let doneCount = 0;
  let wipCount = 0;
  for (const { song } of songs) {
    const progress = getSongLockProgress(song.lyrics.length, song.lockedLines?.length ?? 0);
    if (progress.total === 0) emptyCount++;
    else if (progress.isDone) doneCount++;
    else wipCount++;
  }
  return { emptyCount, doneCount, wipCount };
}

export function filterSongs(
  songs: readonly LoadedSong[],
  options: {
    devMode: boolean;
    devFilter: DevFilter;
    fanFilter: FanFilter;
    mySetlistIds: readonly string[];
  },
): LoadedSong[] {
  const mySetlistSet = new Set(options.mySetlistIds);
  return songs.filter(({ meta, song }) => {
    if (!options.devMode) {
      if (options.fanFilter === "ouen" && song.ouenPoints.length === 0) return false;
      if (options.fanFilter === "my" && !mySetlistSet.has(meta.id)) return false;
    } else if (options.devFilter !== "all") {
      const { isDone } = getSongLockProgress(song.lyrics.length, song.lockedLines?.length ?? 0);
      if (options.devFilter === "done" && !isDone) return false;
      if (options.devFilter === "wip" && isDone) return false;
    }
    return true;
  });
}

export function pickRandomSong(
  songs: readonly LoadedSong[],
  rng: () => number = Math.random,
): LoadedSong | null {
  const { playable } = computeOuenStats(songs);
  const pool = playable.length > 0 ? playable : songs;
  if (pool.length === 0) return null;
  const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[idx];
}

export function resolveSetlistNavigation(
  songs: readonly LoadedSong[],
  selectedId: string,
  mySetlistIds: readonly string[],
  playFromMySetlist: boolean,
): {
  navSongs: LoadedSong[];
  index: number;
  entries: SetlistEntry[];
  prevId: string | null;
  nextId: string | null;
  nextPlayableId: string | null;
} {
  const mySetlistSongs =
    playFromMySetlist && mySetlistIds.length > 0
      ? songs.filter((s) => mySetlistIds.includes(s.meta.id))
      : [];
  const navSongs = mySetlistSongs.some((s) => s.meta.id === selectedId) ? mySetlistSongs : [...songs];
  const index = navSongs.findIndex((s) => s.meta.id === selectedId);
  const entries: SetlistEntry[] = navSongs.map(({ meta, song, audioMissing }) => ({
    id: meta.id,
    title: meta.title,
    alias: meta.alias,
    coverUrl: meta.coverUrl,
    themeColor: meta.themeColor,
    themeInk: meta.themeInk,
    audioMissing,
    hasOuen: song.ouenPoints.length > 0,
  }));
  const prevId = index > 0 ? navSongs[index - 1].meta.id : null;
  const nextId = index >= 0 && index < navSongs.length - 1 ? navSongs[index + 1].meta.id : null;
  const rawNextPlayable = findNextPlayableSongId(navSongs, selectedId);
  const nextPlayableId = rawNextPlayable && rawNextPlayable !== selectedId ? rawNextPlayable : null;
  return { navSongs, index, entries, prevId, nextId, nextPlayableId };
}

/**
 * Finds the next playable song (with bundled audio) after `currentId` in `songs`,
 * wrapping around to the start of the list. Returns `null` if no playable song exists.
 */
export function findNextPlayableSongId(
  songs: readonly LoadedSong[],
  currentId: string,
): string | null {
  const index = songs.findIndex((s) => s.meta.id === currentId);
  if (index < 0 || songs.length === 0) return null;
  for (let offset = 1; offset <= songs.length; offset++) {
    const candidate = songs[(index + offset) % songs.length];
    if (!candidate.audioMissing) {
      return candidate.meta.id;
    }
  }
  return null;
}

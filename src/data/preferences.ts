export type SetlistMode = "default" | "my";

export interface UserPreferences {
  practicedIds: string[];
  mySetlistIds: string[];
  activeSetlistMode: SetlistMode;
  hasSeenGuide: boolean;
}

const STORAGE_KEY = "higedan-ojigen:prefs:v1";

export const DEFAULT_PREFERENCES: UserPreferences = {
  practicedIds: [],
  mySetlistIds: [],
  activeSetlistMode: "default",
  hasSeenGuide: false,
};

function uniqueStrings(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of values) {
    if (typeof item === "string" && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    const mySetlistIds = uniqueStrings(parsed.mySetlistIds);
    const activeSetlistMode: SetlistMode =
      parsed.activeSetlistMode === "my" && mySetlistIds.length > 0 ? "my" : "default";
    return {
      practicedIds: uniqueStrings(parsed.practicedIds),
      mySetlistIds,
      activeSetlistMode,
      hasSeenGuide: parsed.hasSeenGuide === true,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function togglePracticedId(prefs: UserPreferences, songId: string): UserPreferences {
  const exists = prefs.practicedIds.includes(songId);
  const practicedIds = exists
    ? prefs.practicedIds.filter((id) => id !== songId)
    : [...prefs.practicedIds, songId];
  return { ...prefs, practicedIds };
}

export function toggleMySetlistId(prefs: UserPreferences, songId: string): UserPreferences {
  const exists = prefs.mySetlistIds.includes(songId);
  const mySetlistIds = exists
    ? prefs.mySetlistIds.filter((id) => id !== songId)
    : [...prefs.mySetlistIds, songId];
  const activeSetlistMode =
    prefs.activeSetlistMode === "my" && mySetlistIds.length === 0 ? "default" : prefs.activeSetlistMode;
  return { ...prefs, mySetlistIds, activeSetlistMode };
}

export function moveMySetlistId(
  prefs: UserPreferences,
  songId: string,
  direction: -1 | 1,
): UserPreferences {
  const index = prefs.mySetlistIds.indexOf(songId);
  if (index < 0) return prefs;
  const target = index + direction;
  if (target < 0 || target >= prefs.mySetlistIds.length) return prefs;
  const next = [...prefs.mySetlistIds];
  [next[index], next[target]] = [next[target], next[index]];
  return { ...prefs, mySetlistIds: next };
}

export function resolveOrderedSongs<T extends { meta: { id: string } }>(
  songs: readonly T[],
  prefs: UserPreferences,
): T[] {
  if (prefs.activeSetlistMode !== "my" || prefs.mySetlistIds.length === 0) {
    return [...songs];
  }
  const byId = new Map(songs.map((s) => [s.meta.id, s]));
  const ordered: T[] = [];
  for (const id of prefs.mySetlistIds) {
    const item = byId.get(id);
    if (item) ordered.push(item);
  }
  return ordered.length > 0 ? ordered : [...songs];
}

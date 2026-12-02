export interface UserPreferences {
  mySetlistIds: string[];
  hasSeenGuide: boolean;
}

const STORAGE_KEY = "higedan-ojigen:prefs:v1";

export const DEFAULT_PREFERENCES: UserPreferences = {
  mySetlistIds: [],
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
    return {
      mySetlistIds: uniqueStrings(parsed.mySetlistIds),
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

export function toggleMySetlistId(prefs: UserPreferences, songId: string): UserPreferences {
  const exists = prefs.mySetlistIds.includes(songId);
  const mySetlistIds = exists
    ? prefs.mySetlistIds.filter((id) => id !== songId)
    : [...prefs.mySetlistIds, songId];
  return { ...prefs, mySetlistIds };
}

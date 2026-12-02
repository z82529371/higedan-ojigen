import { useCallback, useEffect, useState } from "react";

export function parseSongIdFromHash(hash: string): string | null {
  const match = hash.split("?")[0].match(/^#\/song\/(.+)$/);
  if (!match) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export function parseDevMode(search: string, hash: string, isDev = import.meta.env.DEV): boolean {
  if (!isDev) {
    return false;
  }
  if (new URLSearchParams(search).get("dev") === "1") {
    return true;
  }
  const hashQuery = hash.split("?")[1];
  return hashQuery ? new URLSearchParams(hashQuery).get("dev") === "1" : false;
}

export function buildSongHash(id: string | null): string {
  return id === null ? "#/" : `#/song/${id}`;
}

export function useRouteState() {
  const [selectedId, setSelectedId] = useState<string | null>(() => parseSongIdFromHash(window.location.hash));
  const [devMode, setDevMode] = useState<boolean>(() => parseDevMode(window.location.search, window.location.hash));

  useEffect(() => {
    const syncFromLocation = () => {
      setSelectedId(parseSongIdFromHash(window.location.hash));
      setDevMode(parseDevMode(window.location.search, window.location.hash));
    };
    window.addEventListener("hashchange", syncFromLocation);
    window.addEventListener("popstate", syncFromLocation);
    return () => {
      window.removeEventListener("hashchange", syncFromLocation);
      window.removeEventListener("popstate", syncFromLocation);
    };
  }, []);

  const navigateSong = useCallback((id: string | null) => {
    const devSuffix = parseDevMode(window.location.search, window.location.hash) ? "?dev=1" : "";
    window.location.hash = `${buildSongHash(id)}${devSuffix}`;
  }, []);

  const toggleDevMode = useCallback(() => {
    if (!import.meta.env.DEV) {
      return;
    }
    const next = !devMode;
    setDevMode(next);
    const baseHash = window.location.hash.split("?")[0] || "#/";
    const targetHash = next ? `${baseHash}?dev=1` : baseHash;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    if (!next && new URLSearchParams(window.location.search).get("dev") === "1") {
      const url = new URL(window.location.href);
      url.searchParams.delete("dev");
      window.history.replaceState(null, "", url.toString());
    }
  }, [devMode]);

  return { selectedId, devMode, navigateSong, toggleDevMode };
}

import type { Song, SongMeta } from "../types";
import { isHtmlFallback } from "../worker";
import { parseGestures, parseSongs, parseSong } from "./validate";

export interface LoadedSong {
  meta: SongMeta;
  song: Song;
  audioMissing: boolean;
}

export interface AppData {
  songs: LoadedSong[];
  gestures: string[];
}

async function fetchJson(path: string, fetcher: typeof fetch = fetch): Promise<unknown> {
  const res = await fetcher(path);
  if (!res.ok) {
    throw new Error(`無法載入 ${path}（HTTP ${res.status}）`);
  }
  if (isHtmlFallback(res)) {
    throw new Error(`無法載入 ${path}（收到 HTML 而非 JSON）`);
  }
  return res.json();
}

async function isAudioAvailable(path: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetcher(path, { method: "HEAD" });
    return res.ok && !isHtmlFallback(res);
  } catch {
    return false;
  }
}

export async function probeSongAudio(
  initialAudioPath: string,
  fetcher: typeof fetch = fetch,
): Promise<{ audio: string; audioMissing: boolean }> {
  if (await isAudioAvailable(initialAudioPath, fetcher)) {
    return { audio: initialAudioPath, audioMissing: false };
  }

  // 如果預設路徑 (.m4a) 找不到，嘗試備選副檔名 (.mp3)
  if (initialAudioPath.endsWith(".m4a")) {
    const mp3Path = initialAudioPath.replace(/\.m4a$/, ".mp3");
    if (await isAudioAvailable(mp3Path, fetcher)) {
      return { audio: mp3Path, audioMissing: false };
    }
  }

  return { audio: initialAudioPath, audioMissing: true };
}

export async function loadAppData(fetcher: typeof fetch = fetch): Promise<AppData> {
  const [songsRaw, gesturesRaw] = await Promise.all([
    fetchJson("songs.json", fetcher),
    fetchJson("gestures.json", fetcher),
  ]);
  const metas = parseSongs(songsRaw);
  const gestures = parseGestures(gesturesRaw);

  const songs = await Promise.all(
    metas.map(async (meta): Promise<LoadedSong> => {
      const raw = await fetchJson(meta.data, fetcher);
      const song = parseSong(raw, gestures);
      return { meta, song, audioMissing: false };
    }),
  );

  return { songs, gestures };
}

export interface AudioProbeResult {
  id: string;
  audio: string;
  audioMissing: boolean;
}

export async function probeAllAudio(
  songs: readonly LoadedSong[],
  priorityId: string | null,
  onBatch: (results: AudioProbeResult[]) => void,
  isCancelled: () => boolean,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const ordered = priorityId
    ? [...songs.filter((s) => s.meta.id === priorityId), ...songs.filter((s) => s.meta.id !== priorityId)]
    : [...songs];

  const BATCH_SIZE = 6;
  for (let i = 0; i < ordered.length; i += BATCH_SIZE) {
    if (isCancelled()) return;
    const chunk = ordered.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      chunk.map(async ({ meta, song }) => {
        const probed = await probeSongAudio(song.audio, fetcher);
        return { id: meta.id, ...probed };
      }),
    );
    if (isCancelled()) return;
    onBatch(results);
  }
}

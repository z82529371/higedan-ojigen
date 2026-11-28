import type { Song, SongMeta } from "../types";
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

async function fetchJson(path: string): Promise<unknown> {
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error(`無法載入 ${path}（HTTP ${res.status}）`);
  }
  return res.json();
}

async function isAudioAvailable(path: string): Promise<boolean> {
  try {
    const res = await fetch(path, { method: "HEAD" });
    return res.ok && !(res.headers.get("content-type") ?? "").startsWith("text/html");
  } catch {
    return false;
  }
}

export async function probeSongAudio(initialAudioPath: string): Promise<{ audio: string; audioMissing: boolean }> {
  if (await isAudioAvailable(initialAudioPath)) {
    return { audio: initialAudioPath, audioMissing: false };
  }

  // 如果預設路徑 (.m4a) 找不到，嘗試備選副檔名 (.mp3)
  if (initialAudioPath.endsWith(".m4a")) {
    const mp3Path = initialAudioPath.replace(/\.m4a$/, ".mp3");
    if (await isAudioAvailable(mp3Path)) {
      return { audio: mp3Path, audioMissing: false };
    }
  }

  return { audio: initialAudioPath, audioMissing: true };
}

export async function loadAppData(): Promise<AppData> {
  const [songsRaw, gesturesRaw] = await Promise.all([fetchJson("songs.json"), fetchJson("gestures.json")]);
  const metas = parseSongs(songsRaw);
  const gestures = parseGestures(gesturesRaw);

  const songs = await Promise.all(
    metas.map(async (meta): Promise<LoadedSong> => {
      const raw = await fetchJson(meta.data);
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
        const probed = await probeSongAudio(song.audio);
        return { id: meta.id, ...probed };
      }),
    );
    if (isCancelled()) return;
    onBatch(results);
  }
}

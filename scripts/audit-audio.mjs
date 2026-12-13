import { execFile } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const AUDIO_DIR = "public/audio";
const TARGET_LUFS = -14.0;
const LUFS_TOLERANCE = 1.0;
const MAX_TRUE_PEAK_DBTP = 0.0;
const CONCURRENCY = 6;

/**
 * Measure EBU R128 loudness stats using ebur128 (much faster than loudnorm).
 * @param {string} filePath
 */
async function measureLoudness(filePath) {
  const { stderr } = await execFileAsync(
    "ffmpeg",
    ["-hide_banner", "-nostats", "-i", filePath, "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"],
    { maxBuffer: 1024 * 1024 },
  );
  const summaryIdx = stderr.lastIndexOf("Summary:");
  const summary = summaryIdx >= 0 ? stderr.slice(summaryIdx) : stderr;
  const iMatch = summary.match(/Integrated loudness:[\s\S]*?I:\s*([-\d.]+)\s*LUFS/);
  const lraMatch = summary.match(/Loudness range:[\s\S]*?LRA:\s*([-\d.]+)\s*LU/);
  const tpMatch = summary.match(/True peak:[\s\S]*?Peak:\s*([-\d.]+)\s*dBFS/);
  if (!iMatch || !lraMatch || !tpMatch) {
    throw new Error(`Failed to parse ebur128 summary for ${filePath}`);
  }
  return {
    i: Number.parseFloat(iMatch[1]),
    tp: Number.parseFloat(tpMatch[1]),
    lra: Number.parseFloat(lraMatch[1]),
  };
}

/**
 * Run async tasks with bounded concurrency to avoid CPU/IO thrashing.
 * @template T, R
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T) => Promise<R>} worker
 * @returns {Promise<R[]>}
 */
async function mapConcurrent(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runWorker));
  return results;
}

async function main() {
  try {
    await execFileAsync("ffmpeg", ["-version"]);
  } catch {
    console.error("Error: ffmpeg is required in PATH to audit audio loudness.");
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const files =
    args.length > 0
      ? args
      : readdirSync(AUDIO_DIR)
          .filter((f) => f.endsWith(".m4a"))
          .sort();

  const results = await mapConcurrent(files, CONCURRENCY, async (file) => {
    const filePath = file.includes("/") || file.includes("\\") ? file : join(AUDIO_DIR, file);
    const stats = await measureLoudness(filePath);
    const issues = [];
    if (Math.abs(stats.i - TARGET_LUFS) > LUFS_TOLERANCE) {
      issues.push(`loudness ${stats.i.toFixed(1)} LUFS outside ${TARGET_LUFS}±${LUFS_TOLERANCE}`);
    }
    if (stats.tp > MAX_TRUE_PEAK_DBTP) {
      issues.push(`true peak ${stats.tp.toFixed(1)} dBTP > ${MAX_TRUE_PEAK_DBTP}`);
    }
    return { file, ...stats, issues };
  });

  console.log(`Audited ${results.length} audio files (target: ${TARGET_LUFS}±${LUFS_TOLERANCE} LUFS, TP <= ${MAX_TRUE_PEAK_DBTP} dBTP):`);
  let failed = 0;
  for (const r of results) {
    const status = r.issues.length === 0 ? "OK" : `FAIL (${r.issues.join("; ")})`;
    if (r.issues.length > 0) failed++;
    console.log(
      `${r.file.padEnd(26)} | I: ${r.i.toFixed(1).padStart(5)} LUFS | TP: ${r.tp.toFixed(1).padStart(5)} dBTP | LRA: ${r.lra.toFixed(1).padStart(4)} LU | ${status}`,
    );
  }

  if (failed > 0) {
    console.error(`\n${failed} file(s) failed audio loudness audit.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

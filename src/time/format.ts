export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "0:00";
  }
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatTimestampInput(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "0:00.00";
  }
  const rounded = Math.round(seconds * 100) / 100;
  const m = Math.floor(rounded / 60);
  const rem = rounded - m * 60;
  return `${m}:${rem.toFixed(2).padStart(5, "0")}`;
}

export function parseTimestampInput(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  if (s.includes(":")) {
    const parts = s.split(":");
    if (parts.length !== 2) return null;
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (!Number.isInteger(mins) || mins < 0 || !Number.isFinite(secs) || secs < 0 || secs >= 60) {
      return null;
    }
    return Math.round((mins * 60 + secs) * 100) / 100;
  }
  const num = Number(s);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

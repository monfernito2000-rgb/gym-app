// Per-device convenience: remember how many sessions existed at the last export (for the reminder).
const KEY = 'gym.lastExportSessionCount';
export function markExported(sessionCount: number) {
  try { localStorage.setItem(KEY, String(sessionCount)); } catch { /* ignore */ }
}
export function sessionsSinceExport(sessionCount: number): number {
  try {
    const v = parseInt(localStorage.getItem(KEY) ?? '0');
    return sessionCount - (Number.isFinite(v) ? v : 0);
  } catch {
    return sessionCount;
  }
}

// App state: one GymData document, saved to IndexedDB on every change.
import { exerciseMap } from '../data/library';
import { emptyData, type GymData, type Session } from '../data/schema';
import type { SessionSummary } from '../engine/session';
import { isMemoryOnly, loadData, saveData } from '../data/store';

export type Screen = 'today' | 'program' | 'history' | 'settings' | 'session' | 'gym';

export const app = $state({
  data: emptyData() as GymData,
  ready: false,
  loadError: '' as string,
  screen: 'today' as Screen,
  /** Screen the My gym page returns to. */
  gymBack: 'settings' as Screen,
  memoryOnly: false,
  toast: null as null | { text: string; undo?: () => void; id: number },
  summary: null as null | (SessionSummary & { session: Session }),
});

export const lib = () => exerciseMap(app.data);
/** Open My gym and come back here afterwards. */
export function openGym() {
  app.gymBack = app.screen;
  app.screen = 'gym';
  window.scrollTo({ top: 0 });
}
export const nowIso = () => new Date().toISOString();

let saving: Promise<void> = Promise.resolve();

// Crash journal: IndexedDB writes are async, so a set logged a few milliseconds before the app is
// killed could be lost. The in-progress session is also written synchronously to localStorage and
// reconciled on start-up when it is newer than the last completed IndexedDB write.
const JOURNAL = 'gym.journal';
const IDB_SAVED = 'gym.idbSavedAt';
let seq = 0;

function writeJournal(d: GymData): number {
  const savedAt = Date.now() * 1000 + (seq++ % 1000);
  try {
    localStorage.setItem(JOURNAL, JSON.stringify({ savedAt, activeSession: d.activeSession }));
  } catch { /* storage full or blocked: IndexedDB is still the store */ }
  return savedAt;
}

function reconcileJournal(d: GymData): GymData {
  try {
    const j = JSON.parse(localStorage.getItem(JOURNAL) ?? 'null');
    const idbAt = Number(localStorage.getItem(IDB_SAVED) ?? 0);
    if (!j || !(j.savedAt > idbAt)) return d;
    const a = j.activeSession as GymData['activeSession'];
    if (a && d.sessions.some((s) => s.id === a.id)) return d; // already finished
    if (!a && d.activeSession && !d.sessions.some((s) => s.id === d.activeSession!.id)) return d; // be conservative
    return { ...d, activeSession: a };
  } catch {
    return d;
  }
}

/** Persist the current document. Saves are serialized so the last write always wins. */
export function persist(): Promise<void> {
  const snap = $state.snapshot(app.data) as GymData;
  const savedAt = writeJournal(snap);
  saving = saving.then(() => saveData(snap)).then(() => {
    app.memoryOnly = isMemoryOnly();
    try { localStorage.setItem(IDB_SAVED, String(savedAt)); } catch { /* ignore */ }
  });
  return saving;
}

/** Mutate the document and save it immediately. */
export function commit(fn: (d: GymData) => void | GymData): Promise<void> {
  const r = fn(app.data);
  if (r) app.data = r;
  return persist();
}

/** Run a destructive change with an Undo toast. */
export function commitUndoable(text: string, fn: (d: GymData) => void | GymData) {
  const before = $state.snapshot(app.data) as GymData;
  void commit(fn);
  toast(text, () => {
    app.data = before;
    void persist();
  });
}

let toastId = 0;
export function toast(text: string, undo?: () => void) {
  const id = ++toastId;
  app.toast = { text, undo, id };
  setTimeout(() => {
    if (app.toast?.id === id) app.toast = null;
  }, undo ? 7000 : 3500);
}

export async function init() {
  try {
    const d = await loadData();
    if (d) app.data = reconcileJournal(d);
  } catch (e) {
    app.loadError = (e as Error).message;
  }
  app.memoryOnly = isMemoryOnly();
  if (app.data.activeSession) app.screen = 'session';
  app.ready = true;
}

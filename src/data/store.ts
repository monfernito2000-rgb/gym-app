// IndexedDB working store, mirrored to gym-data.json on export or to a linked file on disk.
// The whole GymData document is stored as one record and written on every change, so a crash
// or a closed tab never loses a logged set.

import { openDB, type IDBPDatabase } from 'idb';
import { migrate } from './migrations';
import { validate, type GymData } from './schema';

const DB_NAME = 'gym-app';
const DB_VERSION = 1;
const STORE = 'kv';
const DATA_KEY = 'data';
const FILE_HANDLE_KEY = 'fileHandle';

let dbPromise: Promise<IDBPDatabase> | null = null;
let memoryFallback: Map<string, unknown> | null = null;

function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
      },
    });
  }
  return dbPromise;
}

async function get(key: string): Promise<unknown> {
  if (memoryFallback) return memoryFallback.get(key);
  try {
    return await (await db()).get(STORE, key);
  } catch {
    memoryFallback = new Map();
    return undefined;
  }
}

async function put(key: string, value: unknown): Promise<void> {
  if (memoryFallback) {
    memoryFallback.set(key, value);
    return;
  }
  try {
    await (await db()).put(STORE, value, key);
  } catch {
    memoryFallback = new Map([[key, value]]);
  }
}

/** True when the browser refused IndexedDB (e.g. some private modes); data then lives only in memory. */
export function isMemoryOnly(): boolean {
  return memoryFallback !== null;
}

export async function loadData(): Promise<GymData | null> {
  const raw = await get(DATA_KEY);
  if (!raw) return null;
  return migrate(raw);
}

export async function saveData(data: GymData): Promise<void> {
  // structuredClone strips Svelte proxies and guarantees a plain JSON-able object.
  await put(DATA_KEY, JSON.parse(JSON.stringify(data)));
  void mirrorToLinkedFile(data);
}

export async function wipe(): Promise<void> {
  if (memoryFallback) {
    memoryFallback.clear();
    return;
  }
  try {
    await (await db()).delete(STORE, DATA_KEY);
  } catch {
    /* ignore */
  }
}

export function toJson(data: GymData): string {
  return JSON.stringify(data, null, 2);
}

export class ImportError extends Error {}

/** Parse, migrate and validate a gym-data.json text. Throws ImportError with a readable message. */
export function parseImport(text: string): GymData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ImportError('That file is not valid JSON.');
  }
  let data: GymData;
  try {
    data = migrate(raw);
  } catch (err) {
    throw new ImportError((err as Error).message);
  }
  const problems = validate(data);
  if (problems.length) throw new ImportError('The data file has problems:\n' + problems.slice(0, 8).join('\n'));
  return data;
}

export function downloadJson(data: GymData, filename = 'gym-data.json'): void {
  const blob = new Blob([toJson(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Linked file on disk (File System Access API, desktop Chrome/Edge) ----------

type FileHandle = {
  name: string;
  createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }>;
  queryPermission?(o: { mode: string }): Promise<string>;
  requestPermission?(o: { mode: string }): Promise<string>;
};

export function canLinkFile(): boolean {
  return typeof window !== 'undefined' && 'showSaveFilePicker' in window;
}

export async function linkFile(data: GymData): Promise<string | null> {
  if (!canLinkFile()) return null;
  const handle: FileHandle = await (window as any).showSaveFilePicker({
    suggestedName: 'gym-data.json',
    types: [{ description: 'Gym data', accept: { 'application/json': ['.json'] } }],
  });
  await put(FILE_HANDLE_KEY, handle);
  await writeHandle(handle, data);
  return handle.name;
}

export async function unlinkFile(): Promise<void> {
  await put(FILE_HANDLE_KEY, null);
}

export async function linkedFileName(): Promise<string | null> {
  const h = (await get(FILE_HANDLE_KEY)) as FileHandle | null | undefined;
  return h?.name ?? null;
}

async function writeHandle(handle: FileHandle, data: GymData) {
  const w = await handle.createWritable();
  await w.write(toJson(data));
  await w.close();
}

let mirrorTimer: ReturnType<typeof setTimeout> | null = null;
async function mirrorToLinkedFile(data: GymData) {
  if (!canLinkFile()) return;
  if (mirrorTimer) clearTimeout(mirrorTimer);
  const snapshot = JSON.parse(JSON.stringify(data));
  mirrorTimer = setTimeout(async () => {
    try {
      const h = (await get(FILE_HANDLE_KEY)) as FileHandle | null | undefined;
      if (!h) return;
      const perm = h.queryPermission ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
      if (perm !== 'granted') return; // re-granted from Settings with a user gesture
      await writeHandle(h, snapshot);
    } catch {
      /* the IndexedDB copy is still the working store */
    }
  }, 800);
}

/** Must be called from a user gesture. Returns true when the linked file can be written again. */
export async function regrantLinkedFile(): Promise<boolean> {
  const h = (await get(FILE_HANDLE_KEY)) as FileHandle | null | undefined;
  if (!h?.requestPermission) return false;
  return (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
}

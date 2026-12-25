import type { PositionEval } from './types';

/**
 * Two-level cache of engine evaluations: in-memory Map + IndexedDB (survives reloads).
 * Key = FEN without the fullmove counter (move number does not affect the evaluation).
 * Each key holds a small set of non-dominated entries (e.g. depth 18 × 2 lines and depth 16 × 3 lines).
 * An entry satisfies a request if it was computed at least as deep and with at least as many lines.
 */

const DB_NAME = 'chess-review';
const STORE = 'evals';
const memory = new Map<string, PositionEval[]>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

export function cacheKey(fen: string): string {
  return fen.split(' ').slice(0, 5).join(' ');
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  dbPromise ??= new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      if (req.result.objectStoreNames.contains(STORE)) req.result.deleteObjectStore(STORE);
      req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null); // private mode etc. → memory-only
  });
  return dbPromise;
}

/** Effective number of lines: if fewer legal moves than requested, the entry is complete anyway. */
function linesCovered(e: PositionEval): number {
  return e.lines.length < e.multiPv ? Infinity : e.multiPv;
}

export function satisfies(e: PositionEval, depth: number, multiPv: number): boolean {
  if (e.terminal) return true;
  return e.depth >= depth && linesCovered(e) >= multiPv;
}

function dominates(a: PositionEval, b: PositionEval): boolean {
  return !!a.terminal || (a.depth >= b.depth && linesCovered(a) >= linesCovered(b));
}

function pick(entries: PositionEval[] | undefined, depth: number, multiPv: number): PositionEval | null {
  if (!entries) return null;
  const ok = entries.filter((e) => satisfies(e, depth, multiPv));
  if (ok.length === 0) return null;
  return ok.reduce((best, e) => (e.depth > best.depth ? e : best));
}

/** Synchronous memory-only lookup (for instant UI). */
export function getCachedSync(fen: string, depth: number, multiPv: number): PositionEval | null {
  return pick(memory.get(cacheKey(fen)), depth, multiPv);
}

/** Best entry we have for a position regardless of depth (for showing something immediately). */
export function getAnyCachedSync(fen: string): PositionEval | null {
  const entries = memory.get(cacheKey(fen));
  if (!entries?.length) return null;
  return entries.reduce((best, e) => (e.depth > best.depth ? e : best));
}

export async function getCached(fen: string, depth: number, multiPv: number): Promise<PositionEval | null> {
  const key = cacheKey(fen);
  const mem = pick(memory.get(key), depth, multiPv);
  if (mem) return mem;
  const db = await openDb();
  if (!db) return null;
  const stored = await new Promise<PositionEval[] | undefined>((resolve) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as PositionEval[] | undefined);
    req.onerror = () => resolve(undefined);
  });
  if (!stored) return null;
  for (const e of stored) remember(e);
  return pick(memory.get(key), depth, multiPv);
}

/** Adds e unless an existing entry dominates it; drops entries that e dominates. */
function remember(e: PositionEval): boolean {
  const key = cacheKey(e.fen);
  const entries = memory.get(key) ?? [];
  if (entries.some((x) => dominates(x, e))) return false;
  memory.set(key, [...entries.filter((x) => !dominates(e, x)), e]);
  return true;
}

export async function putCached(e: PositionEval): Promise<void> {
  if (!remember(e)) return;
  const db = await openDb();
  if (!db) return;
  db.transaction(STORE, 'readwrite').objectStore(STORE).put(memory.get(cacheKey(e.fen)), cacheKey(e.fen));
}

export async function clearCache(): Promise<void> {
  memory.clear();
  const db = await openDb();
  db?.transaction(STORE, 'readwrite').objectStore(STORE).clear();
}

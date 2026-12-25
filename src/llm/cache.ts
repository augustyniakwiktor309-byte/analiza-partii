/**
 * Cache of move explanations: in-memory Map + IndexedDB, so a description is paid for only once.
 * Key = model + position (FEN without move counters) + move. Separate database from the engine cache.
 */

const DB_NAME = 'chess-review-llm';
const STORE = 'explanations';
const memory = new Map<string, string>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

export function explanationKey(model: string, fenBefore: string, uci: string): string {
  return `${model}|${fenBefore.split(' ').slice(0, 4).join(' ')}|${uci}`;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  dbPromise ??= new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return dbPromise;
}

export function getExplanationSync(key: string): string | undefined {
  return memory.get(key);
}

export async function getExplanation(key: string): Promise<string | undefined> {
  const hit = memory.get(key);
  if (hit !== undefined) return hit;
  const db = await openDb();
  if (!db) return undefined;
  return new Promise((resolve) => {
    const req = db.transaction(STORE).objectStore(STORE).get(key);
    req.onsuccess = () => {
      const v = req.result as string | undefined;
      if (v !== undefined) memory.set(key, v);
      resolve(v);
    };
    req.onerror = () => resolve(undefined);
  });
}

export async function putExplanation(key: string, text: string): Promise<void> {
  memory.set(key, text);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(text, key);
    tx.oncomplete = tx.onerror = () => resolve();
  });
}

export async function clearExplanations(): Promise<void> {
  memory.clear();
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).clear();
    tx.oncomplete = tx.onerror = () => resolve();
  });
}

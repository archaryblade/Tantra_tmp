const DOOM_IDB_NAME = 'tantra-doom-cache';
const DOOM_SEEN_LS_KEY = 'tantra_easter_egg_seen_v1';

let clientLoaderPermanentlyDisabled = false;

export function isDoomEasterEggDisabledClient(): boolean {
  if (clientLoaderPermanentlyDisabled) return true;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (window.localStorage.getItem(DOOM_SEEN_LS_KEY) === '1') {
        clientLoaderPermanentlyDisabled = true;
        return true;
      }
    }
  } catch {
    // Ignore storage access restrictions
  }
  return false;
}

export function markDoomEasterEggSeenClient(): void {
  clientLoaderPermanentlyDisabled = true;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(DOOM_SEEN_LS_KEY, '1');
    }
  } catch {
    // Ignore storage access restrictions
  }
}

export async function purgeBrowserDoomCache(): Promise<void> {
  const tasks: Promise<unknown>[] = [];

  if (typeof indexedDB !== 'undefined') {
    tasks.push(
      new Promise<void>((resolve) => {
        try {
          const req = indexedDB.deleteDatabase(DOOM_IDB_NAME);
          req.onsuccess = () => resolve();
          req.onerror = () => resolve();
          req.onblocked = () => resolve();
        } catch {
          resolve();
        }
      })
    );
  }

  if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
    tasks.push(
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => /doom|freedoom|easter-egg/i.test(k))
              .map((k) => caches.delete(k))
          )
        )
        .catch(() => {})
    );
  }

  await Promise.all(tasks);
}

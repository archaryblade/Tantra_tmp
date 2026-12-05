const DOOM_IDB_NAME = 'tantra-doom-cache';

let clientLoaderPermanentlyDisabled = false;

export function isDoomEasterEggDisabledClient(): boolean {
  return clientLoaderPermanentlyDisabled;
}

export function markDoomEasterEggSeenClient(): void {
  clientLoaderPermanentlyDisabled = true;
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

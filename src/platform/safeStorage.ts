// Safe storage wrapper with transparent in-memory fallback for restricted Android/iOS WebViews.
const memoryStore = new Map<string, string>();

function getNativeStorage(): Storage | null {
  try {
    const g = globalThis as unknown as { localStorage?: Storage };
    if (!g || !g.localStorage) return null;
    const probeKey = '__titanes_storage_probe__';
    g.localStorage.setItem(probeKey, '1');
    g.localStorage.removeItem(probeKey);
    return g.localStorage;
  } catch {
    return null;
  }
}

export const safeStorage = {
  getItem(key: string): string | null {
    const ls = getNativeStorage();
    if (ls) {
      try {
        return ls.getItem(key);
      } catch {
        // Fall through to in-memory store
      }
    }
    return memoryStore.get(key) ?? null;
  },

  setItem(key: string, value: string): boolean {
    const ls = getNativeStorage();
    if (ls) {
      try {
        ls.setItem(key, value);
        memoryStore.set(key, value);
        return true;
      } catch {
        memoryStore.set(key, value);
        return false;
      }
    }
    memoryStore.set(key, value);
    return false;
  },

  removeItem(key: string): void {
    memoryStore.delete(key);
    const ls = getNativeStorage();
    if (ls) {
      try {
        ls.removeItem(key);
      } catch {
        // ignore
      }
    }
  },

  isPersistent(): boolean {
    return getNativeStorage() !== null;
  }
};

export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota/privacy-mode errors so the app keeps working.
  }
}

export function removeStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}

export function readStorageJson<T>(key: string, fallback: T): T {
  const raw = readStorage(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorageJson<T>(key: string, value: T): void {
  writeStorage(key, JSON.stringify(value));
}

/**
 * Creates a namespaced localStorage helper for new StudyHub mini-apps
 * (`studyhub_<appId>_<name>`) so apps never overwrite each other's data.
 */
export function createAppStorage(appId: string) {
  const prefix = `studyhub_${appId}_`;
  return {
    get: (name: string) => readStorage(`${prefix}${name}`),
    set: (name: string, value: string) => writeStorage(`${prefix}${name}`, value),
    remove: (name: string) => removeStorage(`${prefix}${name}`),
    getJson: <T>(name: string, fallback: T) => readStorageJson(`${prefix}${name}`, fallback),
    setJson: <T>(name: string, value: T) => writeStorageJson(`${prefix}${name}`, value),
  };
}

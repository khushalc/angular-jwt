import { Injectable } from '@angular/core';

/**
 * Thin wrapper over window.localStorage. Two overloads:
 *   - get<T>(): auto-JSON-parses; returns the raw string on parse failure.
 *   - getString(): raw string, no parse — used for JWTs (which are strings
 *     but happen to contain a JSON payload the caller may want to decode
 *     separately).
 *
 * Living in a service instead of touching localStorage directly makes it
 * trivial to swap for cookies / IndexedDB / an in-memory shim in tests.
 */
@Injectable({ providedIn: 'root' })
export class LocalStorageService {
  get<T = unknown>(key: string): T | null {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return raw as unknown as T;
    }
  }

  getString(key: string): string | null {
    return localStorage.getItem(key);
  }

  set(key: string, value: unknown): void {
    if (typeof value === 'string') {
      localStorage.setItem(key, value);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  }

  remove(key: string): void {
    localStorage.removeItem(key);
  }

  clear(): void {
    localStorage.clear();
  }
}

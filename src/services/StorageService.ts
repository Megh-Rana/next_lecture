/**
 * StorageService — MMKV-based persistent storage for NextLecture.
 *
 * Uses react-native-mmkv for fast, synchronous key-value storage.
 * All complex objects are JSON-serialized before writing.
 */

import { createMMKV } from "react-native-mmkv";
import type { MMKV } from "react-native-mmkv";
import {
  Timetable,
  AppSettings,
  DEFAULT_SETTINGS,
} from "../types/timetable";

// ─── Storage Instance ─────────────────────────────────────────────────────────
//
// Lazily initialized so that the native MMKV module is only loaded the first
// time a storage operation is actually called. Calling createMMKV() at module
// load time (i.e. at the top level) causes a crash on startup because the
// Nitro/JSI bridge hasn't finished initializing yet.

let _storage: MMKV | null = null;

export function getStorage(): MMKV {
  if (_storage == null) {
    _storage = createMMKV({ id: "next-lecture-storage" });
  }
  return _storage;
}

/** @deprecated Use getStorage() instead. Kept for backward compat. */
export const storage = new Proxy({} as MMKV, {
  get(_target, prop) {
    const s = getStorage();
    const value = (s as any)[prop];
    return typeof value === "function" ? value.bind(s) : value;
  },
});

// ─── Storage Keys ─────────────────────────────────────────────────────────────

export const STORAGE_KEYS = {
  TIMETABLE: "nextlecture.timetable",
  SETTINGS: "nextlecture.settings",
} as const;

// ─── Timetable ────────────────────────────────────────────────────────────────

/**
 * Persist the full parsed timetable to storage.
 */
export function saveTimetable(timetable: Timetable): void {
  const json = JSON.stringify(timetable);
  storage.set(STORAGE_KEYS.TIMETABLE, json);
}

/**
 * Load the timetable from storage.
 * Returns `null` if nothing has been saved yet.
 */
export function loadTimetable(): Timetable | null {
  const json = storage.getString(STORAGE_KEYS.TIMETABLE);
  if (!json) return null;

  try {
    return JSON.parse(json) as Timetable;
  } catch {
    console.warn("[StorageService] Failed to parse stored timetable — clearing corrupt data.");
    storage.remove(STORAGE_KEYS.TIMETABLE);
    return null;
  }
}

/**
 * Quick check whether a timetable has been imported.
 */
export function hasTimetable(): boolean {
  return storage.contains(STORAGE_KEYS.TIMETABLE);
}

// ─── Settings ─────────────────────────────────────────────────────────────────

/**
 * Save user settings.
 */
export function saveSettings(settings: AppSettings): void {
  const json = JSON.stringify(settings);
  storage.set(STORAGE_KEYS.SETTINGS, json);
}

/**
 * Load user settings, falling back to DEFAULT_SETTINGS for any missing keys.
 * Always returns a complete AppSettings object.
 */
export function loadSettings(): AppSettings {
  const json = storage.getString(STORAGE_KEYS.SETTINGS);
  if (!json) return { ...DEFAULT_SETTINGS };

  try {
    const parsed = JSON.parse(json) as Partial<AppSettings>;
    // Merge with defaults so newly-added keys always have a value
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    console.warn("[StorageService] Failed to parse stored settings — returning defaults.");
    return { ...DEFAULT_SETTINGS };
  }
}

// ─── Utilities ────────────────────────────────────────────────────────────────

/**
 * Wipe all NextLecture data from storage.
 */
export function clearAll(): void {
  storage.remove(STORAGE_KEYS.TIMETABLE);
  storage.remove(STORAGE_KEYS.SETTINGS);
}

"use client";

import { useCallback, useSyncExternalStore } from "react";

/* A tiny localStorage-backed store with cross-component (and cross-tab) sync.
   Every access is guarded: storage can be unavailable in private mode. */

const listeners = new Set<() => void>();
const cache = new Map<string, string | null>();

function read(key: string): string | null {
  if (cache.has(key)) return cache.get(key)!;
  let v: string | null = null;
  try {
    v = window.localStorage.getItem(key);
  } catch {}
  cache.set(key, v);
  return v;
}

function write(key: string, value: string) {
  cache.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {}
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key) cache.delete(e.key);
    cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function useStoredList(key: string): [string[], (next: string[]) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  let list: string[] = [];
  try {
    list = raw ? (JSON.parse(raw) as string[]) : [];
  } catch {}
  const set = useCallback((next: string[]) => write(key, JSON.stringify(next)), [key]);
  return [list, set];
}

const FAV_KEY = "alttab:favorites";
const RECENT_KEY = "alttab:recent";

export function useFavorites() {
  const [favs, setFavs] = useStoredList(FAV_KEY);
  const toggle = useCallback(
    (slug: string) => setFavs(favs.includes(slug) ? favs.filter((s) => s !== slug) : [slug, ...favs]),
    [favs, setFavs],
  );
  return { favorites: favs, isFavorite: (slug: string) => favs.includes(slug), toggle };
}

export function useRecent() {
  const [recent, setRecent] = useStoredList(RECENT_KEY);
  const push = useCallback(
    (slug: string) => {
      const cur = (() => {
        try {
          return JSON.parse(read(RECENT_KEY) ?? "[]") as string[];
        } catch {
          return [];
        }
      })();
      if (cur[0] === slug) return;
      setRecent([slug, ...cur.filter((s) => s !== slug)].slice(0, 8));
    },
    [setRecent],
  );
  return { recent, push };
}

/** Imperatively set a preference (e.g. pre-fill another tool's input before switching). */
export function setPref(key: string, value: unknown) {
  write("alttab:pref:" + key, JSON.stringify(value));
}

/** Persist a small per-tool preference (indent size, dialect, etc). */
export function usePref(key: string, fallback: string): [string, (v: string) => void];
export function usePref(key: string, fallback: number): [number, (v: number) => void];
export function usePref(key: string, fallback: boolean): [boolean, (v: boolean) => void];
export function usePref<T extends string | number | boolean>(key: string, fallback: T): [T, (v: T) => void];
export function usePref<T extends string | number | boolean>(key: string, fallback: T): [T, (v: T) => void] {
  const full = "alttab:pref:" + key;
  const raw = useSyncExternalStore(subscribe, () => read(full), () => null);
  let value = fallback;
  if (raw != null) {
    try {
      value = JSON.parse(raw) as T;
    } catch {}
  }
  const set = useCallback((v: T) => write(full, JSON.stringify(v)), [full]);
  return [value, set];
}

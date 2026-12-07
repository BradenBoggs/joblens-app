import { useSyncExternalStore } from 'react';

/**
 * Photos the viewer shows without their markup, from "Show original" in its ⋯ sheet.
 * Kept only while the app is open: the viewer shows the marked-up photo by default.
 */
const showing = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

export function toggleOriginal(mediaId: string): void {
  if (!showing.delete(mediaId)) showing.add(mediaId);
  version += 1;
  listeners.forEach((listener) => listener());
}

export function useShowsOriginal(mediaId: string | undefined): boolean {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
    () => version,
  );

  return mediaId !== undefined && showing.has(mediaId);
}

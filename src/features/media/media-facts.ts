import type { MediaItem } from './project-media';

/** "MR" for Marcus Reed; "?" when JobLens doesn't say who. */
export function initials(name: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';

  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** "Nov 28, 2026 · 2:14 PM", in the phone's own language and time zone. */
export function shortDateTime(iso: string): string {
  const date = new Date(iso);

  return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

/** "Friday, Nov 28, 2026 at 2:14 PM". */
export function longDateTime(iso: string): string {
  const date = new Date(iso);

  return `${date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })} at ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

/** The viewer's bottom line: when, then how it was added. */
export function whenAndSource(item: MediaItem): string {
  return [item.taken_at ? shortDateTime(item.taken_at) : null, item.capture_source?.label]
    .filter(Boolean)
    .join(' · ');
}

/** True when the file gave no capture date, so the date shown is when it was added. */
export function dateIsUploadDate(item: MediaItem): boolean {
  return item.captured_at === null;
}

/** "JPEG photo · 4032 × 3024 · 3.1 MB". */
export function fileSummary(item: MediaItem): string {
  const format = item.content_type?.split('/')[1]?.replace('jpeg', 'jpg').toUpperCase();
  const kind = item.kind === 'video' ? 'video' : 'photo';
  const size =
    item.size === undefined
      ? null
      : item.size >= 1024 * 1024
        ? `${(item.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(item.size / 1024))} KB`;

  return [
    format
      ? `${format === 'JPG' ? 'JPEG' : format} ${kind}`
      : kind[0].toUpperCase() + kind.slice(1),
    item.width && item.height ? `${item.width} × ${item.height}` : null,
    size,
  ]
    .filter(Boolean)
    .join(' · ');
}

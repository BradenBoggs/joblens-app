import type { AppNotification } from './notifications';

/** A piece of a row's sentence; names are bold. */
export type SummaryPart = { text: string; strong: boolean };

/**
 * The row's sentence with the person and the project in bold, as on the web bell:
 * "**Marcus Lee** mentioned you in **Smith Roof Repair**". Photo rows name the
 * project at the end ("added 12 photos to **Smith Roof Repair**").
 */
export function summaryParts(notification: AppNotification): SummaryPart[] {
  let text = notification.summary.replace(/\.$/, '');
  const project = notification.project?.name ?? null;
  const isPhotos = notification.kind === 'photos' || notification.kind === 'customer_photos';
  if (isPhotos && project && !text.endsWith(project)) {
    text = `${text} to ${project}`;
  }

  const parts: SummaryPart[] = [];
  const actor = notification.actor;
  if (actor && text.startsWith(actor)) {
    parts.push({ text: actor, strong: true });
    text = text.slice(actor.length);
  } else if (notification.kind === 'customer_photos' && text.startsWith('A customer')) {
    parts.push({ text: 'A customer', strong: true });
    text = text.slice('A customer'.length);
  }

  if (project && text.endsWith(project)) {
    parts.push({ text: text.slice(0, text.length - project.length), strong: false });
    parts.push({ text: project, strong: true });
  } else {
    parts.push({ text, strong: false });
  }

  return parts.filter((part) => part.text !== '');
}

/** Up to two letters for the avatar. */
export function initials(name: string | null): string {
  if (!name) return '';
  const words = name.trim().split(/\s+/).filter(Boolean);

  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** The day group a row belongs to. */
export function dayLabel(createdAt: string | null, now: Date): 'Today' | 'Yesterday' | 'Earlier' {
  if (!createdAt) return 'Earlier';
  const days = Math.round((startOfDay(now) - startOfDay(new Date(createdAt))) / 86_400_000);
  if (days <= 0) return 'Today';

  return days === 1 ? 'Yesterday' : 'Earlier';
}

/** "Just now", "2m ago", "3h ago", then the date. */
export function timeAgo(createdAt: string | null, now: Date): string {
  if (!createdAt) return '';
  const date = new Date(createdAt);
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export type NotificationListItem =
  | { type: 'day'; key: string; label: string }
  | { type: 'row'; key: string; notification: AppNotification };

/** Rows newest first under Today, Yesterday and Earlier headings. */
export function groupByDay(rows: AppNotification[], now: Date): NotificationListItem[] {
  const items: NotificationListItem[] = [];
  let current: string | null = null;

  for (const notification of rows) {
    const label = dayLabel(notification.created_at, now);
    if (label !== current) {
      items.push({ type: 'day', key: `day-${label}`, label });
      current = label;
    }
    items.push({ type: 'row', key: notification.id, notification });
  }

  return items;
}

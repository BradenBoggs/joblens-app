import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/lib/api';

/** The filter chips on the Notifications page, in the order they show. */
export const notificationFilters = ['all', 'mentions', 'photos', 'unread'] as const;

export type NotificationFilter = (typeof notificationFilters)[number];

/** One row as `GET /api/v1/notifications` returns it: the same item the web bell lists. */
export type AppNotification = {
  id: string;
  kind: 'mention' | 'reply' | 'everyone' | 'photos' | 'customer_photos' | 'support';
  title: string;
  summary: string;
  /** Who wrote or uploaded. Null for customers and Support. */
  actor: string | null;
  /** What the message said, for mentions, replies and Support. */
  excerpt: string | null;
  project: { public_id: string; name: string } | null;
  chat_message_id: string | null;
  session_id: string | null;
  media_count: number | null;
  /** Up to four short-lived thumbnail addresses, for photo rows. */
  thumbnails: string[];
  created_at: string | null;
  read: boolean;
};

/** Unread counts for the bell and the chips. They count unread rows only. */
export type UnreadCounts = { unread: number; mentions: number; photos: number };

export type NotificationPage = {
  data: AppNotification[];
  meta: { next_cursor: string | null };
  counts: UnreadCounts;
  /** The newest row's position; Mark all read covers rows up to here. */
  read_cutoff: number;
};

export const noUnread: UnreadCounts = { unread: 0, mentions: 0, photos: 0 };

const notificationsKey = ['notifications'] as const;

/** Every saved notification list and count, to refresh after a push or a read mark. */
export const allNotificationsKey = notificationsKey;

export function notificationsQuery(filter: NotificationFilter) {
  return infiniteQueryOptions({
    queryKey: [...notificationsKey, 'list', filter],
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ filter });
      if (pageParam) query.set('cursor', pageParam);

      return apiRequest<NotificationPage>(`/notifications?${query.toString()}`);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.meta.next_cursor,
  });
}

export const unreadCountQuery = queryOptions({
  queryKey: [...notificationsKey, 'unread-count'],
  queryFn: () => apiRequest<UnreadCounts>('/notifications/unread-count'),
});

/** The chip whose unread count a row belongs to. */
export function countsAs(
  notification: Pick<AppNotification, 'kind'>,
): 'mentions' | 'photos' | null {
  switch (notification.kind) {
    case 'mention':
    case 'reply':
    case 'everyone':
      return 'mentions';
    case 'photos':
    case 'customer_photos':
      return 'photos';
    default:
      return null;
  }
}

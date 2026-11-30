import {
  infiniteQueryOptions,
  type InfiniteData,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';

import { useAuth } from '@/features/auth/auth-provider';
import { isLocalId } from '@/features/sync/change-plan';
import { usePendingChanges } from '@/features/sync/changes';
import { capturesQuery } from '@/features/uploads/captures';
import { queryClient } from '@/lib/query-client';
import { refreshNotice, shownData } from '@/lib/query-state';

import {
  chatKey,
  type ChatPage,
  downloadChatMembers,
  downloadChatPage,
  markChatRead,
} from './chat';
import type { MessagePhotoState } from './chat-message-view';
import { useChatEvents } from './chat-realtime';
import { type ShownChatMessage, withPendingChat } from './pending-chat';

/** The phone keeps the newest 4 pages (200 messages) of each opened chat. */
const SAVED_PAGES = 4;
const DEFAULT_POLL_SECONDS = 12;

/** A project's chat pages, newest page first. Shared by the Chat screen and the project bar's dot. */
export function chatPagesQuery(projectId: string, enabled: boolean) {
  return infiniteQueryOptions({
    queryKey: chatKey(projectId, 'pages'),
    queryFn: ({ pageParam }) => downloadChatPage(projectId, pageParam),
    initialPageParam: null as string | null,
    // Older pages start before the oldest message shown.
    getNextPageParam: (page: ChatPage) => (page.hasMore ? (page.messages[0]?.id ?? null) : null),
    enabled: enabled && !isLocalId(projectId),
  });
}

/** Whether this workspace's plan has chat. Older servers don't say; they show chat as before. */
export function useHasChat(): boolean {
  return useAuth().member?.features?.chat ?? true;
}

/** True when the project's chat has messages the member hasn't read. */
export function useChatUnread(projectId: string): boolean {
  const hasChat = useHasChat();
  const { data } = useInfiniteQuery(chatPagesQuery(projectId, hasChat));

  return Boolean(data?.pages[0]?.firstUnreadId);
}

/**
 * Everything the Chat screen shows: the saved messages (oldest first) with what
 * this phone hasn't sent yet, older pages when scrolling up, and live updates over
 * Reverb, polling every few seconds when there is no live connection.
 *
 * `messages` is `undefined` while loading and `null` when nothing is saved and
 * nothing could be downloaded.
 */
export function useProjectChat(projectId: string, focused: boolean) {
  const { member } = useAuth();
  const changes = usePendingChanges();
  const pagesKey = chatKey(projectId, 'pages');
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: pagesKey });
    // pagesKey is rebuilt from projectId each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);
  const live = useChatEvents(projectId, focused ? member?.chat?.realtime : null, refresh);
  const pollSeconds = member?.chat?.poll_seconds ?? DEFAULT_POLL_SECONDS;

  const query = useInfiniteQuery({
    ...chatPagesQuery(projectId, true),
    refetchInterval: focused && !live ? pollSeconds * 1000 : false,
  });
  const members = useQuery({
    queryKey: chatKey(projectId, 'members'),
    queryFn: () => downloadChatMembers(projectId),
    staleTime: 5 * 60 * 1000,
    enabled: !isLocalId(projectId),
  });

  // Leaving the chat keeps only the newest pages, so the saved copy stays small.
  useEffect(
    () => () => {
      queryClient.setQueryData<InfiniteData<ChatPage, string | null>>(pagesKey, (data) =>
        data && data.pages.length > SAVED_PAGES
          ? {
              pages: data.pages.slice(0, SAVED_PAGES),
              pageParams: data.pageParams.slice(0, SAVED_PAGES),
            }
          : data,
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projectId],
  );

  const pages = shownData(query);
  const newest = pages?.pages[0];
  const newestId = newest?.messages.at(-1)?.id ?? null;

  // Reading the newest message moves the read marker, so the project bar's dot goes away.
  useEffect(() => {
    if (!focused || !newestId || !newest?.firstUnreadId) return;
    markChatRead(projectId, newestId)
      .then(() =>
        queryClient.setQueryData<InfiniteData<ChatPage, string | null>>(pagesKey, (data) =>
          data
            ? { ...data, pages: data.pages.map((page) => ({ ...page, firstUnreadId: null })) }
            : data,
        ),
      )
      .catch(() => {
        // No signal: the next visit marks it.
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, newestId, newest?.firstUnreadId, projectId]);

  const messages = useMemo(() => {
    if (pages === undefined || changes === undefined) return undefined;
    if (pages === null) return null;
    // Pages are newest first and each page is oldest first; show each message once.
    const seen = new Set<string>();
    const ordered = [...pages.pages]
      .reverse()
      .flatMap((page) => page.messages)
      .filter((message) => !seen.has(message.id) && seen.add(message.id));

    return withPendingChat(projectId, ordered, changes, { name: member?.user.name ?? 'You' });
  }, [changes, member?.user.name, pages, projectId]);

  // Photos sent from this phone that JobLens hasn't accepted, by the message they belong to.
  const { data: captures } = useQuery(capturesQuery);
  const photosFor = useCallback(
    (message: ShownChatMessage): MessagePhotoState => {
      const key = message.waiting ? message.id.replace(/^pending-/, '') : null;
      const mine = (captures ?? []).filter(
        (capture) =>
          capture.state !== 'done' &&
          (key ? capture.chat_client_key === key : capture.chat_message_id === message.id),
      );

      return {
        uploading: mine.filter((capture) => capture.state !== 'rejected').length,
        failed: mine.filter((capture) => capture.state === 'rejected').map((capture) => capture.id),
      };
    },
    [captures],
  );

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  const loadEarlier = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  return {
    messages,
    canWrite: newest?.canWrite ?? false,
    members: members.data ?? [],
    photosFor,
    notice: isLocalId(projectId) ? null : refreshNotice(query),
    hasEarlier: hasNextPage,
    loadingEarlier: isFetchingNextPage,
    loadEarlier,
  };
}

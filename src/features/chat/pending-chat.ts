import type { ChangePayloads, PendingChange } from '@/features/sync/change-plan';

import type { ChatMessage } from './chat';

/** A message as the phone shows it: from JobLens, or written here and not on JobLens yet. */
export type ShownChatMessage = ChatMessage & {
  /** Set while the message waits on this phone. */
  waiting?: { changeId: string; failed: string | null };
};

/**
 * The project's messages (oldest first) with what this phone hasn't sent yet laid
 * over them: new messages at the end, waiting edits in place, waiting deletes hidden.
 */
export function withPendingChat(
  projectId: string,
  messages: ChatMessage[],
  changes: PendingChange[],
  author: { name: string },
): ShownChatMessage[] {
  const mine = changes.filter((change) => change.project_id === projectId);
  const deleted = new Set<string>();
  const edits = new Map<string, ChangePayloads['edit_chat_message']>();

  for (const change of mine) {
    if (change.kind === 'delete_chat_message') {
      deleted.add((change.payload as ChangePayloads['delete_chat_message']).message_id);
    }
    if (change.kind === 'edit_chat_message') {
      const payload = change.payload as ChangePayloads['edit_chat_message'];
      edits.set(payload.message_id, payload);
    }
  }

  const shown: ShownChatMessage[] = messages
    .filter((message) => !deleted.has(message.id))
    .map((message) => {
      const edit = edits.get(message.id);

      return edit
        ? { ...message, body: edit.body, editedAt: message.editedAt ?? message.createdAt }
        : message;
    });

  for (const change of mine) {
    if (change.kind !== 'send_chat_message') continue;
    const payload = change.payload as ChangePayloads['send_chat_message'];

    shown.push({
      id: `pending-${payload.client_key}`,
      body: payload.body || null,
      author: { id: 'me', name: author.name },
      own: true,
      createdAt: new Date(change.created_at).toISOString(),
      editedAt: null,
      mentionsEveryone: false,
      mentions: [],
      replyTo: payload.reply_to
        ? {
            deleted: false,
            id: payload.reply_to,
            authorName: payload.reply_excerpt?.author_name ?? null,
            excerpt: payload.reply_excerpt?.excerpt ?? '',
          }
        : null,
      canEdit: false,
      canDelete: true,
      attachments: [],
      pendingAttachments: payload.attachments,
      references: [],
      waiting: { changeId: change.id, failed: change.state === 'failed' ? change.error : null },
    });
  }

  return shown;
}

import * as Crypto from 'expo-crypto';
import type { ImagePickerAsset } from 'expo-image-picker';

import { type CaptureProject, queuePickedPhotos } from '@/features/capture/save-capture';
import { notifyCapturesChanged } from '@/features/uploads/captures';
import { runUploadQueue } from '@/features/uploads/upload-queue';
import { queueChange, registerChangeHandler } from '@/features/sync/changes';
import { getDatabase } from '@/lib/database';
import { queryClient } from '@/lib/query-client';

import { chatKey, type ChatMessage } from './chat';

export type ChatDraft = {
  body: string;
  mentions: string[];
  replyTo: (Pick<ChatMessage, 'id' | 'body'> & { authorName: string | null }) | null;
  photos: ImagePickerAsset[];
};

/**
 * Send a message. It shows at once as waiting (see `pending-chat.ts`) and goes to
 * JobLens in order when there is signal; its `client_key` makes a resend post once.
 * Its photos are copied into the app's storage now and upload into the message after.
 */
export async function sendChatMessage(project: CaptureProject, draft: ChatDraft): Promise<void> {
  const clientKey = Crypto.randomUUID();
  const attachments =
    draft.photos.length > 0 ? await queuePickedPhotos(project, draft.photos, clientKey) : 0;

  await queueChange('send_chat_message', project.public_id, {
    client_key: clientKey,
    body: draft.body.trim(),
    mentions: draft.mentions,
    reply_to: draft.replyTo?.id ?? null,
    attachments,
    reply_excerpt: draft.replyTo
      ? { author_name: draft.replyTo.authorName, excerpt: excerpt(draft.replyTo.body) }
      : null,
  });
}

export async function editChatMessage(
  projectId: string,
  messageId: string,
  body: string,
  mentions: string[],
): Promise<void> {
  await queueChange('edit_chat_message', projectId, {
    message_id: messageId,
    body: body.trim(),
    mentions,
  });
}

export async function deleteChatMessage(projectId: string, messageId: string): Promise<void> {
  await queueChange('delete_chat_message', projectId, { message_id: messageId });
}

function excerpt(body: string | null): string {
  const text = (body ?? '').replace(/\s+/g, ' ').trim();

  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

function refreshChat(projectId: string): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: chatKey(projectId) });
}

/** Tell the change queue what Chat does when its changes are sent or discarded. */
export function registerChatChanges(): void {
  registerChangeHandler('send_chat_message', {
    // JobLens has the message: its photos may now upload into it.
    async sent(change, response) {
      const { message } = response as { message: ChatMessage };
      const db = await getDatabase();
      await db.runAsync(
        'UPDATE captures SET chat_message_id = ? WHERE chat_client_key = ?',
        message.id,
        change.payload.client_key,
      );
      notifyCapturesChanged();
      void runUploadQueue();
      await refreshChat(change.project_id);
    },
    // A message JobLens refused takes its unsent photos with it.
    async discarded(change) {
      const db = await getDatabase();
      await db.runAsync(
        `DELETE FROM captures WHERE chat_client_key = ? AND state != 'done'`,
        change.payload.client_key,
      );
      notifyCapturesChanged();
    },
  });
  registerChangeHandler('edit_chat_message', {
    async sent(change) {
      await refreshChat(change.project_id);
    },
  });
  registerChangeHandler('delete_chat_message', {
    async sent(change) {
      await refreshChat(change.project_id);
    },
  });
}

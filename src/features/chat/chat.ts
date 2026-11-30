import { projectKey } from '@/features/sync/use-project-query';
import { apiRequest } from '@/lib/api';

/** A photo or video in a message, as `ChatAttachmentResource` returns it to the phone. */
export type ChatAttachment = {
  public_id: string;
  kind: 'image' | 'video';
  /** Short-lived signed addresses; they stop working after a while and are downloaded again. */
  thumbnail_url: string | null;
  preview_url: string | null;
};

/** A checklist, collection, checklist item or media item linked in a message. */
export type ChatReference =
  | { type: string; available: false }
  | {
      type: 'checklist' | 'collection' | 'checklist_item' | 'media';
      available: true;
      id?: string;
      name?: string;
      title?: string;
      completed?: number;
      total?: number;
      count?: number;
      checklistName?: string;
      /** For a media item: the photo itself, with the same signed addresses as an attachment. */
      media?: ChatAttachment;
    };

/** One message as `GET /api/v1/projects/{project}/chat` returns it (the web's `ChatMessageResource`). */
export type ChatMessage = {
  id: string;
  body: string | null;
  author: { id: string; name: string } | null;
  own: boolean;
  createdAt: string;
  editedAt: string | null;
  mentionsEveryone: boolean;
  mentions: { id: string; name: string }[];
  replyTo:
    | null
    | { deleted: true }
    | { deleted: false; id: string; authorName: string | null; excerpt: string };
  canEdit: boolean;
  canDelete: boolean;
  attachments: ChatAttachment[];
  /** Photos the sender said are coming that JobLens doesn't have yet. */
  pendingAttachments: number;
  references: ChatReference[];
};

/** One page of messages, oldest first. `hasMore` says older messages exist. */
export type ChatPage = {
  canWrite: boolean;
  hasMore: boolean;
  firstUnreadId: string | null;
  messages: ChatMessage[];
};

export type ChatMember = { id: string; name: string };

/** Everything about a project's chat is saved under this key. */
export function chatKey(projectId: string, ...rest: string[]) {
  return projectKey(projectId, 'chat', ...rest);
}

function chatPath(projectId: string, path = ''): string {
  return `/projects/${encodeURIComponent(projectId)}/chat${path}`;
}

/** The newest page, or the page before `before` (a message id) when scrolling up. */
export function downloadChatPage(projectId: string, before: string | null): Promise<ChatPage> {
  return apiRequest<ChatPage>(
    chatPath(projectId, before ? `?before=${encodeURIComponent(before)}` : ''),
  );
}

export async function downloadChatMembers(projectId: string): Promise<ChatMember[]> {
  return (await apiRequest<{ members: ChatMember[] }>(chatPath(projectId, '/members'))).members;
}

/** Move the member's read marker to a message. Nothing is queued: the next visit marks it again. */
export async function markChatRead(projectId: string, messageId: string): Promise<void> {
  await apiRequest(chatPath(projectId, '/read'), { method: 'POST', body: { message: messageId } });
}

/** Give up on a photo that failed to upload into the member's own message. */
export async function releaseChatUpload(projectId: string, messageId: string): Promise<void> {
  await apiRequest(
    chatPath(projectId, `/messages/${encodeURIComponent(messageId)}/release-upload`),
    {
      method: 'POST',
    },
  );
}

export { chatPath };

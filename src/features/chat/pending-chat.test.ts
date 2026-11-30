import type { PendingChange } from '@/features/sync/change-plan';

import type { ChatMessage } from './chat';
import { withPendingChat } from './pending-chat';

function message(id: string, body: string): ChatMessage {
  return {
    id,
    body,
    author: { id: 'u1', name: 'Marcus Reed' },
    own: true,
    createdAt: '2026-11-29T15:00:00Z',
    editedAt: null,
    mentionsEveryone: false,
    mentions: [],
    replyTo: null,
    canEdit: true,
    canDelete: true,
    attachments: [],
    pendingAttachments: 0,
    references: [],
  };
}

function change(kind: PendingChange['kind'], payload: object, projectId = 'p1'): PendingChange {
  return {
    id: `${kind}-${projectId}`,
    kind,
    project_id: projectId,
    payload: payload as PendingChange['payload'],
    state: 'waiting',
    attempts: 0,
    next_attempt_at: 0,
    error: null,
    created_at: Date.parse('2026-11-29T16:00:00Z'),
  };
}

describe('withPendingChat', () => {
  it('adds waiting messages at the end, applies edits and hides deletes for this project only', () => {
    const shown = withPendingChat(
      'p1',
      [message('m1', 'First'), message('m2', 'Second')],
      [
        change('edit_chat_message', { message_id: 'm1', body: 'First, edited', mentions: [] }),
        change('delete_chat_message', { message_id: 'm2' }),
        change('send_chat_message', {
          client_key: 'k1',
          body: 'On my way',
          mentions: [],
          reply_to: 'm1',
          attachments: 2,
          reply_excerpt: { author_name: 'Marcus Reed', excerpt: 'First' },
        }),
        change(
          'send_chat_message',
          { client_key: 'k2', body: 'Other project', mentions: [], reply_to: null, attachments: 0 },
          'p2',
        ),
      ],
      { name: 'Sam Field' },
    );

    expect(shown.map((item) => item.body)).toEqual(['First, edited', 'On my way']);
    expect(shown[1]).toMatchObject({
      id: 'pending-k1',
      own: true,
      author: { name: 'Sam Field' },
      pendingAttachments: 2,
      replyTo: { deleted: false, id: 'm1', authorName: 'Marcus Reed', excerpt: 'First' },
      waiting: { changeId: 'send_chat_message-p1', failed: null },
    });
  });
});

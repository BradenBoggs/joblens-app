import { ApiError } from '@/lib/api';

/**
 * Changes made on the phone wait in a queue until JobLens has them, so they work
 * with no signal. This file holds the plain rules (which request each change
 * sends, how errors are treated), kept apart from the database so they can be tested.
 */

export type ProjectFields = {
  name: string;
  description: string | null;
  location: LocationFields;
};

export type LocationFields = {
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  country_code: string | null;
};

export type CustomerFields = { name: string; phone: string | null; email: string | null };

export type ChangePayloads = {
  create_project: {
    idempotency_key: string;
    project: ProjectFields;
    customer: CustomerFields | null;
    /** Shown on the project's page until JobLens has it. Never sent. */
    creator_name?: string | null;
  };
  update_project: { project: ProjectFields };
  update_status: { status: 'opened' | 'closed' };
  create_collection: { local_id: string; idempotency_key: string; name: string };
  organize_media: { media: string[]; collections_add: string[]; collection_name: string };
  create_tag: { local_id: string; name: string };
  /** Tag ids may be phone ids (`local-…`) of tags made on this phone. Names are only for the uploads page. */
  tag_media: { media: string[]; tags_add: string[]; tags_remove: string[]; tag_names: string[] };
  send_chat_message: {
    /** Makes a resend after lost signal post once; also links the message's photos on the phone. */
    client_key: string;
    body: string;
    mentions: string[];
    reply_to: string | null;
    /** Photos that upload into the message once JobLens has it. */
    attachments: number;
    /** Shown in the message until JobLens has it. Never sent. */
    reply_excerpt?: { author_name: string | null; excerpt: string } | null;
  };
  edit_chat_message: { message_id: string; body: string; mentions: string[] };
  delete_chat_message: { message_id: string };
  /** `counts_as` is the filter chip whose unread count drops while the mark waits on the phone. */
  read_notification: { notification_id: string; counts_as: 'mentions' | 'photos' | null };
  /** Everything up to `cutoff` (the newest row the phone had downloaded) is read. */
  read_all_notifications: { cutoff: number };
  /**
   * One answer to a checklist item, with the web's fields. `version` is the item's version when the
   * answer was made; photos taken for the item that upload first raise it by one each (see
   * `waits_for_captures`). Fields left out are not changed.
   */
  answer_checklist_item: {
    checklist_id: string;
    item_id: string;
    version: number;
    state?: 'open' | 'completed' | 'not_applicable';
    response_note?: string | null;
    not_applicable_reason?: string | null;
    photo_ids?: string[];
    remove_photo_ids?: string[];
    /** Photos taken for this item on this phone that JobLens must accept before the answer is sent. */
    waits_for_captures?: string[];
    /** Shown on the uploads page. Never sent. */
    item_title: string;
  };
};

export type ChangeKind = keyof ChangePayloads;

export type PendingChange<K extends ChangeKind = ChangeKind> = {
  id: string;
  kind: K;
  /** The project's public id, or its phone id (`local-…`) until JobLens has created it. */
  project_id: string;
  payload: ChangePayloads[K];
  state: 'waiting' | 'sending' | 'failed';
  attempts: number;
  next_attempt_at: number;
  error: string | null;
  created_at: number;
  /** The `public_id` of the account that made it; only that account sends it. Null on older rows. */
  account_id?: string | null;
};

export type ChangeRequest = { path: string; method: 'POST' | 'PATCH' | 'DELETE'; body?: unknown };

const LOCAL_PREFIX = 'local-';
const MAX_BACKOFF_MS = 5 * 60 * 1000;

/** The id the phone gives a project or collection it made, until JobLens answers with the real one. */
export function localId(key: string): string {
  return `${LOCAL_PREFIX}${key}`;
}

export function isLocalId(id: string): boolean {
  return id.startsWith(LOCAL_PREFIX);
}

/** The address on one line, in the same order as the server's `address` field. */
export function formatAddress(location: LocationFields): string | null {
  const parts = [
    location.address_line_1,
    location.address_line_2,
    location.city,
    location.region,
    location.postal_code,
  ].filter((part): part is string => Boolean(part?.trim()));

  return parts.length > 0 ? parts.join(', ') : null;
}

/** The request body for the project form: the address is replaced, or cleared when empty. */
export function projectBody(project: ProjectFields): Record<string, unknown> {
  const hasAddress = formatAddress(project.location) !== null;

  return {
    name: project.name,
    description: project.description,
    location_action: hasAddress ? 'replace' : 'clear',
    ...(hasAddress ? { location: project.location } : {}),
  };
}

/**
 * The request a change sends. `resolve` turns a phone id into the server's id;
 * `null` means the record it depends on has not been created on JobLens.
 */
export function requestFor(
  change: PendingChange,
  resolve: (id: string) => string | null,
): ChangeRequest | null {
  const projectId = isLocalId(change.project_id) ? resolve(change.project_id) : change.project_id;

  if (change.kind === 'create_project') {
    const payload = change.payload as ChangePayloads['create_project'];

    return {
      path: '/projects',
      method: 'POST',
      body: {
        idempotency_key: payload.idempotency_key,
        ...projectBody(payload.project),
        ...(payload.customer ? { contact: payload.customer } : {}),
      },
    };
  }

  // Read marks belong to the person, not to a project.
  if (change.kind === 'read_notification') {
    const payload = change.payload as ChangePayloads['read_notification'];

    return {
      path: `/notifications/${encodeURIComponent(payload.notification_id)}/read`,
      method: 'PATCH',
      body: { read: true },
    };
  }

  if (change.kind === 'read_all_notifications') {
    return { path: '/notifications/read-all', method: 'PATCH', body: change.payload };
  }

  if (projectId === null) return null;
  const base = `/projects/${encodeURIComponent(projectId)}`;

  switch (change.kind) {
    case 'answer_checklist_item': {
      const payload = change.payload as ChangePayloads['answer_checklist_item'];
      const fields = [
        'version',
        'state',
        'response_note',
        'not_applicable_reason',
        'photo_ids',
        'remove_photo_ids',
      ] as const;

      return {
        path: `${base}/checklists/${encodeURIComponent(payload.checklist_id)}/items/${encodeURIComponent(payload.item_id)}`,
        method: 'PATCH',
        body: Object.fromEntries(
          fields.filter((field) => field in payload).map((field) => [field, payload[field]]),
        ),
      };
    }
    case 'update_project':
      return {
        path: base,
        method: 'PATCH',
        body: projectBody((change.payload as ChangePayloads['update_project']).project),
      };
    case 'update_status':
      return { path: `${base}/status`, method: 'PATCH', body: change.payload };
    case 'create_collection': {
      const payload = change.payload as ChangePayloads['create_collection'];

      return {
        path: `${base}/collections`,
        method: 'POST',
        body: { name: payload.name, idempotency_key: payload.idempotency_key },
      };
    }
    case 'send_chat_message': {
      const payload = change.payload as ChangePayloads['send_chat_message'];

      return {
        path: `${base}/chat/messages`,
        method: 'POST',
        body: {
          client_key: payload.client_key,
          body: payload.body,
          mentions: payload.mentions,
          reply_to: payload.reply_to,
          attachments: payload.attachments,
        },
      };
    }
    case 'edit_chat_message': {
      const payload = change.payload as ChangePayloads['edit_chat_message'];

      return {
        path: `${base}/chat/messages/${encodeURIComponent(payload.message_id)}`,
        method: 'PATCH',
        body: { body: payload.body, mentions: payload.mentions },
      };
    }
    case 'delete_chat_message': {
      const payload = change.payload as ChangePayloads['delete_chat_message'];

      return {
        path: `${base}/chat/messages/${encodeURIComponent(payload.message_id)}`,
        method: 'DELETE',
      };
    }
    case 'organize_media': {
      const payload = change.payload as ChangePayloads['organize_media'];
      const collections = payload.collections_add.map((id) => (isLocalId(id) ? resolve(id) : id));
      if (collections.some((id) => id === null)) return null;

      return {
        path: `${base}/media-organization`,
        method: 'POST',
        body: { media: payload.media, collections_add: collections },
      };
    }
    case 'create_tag':
      // The server finds a tag with the same name or creates it, so a replay never makes two.
      return {
        path: `${base}/tags`,
        method: 'POST',
        body: { name: (change.payload as ChangePayloads['create_tag']).name },
      };
    case 'tag_media': {
      const payload = change.payload as ChangePayloads['tag_media'];
      const resolveAll = (ids: string[]) => ids.map((id) => (isLocalId(id) ? resolve(id) : id));
      const tagsAdd = resolveAll(payload.tags_add);
      const tagsRemove = resolveAll(payload.tags_remove);
      if ([...tagsAdd, ...tagsRemove].some((id) => id === null)) return null;

      return {
        path: `${base}/media-organization`,
        method: 'POST',
        body: {
          media: payload.media,
          ...(tagsAdd.length > 0 ? { tags_add: tagsAdd } : {}),
          ...(tagsRemove.length > 0 ? { tags_remove: tagsRemove } : {}),
        },
      };
    }
  }

  return null;
}

/**
 * What to do after a failed send: try again later (no signal, rate limit, server
 * error), stop until the member signs in again (401), or give up on this change
 * and show why (403, 404, 422: the server said no, and retrying won't change that).
 */
export function outcomeFor(error: unknown): 'retry' | 'stop' | 'failed' {
  if (!(error instanceof ApiError) || error.isOffline || error.status === 429) return 'retry';
  if (error.status >= 500) return 'retry';
  if (error.status === 401) return 'stop';

  return 'failed';
}

export function failureMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403 || error.status === 404) {
      return 'JobLens did not accept this change. It may not be available to you any more.';
    }

    return error.firstError();
  }

  return 'This change could not be sent.';
}

export function retryDelay(attempts: number): number {
  return Math.min(2 ** attempts * 1000, MAX_BACKOFF_MS);
}

/** A short line for the change on the Photo uploads page. */
export function describeChange(change: PendingChange, projectName: string | null): string {
  const where = projectName ? ` in ${projectName}` : '';

  switch (change.kind) {
    case 'create_project':
      return `New project ${(change.payload as ChangePayloads['create_project']).project.name}`;
    case 'update_project':
      return `Project details${where}`;
    case 'update_status':
      return `${(change.payload as ChangePayloads['update_status']).status === 'closed' ? 'Close' : 'Reopen'} project${where}`;
    case 'create_collection':
      return `New collection ${(change.payload as ChangePayloads['create_collection']).name}${where}`;
    case 'organize_media': {
      const payload = change.payload as ChangePayloads['organize_media'];
      const count = payload.media.length;

      return `Add ${count} ${count === 1 ? 'photo' : 'photos'} to ${payload.collection_name}`;
    }
    case 'create_tag':
      return `New tag ${(change.payload as ChangePayloads['create_tag']).name}${where}`;
    case 'tag_media': {
      const payload = change.payload as ChangePayloads['tag_media'];
      const count = payload.media.length;

      return `Tag ${count} ${count === 1 ? 'photo' : 'photos'}${payload.tag_names.length > 0 ? ` ${payload.tag_names.join(', ')}` : ''}`;
    }
    case 'send_chat_message':
      return `Chat message${where}`;
    case 'edit_chat_message':
      return `Edited chat message${where}`;
    case 'delete_chat_message':
      return `Deleted chat message${where}`;
    case 'read_notification':
      return 'Mark a notification read';
    case 'read_all_notifications':
      return 'Mark all notifications read';
    case 'answer_checklist_item':
      return `Checklist: ${(change.payload as ChangePayloads['answer_checklist_item']).item_title}`;
  }

  return 'Change';
}

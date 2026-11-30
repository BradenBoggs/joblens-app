import type { ChangePayloads, PendingChange } from '@/features/sync/change-plan';

import type { Tag } from './tags';

/**
 * The workspace's tags with the ones made on this phone that JobLens doesn't have
 * yet, marked as waiting, by name. A tag made here with a name already on the
 * list is the same tag, so it doesn't show twice.
 */
export function withPendingTags(projectId: string, tags: Tag[], changes: PendingChange[]): Tag[] {
  const names = new Set(tags.map((tag) => tag.name.trim().toLocaleLowerCase()));
  const waiting = changes
    .filter((change) => change.kind === 'create_tag' && change.project_id === projectId)
    .map((change) => change.payload as ChangePayloads['create_tag'])
    .filter((payload) => !names.has(payload.name.trim().toLocaleLowerCase()))
    .map((payload): Tag => ({
      public_id: payload.local_id,
      name: payload.name,
      media_count: 0,
      waiting: true,
    }));

  return [...tags, ...waiting].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
}

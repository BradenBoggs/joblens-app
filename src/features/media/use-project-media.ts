import { useQuery } from '@tanstack/react-query';

import { isLocalId } from '@/features/sync/change-plan';
import { projectKey } from '@/features/sync/use-project-query';
import { capturesQuery, notUploaded } from '@/features/uploads/captures';

import { downloadMediaPage, type TagFilter } from './project-media';
import { useMediaPages } from './use-media-pages';

/** The key of a project's Media grid, for refreshing it after something changed. */
export function projectMediaKey(projectId: string) {
  return projectKey(projectId, 'media');
}

/**
 * A project's photos and videos: what JobLens has, newest first, plus the
 * photos taken on this phone that have not reached JobLens yet. With a tag
 * filter, only JobLens's photos with those tags (each filter is saved on its own).
 */
export function useProjectMedia(projectId: string, filter?: TagFilter) {
  const filtered = filter !== undefined && filter.tagIds.length > 0;
  const pages = useMediaPages({
    queryKey: filtered
      ? projectKey(projectId, 'media', 'tags', filter.match, [...filter.tagIds].sort().join(','))
      : projectMediaKey(projectId),
    downloadPage: (page) => downloadMediaPage(projectId, page, filtered ? filter : undefined),
    waiting: isLocalId(projectId),
  });
  const { data: captures } = useQuery(capturesQuery);

  return { ...pages, waiting: filtered ? [] : notUploaded(captures, projectId) };
}

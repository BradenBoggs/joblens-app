import { useQuery } from '@tanstack/react-query';

import { isLocalId } from '@/features/sync/change-plan';
import { projectKey } from '@/features/sync/use-project-query';
import { capturesQuery, notUploaded } from '@/features/uploads/captures';

import { downloadMediaPage } from './project-media';
import { useMediaPages } from './use-media-pages';

/** The key of a project's Media grid, for refreshing it after something changed. */
export function projectMediaKey(projectId: string) {
  return projectKey(projectId, 'media');
}

/**
 * A project's photos and videos: what JobLens has, newest first, plus the
 * photos taken on this phone that have not reached JobLens yet.
 */
export function useProjectMedia(projectId: string) {
  const pages = useMediaPages({
    queryKey: projectMediaKey(projectId),
    downloadPage: (page) => downloadMediaPage(projectId, page),
    waiting: isLocalId(projectId),
  });
  const { data: captures } = useQuery(capturesQuery);

  return { ...pages, waiting: notUploaded(captures, projectId) };
}

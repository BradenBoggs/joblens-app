import type { MediaPage, TagFilter } from '@/features/media/project-media';
import { projectKey } from '@/features/sync/use-project-query';
import { apiRequest } from '@/lib/api';

/** The key of a project's collections. A collection's photos are saved under it too. */
export function collectionsKey(projectId: string, ...rest: string[]) {
  return projectKey(projectId, 'collections', ...rest);
}

/** One collection as `GET /api/v1/projects/{project}/collections` returns it. */
export type MediaCollection = {
  public_id: string;
  name: string;
  description: string | null;
  is_shared: boolean;
  media_count: number;
  created_at: string | null;
  updated_at: string | null;
  /** Up to three of its newest photos, as private addresses that stop working after a short while. */
  cover_urls: string[];
  /** Made on this phone and not on JobLens yet. Never sent by the server. */
  waiting?: boolean;
};

/** A standard Laravel Resource collection with cursor pages. */
type CollectionPage = { data: MediaCollection[]; meta: { next_cursor: string | null } };

/** Every collection in the project, by name. Projects have few, so the phone keeps them all. */
export async function downloadCollections(projectId: string): Promise<MediaCollection[]> {
  const collections: MediaCollection[] = [];
  let cursor: string | null = null;

  do {
    const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const page: CollectionPage = await apiRequest<CollectionPage>(
      `/projects/${encodeURIComponent(projectId)}/collections${query}`,
    );
    collections.push(...page.data);
    cursor = page.meta.next_cursor;
  } while (cursor);

  return collections;
}

export function downloadCollectionMediaPage(
  projectId: string,
  collectionId: string,
  page = 1,
  filter?: TagFilter,
): Promise<MediaPage> {
  const tags = (filter?.tagIds ?? []).map((id) => `&tags[]=${encodeURIComponent(id)}`).join('');

  return apiRequest<MediaPage>(
    `/projects/${encodeURIComponent(projectId)}/media?collection=${encodeURIComponent(collectionId)}&page=${page}${tags}`,
  );
}

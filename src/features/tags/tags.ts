import { projectKey } from '@/features/sync/use-project-query';
import { apiRequest } from '@/lib/api';

/** One workspace tag as `GET /api/v1/projects/{project}/tags` returns it. */
export type Tag = {
  public_id: string;
  name: string;
  /** How many of this project's photos carry it. */
  media_count: number;
  /** Made on this phone and not on JobLens yet. Never sent by the server. */
  waiting?: boolean;
};

/** A tag on one photo, as the media list returns it. */
export type MediaTag = { public_id: string; name: string; archived: boolean };

/** The key of a project's tags. */
export function tagsKey(projectId: string) {
  return projectKey(projectId, 'tags');
}

type TagPage = { data: Tag[]; meta: { next_cursor: string | null } };

/**
 * Every active tag, by name, with this project's photo counts. The phone keeps them
 * all for offline tagging. With a collection, only the tags used in it, counted inside it.
 */
export async function downloadTags(projectId: string, collectionId?: string): Promise<Tag[]> {
  const tags: Tag[] = [];
  let cursor: string | null = null;

  do {
    const params = [
      collectionId ? `collection=${encodeURIComponent(collectionId)}` : null,
      cursor ? `cursor=${encodeURIComponent(cursor)}` : null,
    ].filter(Boolean);
    const query: string = params.length > 0 ? `?${params.join('&')}` : '';
    const page: TagPage = await apiRequest<TagPage>(
      `/projects/${encodeURIComponent(projectId)}/tags${query}`,
    );
    tags.push(...page.data);
    cursor = page.meta.next_cursor;
  } while (cursor);

  return tags;
}

/** Tags compare by name the way the server does: ignoring case and spaces at the ends. */
export function sameTagName(a: string, b: string): boolean {
  return a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'accent' }) === 0;
}

/** The tags whose name contains the search, best matches (names that start with it) first. */
export function searchTags(tags: Tag[], search: string): Tag[] {
  const needle = search.trim().toLocaleLowerCase();
  if (needle === '') return tags;

  const matches = tags.filter((tag) => tag.name.toLocaleLowerCase().includes(needle));

  return [
    ...matches.filter((tag) => tag.name.toLocaleLowerCase().startsWith(needle)),
    ...matches.filter((tag) => !tag.name.toLocaleLowerCase().startsWith(needle)),
  ];
}

/** The tags most used in this project first, for the short rows on the camera and Media. */
export function mostUsed(tags: Tag[]): Tag[] {
  return [...tags].sort((a, b) => b.media_count - a.media_count || a.name.localeCompare(b.name));
}

export type TagState = 'on' | 'some' | 'off';

/** Whether every, some or none of the selected photos carry a tag. */
export function tagStateFor(tagId: string, photoTags: MediaTag[][]): TagState {
  const carrying = photoTags.filter((tags) => tags.some((tag) => tag.public_id === tagId)).length;
  if (carrying === 0) return 'off';

  return carrying === photoTags.length ? 'on' : 'some';
}

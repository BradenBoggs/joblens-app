import type { MediaTag } from '@/features/tags/tags';
import { apiRequest } from '@/lib/api';

/** One photo or video as `GET /api/v1/projects/{project}/media` returns it. */
export type MediaItem = {
  public_id: string;
  kind: 'image' | 'video';
  filename: string;
  taken_at: string | null;
  uploader_name: string | null;
  tags?: MediaTag[];
  /** Private addresses that stop working after a short while; refresh the list to renew them. */
  thumbnail_url: string | null;
  preview_url: string | null;
};

export type MediaPage = { data: MediaItem[]; next_page: number | null };

/** Narrows Media to photos with every one of these tags, or any of them. */
export type TagFilter = { tagIds: string[]; match: 'all' | 'any' };

export function downloadMediaPage(
  projectId: string,
  page = 1,
  filter?: TagFilter,
): Promise<MediaPage> {
  const tags = (filter?.tagIds ?? []).map((id) => `&tags[]=${encodeURIComponent(id)}`).join('');
  const match =
    filter && filter.tagIds.length > 1 && filter.match === 'any' ? '&tag_match=any' : '';

  return apiRequest<MediaPage>(
    `/projects/${encodeURIComponent(projectId)}/media?page=${page}${tags}${match}`,
  );
}

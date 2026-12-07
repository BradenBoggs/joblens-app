import type { MediaTag } from '@/features/tags/tags';
import { apiRequest } from '@/lib/api';

/** How a photo or video was added, as JobLens labels it. */
export type CaptureSource = {
  value: 'phone_camera' | 'phone_upload' | 'web_camera' | 'web_upload' | 'guest_upload';
  /** "JobLens camera", "Uploaded from phone", "Web camera", "Web upload" or "Guest Upload". */
  label: string;
};

/** One photo or video as `GET /api/v1/projects/{project}/media` returns it. */
export type MediaItem = {
  public_id: string;
  kind: 'image' | 'video';
  filename: string;
  size?: number;
  content_type?: string | null;
  /** When it was taken, or when it was added if the file doesn't say. */
  taken_at: string | null;
  uploader_name: string | null;
  tags?: MediaTag[];
  /** Private addresses that stop working after a short while; refresh the list to renew them. */
  thumbnail_url: string | null;
  preview_url: string | null;
  /**
   * The photo viewer's fields. A list saved on the phone before the viewer was
   * updated has none of them until it is refreshed.
   */
  width?: number | null;
  height?: number | null;
  /** When the file says it was taken; null when it doesn't. */
  captured_at?: string | null;
  uploaded_at?: string | null;
  capture_source?: CaptureSource;
  location?: { latitude: number; longitude: number } | null;
  collections?: string[];
  collection_ids?: string[];
  /** The full photo or video, for playing, saving and sharing. */
  current_url?: string | null;
  can_delete?: boolean;
  can_annotate?: boolean;
  /** The photo without its markup, for markup and "Show original". Null when it can't be marked up. */
  original_preview_url?: string | null;
  /** Its latest markup, when it has been marked up. */
  annotation_summary?: {
    version: number;
    creator_name: string;
    created_at: string;
    has_annotations: boolean;
  } | null;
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

/** Move photos to the project's Trash. Needs a connection; JobLens checks who may delete each one. */
export function moveMediaToTrash(projectId: string, mediaIds: string[]): Promise<void> {
  return apiRequest<void>(`/projects/${encodeURIComponent(projectId)}/media`, {
    method: 'DELETE',
    body: { media: mediaIds },
  });
}

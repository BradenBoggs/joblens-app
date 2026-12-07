import { useImage } from '@shopify/react-native-skia';
import { useQuery } from '@tanstack/react-query';

import type { Annotation } from './annotations';
import {
  findMarkupSave,
  type MarkupTarget,
  savedAnnotations,
  savedMarkupQuery,
  targetKey,
} from './markup-saves';

/** One photo the editor can move to. */
export type MarkupPhoto = {
  target: MarkupTarget;
  /** The photo's file on this phone, while it hasn't uploaded. */
  localUri: string | null;
  /** A small picture for the strip. */
  thumbnailUri: string | null;
  /** Not on JobLens yet: shows the small waiting badge. */
  waiting: boolean;
};

/**
 * What the editor needs for one photo: the clean photo to draw on, and the marks to
 * start from. Markup kept on this phone wins over JobLens's, since it is newer.
 */
export function useMarkupPhoto(photo: MarkupPhoto) {
  const { target } = photo;
  const mediaId = target.mediaId;
  const remote = useQuery({
    ...savedMarkupQuery(target.projectId, mediaId ?? ''),
    enabled: mediaId !== null,
  });
  const local = useQuery({
    queryKey: ['markup-saves', targetKey(target), mediaId] as const,
    queryFn: () => findMarkupSave(target),
    networkMode: 'always',
    staleTime: Infinity,
    gcTime: 0,
    meta: { persist: false },
  });
  const image = useImage(photo.localUri ?? remote.data?.original_preview_url ?? null);
  const serverMarks = remote.data?.annotation_set?.annotation_data ?? [];

  let marks: Annotation[] | undefined;
  if (local.data) {
    marks = savedAnnotations(local.data);
  } else if (local.isSuccess && (mediaId === null || remote.data || remote.isError)) {
    marks = serverMarks;
  }

  return {
    image,
    /** Undefined until both the phone and JobLens have answered. */
    marks,
    /** The marks JobLens has, to tell whether anything changed. */
    serverMarks,
    baseVersion: local.data?.base_version ?? remote.data?.annotation_set?.version ?? 0,
    /** The photo can't be shown: it isn't on this phone and JobLens can't be reached. */
    unavailable: photo.localUri === null && remote.isError && !remote.data,
  };
}

import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';

import { MarkupEditorScreen } from '@/features/markup/markup-editor-screen';
import type { MarkupPhoto } from '@/features/markup/use-markup-photo';
import { capturesQuery } from '@/features/uploads/captures';

/**
 * Markup from the camera's photo pile: the photos taken since the camera opened, on
 * the last one. ✓ goes back to the camera.
 */
export default function CameraMarkupRoute() {
  const router = useRouter();
  const { projectId, photos, photo } = useLocalSearchParams<{
    projectId: string;
    /** Capture ids, oldest first. */
    photos: string;
    photo?: string;
  }>();
  const { data: captures } = useQuery(capturesQuery);
  const list = useMemo<MarkupPhoto[]>(
    () =>
      photos
        .split(',')
        .map((id) => captures?.find((capture) => capture.id === id))
        .filter((capture) => capture !== undefined)
        .map((capture) => {
          // The phone keeps its copy until JobLens has accepted the photo.
          const uploaded = capture.state === 'done';

          return {
            target: {
              kind: 'capture',
              projectId,
              captureId: capture.id,
              mediaId: uploaded ? capture.media_public_id : null,
            },
            localUri: uploaded ? null : capture.file_uri,
            thumbnailUri: uploaded ? null : capture.file_uri,
            waiting: !uploaded,
          };
        }),
    [captures, photos, projectId],
  );
  const ids = photos.split(',');

  return (
    <MarkupEditorScreen
      photos={list}
      initialKey={photo ?? ids[ids.length - 1]}
      onDone={() => router.back()}
    />
  );
}

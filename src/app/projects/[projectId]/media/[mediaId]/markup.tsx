import { useLocalSearchParams, useRouter } from 'expo-router';

import { MarkupEditorScreen } from '@/features/markup/markup-editor-screen';
import { useViewerMedia } from '@/features/media/use-viewer-media';

/** Markup from the viewer's ⋯ sheet, on the photo the viewer is on. */
export default function MarkupRoute() {
  const router = useRouter();
  const { projectId, mediaId, collection } = useLocalSearchParams<{
    projectId: string;
    mediaId: string;
    collection?: string;
  }>();
  const { item } = useViewerMedia(projectId, mediaId, collection);

  return (
    <MarkupEditorScreen
      photos={[
        {
          target: { kind: 'media', projectId, mediaId },
          localUri: null,
          thumbnailUri: item?.thumbnail_url ?? null,
          waiting: false,
        },
      ]}
      initialKey={mediaId}
      onDone={() => router.back()}
    />
  );
}

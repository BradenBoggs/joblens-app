import { useLocalSearchParams } from 'expo-router';

import { MovePhotoScreen } from '@/features/uploads/move-photo-screen';

export default function MovePhotoRoute() {
  const { captureId } = useLocalSearchParams<{ captureId: string }>();

  return <MovePhotoScreen captureId={captureId} />;
}

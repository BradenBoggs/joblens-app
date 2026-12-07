import { useLocalSearchParams } from 'expo-router';

import { PickPhotosScreen } from '@/features/checklists/pick-photos-screen';

export default function PickItemPhotosRoute() {
  const params = useLocalSearchParams<{ projectId: string; checklistId: string; itemId: string }>();

  return <PickPhotosScreen {...params} />;
}

import { useLocalSearchParams } from 'expo-router';

import { ItemSheet } from '@/features/checklists/item-sheet';

export default function ChecklistItemRoute() {
  const params = useLocalSearchParams<{ projectId: string; checklistId: string; itemId: string }>();

  return <ItemSheet {...params} />;
}

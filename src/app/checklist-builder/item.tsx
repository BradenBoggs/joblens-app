import { useLocalSearchParams } from 'expo-router';

import { EditItemSheet } from '@/features/checklists/edit-item-sheet';

export default function EditChecklistItemRoute() {
  const { key } = useLocalSearchParams<{ key: string }>();

  return <EditItemSheet itemKey={key} />;
}

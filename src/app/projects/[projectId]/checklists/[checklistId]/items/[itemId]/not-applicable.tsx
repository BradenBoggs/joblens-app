import { useLocalSearchParams } from 'expo-router';

import { NotApplicableSheet } from '@/features/checklists/checklist-sheets';

export default function NotApplicableRoute() {
  const params = useLocalSearchParams<{ projectId: string; checklistId: string; itemId: string }>();

  return <NotApplicableSheet {...params} />;
}

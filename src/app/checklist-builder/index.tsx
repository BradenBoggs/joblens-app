import { useLocalSearchParams } from 'expo-router';

import {
  type BuilderParams,
  ChecklistBuilderScreen,
} from '@/features/checklists/checklist-builder-screen';

export default function ChecklistBuilderRoute() {
  const params = useLocalSearchParams<BuilderParams>();

  return <ChecklistBuilderScreen {...params} />;
}

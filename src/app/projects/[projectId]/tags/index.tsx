import { useLocalSearchParams } from 'expo-router';

import { AllTagsScreen } from '@/features/tags/all-tags-screen';

export default function AllTagsRoute() {
  const { projectId, tags, match } = useLocalSearchParams<{
    projectId: string;
    tags?: string;
    match?: string;
  }>();

  return (
    <AllTagsScreen
      projectId={projectId}
      filter={{ tagIds: tags ? tags.split(',') : [], match: match === 'any' ? 'any' : 'all' }}
    />
  );
}

import { useRouter } from 'expo-router';

import { TopBarButton } from '@/components/shell/top-bar';
import { useAuth } from '@/features/auth/auth-provider';
import { MainTabShell } from '@/features/navigation/main-tab-shell';
import { ProjectsScreen } from '@/features/projects/projects-screen';

export default function ProjectsRoute() {
  const router = useRouter();
  const { member } = useAuth();
  // The server decides (ProjectPolicy); an older server that doesn't say is still asked.
  const canCreate = member?.permissions?.create_projects ?? true;

  return (
    <MainTabShell
      scroll={false}
      actions={
        canCreate ? (
          <TopBarButton
            icon="plus"
            label="New project"
            onPress={() => router.push('/projects/new')}
          />
        ) : null
      }
    >
      <ProjectsScreen />
    </MainTabShell>
  );
}

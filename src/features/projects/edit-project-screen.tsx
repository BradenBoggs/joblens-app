import { EmptyState } from '@/components/empty-state';
import { AppShell } from '@/components/shell/app-shell';
import { PageTopBar } from '@/components/shell/page-top-bar';
import { SkeletonRows } from '@/components/skeleton';

import { ProjectFormScreen } from './project-form-screen';
import { useProject } from './use-project';

/** Edit details for one project, from the copy saved on this phone. */
export function EditProjectScreen({ projectId }: { projectId: string }) {
  const { project, details } = useProject(projectId);

  if (details) {
    return <ProjectFormScreen key={details.public_id} project={details} />;
  }

  return (
    <AppShell topBar={<PageTopBar title="Edit details" />}>
      {project === undefined ? (
        <SkeletonRows count={5} />
      ) : (
        <EmptyState
          icon="cloud-offline-outline"
          title="Not saved on this phone yet"
          description="Open this project once with signal, then you can edit it here offline."
        />
      )}
    </AppShell>
  );
}

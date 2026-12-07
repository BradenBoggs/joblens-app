import { usePathname, useRouter } from 'expo-router';
import { type PropsWithChildren, type ReactNode, useEffect } from 'react';

import { EmptyState } from '@/components/empty-state';
import { NavigationButton } from '@/components/navigation-button';
import { AppShell } from '@/components/shell/app-shell';
import { PageTopBar } from '@/components/shell/page-top-bar';
import { TopBarButton } from '@/components/shell/top-bar';
import { useChatUnread, useHasChat } from '@/features/chat/use-project-chat';
import { projectSectionAt, ProjectTabBar } from '@/features/navigation/project-tab-bar';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { useCreatedId } from '@/features/sync/changes';

import { useCurrentProject } from './project-context';

type ProjectShellProps = PropsWithChildren<{
  /** The section's name, shown under the project name in the top bar. */
  section: string;
  /** Shown while the phone reads its saved copy of the project. */
  skeleton: ReactNode;
  /** Set to false when the section scrolls itself, such as a list. */
  scroll?: boolean;
  /** Replaces the top bar and project bar while the section is in a mode of its own (selecting photos). */
  topBar?: ReactNode;
  bottomBar?: ReactNode;
  /**
   * For a page opened over the project, such as chat: no project bar and no chat
   * button, and back returns to the page underneath instead of leaving the project.
   */
  pushed?: boolean;
  /** The section's own top bar button, before chat and the bell, such as New checklist. */
  action?: ReactNode;
}>;

/**
 * The shell for every section of a project: back and the project's name on the
 * left, the chat button (with a dot for unread messages) and the bell on the right,
 * the same on every section (a section's own action sits in the page, except New checklist's +, Braden Dec 7),
 * the project bar below. It also covers the two states every
 * section shares: still loading, and a project that is no longer on the phone.
 */
export function ProjectShell({
  section,
  skeleton,
  scroll,
  topBar,
  bottomBar,
  pushed = false,
  action,
  children,
}: ProjectShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { project, deleted, projectId } = useCurrentProject();
  const hasChat = useHasChat();
  const unread = useChatUnread(projectId);
  // Back leaves the project, whichever section is open. A pushed page goes back to the section.
  const leave = () => {
    if (pushed) {
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/projects/[projectId]', params: { projectId } });
    } else if (router.canDismiss()) router.dismiss();
    else router.replace('/projects');
  };
  const projectBar = pushed ? bottomBar : (bottomBar ?? <ProjectTabBar projectId={projectId} />);

  // A project made on this phone moves to its real address once JobLens has created it.
  const createdId = useCreatedId(projectId);
  useEffect(() => {
    if (!createdId || createdId === projectId) return;
    router.replace({
      pathname: projectSectionAt(pathname, projectId),
      params: { projectId: createdId },
    });
  }, [createdId, pathname, projectId, router]);

  if (deleted) {
    return (
      <AppShell topBar={<PageTopBar title={project?.name ?? 'Project'} onBack={leave} />}>
        <EmptyState
          icon="trash-2"
          title="This project was deleted"
          description="Someone in your company deleted it while you had it open. Ask your company admin if you need it back."
          action={<NavigationButton href="/projects" label="Back to projects" replace />}
        />
      </AppShell>
    );
  }

  if (project === undefined) {
    return (
      <AppShell
        topBar={<PageTopBar title="Project" subtitle={section} onBack={leave} titleAlign="start" />}
        bottomBar={projectBar}
      >
        {skeleton}
      </AppShell>
    );
  }

  if (project === null) {
    return (
      <AppShell topBar={<PageTopBar title="Project" onBack={leave} titleAlign="start" />}>
        <EmptyState
          icon="folder-open"
          title="This project isn't on this phone"
          description="It may have been archived or removed. Pull down on Projects to refresh your list."
        />
        <NavigationButton href="/projects" label="Back to projects" replace />
      </AppShell>
    );
  }

  return (
    <AppShell
      topBar={
        topBar ?? (
          <PageTopBar
            title={project.name}
            subtitle={section}
            onBack={leave}
            titleAlign="start"
            actions={
              <>
                {action}
                {hasChat && !pushed ? (
                  <TopBarButton
                    icon="messages-square"
                    label="Chat"
                    dot={unread}
                    onPress={() =>
                      router.push({ pathname: '/projects/[projectId]/chat', params: { projectId } })
                    }
                  />
                ) : null}
                <NotificationBell />
              </>
            }
          />
        )
      }
      bottomBar={projectBar}
      scroll={scroll}
    >
      {children}
    </AppShell>
  );
}

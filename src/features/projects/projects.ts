import { queryOptions } from '@tanstack/react-query';

import type { LocationFields } from '@/features/sync/change-plan';
import { projectKey } from '@/features/sync/use-project-query';
import { ApiError, apiRequest } from '@/lib/api';
import { queryClient } from '@/lib/query-client';

export type Project = {
  public_id: string;
  name: string;
  address: string | null;
  status: string | null;
  updated_at: string | null;
  /** Accepted photos and videos. Missing from servers older than the field. */
  media_count?: number | null;
  /** The newest photo, as a private address that stops working after a short while. */
  thumbnail_url?: string | null;
};

type ProjectPage = { data: Project[]; next_cursor: string | null };

/** One project as `GET /api/v1/projects/{project}` returns it. */
export type ProjectDetails = Project & {
  description: string | null;
  /** The address in parts, for the edit form. Coordinates are left out of the phone's type. */
  location?: LocationFields | null;
  archived_at: string | null;
  customer_contact: {
    name: string | null;
    company_name: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  creator: { name: string } | null;
  counts: { media: number; collections: number; checklists: number; requests: number };
};

export type ProjectDetailsResponse = {
  data: Omit<ProjectDetails, 'counts'>;
  counts: ProjectDetails['counts'];
};

export function toProjectDetails(response: ProjectDetailsResponse): ProjectDetails {
  return { ...response.data, counts: response.counts };
}

/**
 * Every active project. The whole list is kept on the phone so search and Home
 * work with no signal. What is saved for projects that left the list (archived,
 * deleted or moved) is forgotten.
 */
async function downloadProjects(): Promise<Project[]> {
  const projects: Project[] = [];
  let cursor: string | null = null;

  do {
    const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    const page: ProjectPage = await apiRequest<ProjectPage>(`/projects${query}`);
    projects.push(...page.data);
    cursor = page.next_cursor;
  } while (cursor);

  const listed = new Set(projects.map((project) => project.public_id));
  queryClient.removeQueries({
    predicate: ({ queryKey }) =>
      queryKey[0] === 'projects' &&
      queryKey.length > 1 &&
      queryKey[1] !== LIST &&
      !listed.has(String(queryKey[1])),
  });

  return projects;
}

/**
 * One project's details, or `null` when the server has none for it (404). The row
 * in the project list stays: only a refresh of the list decides which projects
 * exist, because a 404 can also come from a server that does not have this endpoint yet.
 */
async function downloadProjectDetails(publicId: string): Promise<ProjectDetails | null> {
  try {
    return toProjectDetails(
      await apiRequest<ProjectDetailsResponse>(`/projects/${encodeURIComponent(publicId)}`),
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

const LIST = 'list';

export const projectsQuery = queryOptions({
  queryKey: ['projects', LIST] as const,
  queryFn: downloadProjects,
});

export function projectDetailsQuery(publicId: string) {
  return queryOptions({
    queryKey: projectKey(publicId, 'details'),
    queryFn: () => downloadProjectDetails(publicId),
  });
}

/**
 * Keep what the phone shows in step with a project JobLens just returned (the
 * answer to a create or an edit): its details, and its row in the list.
 */
export function saveProjectDetails(project: ProjectDetails): void {
  queryClient.setQueryData(projectDetailsQuery(project.public_id).queryKey, project);
  queryClient.setQueryData(projectsQuery.queryKey, (list) => {
    if (!list) return list;
    const row: Project = {
      public_id: project.public_id,
      name: project.name,
      address: project.address,
      status: project.status,
      updated_at: project.updated_at,
      media_count: project.media_count,
      thumbnail_url: project.thumbnail_url,
    };

    return list.some((item) => item.public_id === row.public_id)
      ? list.map((item) => (item.public_id === row.public_id ? { ...item, ...row } : item))
      : [row, ...list];
  });
}

/** Forget everything saved for one project. */
export function forgetProject(publicId: string): void {
  queryClient.removeQueries({ queryKey: projectKey(publicId) });
}

import {
  type ChangePayloads,
  formatAddress,
  type PendingChange,
  type ProjectFields,
} from '@/features/sync/change-plan';

import type { Project, ProjectDetails } from './projects';

/**
 * Changes made on this phone show before JobLens has them. These plain functions
 * lay the waiting changes over what was last downloaded, so the list and the
 * project page never depend on a second saved copy.
 */

function fields(project: ProjectFields) {
  return {
    name: project.name,
    description: project.description,
    address: formatAddress(project.location),
    location: project.location,
  };
}

/** A project made on this phone, as its page shows it until JobLens has created it. */
function createdProject(change: PendingChange): ProjectDetails {
  const payload = change.payload as ChangePayloads['create_project'];

  return {
    public_id: change.project_id,
    ...fields(payload.project),
    status: 'opened',
    updated_at: new Date(change.created_at).toISOString(),
    archived_at: null,
    media_count: 0,
    thumbnail_url: null,
    customer_contact: payload.customer ? { ...payload.customer, company_name: null } : null,
    creator: payload.creator_name ? { name: payload.creator_name } : null,
    counts: { media: 0, collections: 0, checklists: 0, requests: 0 },
  };
}

/** Lay one waiting edit over a list row. Changes for other projects, and other kinds, change nothing. */
function withChange<T extends Project>(project: T, change: PendingChange): T {
  // An edit JobLens refused is not shown as if it were saved.
  if (change.project_id !== project.public_id || change.state === 'failed') return project;
  const updated_at = new Date(change.created_at).toISOString();

  if (change.kind === 'update_project') {
    const { name, address } = fields((change.payload as ChangePayloads['update_project']).project);

    return { ...project, name, address, updated_at };
  }
  if (change.kind === 'update_status') {
    const { status } = change.payload as ChangePayloads['update_status'];

    return { ...project, status, updated_at };
  }

  return project;
}

/** The same for a project's details, which also hold the description and the address in parts. */
function withDetailChange(project: ProjectDetails, change: PendingChange): ProjectDetails {
  const changed = withChange(project, change);
  if (changed === project || change.kind !== 'update_project') return changed;

  return { ...changed, ...fields((change.payload as ChangePayloads['update_project']).project) };
}

/**
 * The project list with waiting changes applied: projects made on this phone lead
 * the list, and waiting edits show on their rows. An edit JobLens refused is not shown.
 */
export function withPendingProjects(projects: Project[], changes: PendingChange[]): Project[] {
  const listed = new Set(projects.map((project) => project.public_id));
  const created = changes
    .filter((change) => change.kind === 'create_project' && !listed.has(change.project_id))
    .map((change) => {
      const { public_id, name, address, status, updated_at, media_count, thumbnail_url } =
        createdProject(change);

      return { public_id, name, address, status, updated_at, media_count, thumbnail_url };
    })
    .reverse();

  return [...created, ...projects].map((project) => changes.reduce(withChange, project));
}

/**
 * One project's details with waiting changes applied. `downloaded` is what JobLens
 * last returned, or null. A project made on this phone is built from its waiting
 * create. Returns null when there are no details to show.
 */
export function withPendingDetails(
  publicId: string,
  downloaded: ProjectDetails | null,
  changes: PendingChange[],
): ProjectDetails | null {
  const create = changes.find(
    (change) => change.kind === 'create_project' && change.project_id === publicId,
  );
  const base = downloaded ?? (create ? createdProject(create) : null);

  return base ? changes.reduce(withDetailChange, base) : null;
}

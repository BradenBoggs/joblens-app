import * as Crypto from 'expo-crypto';

import {
  type CustomerFields,
  formatAddress,
  localId,
  type ProjectFields,
} from '@/features/sync/change-plan';
import { queueChange } from '@/features/sync/changes';

import { type ProjectDetails, saveLocalProject } from './project-cache';

/**
 * Make a project on this phone. It is listed and can take photos at once; the
 * queued change creates it on JobLens when there is signal, and its photos follow.
 * Returns the phone id the project is opened with until then.
 */
export async function createProject(
  project: ProjectFields,
  customer: CustomerFields | null,
  creatorName: string | null,
): Promise<string> {
  const creationKey = Crypto.randomUUID();
  const phoneId = localId(creationKey);
  const now = new Date().toISOString();

  await saveLocalProject({
    public_id: phoneId,
    name: project.name,
    description: project.description,
    address: formatAddress(project.location),
    location: project.location,
    status: 'opened',
    updated_at: now,
    archived_at: null,
    media_count: 0,
    thumbnail_url: null,
    customer_contact: customer ? { ...customer, company_name: null } : null,
    creator: creatorName ? { name: creatorName } : null,
    counts: { media: 0, collections: 0, checklists: 0, requests: 0 },
  });
  await queueChange('create_project', phoneId, {
    idempotency_key: creationKey,
    project,
    customer,
  });

  return phoneId;
}

/** Save new details on this phone and queue them for JobLens. */
export async function updateProject(
  current: ProjectDetails,
  project: ProjectFields,
): Promise<void> {
  await saveLocalProject({
    ...current,
    name: project.name,
    description: project.description,
    address: formatAddress(project.location),
    location: project.location,
    updated_at: new Date().toISOString(),
  });
  await queueChange('update_project', current.public_id, { project });
}

/** Open or close the project on this phone and queue it for JobLens. */
export async function changeProjectStatus(
  current: ProjectDetails,
  status: 'opened' | 'closed',
): Promise<void> {
  await saveLocalProject({ ...current, status, updated_at: new Date().toISOString() });
  await queueChange('update_status', current.public_id, { status });
}

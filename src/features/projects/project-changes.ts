import * as Crypto from 'expo-crypto';

import { type CustomerFields, localId, type ProjectFields } from '@/features/sync/change-plan';
import { discardChangesFor, queueChange, registerChangeHandler } from '@/features/sync/changes';
import { notifyCapturesChanged } from '@/features/uploads/captures';
import { getDatabase } from '@/lib/database';

import {
  forgetProject,
  type ProjectDetailsResponse,
  saveProjectDetails,
  toProjectDetails,
} from './projects';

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

  await queueChange('create_project', phoneId, {
    idempotency_key: creationKey,
    project,
    customer,
    creator_name: creatorName,
  });

  return phoneId;
}

/** Queue new details for JobLens. They show on this phone at once (see `pending-projects.ts`). */
export function updateProject(projectId: string, project: ProjectFields): Promise<void> {
  return queueChange('update_project', projectId, { project });
}

/** Open or close the project: shown on this phone at once and queued for JobLens. */
export function changeProjectStatus(projectId: string, status: 'opened' | 'closed'): Promise<void> {
  return queueChange('update_status', projectId, { status });
}

const saveAnswer = async (_change: unknown, response: unknown) =>
  saveProjectDetails(toProjectDetails(response as ProjectDetailsResponse));

/** Tell the change queue what the Projects feature does when its changes are sent or discarded. */
export function registerProjectChanges(): void {
  registerChangeHandler('create_project', {
    // JobLens created a project made on this phone: its photos move to the real id and can upload.
    async sent(change, response) {
      const created = toProjectDetails(response as ProjectDetailsResponse);
      const db = await getDatabase();
      await db.runAsync(
        'UPDATE captures SET project_public_id = ? WHERE project_public_id = ?',
        created.public_id,
        change.project_id,
      );
      saveProjectDetails(created);
      notifyCapturesChanged();

      return { phoneId: change.project_id, publicId: created.public_id };
    },
    // A discarded new project leaves this phone with everything queued for it. Its photos stay
    // on the Photo uploads page, marked as not uploaded, so none is lost without the member seeing it.
    async discarded(change) {
      const db = await getDatabase();
      await discardChangesFor(change.project_id);
      await db.runAsync(
        `UPDATE captures SET state = 'rejected', error = 'Its project was not created on JobLens.' WHERE project_public_id = ? AND state != 'done'`,
        change.project_id,
      );
      forgetProject(change.project_id);
      notifyCapturesChanged();
    },
  });
  registerChangeHandler('update_project', { sent: saveAnswer });
  registerChangeHandler('update_status', { sent: saveAnswer });
}

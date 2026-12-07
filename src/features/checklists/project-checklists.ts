import { projectKey } from '@/features/sync/use-project-query';
import { apiRequest } from '@/lib/api';

export type ChecklistItemState = 'open' | 'completed' | 'not_applicable';

export type ChecklistPhoto = {
  public_id: string;
  taken_at: string | null;
  thumbnail_url: string | null;
  preview_url: string | null;
};

export type ChecklistItem = {
  public_id: string;
  title: string;
  instructions: string | null;
  photo_required: boolean;
  /** Photo required is on and no accepted photo is attached, so Done is refused. */
  required_photo_missing: boolean;
  state: ChecklistItemState;
  response_note: string | null;
  not_applicable_reason: string | null;
  addressed_by: string | null;
  addressed_at: string | null;
  updated_at: string | null;
  /** Sent back with every answer; JobLens refuses an answer made on an older version. */
  version: number;
  photo_count: number;
  photos: ChecklistPhoto[];
  /** An answer made on this phone that JobLens doesn't have yet. Set on the phone only. */
  waiting?: boolean;
};

/** One checklist as `GET /api/v1/projects/{project}/checklists` returns it. */
export type Checklist = {
  public_id: string;
  name: string;
  description: string | null;
  updated_at: string | null;
  version: number;
  counts: { completed: number; not_applicable: number; open: number };
  items: ChecklistItem[];
};

/** An item as the builder and templates save it. */
export type ChecklistItemFields = {
  title: string;
  instructions: string | null;
  photo_required: boolean;
};

export type ChecklistTemplate = {
  public_id: string;
  name: string;
  description: string | null;
  items: ChecklistItemFields[];
  version: number;
  updated_at: string | null;
};

export function checklistsKey(projectId: string) {
  return projectKey(projectId, 'checklists');
}

export const templatesKey = ['checklist-templates'] as const;

const projectPath = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/checklists`;

export async function downloadChecklists(projectId: string): Promise<Checklist[]> {
  const response = await apiRequest<{ data: Checklist[] }>(projectPath(projectId));

  return response.data;
}

export async function downloadTemplates(): Promise<ChecklistTemplate[]> {
  const response = await apiRequest<{ data: ChecklistTemplate[] }>('/checklist-templates');

  return response.data;
}

/** What the builder sends: a kept item carries its id and version, a new one only its fields. */
export type ChecklistStructure = {
  name: string;
  description: string | null;
  items: (ChecklistItemFields & { public_id?: string; version?: number })[];
};

/** Create a checklist (blank or from a template's items). Needs a connection. */
export async function createChecklist(
  projectId: string,
  requestKey: string,
  structure: ChecklistStructure,
): Promise<Checklist> {
  const response = await apiRequest<{ data: Checklist }>(projectPath(projectId), {
    method: 'POST',
    body: { request_key: requestKey, ...structure },
  });

  return response.data;
}

/** Save a checklist's name and items. Items left out are removed. Needs a connection. */
export async function updateChecklist(
  projectId: string,
  checklist: Pick<Checklist, 'public_id' | 'version'>,
  structure: ChecklistStructure,
): Promise<Checklist> {
  const response = await apiRequest<{ data: Checklist }>(
    `${projectPath(projectId)}/${encodeURIComponent(checklist.public_id)}`,
    { method: 'PATCH', body: { version: checklist.version, ...structure } },
  );

  return response.data;
}

export function deleteChecklist(
  projectId: string,
  checklist: Pick<Checklist, 'public_id' | 'version'>,
): Promise<void> {
  return apiRequest(`${projectPath(projectId)}/${encodeURIComponent(checklist.public_id)}`, {
    method: 'DELETE',
    body: { version: checklist.version },
  });
}

/** Template fields: what a checklist's items become in a template. */
export function templateItems(items: ChecklistItemFields[]): ChecklistItemFields[] {
  return items.map(({ title, instructions, photo_required }) => ({
    title,
    instructions,
    photo_required,
  }));
}

export async function createTemplate(
  requestKey: string,
  structure: ChecklistStructure,
): Promise<ChecklistTemplate> {
  const response = await apiRequest<{ data: ChecklistTemplate }>('/checklist-templates', {
    method: 'POST',
    body: { request_key: requestKey, ...structure, items: templateItems(structure.items) },
  });

  return response.data;
}

export async function updateTemplate(
  template: Pick<ChecklistTemplate, 'public_id' | 'version'>,
  structure: ChecklistStructure,
): Promise<ChecklistTemplate> {
  const response = await apiRequest<{ data: ChecklistTemplate }>(
    `/checklist-templates/${encodeURIComponent(template.public_id)}`,
    {
      method: 'PATCH',
      body: { version: template.version, ...structure, items: templateItems(structure.items) },
    },
  );

  return response.data;
}

export function deleteTemplate(
  template: Pick<ChecklistTemplate, 'public_id' | 'version'>,
): Promise<void> {
  return apiRequest(`/checklist-templates/${encodeURIComponent(template.public_id)}`, {
    method: 'DELETE',
    body: { version: template.version },
  });
}

/** "5 items · 2 photos", for a template or a checklist's structure. */
export function structureSummary(items: ChecklistItemFields[]): string {
  const photos = items.filter((item) => item.photo_required).length;
  const parts = [`${items.length} ${items.length === 1 ? 'item' : 'items'}`];
  if (photos > 0) parts.push(`${photos} ${photos === 1 ? 'photo' : 'photos'}`);

  return parts.join(' · ');
}

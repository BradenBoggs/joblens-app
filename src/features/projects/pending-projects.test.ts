import type { ProjectFields } from '@/features/sync/change-plan';
import { waitingChange } from '@/test/query';

import { withPendingDetails, withPendingProjects } from './pending-projects';
import type { Project, ProjectDetails } from './projects';

jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => null }));

const location = {
  address_line_1: '412 Pine Ave',
  address_line_2: null,
  city: 'Dothan',
  region: 'AL',
  postal_code: null,
  country_code: 'US',
};
const fields: ProjectFields = { name: 'Miller kitchen', description: 'Cabinets', location };

const row: Project = {
  public_id: 'prj_1',
  name: 'Old name',
  address: null,
  status: 'opened',
  updated_at: '2026-11-01T00:00:00.000Z',
};
const details: ProjectDetails = {
  ...row,
  description: null,
  archived_at: null,
  customer_contact: null,
  creator: null,
  counts: { media: 3, collections: 0, checklists: 0, requests: 0 },
};

const create = (id: string, name = fields.name) =>
  waitingChange('create_project', id, {
    idempotency_key: id,
    project: { ...fields, name },
    customer: { name: 'Pat Miller', phone: null, email: null },
    creator_name: 'Braden',
  });

describe('withPendingProjects', () => {
  it('lists projects made on this phone first, newest first', () => {
    const list = withPendingProjects(
      [row],
      [create('local-a', 'First'), create('local-b', 'Second')],
    );

    expect(list.map((project) => project.public_id)).toEqual(['local-b', 'local-a', 'prj_1']);
    expect(list[0]).toMatchObject({ name: 'Second', address: '412 Pine Ave, Dothan, AL' });
  });

  it('shows waiting edits and a waiting close on the row they belong to', () => {
    const [edited] = withPendingProjects(
      [row],
      [
        waitingChange('update_project', 'prj_1', { project: fields }),
        waitingChange('update_status', 'prj_1', { status: 'closed' }),
        waitingChange('update_status', 'prj_other', { status: 'closed' }),
      ],
    );

    expect(edited).toMatchObject({ name: 'Miller kitchen', status: 'closed' });
  });

  it('does not show an edit JobLens refused', () => {
    const refused = {
      ...waitingChange('update_project', 'prj_1', { project: fields }),
      state: 'failed' as const,
    };

    expect(withPendingProjects([row], [refused])[0].name).toBe('Old name');
  });

  it('does not list a created project twice once the download includes it', () => {
    expect(withPendingProjects([row], [create('prj_1')])).toHaveLength(1);
  });
});

describe('withPendingDetails', () => {
  it('builds a project made on this phone from its waiting create, with later edits', () => {
    const project = withPendingDetails('local-a', null, [
      create('local-a'),
      waitingChange('update_status', 'local-a', { status: 'closed' }),
    ]);

    expect(project).toMatchObject({
      public_id: 'local-a',
      name: 'Miller kitchen',
      status: 'closed',
      customer_contact: { name: 'Pat Miller' },
      creator: { name: 'Braden' },
      counts: { media: 0 },
    });
  });

  it('lays waiting edits over downloaded details, keeping what the edit does not change', () => {
    const project = withPendingDetails('prj_1', details, [
      waitingChange('update_project', 'prj_1', { project: fields }),
    ]);

    expect(project).toMatchObject({ description: 'Cabinets', location, counts: { media: 3 } });
  });

  it('is null when nothing was downloaded and nothing was made here', () => {
    expect(withPendingDetails('prj_1', null, [])).toBeNull();
  });
});

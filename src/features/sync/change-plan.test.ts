import { ApiError } from '@/lib/api';

import {
  outcomeFor,
  type PendingChange,
  projectBody,
  type ProjectFields,
  requestFor,
  retryDelay,
} from './change-plan';

jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => null }));

const emptyLocation = {
  address_line_1: null,
  address_line_2: null,
  city: null,
  region: null,
  postal_code: null,
  country_code: 'US',
};

const fields: ProjectFields = {
  name: 'Miller kitchen',
  description: null,
  location: { ...emptyLocation, address_line_1: '412 Pine Ave', city: 'Dothan' },
};

function change<K extends PendingChange['kind']>(
  kind: K,
  projectId: string,
  payload: PendingChange<K>['payload'],
): PendingChange {
  return {
    id: 'change-1',
    kind,
    project_id: projectId,
    payload,
    state: 'waiting',
    attempts: 0,
    next_attempt_at: 0,
    error: null,
    created_at: 0,
  };
}

const noIds = () => null;

describe('projectBody', () => {
  it('replaces the address when one is filled in', () => {
    expect(projectBody(fields)).toEqual({
      name: 'Miller kitchen',
      description: null,
      location_action: 'replace',
      location: fields.location,
    });
  });

  it('clears the address when every part is empty', () => {
    expect(projectBody({ ...fields, location: emptyLocation })).toEqual({
      name: 'Miller kitchen',
      description: null,
      location_action: 'clear',
    });
  });
});

describe('requestFor', () => {
  it('creates a project with its creation key and customer', () => {
    const request = requestFor(
      change('create_project', 'local-abc', {
        idempotency_key: 'abc',
        project: fields,
        customer: { name: 'Pat Miller', phone: null, email: null },
      }),
      noIds,
    );

    expect(request).toMatchObject({
      path: '/projects',
      method: 'POST',
      body: { idempotency_key: 'abc', contact: { name: 'Pat Miller' }, location_action: 'replace' },
    });
  });

  it('waits while the project it belongs to is only on the phone', () => {
    expect(
      requestFor(change('update_status', 'local-abc', { status: 'closed' }), noIds),
    ).toBeNull();
  });

  it('uses the real project id once JobLens has created the project', () => {
    const request = requestFor(change('update_status', 'local-abc', { status: 'closed' }), (id) =>
      id === 'local-abc' ? 'P1' : null,
    );

    expect(request).toEqual({
      path: '/projects/P1/status',
      method: 'PATCH',
      body: { status: 'closed' },
    });
  });

  it('waits to add photos until their new collection exists, then uses its real id', () => {
    const organize = change('organize_media', 'P1', {
      media: ['M1', 'M2'],
      collections_add: ['local-c1'],
      collection_name: 'Kitchen',
    });

    expect(requestFor(organize, noIds)).toBeNull();
    expect(requestFor(organize, (id) => (id === 'local-c1' ? 'C1' : null))).toEqual({
      path: '/projects/P1/media-organization',
      method: 'POST',
      body: { media: ['M1', 'M2'], collections_add: ['C1'] },
    });
  });

  it('sends read marks for the person, whatever project they came from', () => {
    expect(
      requestFor(
        change('read_notification', '', { notification_id: 'N1', counts_as: null }),
        noIds,
      ),
    ).toEqual({ path: '/notifications/N1/read', method: 'PATCH', body: { read: true } });
    expect(requestFor(change('read_all_notifications', '', { cutoff: 42 }), noIds)).toEqual({
      path: '/notifications/read-all',
      method: 'PATCH',
      body: { cutoff: 42 },
    });
  });
});

describe('tags', () => {
  it('creates a tag by name, which the server finds or creates', () => {
    expect(
      requestFor(change('create_tag', 'P1', { local_id: 'local-t1', name: 'Roof' }), noIds),
    ).toEqual({ path: '/projects/P1/tags', method: 'POST', body: { name: 'Roof' } });
  });

  it('waits to tag photos until a tag made on the phone exists, then uses its real id', () => {
    const tag = change('tag_media', 'P1', {
      media: ['M1'],
      tags_add: ['local-t1', 'T2'],
      tags_remove: [],
      tag_names: ['Roof', 'Leak'],
    });

    expect(requestFor(tag, noIds)).toBeNull();
    expect(requestFor(tag, (id) => (id === 'local-t1' ? 'T1' : null))).toEqual({
      path: '/projects/P1/media-organization',
      method: 'POST',
      body: { media: ['M1'], tags_add: ['T1', 'T2'] },
    });
  });
});

describe('outcomeFor', () => {
  it.each([
    [new ApiError('offline', 0), 'retry'],
    [new ApiError('slow down', 429), 'retry'],
    [new ApiError('server', 503), 'retry'],
    [new ApiError('signed out', 401), 'stop'],
    [new ApiError('forbidden', 403), 'failed'],
    [new ApiError('invalid', 422), 'failed'],
    [new Error('network'), 'retry'],
  ])('treats %p as %s', (error, outcome) => {
    expect(outcomeFor(error)).toBe(outcome);
  });
});

describe('retryDelay', () => {
  it('doubles and stops at five minutes', () => {
    expect(retryDelay(1)).toBe(2000);
    expect(retryDelay(20)).toBe(300_000);
  });
});

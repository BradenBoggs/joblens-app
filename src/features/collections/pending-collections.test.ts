import { waitingChange } from '@/test/query';

import type { MediaCollection } from './collections';
import { withPendingCollections } from './pending-collections';

jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => null }));

const kitchen: MediaCollection = {
  public_id: 'col_1',
  name: 'Kitchen',
  description: null,
  is_shared: false,
  media_count: 4,
  created_at: null,
  updated_at: null,
  cover_urls: [],
};

const create = (projectId: string, localId: string, name: string) =>
  waitingChange('create_collection', projectId, {
    local_id: localId,
    idempotency_key: localId,
    name,
  });

it('adds collections made on this phone for this project, by name, marked as waiting', () => {
  const list = withPendingCollections(
    'prj_1',
    [kitchen],
    [create('prj_1', 'local-a', 'Bathroom'), create('prj_2', 'local-b', 'Attic')],
  );

  expect(list.map((collection) => collection.name)).toEqual(['Bathroom', 'Kitchen']);
  expect(list[0]).toMatchObject({ public_id: 'local-a', waiting: true, media_count: 0 });
  expect(list[1].waiting).toBeUndefined();
});

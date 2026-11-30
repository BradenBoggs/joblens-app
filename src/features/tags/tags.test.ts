import { waitingChange } from '@/test/query';

import { withPendingTags } from './pending-tags';
import { mostUsed, sameTagName, searchTags, type Tag, tagStateFor } from './tags';

jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => null }));

const tag = (public_id: string, name: string, media_count = 0): Tag => ({
  public_id,
  name,
  media_count,
});
const roof = tag('t_roof', 'Roof', 9);
const rough = tag('t_rough', 'Rough-in', 12);
const before = tag('t_before', 'Before', 24);

it('matches tag names the way the server does, ignoring case and spaces at the ends', () => {
  expect(sameTagName(' roof ', 'Roof')).toBe(true);
  expect(sameTagName('Roof', 'Roofs')).toBe(false);
});

it('searches every tag, names that start with the search first', () => {
  expect(
    searchTags([before, roof, rough, tag('t_x', 'Flat roof')], 'ro').map((t) => t.name),
  ).toEqual(['Roof', 'Rough-in', 'Flat roof']);
  expect(searchTags([before, roof], '  ')).toEqual([before, roof]);
});

it('puts the tags most used in the project first', () => {
  expect(mostUsed([roof, rough, before]).map((t) => t.name)).toEqual([
    'Before',
    'Rough-in',
    'Roof',
  ]);
});

it('says whether a tag is on every, some or none of the picked photos', () => {
  const on = { public_id: 't_roof', name: 'Roof', archived: false };

  expect(tagStateFor('t_roof', [[on], [on]])).toBe('on');
  expect(tagStateFor('t_roof', [[on], []])).toBe('some');
  expect(tagStateFor('t_roof', [[], []])).toBe('off');
});

it('adds tags made on this phone, once, marked as waiting', () => {
  const create = (projectId: string, localId: string, name: string) =>
    waitingChange('create_tag', projectId, { local_id: localId, name });

  const list = withPendingTags(
    'prj_1',
    [roof],
    [
      create('prj_1', 'local-a', 'Attic'),
      create('prj_1', 'local-b', 'roof'),
      create('prj_2', 'local-c', 'Deck'),
    ],
  );

  expect(list.map((t) => t.name)).toEqual(['Attic', 'Roof']);
  expect(list[0]).toMatchObject({ public_id: 'local-a', waiting: true });
});

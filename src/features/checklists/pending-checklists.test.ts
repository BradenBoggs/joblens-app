import { requestFor } from '@/features/sync/change-plan';
import { waitingChange } from '@/test/query';

import { nextVersion, withPendingAnswers } from './pending-checklists';
import type { Checklist, ChecklistItem } from './project-checklists';

jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => null }));

const item = (id: string, fields: Partial<ChecklistItem> = {}): ChecklistItem => ({
  public_id: id,
  title: `Item ${id}`,
  instructions: null,
  photo_required: false,
  required_photo_missing: false,
  state: 'open',
  response_note: null,
  not_applicable_reason: null,
  addressed_by: null,
  addressed_at: null,
  updated_at: null,
  version: 1,
  photo_count: 0,
  photos: [],
  ...fields,
});

const survey: Checklist = {
  public_id: 'chk_1',
  name: 'Site survey',
  description: null,
  updated_at: null,
  version: 1,
  counts: { completed: 0, not_applicable: 0, open: 2 },
  items: [
    item('a'),
    item('b', {
      photos: [{ public_id: 'p1', taken_at: null, thumbnail_url: null, preview_url: null }],
      photo_count: 1,
    }),
  ],
};

const answer = (itemId: string, fields: object, version = 1) =>
  waitingChange('answer_checklist_item', 'prj_1', {
    checklist_id: 'chk_1',
    item_id: itemId,
    version,
    item_title: 'Item',
    ...fields,
  });

it('shows answers made on this phone at once, marked as waiting, with fresh counts', () => {
  const [shown] = withPendingAnswers(
    'prj_1',
    [survey],
    [
      answer('a', { state: 'completed', response_note: 'North wall 14 ft' }),
      answer('b', { state: 'not_applicable', not_applicable_reason: 'Slab' }),
    ],
  );

  expect(shown.items[0]).toMatchObject({
    state: 'completed',
    response_note: 'North wall 14 ft',
    waiting: true,
  });
  expect(shown.items[1]).toMatchObject({ state: 'not_applicable', not_applicable_reason: 'Slab' });
  expect(shown.counts).toEqual({ completed: 1, not_applicable: 1, open: 0 });
});

it('leaves out refused answers and other projects', () => {
  const refused = { ...answer('a', { state: 'completed' }), state: 'failed' as const };
  const elsewhere = { ...answer('a', { state: 'completed' }), project_id: 'prj_2' };

  expect(withPendingAnswers('prj_1', [survey], [refused, elsewhere])[0].items[0].state).toBe(
    'open',
  );
});

it('drops a removed photo and counts added ones', () => {
  const [shown] = withPendingAnswers(
    'prj_1',
    [survey],
    [answer('b', { remove_photo_ids: ['p1'], photo_ids: ['m1', 'm2'] })],
  );

  expect(shown.items[1].photos).toEqual([]);
  expect(shown.items[1].photo_count).toBe(2);
});

it('answers on top of the last waiting answer and the photos it waits for', () => {
  expect(nextVersion({ public_id: 'a', version: 3 }, [])).toBe(3);
  expect(
    nextVersion({ public_id: 'a', version: 3 }, [
      answer('a', { state: 'completed', waits_for_captures: ['c1'] }, 3),
    ]),
  ).toBe(5);
});

it('sends only the web fields, never the title or the photos it waits for', () => {
  const change = answer('a', { state: 'completed', waits_for_captures: ['c1'] }, 4);

  expect(requestFor(change, () => null)).toEqual({
    path: '/projects/prj_1/checklists/chk_1/items/a',
    method: 'PATCH',
    body: { version: 4, state: 'completed' },
  });
});

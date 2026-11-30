import { dayLabel, groupByDay, initials, summaryParts, timeAgo } from './notification-text';
import type { AppNotification } from './notifications';

function notification(overrides: Partial<AppNotification>): AppNotification {
  return {
    id: 'N1',
    kind: 'mention',
    title: 'New mention',
    summary: 'Marcus Lee mentioned you in Smith Roof Repair',
    actor: 'Marcus Lee',
    excerpt: 'Can you check the flashing?',
    project: { public_id: 'P1', name: 'Smith Roof Repair' },
    chat_message_id: 'M1',
    session_id: null,
    media_count: null,
    thumbnails: [],
    created_at: '2026-11-30T15:00:00.000Z',
    read: false,
    ...overrides,
  };
}

describe('summaryParts', () => {
  it('bolds who wrote and the project', () => {
    expect(summaryParts(notification({}))).toEqual([
      { text: 'Marcus Lee', strong: true },
      { text: ' mentioned you in ', strong: false },
      { text: 'Smith Roof Repair', strong: true },
    ]);
  });

  it('names the project at the end of photo rows', () => {
    expect(
      summaryParts(notification({ kind: 'photos', summary: 'Marcus Lee added 12 photos.' })),
    ).toEqual([
      { text: 'Marcus Lee', strong: true },
      { text: ' added 12 photos to ', strong: false },
      { text: 'Smith Roof Repair', strong: true },
    ]);
  });

  it('bolds "A customer" on customer uploads', () => {
    expect(
      summaryParts(
        notification({
          kind: 'customer_photos',
          actor: null,
          summary: 'A customer submitted 3 photos.',
        }),
      )[0],
    ).toEqual({ text: 'A customer', strong: true });
  });

  it('leaves Support rows as written', () => {
    expect(
      summaryParts(
        notification({
          kind: 'support',
          actor: null,
          project: null,
          summary: 'JobLens Support replied.',
        }),
      ),
    ).toEqual([{ text: 'JobLens Support replied', strong: false }]);
  });
});

describe('dates', () => {
  const now = new Date(2026, 10, 30, 12, 0);

  it('groups by day', () => {
    expect(dayLabel(new Date(2026, 10, 30, 8, 0).toISOString(), now)).toBe('Today');
    expect(dayLabel(new Date(2026, 10, 29, 23, 0).toISOString(), now)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 10, 20).toISOString(), now)).toBe('Earlier');
  });

  it('says how long ago', () => {
    expect(timeAgo(new Date(2026, 10, 30, 11, 58).toISOString(), now)).toBe('2m ago');
    expect(timeAgo(new Date(2026, 10, 30, 9, 0).toISOString(), now)).toBe('3h ago');
  });

  it('puts a heading before each day', () => {
    const items = groupByDay(
      [
        notification({ id: 'A', created_at: new Date(2026, 10, 30, 9).toISOString() }),
        notification({ id: 'B', created_at: new Date(2026, 10, 30, 8).toISOString() }),
        notification({ id: 'C', created_at: new Date(2026, 10, 29, 8).toISOString() }),
      ],
      now,
    );

    expect(items.map((item) => item.key)).toEqual(['day-Today', 'A', 'B', 'day-Yesterday', 'C']);
  });
});

describe('initials', () => {
  it('takes the first two words', () => {
    expect(initials('Casey Diaz Jr')).toBe('CD');
    expect(initials(null)).toBe('');
  });
});

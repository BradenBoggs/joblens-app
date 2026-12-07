import { ApiError, apiRequest } from '@/lib/api';

import type { MarkupSave } from './markup-saves';
import { runMarkupQueue } from './markup-queue';

const mockUpload = jest.fn(async () => ({ status: 200 }));
jest.mock('expo-file-system', () => ({
  File: class {
    exists = true;
    size = 2048;
    upload = mockUpload;
    delete = jest.fn();
  },
  Directory: class {},
  Paths: {},
}));
jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => 'saved-token' }));
jest.mock('@/lib/access', () => ({
  currentAccount: () => null,
  ownRowsSql: () => ({ where: '1 = 1', params: [] }),
  stillHasAccess: jest.fn(async () => true),
}));
jest.mock('@/lib/api', () => ({ ...jest.requireActual('@/lib/api'), apiRequest: jest.fn() }));
jest.mock('@/lib/query-client', () => ({
  queryClient: { setQueryData: jest.fn(), invalidateQueries: jest.fn() },
}));

const ready: MarkupSave[] = [];
const statements: string[] = [];
jest.mock('@/lib/database', () => ({
  getDatabase: async () => ({
    getAllAsync: async (sql: string) => (sql.includes("state = 'waiting'") ? ready.splice(0) : []),
    getFirstAsync: async () => null,
    runAsync: async (sql: string) => {
      statements.push(sql);

      return { changes: 1 };
    },
  }),
}));

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;

const save: MarkupSave = {
  id: 'med_1',
  project_public_id: 'prj_1',
  capture_id: null,
  media_public_id: 'med_1',
  annotation_data: JSON.stringify([
    { id: 'a', type: 'arrow', color: '#dc2626', stroke_width: 0.005, points: [0, 0, 1, 1] },
  ]),
  base_version: 2,
  image_uri: 'file:///markup/med_1.png',
  state: 'waiting',
  attempts: 0,
  next_attempt_at: 0,
  error: null,
  account_id: null,
  updated_at: 100,
};

beforeEach(() => {
  request.mockReset();
  mockUpload.mockClear();
  statements.length = 0;
});

describe('markup queue', () => {
  it('uploads the drawn photo, then saves the marks on the version they were drawn on', async () => {
    ready.push({ ...save });
    request
      .mockResolvedValueOnce({
        path: 'media/1/annotations/x.png',
        url: 'https://r2/put',
        headers: {},
      })
      .mockResolvedValueOnce({ annotation_set: { version: 3 } });

    await runMarkupQueue();

    expect(request.mock.calls[0]).toEqual([
      '/projects/prj_1/media/med_1/annotations/upload-url',
      { method: 'POST', body: { size: 2048 } },
    ]);
    expect(mockUpload).toHaveBeenCalledWith(
      'https://r2/put',
      expect.objectContaining({ httpMethod: 'PUT' }),
    );
    expect(request.mock.calls[1]).toEqual([
      '/projects/prj_1/media/med_1/annotations',
      {
        method: 'POST',
        body: {
          base_version: 2,
          annotation_data: JSON.parse(save.annotation_data),
          rendered_path: 'media/1/annotations/x.png',
        },
      },
    ]);
    expect(statements.some((sql) => sql.startsWith('DELETE FROM markup_saves'))).toBe(true);
  });

  it('sends cleared markup without a picture', async () => {
    ready.push({ ...save, annotation_data: '[]', image_uri: null });
    request.mockResolvedValueOnce({ annotation_set: { version: 3 } });

    await runMarkupQueue();

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][1]).toMatchObject({ body: { rendered_path: null } });
  });

  it('keeps newer markup on JobLens when someone saved first', async () => {
    ready.push({ ...save });
    request
      .mockResolvedValueOnce({ path: 'p', url: 'https://r2/put', headers: {} })
      .mockRejectedValueOnce(new ApiError('Changed', 422, { base_version: ['Changed'] }));

    await runMarkupQueue();

    expect(statements.some((sql) => sql.startsWith('DELETE FROM markup_saves'))).toBe(true);
  });

  it('waits and tries again without a connection', async () => {
    ready.push({ ...save });
    request.mockRejectedValueOnce(new ApiError('No connection to JobLens.', 0));

    await runMarkupQueue();

    expect(statements.some((sql) => sql.startsWith('DELETE FROM markup_saves'))).toBe(false);
    expect(statements.some((sql) => sql.includes('next_attempt_at = ?'))).toBe(true);
  });
});

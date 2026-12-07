import { stillHasAccess } from '@/lib/access';
import { ApiError, apiRequest } from '@/lib/api';

import { type Capture, updateCapture } from './captures';
import { PROJECT_DELETED, runUploadQueue, WAITING_FOR_ACCESS } from './upload-queue';

jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => 'saved-token' }));
jest.mock('@/features/sync/changes', () => ({
  runChanges: async () => undefined,
  createdId: async (id: string) => id,
  queueChange: async () => undefined,
}));
jest.mock('@/features/markup/markup-queue', () => ({ runMarkupQueue: async () => undefined }));
jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI' },
  getNetworkStateAsync: async () => ({
    isConnected: true,
    isInternetReachable: true,
    type: 'WIFI',
  }),
}));
jest.mock('expo-file-system', () => ({
  File: class {
    exists = true;
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'uuid' }));
jest.mock('@/lib/access', () => ({
  ownRowsSql: () => ({ where: '1 = 1', params: [] }),
  stillHasAccess: jest.fn(),
}));
jest.mock('@/lib/api', () => ({ ...jest.requireActual('@/lib/api'), apiRequest: jest.fn() }));
jest.mock('./captures', () => ({ updateCapture: jest.fn(async () => undefined) }));

const waiting: Capture[] = [];
jest.mock('@/lib/database', () => ({
  getDatabase: async () => ({
    // The queue reads one batch of waiting photos, then nothing (and nothing to check).
    getAllAsync: async (sql: string) =>
      sql.includes("state = 'waiting'") ? waiting.splice(0) : [],
    getFirstAsync: async () => null,
    runAsync: async () => undefined,
  }),
}));

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;
const update = updateCapture as jest.MockedFunction<typeof updateCapture>;
const access = stillHasAccess as jest.MockedFunction<typeof stillHasAccess>;

const photo: Capture = {
  id: 'cap_1',
  project_public_id: 'prj_1',
  project_name: 'Miller kitchen',
  file_uri: 'file:///photo.jpg',
  filename: 'photo.jpg',
  content_type: 'image/jpeg',
  size: 1000,
  captured_at: '2026-11-30T00:00:00.000Z',
  latitude: null,
  longitude: null,
  location_accuracy: null,
  idempotency_key: 'key',
  session_key: 'session',
  media_public_id: null,
  state: 'waiting',
  attempts: 0,
  next_attempt_at: 0,
  error: null,
  updated_at: 0,
} as Capture;

/** Send one photo that the server answers with this error, and return its last saved state. */
async function sendWith(error: ApiError) {
  waiting.push({ ...photo });
  request.mockRejectedValue(error);
  await runUploadQueue();

  return update.mock.calls.at(-1)?.[1];
}

beforeEach(() => {
  update.mockClear();
  request.mockReset();
  access.mockReset();
});

describe('a photo the server refuses', () => {
  it('keeps waiting when the refusal is because access ended', async () => {
    access.mockResolvedValue(false);

    expect(await sendWith(new ApiError('Organization access is unavailable.', 403))).toEqual({
      state: 'waiting',
      error: WAITING_FOR_ACCESS,
    });
  });

  it('is not uploaded when only this photo was refused', async () => {
    access.mockResolvedValue(true);

    expect(await sendWith(new ApiError('This action is unauthorized.', 403))).toEqual({
      state: 'rejected',
      error: 'This action is unauthorized.',
    });
  });

  it('can be moved when its project was deleted', async () => {
    expect(await sendWith(new ApiError('Not found.', 404))).toEqual({
      state: 'rejected',
      error: PROJECT_DELETED,
    });
    expect(access).not.toHaveBeenCalled();
  });
});

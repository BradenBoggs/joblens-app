import { ApiError, apiRequest } from './api';
import {
  checkAccess,
  ownRowsSql,
  setAccessListener,
  setCurrentAccount,
  stillHasAccess,
} from './access';

jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => 'saved-token' }));
jest.mock('./api', () => ({ ...jest.requireActual('./api'), apiRequest: jest.fn() }));

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;

beforeEach(() => {
  request.mockReset();
  setAccessListener(null);
});

describe('checkAccess', () => {
  it('reads GET /me: active, paused, removed (403) or unknown', async () => {
    request.mockResolvedValueOnce({ access: 'active' });
    expect((await checkAccess()).state).toBe('active');

    request.mockResolvedValueOnce({ access: 'paused' });
    expect((await checkAccess()).state).toBe('paused');

    request.mockRejectedValueOnce(new ApiError('Organization access is unavailable.', 403));
    expect((await checkAccess()).state).toBe('removed');

    request.mockRejectedValueOnce(new ApiError('No connection to JobLens.', 0));
    expect((await checkAccess()).state).toBe('unknown');
  });

  it('asks once for checks made together and tells the listener', async () => {
    const listener = jest.fn();
    setAccessListener(listener);
    request.mockResolvedValue({ access: 'paused' });

    const answers = await Promise.all([stillHasAccess(), stillHasAccess()]);

    expect(answers).toEqual([false, false]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ state: 'paused' }));
  });

  it('treats no answer as still having access, so nothing is held back for no reason', async () => {
    request.mockRejectedValue(new ApiError('Server Error', 500));

    expect(await stillHasAccess()).toBe(true);
  });
});

describe('ownRowsSql', () => {
  it("keeps only the signed-in account's rows and rows from before accounts were remembered", () => {
    setCurrentAccount('usr_1');
    expect(ownRowsSql()).toEqual({
      where: '(account_id IS NULL OR account_id = ?)',
      params: ['usr_1'],
    });

    setCurrentAccount(null);
    expect(ownRowsSql().params).toEqual([]);
  });
});

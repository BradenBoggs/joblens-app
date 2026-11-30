import type * as Api from './api';

jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => 'saved-token' }));

// The server address is read when the module loads, so it is set before the module is required.
process.env.EXPO_PUBLIC_API_URL = 'https://joblens.test';
const { ApiError, apiRequest, setUnauthorizedHandler } = jest.requireActual<typeof Api>('./api');

const answer = (status: number) =>
  ({ ok: status < 400, status, json: async () => ({ message: 'Unauthenticated.' }) }) as Response;

describe('a 401 from the server', () => {
  const unauthorized = jest.fn();

  beforeEach(() => {
    unauthorized.mockReset();
    setUnauthorizedHandler(unauthorized);
  });

  it('calls the unauthorized handler once for requests that fail together, and still throws', async () => {
    globalThis.fetch = jest.fn(async () => answer(401));

    const results = await Promise.allSettled([apiRequest('/projects'), apiRequest('/me')]);

    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected']);
    expect((results[0] as PromiseRejectedResult).reason).toBeInstanceOf(ApiError);
    expect(unauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not sign out for a wrong password, which sends no token', async () => {
    globalThis.fetch = jest.fn(async () => answer(401));

    await expect(apiRequest('/auth/token', { method: 'POST', token: null })).rejects.toThrow();
    expect(unauthorized).not.toHaveBeenCalled();
  });

  it('leaves other errors and no signal alone', async () => {
    globalThis.fetch = jest.fn(async () => answer(403));
    await expect(apiRequest('/projects')).rejects.toMatchObject({ status: 403 });

    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    await expect(apiRequest('/projects')).rejects.toMatchObject({ isOffline: true });

    expect(unauthorized).not.toHaveBeenCalled();
  });
});

import { ApiError, apiRequest } from './api';

/**
 * Who is signed in, and whether they can still use their workspace. The auth provider
 * sets both; the upload and change queues read them without importing the auth feature.
 */

let accountId: string | null = null;

/** The signed-in member's `public_id`, or null when signed out (or on a server without it). */
export function currentAccount(): string | null {
  return accountId;
}

export function setCurrentAccount(id: string | null): void {
  accountId = id;
}

/**
 * SQL that keeps only the photos and changes the signed-in member made, so they never
 * upload under someone else who signs in on this phone. Rows saved before rows
 * remembered their account have none and belong to whoever is signed in.
 */
export function ownRowsSql(): { where: string; params: (string | null)[] } {
  return accountId
    ? { where: '(account_id IS NULL OR account_id = ?)', params: [accountId] }
    : { where: '1 = 1', params: [] };
}

/**
 * What `GET /me` says now. `active`: the member can use their workspace. `paused`: the
 * workspace has no team access right now (`access: "paused"`), so every other route is a 403
 * until it returns. `removed`: `/me` itself is a 403, so the member has no workspace any more.
 * `unknown`: no answer (no signal, a server error, or a 401, which signs out on its own).
 */
export type AccessResult =
  { state: 'active' | 'paused'; me: unknown } | { state: 'removed' } | { state: 'unknown' };

type AccessListener = (result: AccessResult) => void;

let listener: AccessListener | null = null;
let checking: Promise<AccessResult> | null = null;

/** The auth provider listens so every check updates what the app shows. */
export function setAccessListener(next: AccessListener | null): void {
  listener = next;
}

/** Ask `GET /me` whether the member still has their workspace. Checks made together share one request. */
export function checkAccess(token?: string): Promise<AccessResult> {
  checking ??= readAccess(token)
    .then((result) => {
      listener?.(result);

      return result;
    })
    .finally(() => {
      checking = null;
    });

  return checking;
}

async function readAccess(token?: string): Promise<AccessResult> {
  try {
    const me = await apiRequest<{ access?: string }>('/me', token ? { token } : {});

    return { state: me.access === 'paused' ? 'paused' : 'active', me };
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return { state: 'removed' };

    return { state: 'unknown' };
  }
}

/**
 * After a 403: is the member still in their workspace? False means access ended (removed,
 * or the workspace paused team access), so waiting work should wait, not be marked failed.
 * True means only that record or action was refused, or the answer is unknown.
 */
export async function stillHasAccess(): Promise<boolean> {
  const { state } = await checkAccess();

  return state !== 'removed' && state !== 'paused';
}

import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { disconnectChat } from '@/features/chat/chat-realtime';
import { notifyCapturesChanged } from '@/features/uploads/captures';
import { type AccessResult, checkAccess, setAccessListener, setCurrentAccount } from '@/lib/access';
import { apiRequest, setUnauthorizedHandler } from '@/lib/api';
import { clearLocalData, getDatabase } from '@/lib/database';
import { queryClient } from '@/lib/query-client';
import { queryPersister } from '@/lib/query-persister';
import { setReportingMember } from '@/lib/sentry';

import { clearStoredToken, getStoredToken, storeToken } from './token-store';

export type Member = {
  /** `public_id` is missing from servers older than the field. */
  user: { public_id?: string; name: string; email: string };
  organization: { public_id: string; name: string };
  /** What the app may offer this member. Missing from servers older than the field. */
  permissions?: { create_projects: boolean };
  /** Paid features this workspace has. Missing from servers older than the field. */
  features?: { chat: boolean };
  /** `paused` while the workspace has no team access. Missing from servers older than the field. */
  access?: 'active' | 'paused';
  /** How the chat stays current: Reverb when `realtime` is set, else polling. */
  chat?: {
    poll_seconds: number;
    realtime: { key: string; host: string; port: number; scheme: string } | null;
  } | null;
};

type SignInInput = { email: string; password: string; code?: string };

/** Why the member can't use their workspace: removed from it, or it has no team access right now. */
export type AccessEnded = 'removed' | 'paused';

/** What the sign-in screen knows from last time: the email, and whether the server signed them out. */
export type LastSignIn = { email: string; signedOutByServer: boolean };

type AuthState = {
  status: 'loading' | 'signed-out' | 'signed-in' | 'access-ended';
  member: Member | null;
  /** Set while `status` is `access-ended`. */
  accessEnded: AccessEnded | null;
  lastSignIn: LastSignIn | null;
  signIn: (input: SignInInput) => Promise<void>;
  /** Signs out this phone. `keepPhotos` leaves unsent photos and changes for this account's next sign-in. */
  signOut: (options: { keepPhotos: boolean }) => Promise<void>;
  /** Ask JobLens again whether access is back. True when it is. */
  checkAgain: () => Promise<boolean>;
};

const AuthContext = createContext<AuthState | null>(null);

const MEMBER_KEY = 'member';
const ACCESS_KEY = 'access';
const LAST_SIGN_IN_KEY = 'last_sign_in';

/**
 * Keeps the member signed in across launches and while offline. A saved token counts as
 * signed in; the server stays the authority. A 401 signs out, and `GET /me` (asked at
 * launch, when the app comes to the front and after any 403) says whether access ended.
 */
export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [member, setMember] = useState<Member | null>(null);
  const [accessEnded, setAccessEnded] = useState<AccessEnded | null>(null);
  const [lastSignIn, setLastSignIn] = useState<LastSignIn | null>(null);

  useEffect(() => setReportingMember(member?.user.public_id ?? null), [member]);

  const showMember = useCallback(async (current: Member) => {
    setCurrentAccount(current.user.public_id ?? null);
    setMember(current);
    await saveMeta(MEMBER_KEY, JSON.stringify(current));
    // Waiting counts are per account.
    notifyCapturesChanged();
  }, []);

  // Every answer from `GET /me` lands here, whoever asked: a screen, the upload queue or a change.
  const applyAccess = useCallback(
    async (result: AccessResult) => {
      if (result.state === 'unknown' || !(await getStoredToken())) return;

      if (result.state === 'active') {
        await showMember(result.me as Member);
        await deleteMeta(ACCESS_KEY);
        setAccessEnded(null);
        setStatus('signed-in');

        return;
      }

      if (result.state === 'paused') await showMember(result.me as Member);
      // The workspace's data leaves the phone; photos and changes not yet sent stay.
      await forgetDownloadedData();
      await saveMeta(ACCESS_KEY, result.state);
      setAccessEnded(result.state);
      setStatus('access-ended');
    },
    [showMember],
  );

  useEffect(() => {
    setAccessListener((result) => void applyAccess(result));

    return () => setAccessListener(null);
  }, [applyAccess]);

  useEffect(() => {
    void (async () => {
      setLastSignIn(await savedLastSignIn());
      const token = await getStoredToken();
      if (!token) {
        setStatus('signed-out');

        return;
      }

      const saved = await savedMember();
      if (saved?.user.public_id) {
        setCurrentAccount(saved.user.public_id);
        // Photos and changes saved before they remembered their account belong to this one.
        await claimUnownedRows(saved.user.public_id);
      }
      setMember(saved);
      const ended = (await readMeta(ACCESS_KEY)) as AccessEnded | null;
      setAccessEnded(ended);
      setStatus(ended ? 'access-ended' : 'signed-in');

      // Offline or a server error keeps the saved details; a 401 signs out below.
      await checkAccess(token);
    })();
  }, []);

  // Coming back to the app picks up a role change, a downgrade or access coming back.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void getStoredToken().then((token) => (token ? checkAccess(token) : null));
      }
    });

    return () => subscription.remove();
  }, []);

  // The one place a 401 is handled: the API layer calls this when the server refuses the saved
  // token. Downloaded data is forgotten; photos and changes not yet on JobLens stay on the phone
  // for this account's next sign-in.
  useEffect(() => {
    setUnauthorizedHandler(async () => {
      const email = (await savedMember())?.user.email;
      await clearStoredToken();
      await forgetDownloadedData();
      await deleteMeta(ACCESS_KEY);
      if (email) {
        const last = { email, signedOutByServer: true };
        await saveMeta(LAST_SIGN_IN_KEY, JSON.stringify(last));
        setLastSignIn(last);
      }
      setCurrentAccount(null);
      setMember(null);
      setAccessEnded(null);
      setStatus('signed-out');
    });

    return () => setUnauthorizedHandler(null);
  }, []);

  const signIn = useCallback(async ({ email, password, code }: SignInInput) => {
    const { token } = await apiRequest<{ token: string }>('/auth/token', {
      method: 'POST',
      token: null,
      body: { email, password, device_name: 'JobLens app', ...(code ? { code } : {}) },
    });
    await storeToken(token);
    // A removed member can sign in, as on the web, and sees why there is nothing to open.
    const result = await checkAccess(token);
    if (result.state === 'unknown') {
      await clearStoredToken();
      throw new Error('JobLens could not be reached. Try again.');
    }
    await deleteMeta(LAST_SIGN_IN_KEY);
    setLastSignIn(null);
  }, []);

  const signOut = useCallback(
    async ({ keepPhotos }: { keepPhotos: boolean }) => {
      const email = member?.user.email;
      try {
        await apiRequest('/auth/token', { method: 'DELETE' });
      } catch {
        // Offline sign-out still forgets the token on this phone.
      }
      await clearStoredToken();
      if (keepPhotos) {
        await deleteMeta(MEMBER_KEY);
        await deleteMeta(ACCESS_KEY);
      } else {
        await clearLocalData();
      }
      await forgetDownloadedData();
      const last = email ? { email, signedOutByServer: false } : null;
      if (last && keepPhotos) await saveMeta(LAST_SIGN_IN_KEY, JSON.stringify(last));
      setLastSignIn(keepPhotos ? last : null);
      setCurrentAccount(null);
      setMember(null);
      setAccessEnded(null);
      setStatus('signed-out');
    },
    [member],
  );

  const checkAgain = useCallback(async () => {
    const token = await getStoredToken();

    return token ? (await checkAccess(token)).state === 'active' : false;
  }, []);

  return (
    <AuthContext value={{ status, member, accessEnded, lastSignIn, signIn, signOut, checkAgain }}>
      {children}
    </AuthContext>
  );
}

export function useAuth(): AuthState {
  const context = use(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}

async function forgetDownloadedData(): Promise<void> {
  disconnectChat();
  queryClient.clear();
  await queryPersister.removeClient();
}

async function savedMember(): Promise<Member | null> {
  const value = await readMeta(MEMBER_KEY);

  return value ? (JSON.parse(value) as Member) : null;
}

async function savedLastSignIn(): Promise<LastSignIn | null> {
  const value = await readMeta(LAST_SIGN_IN_KEY);

  return value ? (JSON.parse(value) as LastSignIn) : null;
}

async function readMeta(key: string): Promise<string | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM meta WHERE key = ?',
    key,
  );

  return row?.value ?? null;
}

async function saveMeta(key: string, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
}

async function deleteMeta(key: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM meta WHERE key = ?', key);
}

async function claimUnownedRows(accountId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('UPDATE captures SET account_id = ? WHERE account_id IS NULL', accountId);
  await db.runAsync(
    'UPDATE pending_changes SET account_id = ? WHERE account_id IS NULL',
    accountId,
  );
}

import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useEffect,
  useState,
} from 'react';

import { disconnectChat } from '@/features/chat/chat-realtime';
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
  /** How the chat stays current: Reverb when `realtime` is set, else polling. */
  chat?: {
    poll_seconds: number;
    realtime: { key: string; host: string; port: number; scheme: string } | null;
  } | null;
};

type SignInInput = { email: string; password: string; code?: string };

type AuthState = {
  status: 'loading' | 'signed-out' | 'signed-in';
  member: Member | null;
  signIn: (input: SignInInput) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const MEMBER_KEY = 'member';

/**
 * Keeps the member signed in across launches and while offline. A saved token
 * counts as signed in; the server stays the authority and a 401 signs out.
 */
export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [member, setMember] = useState<Member | null>(null);

  useEffect(() => setReportingMember(member?.user.public_id ?? null), [member]);

  useEffect(() => {
    void (async () => {
      const token = await getStoredToken();
      if (!token) {
        setStatus('signed-out');

        return;
      }

      setMember(await savedMember());
      setStatus('signed-in');

      try {
        const current = await apiRequest<Member>('/me', { token });
        setMember(current);
        await saveMember(current);
      } catch {
        // Offline or a server error: keep working with the saved details. A 401 signs out below.
      }
    })();
  }, []);

  // The one place a 401 is handled: the API layer calls this when the server refuses the saved
  // token. Downloaded data is forgotten; photos and changes not yet on JobLens stay on the phone.
  useEffect(() => {
    setUnauthorizedHandler(async () => {
      await clearStoredToken();
      await forgetDownloadedData();
      setMember(null);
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
    const current = await apiRequest<Member>('/me', { token });
    await storeToken(token);
    await saveMember(current);
    setMember(current);
    setStatus('signed-in');
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiRequest('/auth/token', { method: 'DELETE' });
    } catch {
      // Offline sign-out still forgets the token on this phone.
    }
    await clearStoredToken();
    await clearLocalData();
    await forgetDownloadedData();
    setMember(null);
    setStatus('signed-out');
  }, []);

  return <AuthContext value={{ status, member, signIn, signOut }}>{children}</AuthContext>;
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
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM meta WHERE key = ?',
    MEMBER_KEY,
  );

  return row ? (JSON.parse(row.value) as Member) : null;
}

async function saveMember(current: Member): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
    MEMBER_KEY,
    JSON.stringify(current),
  );
}

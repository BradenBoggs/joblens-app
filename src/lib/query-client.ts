import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import * as Network from 'expo-network';
import { AppState, Platform } from 'react-native';

import { ApiError } from './api';

/** How long downloaded data stays on the phone for offline use. */
export const OFFLINE_CACHE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Retry what can succeed later (no signal, rate limit, server error) twice.
 * A 4xx answer won't change by asking again.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (!(error instanceof ApiError)) return true;

  return error.isOffline || error.status === 429 || error.status >= 500;
}

/**
 * The one TanStack Query client for server data. `offlineFirst` tries the request
 * once even when the phone reports no signal (its network state can be wrong), then
 * pauses retries until signal returns. Saved data stays for a week so the persisted
 * copy (see `query-persister.ts`) is still there when the app opens offline.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'offlineFirst',
      gcTime: OFFLINE_CACHE_MS,
      staleTime: 30 * 1000,
      retry: shouldRetry,
    },
  },
});

/**
 * Tell TanStack Query when the phone has signal and when the app is in front, as
 * the TanStack React Native guide shows, so paused requests resume and data
 * refreshes when the member comes back to the app.
 */
export function connectQueryToDevice(): () => void {
  onlineManager.setEventListener((setOnline) => {
    let initialized = false;
    const subscription = Network.addNetworkStateListener((state) => {
      initialized = true;
      setOnline(Boolean(state.isConnected) && state.isInternetReachable !== false);
    });
    Network.getNetworkStateAsync()
      .then((state) => {
        if (!initialized)
          setOnline(Boolean(state.isConnected) && state.isInternetReachable !== false);
      })
      .catch(() => {
        // Keep the default (online); the next request decides.
      });

    return () => subscription.remove();
  });

  const appState = AppState.addEventListener('change', (status) => {
    if (Platform.OS !== 'web') focusManager.setFocused(status === 'active');
  });

  return () => appState.remove();
}

import * as Network from 'expo-network';
import { createContext, type PropsWithChildren, use, useEffect, useRef, useState } from 'react';

import { changeCounts, subscribeToChanges } from '@/features/sync/changes';
import { pendingCount, subscribeToCaptures } from '@/features/uploads/captures';
import { lastRequestReachedServer, subscribeToRequestResults } from '@/lib/connection';

/**
 * What the offline bar shows. `hidden` is the normal online state; the others
 * follow the approved App/Connection bar states.
 */
export type ConnectionPhase = 'hidden' | 'offline' | 'syncing' | 'synced' | 'failed';

type ConnectionState = {
  /** No signal, after the 2-second wait that keeps a weak signal from flickering. */
  offline: boolean;
  phase: ConnectionPhase;
  /** Photos and changes on this phone that JobLens doesn't have yet. */
  waitingPhotos: number;
  waitingChanges: number;
  /** True right after signal returned with nothing waiting. */
  nothingWaited: boolean;
};

const ConnectionContext = createContext<ConnectionState>({
  offline: false,
  phase: 'hidden',
  waitingPhotos: 0,
  waitingChanges: 0,
  nothingWaited: false,
});

const SETTLE_MS = 2000;
const SYNCED_MS = 3000;
const FAILED_MS = 6000;

/**
 * Watches the phone's network and the answers JobLens gives, for the one offline
 * bar the whole app uses. A request that can't reach the server counts as offline
 * even when the phone says it is connected.
 */
export function ConnectionProvider({ children }: PropsWithChildren) {
  const [networkOnline, setNetworkOnline] = useState(true);
  const [requestOnline, setRequestOnline] = useState<boolean | null>(lastRequestReachedServer());
  const [offline, setOffline] = useState(false);
  const [waitingPhotos, setWaitingPhotos] = useState(0);
  const [waitingChanges, setWaitingChanges] = useState(0);
  const [failedChanges, setFailedChanges] = useState(0);
  const [afterReconnect, setAfterReconnect] = useState<'none' | 'syncing' | 'synced'>('none');
  const [failedAtReconnect, setFailedAtReconnect] = useState(0);
  const [nothingWaited, setNothingWaited] = useState(false);
  const wentOffline = useRef(false);

  useEffect(() => {
    const apply = (state: Network.NetworkState) => {
      const connected = Boolean(state.isConnected) && state.isInternetReachable !== false;
      setNetworkOnline(connected);
      // A fresh connection gets a fresh chance; the next request decides again.
      if (connected) setRequestOnline((current) => (current === false ? null : current));
    };
    void Network.getNetworkStateAsync().then(apply);
    const subscription = Network.addNetworkStateListener(apply);
    const unsubscribe = subscribeToRequestResults(setRequestOnline);

    return () => {
      subscription.remove();
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const load = () => {
      void pendingCount().then(setWaitingPhotos);
      void changeCounts().then((counts) => {
        setWaitingChanges(counts.waiting);
        setFailedChanges(counts.failed);
      });
    };
    load();
    const unsubscribeCaptures = subscribeToCaptures(load);
    const unsubscribeChanges = subscribeToChanges(load);

    return () => {
      unsubscribeCaptures();
      unsubscribeChanges();
    };
  }, []);

  const waiting = waitingPhotos + waitingChanges;

  // Wait 2 seconds before showing or hiding, so a weak signal doesn't flicker.
  // Coming back online starts the syncing state; going offline ends it.
  const rawOffline = !networkOnline || requestOnline === false;
  useEffect(() => {
    if (rawOffline === offline) return;
    const timer = setTimeout(() => {
      setOffline(rawOffline);
      if (rawOffline) {
        setFailedAtReconnect(failedChanges);
        setAfterReconnect('none');
      } else if (wentOffline.current) {
        setNothingWaited(waiting === 0);
        setAfterReconnect(waiting > 0 ? 'syncing' : 'synced');
      }
      wentOffline.current = rawOffline;
    }, SETTLE_MS);

    return () => clearTimeout(timer);
  }, [rawOffline, offline, waiting, failedChanges]);

  const phase: ConnectionPhase = offline
    ? 'offline'
    : afterReconnect === 'syncing' && waiting === 0
      ? failedChanges > failedAtReconnect
        ? 'failed'
        : 'synced'
      : afterReconnect === 'none'
        ? 'hidden'
        : afterReconnect;

  // "All synced." and "Something didn't sync." show for a moment, then the bar hides.
  useEffect(() => {
    if (phase !== 'synced' && phase !== 'failed') return;
    const timer = setTimeout(
      () => setAfterReconnect('none'),
      phase === 'synced' ? SYNCED_MS : FAILED_MS,
    );

    return () => clearTimeout(timer);
  }, [phase]);

  return (
    <ConnectionContext value={{ offline, phase, waitingPhotos, waitingChanges, nothingWaited }}>
      {children}
    </ConnectionContext>
  );
}

export function useConnection(): ConnectionState {
  return use(ConnectionContext);
}

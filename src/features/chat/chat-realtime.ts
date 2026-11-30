import Echo from 'laravel-echo';
import * as PusherModule from 'pusher-js/react-native';
import { useEffect, useState } from 'react';

import { getStoredToken } from '@/features/auth/token-store';
import { webUrl } from '@/lib/api';

/** Where the phone reaches Reverb, from `GET /api/v1/me` (`chat.realtime`). */
export type ChatRealtime = { key: string; host: string; port: number; scheme: string };

/** What Laravel's model broadcasting sends on `projects.{project}.chat` (ids only). */
export type ChatEvent = {
  project: string;
  message: string;
  action: 'created' | 'updated' | 'deleted';
};

/**
 * pusher-js's React Native build exports the class as `Pusher` on a CommonJS module, while
 * its types declare a default export; a default import is then the module object, which
 * Echo can't construct ("Object cannot be used as a constructor"). This takes the class itself.
 */
const Pusher =
  (PusherModule as unknown as { Pusher?: typeof PusherModule.default }).Pusher ??
  PusherModule.default;

let echo: Echo<'reverb'> | null = null;
let configuredFor: string | null = null;

/**
 * One Laravel Echo connection for the app, the same client the web chat uses. Private
 * channels sign in at `/api/v1/broadcasting/auth` with the phone's token.
 */
async function connect(realtime: ChatRealtime): Promise<Echo<'reverb'> | null> {
  const token = await getStoredToken();
  const authEndpoint = webUrl('/api/v1/broadcasting/auth');
  if (!token || !authEndpoint) return null;

  const key = JSON.stringify([realtime, token]);
  if (echo && configuredFor === key) return echo;
  echo?.disconnect();

  echo = new Echo({
    broadcaster: 'reverb',
    Pusher,
    key: realtime.key,
    wsHost: realtime.host,
    wsPort: realtime.port,
    wssPort: realtime.port,
    forceTLS: realtime.scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    authEndpoint,
    bearerToken: token,
  });
  configuredFor = key;

  return echo;
}

/** Close the connection, when the member signs out. */
export function disconnectChat(): void {
  echo?.disconnect();
  echo = null;
  configuredFor = null;
}

/**
 * Listen to one project's chat while the screen is open. Returns true while events
 * arrive live; when false (no Reverb, no signal) the caller polls instead.
 */
export function useChatEvents(
  projectId: string,
  realtime: ChatRealtime | null | undefined,
  onEvent: (event: ChatEvent) => void,
): boolean {
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!realtime) return;
    const channelName = `projects.${projectId}.chat`;
    let stopped = false;
    let cleanup = () => {};

    void connect(realtime)
      .then((client) => {
        if (!client || stopped) return;
        const connection = client.connector.pusher.connection;
        const onState = ({ current }: { current: string }) => setLive(current === 'connected');
        connection.bind('state_change', onState);
        setLive(connection.state === 'connected');
        client.private(channelName).listen('.chat.message', onEvent);
        cleanup = () => {
          connection.unbind('state_change', onState);
          client.leave(channelName);
        };
      })
      // Live updates are extra: if the socket can't start, the screen keeps polling.
      .catch(() => setLive(false));

    return () => {
      stopped = true;
      cleanup();
      setLive(false);
    };
    // onEvent is read when an event arrives; the screen passes a stable callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, realtime?.key, realtime?.host, realtime?.port, realtime?.scheme]);

  return live;
}

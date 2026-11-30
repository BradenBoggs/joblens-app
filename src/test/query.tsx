import { QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';

import type { PendingChange } from '@/features/sync/change-plan';
import type { Capture } from '@/features/uploads/captures';
import { queryClient } from '@/lib/query-client';

/** Wraps a hook under test with the app's query client. Call `resetQueries` between tests. */
export function QueryWrapper({ children }: PropsWithChildren) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

export function resetQueries(): void {
  queryClient.clear();
  // Tests fail fast instead of waiting out the app's retry delays.
  queryClient.setDefaultOptions({
    queries: { ...queryClient.getDefaultOptions().queries, retry: false },
  });
}

/**
 * Stands in for the phone's database in data hook tests: it returns the waiting
 * changes and photos a test sets, which is all the hooks read from it.
 */
export const phone: { changes: PendingChange[]; captures: Capture[] } = {
  changes: [],
  captures: [],
};

export const fakeDatabase = {
  getAllAsync: async (sql: string) =>
    sql.includes('pending_changes')
      ? phone.changes.map((change) => ({ ...change, payload: JSON.stringify(change.payload) }))
      : sql.includes('captures')
        ? phone.captures
        : [],
  getFirstAsync: async () => null,
  runAsync: async () => undefined,
};

let created = 0;

export function waitingChange<K extends PendingChange['kind']>(
  kind: K,
  projectId: string,
  payload: PendingChange<K>['payload'],
): PendingChange<K> {
  created += 1;

  return {
    id: `change-${created}`,
    kind,
    project_id: projectId,
    payload,
    state: 'waiting',
    attempts: 0,
    next_attempt_at: 0,
    error: null,
    created_at: Date.UTC(2026, 10, 29) + created,
  };
}

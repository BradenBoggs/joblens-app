import { act, renderHook, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';

import { useCollections } from '@/features/collections/use-collections';
import type { MediaItem, MediaPage } from '@/features/media/project-media';
import { useProjectMedia } from '@/features/media/use-project-media';
import { useProject } from '@/features/projects/use-project';
import { useProjects } from '@/features/projects/use-projects';
import { ApiError, apiRequest } from '@/lib/api';
import { phone, QueryWrapper, resetQueries, waitingChange } from '@/test/query';

jest.mock('@/features/auth/token-store', () => ({ getStoredToken: async () => 'saved-token' }));
jest.mock('@/lib/database', () => ({
  getDatabase: async () => jest.requireActual('@/test/query').fakeDatabase,
}));
jest.mock('expo-network', () => ({
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
  addNetworkStateListener: () => ({ remove: () => undefined }),
}));
jest.mock('@/lib/api', () => ({ ...jest.requireActual('@/lib/api'), apiRequest: jest.fn() }));

const request = apiRequest as jest.MockedFunction<typeof apiRequest>;

/** Answer API paths from a table; a path with no answer fails the test. */
function server(answers: Record<string, unknown>): void {
  request.mockImplementation(async (path: string) => {
    if (!(path in answers)) throw new Error(`Unexpected request: ${path}`);
    const answer = answers[path];
    if (answer instanceof Error) throw answer;

    return answer as never;
  });
}

const offline = new ApiError('No connection to JobLens.', 0);
const location = {
  address_line_1: null,
  address_line_2: null,
  city: null,
  region: null,
  postal_code: null,
  country_code: 'US',
};
const kitchen = {
  public_id: 'prj_1',
  name: 'Miller kitchen',
  address: null,
  status: 'opened',
  updated_at: '2026-11-01T00:00:00.000Z',
};
const photo = (id: string): MediaItem => ({
  public_id: id,
  kind: 'image',
  filename: `${id}.jpg`,
  taken_at: null,
  uploader_name: null,
  thumbnail_url: null,
  preview_url: null,
});
const page = (ids: string[], next_page: number | null): MediaPage => ({
  data: ids.map(photo),
  next_page,
});

beforeEach(() => {
  resetQueries();
  request.mockReset();
  phone.changes = [];
  phone.captures = [];
  onlineManager.setOnline(true);
});

// Saved data is kept for a week by a timer; clearing it lets the test run end.
afterAll(resetQueries);

describe('useProjects', () => {
  it('downloads every page of the list and shows waiting edits on their rows', async () => {
    phone.changes = [waitingChange('update_status', 'prj_1', { status: 'closed' })];
    server({
      '/projects': { data: [kitchen], next_cursor: 'abc' },
      '/projects?cursor=abc': { data: [{ ...kitchen, public_id: 'prj_2' }], next_cursor: null },
    });

    const { result } = await renderHook(() => useProjects(), { wrapper: QueryWrapper });

    expect(result.current.projects).toBeNull();
    await waitFor(() => expect(result.current.projects).toHaveLength(2));
    expect(result.current.projects?.[0].status).toBe('closed');
    expect(result.current.notice).toBeNull();
  });

  it('with no signal and nothing saved, still lists a project made on this phone', async () => {
    phone.changes = [
      waitingChange('create_project', 'local-a', {
        idempotency_key: 'a',
        project: { name: 'New roof', description: null, location },
        customer: null,
      }),
    ];
    server({ '/projects': offline });

    const { result } = await renderHook(() => useProjects(), { wrapper: QueryWrapper });

    await waitFor(() => expect(result.current.projects).toHaveLength(1));
    expect(result.current.projects?.[0]).toMatchObject({ public_id: 'local-a', name: 'New roof' });
    expect(result.current.notice).toMatch(/^Offline\./);
  });
});

describe('useProject', () => {
  it('shows the list row at once, then the downloaded details', async () => {
    server({
      '/projects': { data: [kitchen], next_cursor: null },
      '/projects/prj_1': {
        data: { ...kitchen, description: 'Cabinets', archived_at: null },
        counts: { media: 3, collections: 0, checklists: 0, requests: 0 },
      },
    });

    const { result } = await renderHook(() => useProject('prj_1'), { wrapper: QueryWrapper });

    await waitFor(() => expect(result.current.details?.counts.media).toBe(3));
    expect(result.current.project?.name).toBe('Miller kitchen');
  });

  it('says a project was deleted when JobLens no longer has it (404), and drops it from the list', async () => {
    server({
      '/projects': { data: [kitchen], next_cursor: null },
      '/projects/prj_1': new ApiError('Not found.', 404),
    });

    const { result } = await renderHook(
      () => ({ project: useProject('prj_1'), list: useProjects() }),
      { wrapper: QueryWrapper },
    );

    await waitFor(() => expect(result.current.project.deleted).toBe(true));
    expect(result.current.project.notice).toBeNull();
    await waitFor(() => expect(result.current.list.projects).toEqual([]));
  });

  it('downloads nothing for a project made on this phone, and says it is waiting', async () => {
    phone.changes = [
      waitingChange('create_project', 'local-a', {
        idempotency_key: 'a',
        project: { name: 'New roof', description: null, location },
        customer: null,
      }),
    ];
    server({ '/projects': { data: [], next_cursor: null } });

    const { result } = await renderHook(() => useProject('local-a'), { wrapper: QueryWrapper });

    await waitFor(() => expect(result.current.details?.name).toBe('New roof'));
    expect(result.current.notice).toMatch(/^Waiting to sync/);
    expect(request).not.toHaveBeenCalledWith('/projects/local-a');
  });

  it("is null when the project isn't on this phone and can't be downloaded", async () => {
    server({ '/projects': { data: [], next_cursor: null }, '/projects/prj_9': offline });

    const { result } = await renderHook(() => useProject('prj_9'), { wrapper: QueryWrapper });

    expect(result.current.project).toBeUndefined();
    await waitFor(() => expect(result.current.project).toBeNull());
  });
});

describe('useProjectMedia', () => {
  it('loads older pages on demand and shows each photo once', async () => {
    server({
      '/projects/prj_1/media?page=1': page(['a', 'b'], 2),
      // A new upload pushed "b" onto the second page.
      '/projects/prj_1/media?page=2': page(['b', 'c'], null),
    });

    const { result } = await renderHook(() => useProjectMedia('prj_1'), { wrapper: QueryWrapper });

    expect(result.current.items).toBeUndefined();
    await waitFor(() => expect(result.current.items).toHaveLength(2));

    await act(async () => result.current.loadMore());
    await waitFor(() =>
      expect(result.current.items?.map((item) => item.public_id)).toEqual(['a', 'b', 'c']),
    );

    // Nothing more to load: scrolling to the end again asks for nothing.
    request.mockClear();
    await act(async () => result.current.loadMore());
    expect(request).not.toHaveBeenCalled();
  });

  it('goes back to the newest page on pull to refresh', async () => {
    server({
      '/projects/prj_1/media?page=1': page(['a'], 2),
      '/projects/prj_1/media?page=2': page(['b'], null),
    });
    const { result } = await renderHook(() => useProjectMedia('prj_1'), { wrapper: QueryWrapper });
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    await act(async () => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(2));

    request.mockClear();
    await act(() => result.current.refresh());

    expect(request.mock.calls.map(([path]) => path)).toEqual(['/projects/prj_1/media?page=1']);
    expect(result.current.items).toHaveLength(1);
  });

  it("is null when nothing is saved and photos can't be downloaded", async () => {
    server({ '/projects/prj_1/media?page=1': offline });

    const { result } = await renderHook(() => useProjectMedia('prj_1'), { wrapper: QueryWrapper });

    await waitFor(() => expect(result.current.items).toBeNull());
    expect(result.current.notice).toMatch(/^Offline\./);
  });

  it('leads with photos taken on this phone that JobLens does not have yet', async () => {
    phone.captures = [
      { id: 'c1', project_public_id: 'prj_1', state: 'waiting' },
      { id: 'c2', project_public_id: 'prj_1', state: 'done' },
      { id: 'c3', project_public_id: 'prj_2', state: 'waiting' },
    ] as typeof phone.captures;
    server({ '/projects/prj_1/media?page=1': page([], null) });

    const { result } = await renderHook(() => useProjectMedia('prj_1'), { wrapper: QueryWrapper });

    await waitFor(() =>
      expect(result.current.waiting.map((capture) => capture.id)).toEqual(['c1']),
    );
  });
});

describe('useCollections', () => {
  it('shows a collection made on this phone with the downloaded ones', async () => {
    phone.changes = [
      waitingChange('create_collection', 'prj_1', {
        local_id: 'local-c',
        idempotency_key: 'c',
        name: 'Bathroom',
      }),
    ];
    server({
      '/projects/prj_1/collections': {
        data: [{ public_id: 'col_1', name: 'Kitchen', media_count: 2, cover_urls: [] }],
        meta: { next_cursor: null },
      },
    });

    const { result } = await renderHook(() => useCollections('prj_1'), { wrapper: QueryWrapper });

    await waitFor(() =>
      expect(result.current.collections?.map((collection) => collection.name)).toEqual([
        'Bathroom',
        'Kitchen',
      ]),
    );
  });

  it('for a project made on this phone, downloads nothing and lists what was made here', async () => {
    const { result } = await renderHook(() => useCollections('local-a'), { wrapper: QueryWrapper });

    await waitFor(() => expect(result.current.collections).toEqual([]));
    expect(result.current.notice).toMatch(/^Waiting to sync/);
    expect(request).not.toHaveBeenCalled();
  });
});

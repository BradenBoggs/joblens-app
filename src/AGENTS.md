# App source guidance

Use [architecture](../docs/ARCHITECTURE.md) for ownership and API changes, [UI guidance](../docs/UI.md) for presentation, and the relevant [feature document](../docs/features/README.md) for product behavior. Read what the task needs.

- Keep `app/` route files thin: compose navigation and render feature screens. Route files should not accumulate feature logic.
- Build every screen on `AppShell` and fill its top and bottom bar slots; see [App shell](../docs/UI.md#app-shell). Do not turn navigator headers or tab bars back on.
- Put feature screens and their local components together in `features/`. Use shared components and theme tokens for UI that is actually reused.
- Use strict TypeScript and React Native `StyleSheet` for the foundation. Prefer platform and Expo primitives before adding packages.
- Server data goes through TanStack Query, set up once in `lib/query-client.ts` and saved for offline use by `lib/query-persister.ts`. Use `useQuery` for data, `useInfiniteQuery` for paging, and `invalidateQueries` or `setQueryData` to update what is shown. Do not hand-build loading, caching, paging or refresh state, and do not add listener sets for data. Server calls follow [Working with the JobLens API](../docs/engineering/API.md).
- Each screen gets one data hook (`useProjectMedia`, `useCollectionMedia`, `useProjectChecklists`). The hook owns queries, paging and what is waiting on the phone; the screen calls it and only renders. Data that belongs to a project uses `useProjectQuery` or `useMediaPages`, so loading, offline and waiting states are the same everywhere.
- Writes that must work offline go through the app's own ordered change queue (`features/sync`), not TanStack mutations: phone ids become server ids and changes are sent in order. A feature adds its change kind to `change-plan.ts`, registers a handler for it (`registerChangeHandler`), and shows the waiting change by laying it over downloaded data in a plain function (`pending-projects.ts`, `pending-collections.ts`). `features/sync` never imports a feature.
- A 401 is handled once: `lib/api.ts` calls the handler the auth provider sets. Hooks and screens do not check for it.
- Link with typed routes: `{ pathname: '/projects/[projectId]', params: { projectId } }`. Do not build addresses from template strings or cast to `Href`.
- Add other state at the narrowest useful scope. Do not add a global store until a feature needs one.
- Keep camera capture, upload transport, and gallery interaction as separate responsibilities. They can use the same server media identifiers without owning each other's behavior.
- Native code may request an authorized operation; it cannot grant permissions or decide organization access. Do not infer a supported mobile API from a web route.
- Keep originals intact. Future markup must save a separate result according to the backend contract; preview generation and media processing belong to Laravel.
- Give every screen that loads content a skeleton loading state (`Skeleton`, `SkeletonRows`) in the shape of the content, not a spinner.
- Show honest loading, empty, unavailable, and error states. An unconnected app must not display fabricated project activity, uploads, or a successful sign-in.
- Make controls accessible and usable with safe areas, larger text, and the platform keyboard. Avoid fixed-height text containers that clip content.

Add feature-specific guidance only when a real local distinction needs it. A folder does not need its own `AGENTS.md` by default.

# 003 — Create and edit projects, collections, add photos to collections

## Goal

Finish Projects in the app: create a project, edit its details, close or reopen it, see a project's collections, create collections, and select photos to add to one. Everything works with no signal and syncs later.

Server side: BradenBoggs/joblens PR #168 (base `app-api`). App: joblens-app PR #10.

## Decisions

- Braden, Nov 29 2026: skip Nearby projects and "Use my location"; finish the rest of Projects.
- Offline first, like photo capture (Braden, Nov 7 2026): creates and edits are saved on the phone and queued.
- Crew members create projects under the same Policy as the web; the + button follows `permissions.create_projects` from `GET /api/v1/me`.
- Use the approved App/Connection bar and App/Toast components; spacing comes from the app's theme tokens, not pixel values copied from Figma frames (Figma tokens are being fixed separately).
- Braden, Nov 29 2026: also allow uploading from the camera roll. Photos only for now, through the phone's own photo picker (`expo-image-picker`, no photo-library permission), into the same offline upload queue as camera photos.
- Out of scope for the phone: editing contacts and links, sharing collections, address suggestions. These stay on the web.

## Steps

1. Server: phone routes for project create/update/status, collections list/create, collection media, media organization; `idempotency_key` on projects and collections so retries never duplicate. Done.
2. App: `pending_changes` queue (`src/features/sync/`), sent in order before photo uploads; phone ids (`local-…`) for offline projects and collections, swapped for real ids when created. Done.
3. App: offline bar and toast. Done.
4. App: New project and Edit details; Close/Reopen, Directions, Call/Text/Email on More. Done.
5. App: Collections row on Media, collections list, one collection, Select photos and Add to collection. Done.
6. App: waiting and refused changes on Photo uploads with Retry and Discard. Done.
7. App: Upload from library on the camera and on Media (up to 50 photos a visit). Done.

## Checks

- Server: new phone tests (12) plus related tests pass on SQLite and Postgres; Pint and PHPStan pass.
- App: `npm run check` passes; `npm test` (14 tests for the change rules) passes.
- Still needed on a phone: create a project in airplane mode, take photos in it, reconnect and see it sync with its photos; edit and close offline; add photos to a new collection offline; Retry and Discard a refused change; offline bar states; Call, Text and Directions; pick several photos from the library in airplane mode from both the camera and Media, then reconnect and see them upload.

## Status

Built; waiting on Braden's review and the device checks above.

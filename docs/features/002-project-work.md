# 002 — Project work

## What it is

The first connected JobLens mobile scope: work on projects from the field. The home dashboard is a feed of recent project updates. Authentication and context selection exist only to give users access to their permitted projects.

## Ownership and intended behavior

Capture and upload is implemented as a spike ([003](003-offline-photo-capture.md)); the other workflows below are planned.

| Area               | Mobile responsibility                                                                               | Boundary                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Project feed       | Show recent updates from permitted projects and open the related project context                    | Use server-provided activity; do not infer events from unrelated data or turn this into a business dashboard |
| Projects           | Find, open, and work within permitted projects using backend-supported actions                      | Laravel owns project records, validation, organization membership, and permissions                           |
| Capture and upload | Capture photos/videos or select existing files, then show authorized transfer progress and outcomes | Capture and upload remain separate concerns; use the shared backend ingestion path                           |
| Media management   | Browse and inspect project media and perform supported management actions                           | Do not own storage, original processing, retention, or deletion policy                                       |
| Checklists         | View assigned or available project checklists, complete items, and show their state                 | Creating checklists, editing their structure, and managing templates stay in the desktop app                 |
| Collections        | Organize and view selections of existing project media                                              | Reference media records; do not duplicate ingestion or file storage                                          |
| Markup             | Annotate an image and save an associated result                                                     | Preserve the original; agree the persistence contract before implementation                                  |
| Sharing            | Create and manage permitted project or media sharing links and invoke the native share interface    | Laravel owns link access and expiry rules                                                                    |
| Upload requests    | Create, share, and manage project upload requests                                                   | Laravel owns public contribution rules; requested capture items are not project checklist items              |

## Should do

- Keep the project and relevant action clear throughout a workflow.
- Use the user's permitted organization and project context for every request.
- Show server-backed state accurately, including processing, errors, and unavailable actions.
- Preserve original media and reuse resource identifiers across media, collections, and markup.
- Connect features directly where necessary through small, explicit interfaces. Shared project/media context does not require a generic event bus or a new framework.

## Must not do

- Add billing, subscription management, team administration, CRM, or other workflows unrelated to project work.
- Create checklists or checklist templates in the mobile app.
- Duplicate backend business rules or treat hidden buttons as authorization.
- Promise offline completion or real-time delivery for a workflow before it is designed and implemented. Photo capture is offline first ([003](003-offline-photo-capture.md)).

## Current state and next dependency

Sign-in, the project list and photo capture/upload use the Laravel mobile API ([003](003-offline-photo-capture.md)). Tapping a project on Projects or Home opens it on its Media section, with the project bar (Media, Checklists, camera, Chat, More) at the bottom. `ProjectProvider` loads the project once (`GET /api/v1/projects/{project}`) and every section reads it with `useCurrentProject`.

- **Media** (`src/features/media/`): the project's collections in a row (Figma "Collection Tile") with See all, then `GET /api/v1/projects/{project}/media`, 60 per page, loading older pages as you scroll. Photos taken on this phone that JobLens doesn't have yet lead the grid. Tapping a photo opens the viewer (below). Upload (next to All media, and the upload button on the camera) opens the phone's own picker for up to 50 photos and videos; they are copied into the app and join the same upload queue as camera photos, and each video gets a still frame made on the phone (`addFromLibrary` in `src/features/capture/save-capture.ts`). On iPhone the picker hands over JPEG and H.264 rather than HEIC and HEVC. Press and hold a photo to start picking photos (there is no Select button); Add to collection adds them to a collection or a new one (`POST .../media-organization`). The picture addresses are private and short-lived, so pull down to refresh them.
- **Collections** (`src/features/collections/`): the list (`GET .../collections`, Figma "Collection Card") with New collection (`POST .../collections`), and one collection's photos (`GET .../media?collection=<id>`, first page saved on the phone). Sharing a collection stays on the web.
- **Tags** (`src/features/tags/`): tags belong to the workspace and are blue chips everywhere, as on the web. The phone keeps the list (`GET .../tags`, with this project's photo counts) for offline tagging, and a new tag made here is a queued `create_tag` (`POST .../tags` finds or creates it by name, so a replay never makes two). Media has a row of the project's most-used tags above the grid (Figma "App/Filter chip"; selected is plain dark): tap to narrow the grid (`GET .../media?tags[]=`), tap another to narrow it more, and **Tags** opens the All tags sheet (search, most used or A–Z, has all or has any). Picked photos get a **Tag** button next to Add to collection; the sheet turns a tag on for all of them, or off, and shows a tag on only some as dashed with "2 of 3" (`tag_media`, sent as `tags_add` and `tags_remove` to `.../media-organization`). A collection has its own tag row with the tags used in it and its counts (`GET .../tags?collection=`). The viewer's details list a photo's tags, and **Tag** opens the same sheet.
- **Photo viewer** (`src/features/media/media-viewer-screen.tsx`, route `/projects/[projectId]/media/[mediaId]`): black, full screen, over both bars. It moves through the same pages the grid loaded (the project's Media, or one collection's when opened from there), so it opens offline, and loads the next page near the end. Swipe left or right between photos, pinch or double-tap to zoom (`react-native-zoom-toolkit` Gallery), tap to hide the bars, swipe down to close. The top bar has close, "3 of 120" with the project name, and ⋯; the bottom line shows who added it, when, and where it came from (`capture_source`: JobLens camera, Uploaded from phone, Web camera, Web upload or Guest Upload). A video plays when it is on screen (`expo-video`, `current_url`) and stops when you swipe away. Swipe up for **Details** (who, Taken or Added, Source, Tags, Location with the street address and Open in Maps, Collections, File). There are no buttons along the bottom: ⋯ opens one sheet with Markup (a placeholder screen for now), Save to Photos (`expo-media-library`, asks only to add), Share (`expo-sharing`, the file itself), Add to collection, Details, and Delete. Delete shows only when `can_delete` (the person who added it, an Admin or the owner), asks once, needs a connection, and moves it to the project's Trash (`DELETE .../media`).
- **Checklists** (`src/features/checklists/`): `GET /api/v1/projects/{project}/checklists`, read-only, with progress and each item's state. Answering items needs its own endpoint.
- **Chat**: not connected; the section says so.
- **More**: counts (Collections opens the list), pending uploads, status, address with Directions, description, creator, customer with Call, Text and Email, Edit details, and Close or Reopen project.
- **New project and Edit details** (`src/features/projects/project-form-screen.tsx`): name, address parts, description and, for a new project, the customer. Projects shows the + button when `GET /api/v1/me` says `permissions.create_projects` (the same Policy as the web). Contacts and links are edited on the web.

Creating and editing never wait for the network. Each change is saved on the phone and added to the `pending_changes` queue (`src/features/sync/`), which sends changes in order before any photo uploads. A project made offline gets a phone id (`local-…`) and works at once, photos included; when JobLens creates it, the phone swaps in the real id everywhere and its photos start uploading. Every create sends a `idempotency_key`, so a retry never makes a second copy. A change JobLens refuses shows on Uploads with the reason, Retry and Discard. The offline bar (Figma "App/Connection bar") sits under every top bar, and short confirmations use `useToast` (Figma "App/Toast").

The list, each opened project and each section it has loaded are saved on the phone by TanStack Query (`useProjectQuery`, `useMediaPages`), so they open with no signal and refresh when there is one (pull down, reopening the app, or signal returning). When the server answers 404 for a project's details, the saved details are forgotten but the project stays in the list and opens from its list row with a notice; only a refresh of the project list removes projects, because a 404 can also come from a server without that endpoint. The other workflows need their own API endpoints and device checks. Add focused feature documents as those contracts become concrete.

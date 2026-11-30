# 004 — Notifications and push alerts

## What it is

The bell and Notifications page show the same items as the web bell: mentions, replies, @everyone, new photos, customer uploads and Support replies. Push alerts tell the member about the same items when the app is closed. Shared behavior and the API are in the JobLens repository's [Notifications](https://github.com/BradenBoggs/joblens/blob/staging/docs/features/notifications.md#phone-app) doc. Screens are on the Figma page "App / Notifications".

## Owns

- `features/notifications`: the list and counts (TanStack Query, saved for offline use), read marks (`read_notification` and `read_all_notifications` in the change queue), the bell, the Notifications page, the one-time "Get alerts on this phone?" sheet, the Account row shown while alerts are off, and push registration and taps (`expo-notifications`).

## Should do

- Show the bell with the unread count at the top right of the main tabs and every project section.
- Filter with All, Mentions, Photos and Unread chips. Each chip shows its unread count. Rows are grouped Today, Yesterday and Earlier.
- Mark all read with the check-check button in the top bar. It covers only what the phone downloaded, so newer items stay unread.
- Tapping a row or a push marks it read and opens the project's chat (mentions and replies) or media (photos). Support opens on the website.
- Ask once after sign in with the app's own sheet, then the phone's prompt. Register the Expo push address with `POST /push-tokens` each launch while alerts are on.
- Refresh the list when a push arrives while the app is open, and keep the app icon badge at the unread count.

## Must not do

- No in-app alert cards: the phone's own banner shows a push, even while the app is open (Braden, 2026-11-30).
- No polling: the list and counts refresh when a push arrives, when the app comes back, when the page opens, and on pull to refresh.
- No notification settings in the app; the web has none yet.

## Current state

Built, not device-tested. Pushes need the app linked to an EAS project (`eas init` writes `extra.eas.projectId` to the app config); until then the phone skips registering. `expo-notifications` has native code, so a new development build is needed.

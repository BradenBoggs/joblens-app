# 003 — Offline photo capture and upload

## What it is

The first connected workflow: sign in, pick a project, take photos, and get them into that project's Media. It works offline first. Crews often have no signal on site, so taking photos never needs the network, and photos upload by themselves when the phone has service again, even days later.

## Owns

- Sign-in with email, password and, when enabled, a two-factor code. The device token is kept in the Keychain or Keystore (`expo-secure-store`).
- The project list saved on the phone for use without signal.
- The native camera (`react-native-vision-camera`, JPEG photos) and the GPS fix recorded with each photo (`expo-location`).
- The local database of captures (`expo-sqlite`) and the photo files in the app's document folder.
- The upload queue: start, transfer, complete and status, using the Laravel mobile API.

Laravel owns accounts, project access, upload authorization, checking and storage. The API contract is documented in the main JobLens repository (`docs/features/mobile-api.md`).

## Should do

- Save every photo to the phone first and add it to the queue. The shutter never waits for the network.
- Keep each photo until the server says it is accepted, then delete the local copy.
- Upload right away on Wi-Fi or cellular whenever there is service: up to 6 photos at a time on Wi-Fi, 3 on cellular.
- Ask for an upload address only when sending (addresses expire after 15 minutes), refresh an expired one, and retry with backoff when the signal drops.
- Reuse each photo's idempotency key on every retry, so a retry never creates a duplicate.
- Show what is waiting, per project and on the Uploads page (opened from Home or Account), with Retry and Discard for photos JobLens rejected.
- Resume the queue on launch, when service returns, when the app comes to the foreground, and from a background task while the app is closed. iOS and Android decide when the background task runs.
- Warn when the phone is almost full, and confirm before signing out deletes photos that have not uploaded.

## Must not do

- Delete a photo that has not been accepted, except when the user discards it or confirms sign-out.
- Copy job photos into the phone's Photos app.
- Treat bytes sent to storage as accepted; only the server's status counts.
- Store the token anywhere other than secure storage.

## Current state

Implemented in the photo upload spike ([plan](../exec-plans/active/002-photo-upload-spike.md)). It needs a development build: the native camera doesn't run in Expo Go or the browser. Device testing has not happened yet.

The camera screen (`src/features/capture/camera-screen.tsx`) takes the photo with the same round orange `ActionButton` as the project bar. It opens all of the phone's back lenses as one camera, so pinching zooms across them like the phone's own camera; zoom buttons above the capture button (`zoom-levels.ts`: the wide lens when there is one, 1, 2, and any longer lens) jump to a level and show the current one. Tap to focus is the camera library's own gesture. The last three photos taken pile up bottom right with a count; tapping the pile closes the camera. Library opens the phone's photo picker.

Layout (approved drafts in the joblens project's design/app-camera-video, December 2026): a Photo / Video switch above the shutter; **Tags** bottom left with a count of the tags that are on; the pile bottom right; upload from the library (cloud icon) top right; flash (a light in video mode) just above the zoom column on the right edge. Tag names never show on the camera.

Video: the Video switch turns the shutter into the red record button (`record-button.tsx`). It records with VisionCamera's video output: 1080p MP4, H.264 on iPhone (which records HEVC otherwise and Chrome on Windows can't play it), with sound when the microphone is allowed; otherwise it records without sound and says so with a Settings button. While recording, a red timer replaces the title and everything but zoom and the light hides; leaving the app stops the recording and keeps it. Recording stops at 10 GB, the web's limit. `saveVideo` moves the file into the app's storage, makes its still frame (`video-poster.ts`: `expo-video` grabs a frame one second in and `expo-image-manipulator` saves it as a JPEG beside the video) and queues it like a photo, with its length.

Tags as you shoot: every photo and video taken gets the tags that are on; they are saved with the photo on the phone (`captures.tag_ids`) and sent as `tag_ids` when it uploads, after any tag made offline has been created. **Tags** opens a drawer to search every tag or create one. Tags turn off when the camera closes. A toast then says how many photos and videos were added and their tags, with **Change** to retag just those photos: ones still on the phone get new `tag_ids`, accepted ones get a `tag_media` change, and one already uploading keeps the tags it was sent with in `tags_sent` and gets the difference once JobLens accepts it.

Uploads: photos go before videos, so a long video doesn't hold photos back. A video of 100 MB or more goes up in the pieces the server chooses (S3 multipart): each piece is copied to a small file, sent to its signed address and saved with its ETag in `captures.upload_parts`, so lost signal or a closed app only re-sends the piece it was on; `complete` then sends the list. After a video uploads, its still frame goes to the phone poster routes (`.../poster/upload-url`, then `.../poster`) and the image Worker makes the thumbnail; the server never opens video. The Uploads page shows each item's thumbnail, and a video's length, size and progress.

Limits for now: photos go straight to the project's Media (no collections, checklists or chat), GPS is kept on the phone and not yet sent to the server, and photos are JPEG because the server can't read HEIC until its Cloudflare image processor is on.

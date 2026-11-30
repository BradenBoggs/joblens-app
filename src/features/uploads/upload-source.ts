import type { Capture } from './captures';

/**
 * How the photo was added and, for the JobLens camera, where the phone was. A photo
 * picked from the library sends no position: JobLens reads its file's own GPS.
 */
export function uploadSource(capture: Capture): Record<string, string | number> {
  if (capture.capture_source === null) return {};
  if (
    capture.capture_source === 'phone_camera' &&
    capture.latitude !== null &&
    capture.longitude !== null
  ) {
    return {
      capture_source: 'phone_camera',
      latitude: capture.latitude,
      longitude: capture.longitude,
    };
  }

  return { capture_source: capture.capture_source };
}

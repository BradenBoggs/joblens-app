import type { Capture } from './captures';
import { uploadSource } from './upload-source';

const capture = (changes: Partial<Capture>) =>
  ({
    capture_source: 'phone_camera',
    latitude: 31.2232,
    longitude: -85.3905,
    ...changes,
  }) as Capture;

describe('uploadSource', () => {
  it('sends a camera photo with where the phone was', () => {
    expect(uploadSource(capture({}))).toEqual({
      capture_source: 'phone_camera',
      latitude: 31.2232,
      longitude: -85.3905,
    });
  });

  it('sends a camera photo without a position when the phone had none', () => {
    expect(uploadSource(capture({ latitude: null, longitude: null }))).toEqual({
      capture_source: 'phone_camera',
    });
  });

  it('never sends a position for a library photo', () => {
    expect(uploadSource(capture({ capture_source: 'phone_upload' }))).toEqual({
      capture_source: 'phone_upload',
    });
  });

  it('sends nothing for photos saved before the source was recorded', () => {
    expect(uploadSource(capture({ capture_source: null }))).toEqual({});
  });
});

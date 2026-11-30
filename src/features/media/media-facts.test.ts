import { fileSummary, initials, whenAndSource } from './media-facts';
import type { MediaItem } from './project-media';

const item = (changes: Partial<MediaItem>): MediaItem => ({
  public_id: 'a',
  kind: 'image',
  filename: 'IMG_2214.jpg',
  taken_at: null,
  uploader_name: null,
  thumbnail_url: null,
  preview_url: null,
  ...changes,
});

describe('media facts', () => {
  it('shortens a name to initials', () => {
    expect(initials('Marcus Reed')).toBe('MR');
    expect(initials('Kim')).toBe('K');
    expect(initials(null)).toBe('?');
  });

  it('describes the file', () => {
    expect(
      fileSummary(item({ content_type: 'image/jpeg', width: 4032, height: 3024, size: 3_250_586 })),
    ).toBe('JPEG photo · 4032 × 3024 · 3.1 MB');
    expect(fileSummary(item({ kind: 'video', content_type: 'video/mp4', size: 2048 }))).toBe(
      'MP4 video · 2 KB',
    );
    expect(fileSummary(item({}))).toBe('Photo');
  });

  it('shows the source after the date, and alone when there is no date', () => {
    const source = { value: 'phone_upload', label: 'Uploaded from phone' } as const;

    expect(whenAndSource(item({ capture_source: source }))).toBe('Uploaded from phone');
    expect(
      whenAndSource(item({ taken_at: '2026-11-28T20:14:00Z', capture_source: source })),
    ).toMatch(/ · Uploaded from phone$/);
  });
});

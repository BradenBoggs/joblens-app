import { mediaCount } from './media-count';

describe('mediaCount', () => {
  it('names photos and videos with the right plural', () => {
    expect(mediaCount({ photos: 1, videos: 0 })).toBe('1 photo');
    expect(mediaCount({ photos: 0, videos: 2 })).toBe('2 videos');
    expect(mediaCount({ photos: 3, videos: 1 })).toBe('3 photos and 1 video');
  });

  it('is empty when nothing was added', () => {
    expect(mediaCount({ photos: 0, videos: 0 })).toBe('');
  });
});

/** "3 photos and 1 video", "1 photo", "2 videos": what a pick or a camera visit added. */
export function mediaCount({ photos, videos }: { photos: number; videos: number }): string {
  const parts = [
    photos > 0 ? `${photos} ${photos === 1 ? 'photo' : 'photos'}` : null,
    videos > 0 ? `${videos} ${videos === 1 ? 'video' : 'videos'}` : null,
  ].filter((part) => part !== null);

  return parts.join(' and ');
}

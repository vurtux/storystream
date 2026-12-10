const IMAGEKIT_HOST = 'ik.imagekit.io';

// ImageKit is already an image CDN (it resizes and serves WebP), so its images
// skip Next's resizer on our VM, which Bunny doesn't cache.
export const isImageKitUrl = (src?: string | null): boolean => {
  if (!src) return false;
  try {
    return new URL(src).hostname === IMAGEKIT_HOST;
  } catch {
    return false;
  }
};

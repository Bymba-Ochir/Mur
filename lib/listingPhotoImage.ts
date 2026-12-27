const databaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Next's server-side image optimizer blocks loopback. Read the local public bucket in the browser.
const localPhotoPrefix = process.env.NEXT_PUBLIC_DATABASE_MODE === 'local' && databaseUrl
  ? `${databaseUrl.replace(/\/$/, '')}/storage/v1/object/public/pet-photos/`
  : null;

export const isLocalPhoto = (src: string) => localPhotoPrefix !== null && src.startsWith(localPhotoPrefix);

/** The gallery and its early preload must ask for the same file, so both read this. */
export const GALLERY_PHOTO_SIZES = '(max-width: 900px) 100vw, 670px';

import Image from 'next/image';
import { GALLERY_PHOTO_SIZES, isLocalPhoto } from '../../../lib/listingPhotoImage';

/** The main photo, sent with the page itself: it shows while the browser still loads the scripts and the listing. */
export default async function FirstPhoto({ photos }: { photos: Promise<string[]> }) {
  const src = (await photos)[0];
  return src ? <Image src={src} alt="" fill sizes={GALLERY_PHOTO_SIZES} unoptimized={isLocalPhoto(src)} loading="eager" fetchPriority="high" /> : null;
}

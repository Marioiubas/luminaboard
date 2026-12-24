/** Photographs of written pages: made small here, so that they travel on a school's connection. */
import { PHOTO_LIMITS, type ReadLine } from '@shared/photos';
import { t as tr } from '../../i18n';
import { request } from '../exam/examApi';

/** Any picture this browser can open, as a JPEG of at most `side` pixels. Drawing it again leaves out the place and time a phone writes in it. */
export async function smallPhoto(file: Blob): Promise<string> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(file);
  } catch {
    throw new Error(tr('This photo could not be opened. Take it again, or save it as JPEG.'));
  }
  try {
    for (const [side, quality] of [[PHOTO_LIMITS.side, 0.8], [PHOTO_LIMITS.side, 0.62], [1200, 0.55]] as const) {
      const k = Math.min(1, side / Math.max(picture.width, picture.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(picture.width * k));
      c.height = Math.max(1, Math.round(picture.height * k));
      const x = c.getContext('2d')!;
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(picture, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', quality);
      if ((url.length - 23) * 0.75 <= PHOTO_LIMITS.bytes * 0.8) return url;
    }
    throw new Error(tr('This photo is too large.'));
  } finally {
    picture.close();
  }
}

/** Homework that a teacher shared: its class's share of the AI is used, not the school's connection. */
export interface OfHomework { homework: string; shareToken?: string }

/** What is written in it. The photo is not kept on the server. */
export const readWork = (image: string, of?: OfHomework) => request<{ lines: ReadLine[] }>('/api/read-work', { image, ...of });

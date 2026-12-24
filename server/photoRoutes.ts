/** Taking a picture from a request and having it read, the same everywhere. */
import type { Request, Response } from 'express';
import { PHOTO_LIMITS } from '../shared/photos';
import { failAI } from './ai/failure';
import { readPhoto } from './ai/workReader';
import { jpegFrom } from './jpeg';

/** Something in our own words for each way it can fail. */
export const readingOf = async (res: Response, jpeg: Buffer, as: 'work' | 'page') => {
  try {
    const lines = await readPhoto(jpeg, as);
    if (!lines) res.status(503).json({ error: 'Lumina can’t read photos now. Type the text yourself.' });
    return lines;
  } catch (err) {
    failAI(res, 'reading a photo', err);
    return null;
  }
};
/** The picture somebody sent, or null when it was refused. */
export const pictureIn = (req: Request, res: Response): Buffer | null => {
  const jpeg = jpegFrom((req.body as { image?: unknown } | undefined)?.image, PHOTO_LIMITS.bytes);
  if (jpeg && jpeg !== 'big') return jpeg;
  res.status(jpeg === 'big' ? 413 : 400).json({ error: jpeg === 'big' ? 'This photo is too large.' : 'This photo could not be opened.' });
  return null;
};

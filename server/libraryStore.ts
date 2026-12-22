import { luminaDb } from './db';
import { Library } from './library';

/** Teachers' own files, searched page by page. */
export const library = new Library(luminaDb.rawHandle());

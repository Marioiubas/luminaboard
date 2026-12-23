import { luminaDb } from '../db';
import { ClassExams } from './classStore';

/** The papers given to classes, in the app's database. */
export const classExams = new ClassExams(luminaDb.rawHandle());

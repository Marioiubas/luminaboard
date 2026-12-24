import { luminaDb } from '../db';
import { ClassExams } from './classStore';
import { ReviewStore } from './reviewStore';

/** The papers given to classes, in the app's database. */
export const classExams = new ClassExams(luminaDb.rawHandle());
/** What teachers say of our questions. */
export const reviewStore = new ReviewStore(luminaDb.rawHandle());

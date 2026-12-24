import { luminaDb } from '../db';
import { gate } from './allowed';
import { ClassExams } from './classStore';
import { approvedIn } from './reviewRoutes';
import { ReviewStore } from './reviewStore';

/** The papers given to classes, in the app's database. */
export const classExams = new ClassExams(luminaDb.rawHandle());
/** What teachers say of our questions. */
export const reviewStore = new ReviewStore(luminaDb.rawHandle());
/** Which of them may be given. */
export const questionGate = gate(reviewStore, async (subjectId) => new Set((await approvedIn(reviewStore, subjectId)).keys()));

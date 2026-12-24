import { cloudSync, luminaDb } from '../db';
import { CloudPhotos, LocalPhotos, type PhotoStore } from '../photos';
import { gate } from './allowed';
import { ClassExams } from './classStore';
import { approvedBy, approvedIn } from './reviewRoutes';
import { ReviewStore } from './reviewStore';

/** The papers given to classes, in the app's database. */
export const classExams = new ClassExams(luminaDb.rawHandle());
let photoStore: PhotoStore | undefined;
/** Photographs of written answers. Asked for late: whether there is a cloud database is known once the server has started. */
export const photos = (): PhotoStore => {
  if (photoStore) return photoStore;
  const { direct } = cloudSync;
  return (photoStore = direct ? new CloudPhotos(direct) : new LocalPhotos(luminaDb.rawHandle()));
};
/** What teachers say of our questions. */
export const reviewStore = new ReviewStore(luminaDb.rawHandle());
/** Which of them may be given. */
export const questionGate = gate(reviewStore, async (subjectId, people) => approvedBy(await approvedIn(reviewStore, subjectId), people));

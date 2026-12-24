import { cloudSync, luminaDb } from '../db';
import { CloudPhotos, LocalPhotos, type PhotoStore } from '../photos';
import { gate } from './allowed';
import { ClassExams } from './classStore';
import { CloudTables, LocalTables, type ExamTables } from './classTables';
import { approvedBy, approvedIn } from './reviewRoutes';
import { ReviewStore } from './reviewStore';

const localTables = new LocalTables(luminaDb.rawHandle());
let cloudTables: CloudTables | undefined;
/** Asked for late: whether there is a cloud database is known once the server has started. */
const examTables = (): ExamTables => {
  const { direct } = cloudSync;
  if (!direct) return localTables;
  return (cloudTables ??= new CloudTables(direct, undefined, localTables));
};
/** The papers given to classes. */
export const classExams = new ClassExams(examTables);
/** Papers in this server's own file move to the cloud database. Called when the server has started; tried until it is done. */
export function movePapers(everyMs = 5000): void {
  if (!cloudSync.direct) return;
  const turn = async (): Promise<boolean> => {
    if (cloudSync.restorePending) return false;
    // Asked first: what the server before this one still saves while this runs belongs to the next turn.
    const last = !cloudSync.takingOver();
    const n = await (examTables() as CloudTables).moveOld();
    if (n) console.log(`[exams] ${n} paper(s) moved to the cloud database`);
    return last;
  };
  const again = () => void turn().catch((err: unknown) => {
    console.error('[exams] papers were not moved, trying again:', err instanceof Error ? err.message : err);
    return false;
  }).then((done) => { if (!done) setTimeout(again, everyMs).unref(); });
  again();
}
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

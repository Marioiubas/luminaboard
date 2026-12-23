/** Ιστορία του μεσαιωνικού και του νεότερου κόσμου, Β΄ Λυκείου (B-2044): terms, short questions, sources; made on the form of the in-school exams. */
import { schoolHistory, type Topic } from '../historyKit';
import { MIDDLE_AGES } from './historyBMiddle';
import { MODERN_TIMES } from './historyBModern';
import { SOURCES_B } from './historyBSources';

export const TOPICS_B: Topic[] = [...MIDDLE_AGES, ...MODERN_TIMES];
const made = schoolHistory('historyB', TOPICS_B, SOURCES_B);
export const planOfHistoryB = made.planOf;
export const HISTORY_B = made.parts;
export const HISTORY_B_TF = made.statements;
export const HISTORY_B_SINGLES = made.singles;
export const HISTORY_B_EXERCISES = made.exercises;

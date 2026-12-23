/** Ιστορία του αρχαίου κόσμου, Α΄ Λυκείου (A-2024): terms, short questions, sources; made on the form of the in-school exams. */
import { schoolHistory, type Topic } from '../historyKit';
import { EAST_AND_GREECE } from './historyAGreece';
import { ROME } from './historyARome';
import { SOURCES_A } from './historyASources';

export const TOPICS_A: Topic[] = [...EAST_AND_GREECE, ...ROME];
const made = schoolHistory('historyA', TOPICS_A, SOURCES_A);
export const planOfHistoryA = made.planOf;
export const HISTORY_A = made.parts;
export const HISTORY_A_TF = made.statements;
export const HISTORY_A_SINGLES = made.singles;
export const HISTORY_A_EXERCISES = made.exercises;

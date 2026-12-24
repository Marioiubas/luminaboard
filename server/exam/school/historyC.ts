/** Ιστορία του νεότερου και του σύγχρονου κόσμου, Γενικής Παιδείας Γ΄ Λυκείου (C-2068): terms, short questions, sources; made on the form of the in-school exams. */
import { schoolHistory, type Topic } from '../historyKit';
import { BETWEEN_WARS_AND_AFTER } from './historyCModern';
import { SOURCES_C } from './historyCSources';
import { NATIONS_AND_WAR } from './historyCWar';

export const TOPICS_C: Topic[] = [...NATIONS_AND_WAR, ...BETWEEN_WARS_AND_AFTER];
const made = schoolHistory('historyC', TOPICS_C, SOURCES_C);
export const planOfHistoryC = made.planOf;
export const HISTORY_C = made.parts;
export const HISTORY_C_TF = made.statements;
export const HISTORY_C_SINGLES = made.singles;
export const HISTORY_C_EXERCISES = made.exercises;

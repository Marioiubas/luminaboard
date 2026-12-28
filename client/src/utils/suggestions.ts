import type { BoardElement } from '@shared/types';
import { labsForLesson } from '@shared/books/labs';
import type { LessonChapter } from '@shared/books/types';
import { isOrganised } from '@shared/diagram/organise';
import { t } from '../i18n';

/** Greek without accents, lower case: subjects are typed by hand. */
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const BY_SUBJECT: Array<[RegExp, () => string[]]> = [
  [/μαθη|αλγεβρ|γεωμετρ|αναλυσ|στατιστ|math|algebra|geometry|calculus|statist/, () => [t('Lumina, bring the basics of functions from the book'), t('Lumina, draw an x and y axis'), t('Lumina, draw a circle with radius 3'), t('Lumina, write the quadratic formula')]],
  [/φυσικ|physic|mechanic|kinemat/, () => [t('Lumina, draw the forces on a box on an incline'), t('Lumina, open the collisions experiment'), t('Lumina, write the formula for kinetic energy')]],
  [/χημ|chem/, () => [t('Lumina, open the periodic table'), t('Lumina, draw the water molecule'), t('Lumina, balance hydrogen plus oxygen gives water')]],
  [/βιολ|biolog|cell/, () => [t('Lumina, compare mitosis and meiosis in a table'), t('Lumina, concept map about photosynthesis'), t('Lumina, show us how DNA is copied in pictures')]],
  [/πληροφορ|προγραμματ|αλγοριθμ|comput|program|algorithm|\bcs\b/, () => [t('Lumina, flowchart for finding the largest of three numbers'), t('Lumina, table with the steps of bubble sort for 5, 2, 8, 1'), t('Lumina, quick test')]],
  [/οικονομ|econom/, () => [t('Lumina, graph of supply and demand'), t('Lumina, bar chart: A 12, B 18, C 7'), t('Lumina, table with two goods and their prices')]],
  [/ιστορ|histor/, () => [t('Lumina, timeline of the Greek Revolution'), t('Lumina, table with causes and results'), t('Lumina, start a five minute timer')]],
  [/γλωσσ|λογοτεχν|αρχαι|λατιν|εκθεσ|literat|language|greek|latin/, () => [t('Lumina, table with two columns, for and against'), t('Lumina, concept map about friendship'), t('Lumina, start a five minute timer')]],
];

/** What fits the slide as it is now: how to begin on an empty one, what to do next with the last item. */
export function suggestionsFor(elements: BoardElement[], subject: string, lesson?: LessonChapter | null): string[] {
  // In a unit of the school book: its page, its experiment, notes that follow it.
  if (lesson && !elements.length) return [t('Lumina, bring the page of the book'), ...(labsForLesson(lesson).length ? [t('Lumina, bring an experiment for this unit')] : []), t('Lumina, notes from the book')];
  if (!elements.length) {
    const s = fold(subject || '');
    return (BY_SUBJECT.find(([re]) => re.test(s))?.[1] ?? (() => [t('Lumina, new slide called Cells'), t('Lumina, bar chart: A 12, B 18, C 7'), t('Lumina, start a five minute timer')]))();
  }
  const last = elements[elements.length - 1];
  if (last.kind === 'math') return [t('Lumina, solve it step by step'), t('Lumina, hide the solution'), t('Lumina, give them a similar exercise')];
  if (last.kind === 'diagram') {
    const { type } = last.spec;
    if (type === 'graph') return [t('Lumina, draw its derivative too'), t('Lumina, where does it cross the x axis?'), t('Lumina, draw the tangent at 1')];
    if (isOrganised(last.spec)) return [t('Lumina, make it bigger'), t('Lumina, hide it'), t('Lumina, quick test')];
    return [t('Lumina, make it bigger'), t('Lumina, two copies of the shape next to it'), t('Lumina, explain it in two lines')];
  }
  if (last.kind === 'shape') return [t('Lumina, two copies of the shape next to it'), t('Lumina, line up the shapes in a row'), t('Lumina, undo')];
  if (last.kind === 'text') return [t('Lumina, visualise what is written here'), t('Lumina, underline the title'), t('Lumina, quick test')];
  return [t('Lumina, tidy up the board'), t('Lumina, quick test'), t('Lumina, new slide called Cells')];
}

const KEY = 'lumina.suggestions';
export const suggestionsOn = () => {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
};
export const keepSuggestions = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // Private browsing: the choice holds until the page is closed.
  }
};

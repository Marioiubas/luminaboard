/**
 * Phase 24: how well each student knows each concept, what to teach next, and a study plan.
 *
 * Everything here is plain arithmetic on evidence the app already has (quiz answers, homework marks,
 * confusion pins, practice tests, flashcards). No AI call, so it is instant, free, and the same every
 * time. Old evidence counts less (half weight after a month), so a student who has improved shows it.
 */
import { CONCEPT_BY_ID, conceptName, nextConcepts, resolveConcept } from './concepts';

export type EvidenceSource = 'quiz' | 'homework' | 'paper' | 'confusion' | 'practice' | 'flashcard' | 'gap';

export interface LearningEvidence {
  /** Who it is about; empty for the whole class (e.g. a confusing slide). */
  student: string;
  /** The same person under any name (server/students.ts); absent for records with a name only. */
  studentId?: string;
  topic: string;
  /** 0 = wrong / lost … 1 = right / sure. */
  score: number;
  /** How much it counts (a homework answer counts more than a flashcard tap). */
  weight: number;
  at: number;
  source: EvidenceSource;
}

export type MasteryLevel = 'unknown' | 'struggling' | 'developing' | 'secure';

export interface ConceptMastery {
  conceptId: string;
  name: string;
  /** 0…1, the estimated share of questions on this they would get right. */
  mastery: number;
  /** How much evidence there is (weighted, after ageing). */
  evidence: number;
  level: MasteryLevel;
  lastSeen: number;
  prereqs: string[];
}

export interface StudentLearning {
  /** Their name, made different for students who share one. */
  student: string;
  id?: string;
  /** Other entries the teacher said are this student too. */
  includes?: Array<{ id: string; name: string }>;
  concepts: ConceptMastery[];
  /** Weighted average over concepts with evidence; null with none. */
  overall: number | null;
}

export interface ClassConcept extends ConceptMastery {
  struggling: string[];
  developing: string[];
  secure: string[];
}

export type TeachingMoveKind = 'prerequisite' | 'reteach' | 'small_group' | 'practice' | 'stretch';

export interface TeachingMove {
  kind: TeachingMoveKind;
  conceptId: string;
  /** The concept's name, for a quick check or a search. */
  topic: string;
  title: string;
  /** Why, in the lesson language. */
  reason: string;
  /** Students it is for (empty = the whole class). */
  students: string[];
  priority: number;
}

export interface ClassLearningReport {
  generatedAt: number;
  language: 'en' | 'el';
  students: StudentLearning[];
  concepts: ClassConcept[];
  moves: TeachingMove[];
  evidenceCount: number;
}

const DAY = 24 * 60 * 60 * 1000;
const HALF_LIFE_DAYS = 30;
/** Below this much evidence we say "not enough to tell". */
const MIN_EVIDENCE = 0.9;

export function levelOf(mastery: number, evidence: number): MasteryLevel {
  if (evidence < MIN_EVIDENCE) return 'unknown';
  if (mastery < 0.5) return 'struggling';
  if (mastery < 0.75) return 'developing';
  return 'secure';
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/**
 * Mastery per concept for one set of evidence: a Beta estimate starting from "no idea" (1 right,
 * 1 wrong), with each piece of evidence added at its weight × age decay.
 */
export function estimateMastery(evidence: LearningEvidence[], now = Date.now(), lang: 'en' | 'el' = 'el'): ConceptMastery[] {
  const acc = new Map<string, { a: number; b: number; n: number; last: number; name: string; prereqs: string[] }>();
  for (const e of evidence) {
    if (!e.topic?.trim()) continue;
    const concept = resolveConcept(e.topic, lang);
    const ageDays = Math.max(0, (now - e.at) / DAY);
    const w = Math.max(0, e.weight) * Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
    if (w <= 0) continue;
    const s = clamp01(e.score);
    const cur = acc.get(concept.id) ?? { a: 1, b: 1, n: 0, last: 0, name: concept.name, prereqs: concept.prereqs };
    cur.a += w * s;
    cur.b += w * (1 - s);
    cur.n += w;
    cur.last = Math.max(cur.last, e.at);
    acc.set(concept.id, cur);
  }
  return [...acc.entries()]
    .map(([conceptId, v]) => {
      const mastery = v.a / (v.a + v.b);
      return {
        conceptId,
        name: v.name,
        mastery: Math.round(mastery * 1000) / 1000,
        evidence: Math.round(v.n * 100) / 100,
        level: levelOf(mastery, v.n),
        lastSeen: v.last,
        prereqs: v.prereqs,
      };
    })
    .sort((x, y) => x.mastery - y.mastery);
}

function overallOf(concepts: ConceptMastery[]): number | null {
  const known = concepts.filter((x) => x.level !== 'unknown');
  if (!known.length) return null;
  const w = known.reduce((s, x) => s + x.evidence, 0);
  return Math.round((known.reduce((s, x) => s + x.mastery * x.evidence, 0) / w) * 1000) / 1000;
}

const L = {
  en: {
    prerequisite: (c: string, p: string) => `Several students are stuck on ${c}, and ${p} (which it builds on) is shaky too. Revisit ${p} first.`,
    reteach: (c: string, n: number, t: number) => `${n} of ${t} students are struggling with ${c}. Re-teach it with a new example.`,
    small_group: (c: string, n: number) => `${n === 1 ? 'One student still finds' : `${n} students still find`} ${c} hard while the rest have it. Work with ${n === 1 ? 'them one-to-one' : 'them in a small group'}.`,
    practice: (c: string) => `The class is getting there with ${c}. A short practice round will make it stick.`,
    stretch: (c: string, nx: string) => `The class is secure on ${c}. Ready to move on to ${nx}.`,
    titles: {
      prerequisite: (p: string) => `Revisit ${p}`,
      reteach: (c: string) => `Re-teach ${c}`,
      small_group: (c: string) => `Small group: ${c}`,
      practice: (c: string) => `Practice ${c}`,
      stretch: (c: string) => `Next: ${c}`,
    },
  },
  el: {
    prerequisite: (c: string, p: string) => `Αρκετοί μαθητές δυσκολεύονται στο «${c}» και η βάση του, «${p}», δεν είναι σταθερή. Ξαναδείτε πρώτα το «${p}».`,
    reteach: (c: string, n: number, t: number) => `${n} από ${t} μαθητ${t === 1 ? 'ή' : 'ές'} δυσκολεύ${n === 1 ? 'εται' : 'ονται'} στο «${c}». Εξηγήστε το ξανά με νέο παράδειγμα.`,
    small_group: (c: string, n: number) => (n === 1 ? `Ένας μαθητής δυσκολεύεται ακόμη στο «${c}», ενώ οι υπόλοιποι το έχουν κατακτήσει. Δουλέψτε μαζί του ατομικά.` : `${n} μαθητές δυσκολεύονται ακόμη στο «${c}», ενώ οι υπόλοιποι το έχουν κατακτήσει. Δουλέψτε μαζί τους σε μικρή ομάδα.`),
    practice: (c: string) => `Η τάξη πλησιάζει στο «${c}». Μια σύντομη εξάσκηση θα το εδραιώσει.`,
    stretch: (c: string, nx: string) => `Η τάξη έχει κατακτήσει το «${c}». Είστε έτοιμοι για το «${nx}».`,
    titles: {
      prerequisite: (p: string) => `Επανάληψη: ${p}`,
      reteach: (c: string) => `Ξανά: ${c}`,
      small_group: (c: string) => `Μικρή ομάδα: ${c}`,
      practice: (c: string) => `Εξάσκηση: ${c}`,
      stretch: (c: string) => `Επόμενο: ${c}`,
    },
  },
};

/** The class picture: each student's concepts, the class view of each concept, and what to do next. */
export function buildClassReport(evidence: LearningEvidence[], opts: { now?: number; lang?: 'en' | 'el' } = {}): ClassLearningReport {
  const now = opts.now ?? Date.now();
  const lang = opts.lang ?? 'el';
  const names = [...new Set(evidence.map((e) => e.student.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const students: StudentLearning[] = names.map((student) => {
    const concepts = estimateMastery(evidence.filter((e) => e.student.trim() === student), now, lang);
    return { student, concepts, overall: overallOf(concepts) };
  });

  const classMastery = estimateMastery(evidence, now, lang);
  // Whole-class signals (a confusing slide, no student) count toward the class view only.
  const concepts: ClassConcept[] = classMastery.map((cm) => {
    const by = (lvl: MasteryLevel) => students.filter((s) => s.concepts.find((x) => x.conceptId === cm.conceptId)?.level === lvl).map((s) => s.student);
    return { ...cm, struggling: by('struggling'), developing: by('developing'), secure: by('secure') };
  });

  const moves: TeachingMove[] = [];
  const T = L[lang];
  const total = Math.max(1, names.length);
  const byId = new Map(concepts.map((x) => [x.conceptId, x]));
  const shaky = (id: string) => {
    const p = byId.get(id);
    return p ? p.level === 'struggling' || (p.level === 'developing' && p.mastery < 0.6) : false;
  };
  const covered = new Set<string>();
  for (const cc of concepts) {
    const strugglingShare = names.length ? cc.struggling.length / total : cc.level === 'struggling' ? 1 : 0;
    const weak = cc.level === 'struggling' || strugglingShare >= 0.34;
    if (weak) {
      const pre = cc.prereqs.find(shaky);
      if (pre && !covered.has(`pre:${pre}`)) {
        covered.add(`pre:${pre}`);
        const pn = byId.get(pre)?.name ?? conceptName(pre, lang);
        moves.push({ kind: 'prerequisite', conceptId: pre, topic: pn, title: T.titles.prerequisite(pn), reason: T.prerequisite(cc.name, pn), students: cc.struggling, priority: 100 - cc.mastery * 50 });
      } else {
        moves.push({ kind: 'reteach', conceptId: cc.conceptId, topic: cc.name, title: T.titles.reteach(cc.name), reason: T.reteach(cc.name, cc.struggling.length || names.length, names.length || 1), students: cc.struggling, priority: 90 - cc.mastery * 50 });
      }
    } else if (cc.struggling.length > 0) {
      moves.push({ kind: 'small_group', conceptId: cc.conceptId, topic: cc.name, title: T.titles.small_group(cc.name), reason: T.small_group(cc.name, cc.struggling.length), students: cc.struggling, priority: 70 - cc.mastery * 30 });
    } else if (cc.level === 'developing') {
      moves.push({ kind: 'practice', conceptId: cc.conceptId, topic: cc.name, title: T.titles.practice(cc.name), reason: T.practice(cc.name), students: cc.developing, priority: 50 - cc.mastery * 20 });
    }
  }
  // Stretch: the strongest secure concept whose next step has not been seen yet.
  const secure = concepts.filter((x) => x.level === 'secure' && CONCEPT_BY_ID.has(x.conceptId)).sort((a, b) => b.mastery - a.mastery);
  for (const sc of secure) {
    const nx = nextConcepts(sc.conceptId).find((id) => !byId.has(id));
    if (!nx) continue;
    const nn = conceptName(nx, lang);
    moves.push({ kind: 'stretch', conceptId: nx, topic: nn, title: T.titles.stretch(nn), reason: T.stretch(sc.name, nn), students: [], priority: 20 });
    break;
  }
  moves.sort((a, b) => b.priority - a.priority);
  return { generatedAt: now, language: lang, students, concepts, moves: moves.slice(0, 6), evidenceCount: evidence.length };
}

// ── Study plans ──

export type StudyTaskKind = 'flashcards' | 'learn' | 'practice' | 'check';

export interface StudyTask {
  kind: StudyTaskKind;
  conceptId?: string;
  title: string;
  minutes: number;
  why: string;
}

export interface StudyPlanDay {
  day: number;
  /** yyyy-mm-dd */
  date: string;
  minutes: number;
  tasks: StudyTask[];
}

export interface StudyPlan {
  generatedAt: number;
  days: StudyPlanDay[];
  /** Concepts the plan works on, in order. */
  focus: Array<{ conceptId: string; name: string; level: MasteryLevel; mastery: number }>;
}

const P = {
  en: {
    flashcards: (n: number) => `Review ${n} due flashcard${n === 1 ? '' : 's'}`,
    flashWhy: 'Spaced review keeps what you already learnt.',
    learn: (c: string) => `Go over ${c} again`,
    learnWhy: (c: string, pre: boolean) => (pre ? `${c} is what the harder topics build on.` : `${c} is your weakest topic right now.`),
    practice: (c: string) => `Practise ${c}`,
    practiceWhy: 'Working problems turns understanding into a skill.',
    check: (c: string) => `Quick check: ${c}`,
    checkWhy: 'A few days later, test yourself to see if it stuck.',
    rest: 'Mixed revision of everything so far',
    restWhy: 'Nothing urgent: keep it fresh.',
  },
  el: {
    flashcards: (n: number) => `Επανάληψη ${n} κάρτ${n === 1 ? 'ας' : 'ών'}`,
    flashWhy: 'Η επανάληψη σε διαστήματα κρατά ό,τι έχεις ήδη μάθει.',
    learn: (c: string) => `Ξαναδιάβασε: ${c}`,
    learnWhy: (c: string, pre: boolean) => (pre ? `Το «${c}» είναι η βάση για τα δυσκολότερα.` : `Το «${c}» είναι αυτή τη στιγμή το πιο αδύναμο σημείο σου.`),
    practice: (c: string) => `Ασκήσεις: ${c}`,
    practiceWhy: 'Λύνοντας ασκήσεις, η κατανόηση γίνεται δεξιότητα.',
    check: (c: string) => `Γρήγορος έλεγχος: ${c}`,
    checkWhy: 'Λίγες μέρες μετά, έλεγξε αν το θυμάσαι.',
    rest: 'Γενική επανάληψη όλων',
    restWhy: 'Τίποτα επείγον: κράτα τα φρέσκα.',
  },
};

const isoDate = (t: number) => new Date(t).toISOString().slice(0, 10);

/**
 * A day-by-day plan: weakest concepts first, but a shaky prerequisite comes before what builds on it;
 * each concept is learnt, practised the next day, and checked three days later.
 */
export function buildStudyPlan(
  concepts: ConceptMastery[],
  opts: { days?: number; minutesPerDay?: number; dueFlashcards?: number; now?: number; lang?: 'en' | 'el' } = {}
): StudyPlan {
  const days = Math.min(14, Math.max(1, Math.round(opts.days ?? 7)));
  const budget = Math.min(180, Math.max(10, Math.round(opts.minutesPerDay ?? 30)));
  const now = opts.now ?? Date.now();
  const lang = opts.lang ?? 'el';
  const T = P[lang];
  const byId = new Map(concepts.map((x) => [x.conceptId, x]));

  // Order: weak concepts by mastery, each preceded by any weak or untested prerequisite on the map.
  const weak = concepts.filter((x) => x.level === 'struggling' || x.level === 'developing').sort((a, b) => a.mastery - b.mastery);
  const order: Array<{ id: string; name: string; pre: boolean }> = [];
  const seen = new Set<string>();
  const push = (id: string, pre: boolean) => {
    if (seen.has(id)) return;
    seen.add(id);
    order.push({ id, name: byId.get(id)?.name ?? conceptName(id, lang), pre });
  };
  for (const w of weak) {
    for (const p of w.prereqs) {
      const pm = byId.get(p);
      if (pm && (pm.level === 'struggling' || pm.level === 'developing')) push(p, true);
    }
    push(w.conceptId, false);
  }

  const plan: StudyPlanDay[] = Array.from({ length: days }, (_, i) => ({ day: i + 1, date: isoDate(now + i * DAY), minutes: 0, tasks: [] }));
  const add = (d: number, task: StudyTask) => {
    if (d >= days) return false;
    const day = plan[d];
    if (day.minutes + task.minutes > budget && day.tasks.length) return false;
    day.tasks.push(task);
    day.minutes += task.minutes;
    return true;
  };

  let due = Math.max(0, Math.round(opts.dueFlashcards ?? 0));
  for (let d = 0; d < days && due > 0; d += 1) {
    const n = Math.min(due, 20);
    add(d, { kind: 'flashcards', title: T.flashcards(n), minutes: Math.max(5, Math.ceil(n / 2)), why: T.flashWhy });
    due -= n;
  }

  let start = 0;
  for (const item of order) {
    const learnMin = Math.min(20, Math.max(10, Math.round(budget * 0.5)));
    const practiceMin = Math.min(20, Math.max(10, Math.round(budget * 0.4)));
    let d = start;
    while (d < days && !add(d, { kind: 'learn', conceptId: item.id, title: T.learn(item.name), minutes: learnMin, why: T.learnWhy(item.name, item.pre) })) d += 1;
    if (d >= days) break;
    let dp = d + 1;
    while (dp < days && !add(dp, { kind: 'practice', conceptId: item.id, title: T.practice(item.name), minutes: practiceMin, why: T.practiceWhy })) dp += 1;
    let dc = d + 3;
    while (dc < days && !add(dc, { kind: 'check', conceptId: item.id, title: T.check(item.name), minutes: 5, why: T.checkWhy })) dc += 1;
    // Two new concepts can share a day when the budget allows; otherwise move on a day.
    start = plan[d].minutes + learnMin <= budget ? d : d + 1;
  }
  for (const day of plan) {
    if (!day.tasks.length) {
      day.tasks.push({ kind: 'practice', title: T.rest, minutes: Math.min(budget, 15), why: T.restWhy });
      day.minutes = Math.min(budget, 15);
    }
  }
  return {
    generatedAt: now,
    days: plan,
    focus: order.map((o) => {
      const m = byId.get(o.id);
      return { conceptId: o.id, name: o.name, level: m?.level ?? 'unknown', mastery: m?.mastery ?? 0 };
    }),
  };
}

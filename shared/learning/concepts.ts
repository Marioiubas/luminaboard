/**
 * Phase 24: the concept map behind learning intelligence.
 *
 * A small, hand-checked map of the Greek Λύκειο physics and maths syllabus: each concept, the words
 * teachers and the AI use for it (Greek and English), and what it builds on. Topics that are not on
 * the map still work: they become their own concept with no prerequisites, so nothing is lost.
 */

export interface Concept {
  id: string;
  subject: 'physics' | 'maths' | 'other';
  name: { en: string; el: string };
  /** Words that point to this concept, folded (lower case, no accents). Longer, more specific first. */
  aliases: string[];
  /** Concepts a student needs first. */
  prereqs: string[];
}

const c = (id: string, subject: Concept['subject'], en: string, el: string, aliases: string[], prereqs: string[] = []): Concept => ({
  id,
  subject,
  name: { en, el },
  aliases,
  prereqs,
});

export const CONCEPTS: Concept[] = [
  // ── Maths ──
  c('m.algebra', 'maths', 'Equations and algebra', 'Εξισώσεις και άλγεβρα', ['εξισωσ', 'equation', 'algebra', 'αλγεβρ', 'ανισωσ', 'inequalit']),
  c('m.functions', 'maths', 'Functions', 'Συναρτήσεις', ['συναρτησ', 'function', 'πεδιο ορισμου', 'domain'], ['m.algebra']),
  c('m.linear', 'maths', 'Linear functions', 'Γραμμική συνάρτηση', ['γραμμικη συναρτ', 'linear function', 'ευθεια', 'κλιση', 'slope', 'straight line'], ['m.functions']),
  c('m.quadratic', 'maths', 'Quadratics', 'Τριώνυμο και παραβολή', ['τριωνυμ', 'παραβολ', 'quadratic', 'parabola', 'διακρινουσ', 'discriminant'], ['m.functions', 'm.algebra']),
  c('m.trig', 'maths', 'Trigonometry', 'Τριγωνομετρία', ['τριγωνομετρ', 'trigonometr', 'ημιτον', 'συνημιτον', 'εφαπτομεν', 'sine', 'cosine', 'tangent', 'ημ ', 'συν '], ['m.functions']),
  c('m.explog', 'maths', 'Exponentials and logarithms', 'Εκθετική και λογάριθμος', ['λογαριθμ', 'logarithm', 'εκθετικ', 'exponential'], ['m.functions']),
  c('m.sequences', 'maths', 'Sequences and progressions', 'Πρόοδοι', ['προοδ', 'ακολουθ', 'sequence', 'progression', 'arithmetic series', 'geometric series'], ['m.algebra']),
  c('m.vectors', 'maths', 'Vectors', 'Διανύσματα', ['διανυσμ', 'vector', 'εσωτερικο γινομενο', 'dot product'], ['m.trig']),
  c('m.limits', 'maths', 'Limits', 'Όρια', ['ορια', 'οριο ', 'limit'], ['m.functions']),
  c('m.continuity', 'maths', 'Continuity', 'Συνέχεια', ['συνεχει', 'continuit', 'bolzano', 'ενδιαμεσων τιμων'], ['m.limits']),
  c('m.derivative', 'maths', 'Derivatives', 'Παράγωγοι', ['παραγωγ', 'derivativ', 'differentiat', 'ρυθμος μεταβολ', 'rate of change'], ['m.limits']),
  c('m.monotonic', 'maths', 'Monotonicity and extrema', 'Μονοτονία και ακρότατα', ['μονοτον', 'ακροτατ', 'μεγιστ', 'ελαχιστ', 'monoton', 'extrema', 'maximum', 'minimum'], ['m.derivative']),
  c('m.integral', 'maths', 'Integrals', 'Ολοκληρώματα', ['ολοκληρωμ', 'integral', 'αρχικη συναρτ', 'antiderivativ', 'εμβαδον χωριου', 'area under'], ['m.derivative']),

  // ── Physics ──
  c('p.units', 'physics', 'Units and measurement', 'Μονάδες και μετρήσεις', ['μοναδ', 'si unit', 'units', 'μετατροπ', 'conversion'], []),
  c('p.vectors', 'physics', 'Vectors in physics', 'Διανυσματικά μεγέθη', ['διανυσματικ', 'αναλυση δυναμ', 'components', 'συνισταμεν', 'resultant'], ['m.trig']),
  c('p.kinematics', 'physics', 'Velocity and displacement', 'Ταχύτητα και μετατόπιση', ['μετατοπισ', 'displacement', 'ταχυτητ', 'velocity', 'speed', 'κινηματικ', 'kinematic'], ['p.units']),
  c('p.uniform', 'physics', 'Uniform motion', 'Ευθύγραμμη ομαλή κίνηση', ['ευθυγραμμη ομαλη', 'ομαλη κινησ', 'uniform motion', 'constant velocity'], ['p.kinematics', 'm.linear']),
  c('p.acceleration', 'physics', 'Accelerated motion', 'Ομαλά επιταχυνόμενη κίνηση', ['επιταχυν', 'επιβραδυν', 'accelerat', 'deceleration', 'suvat'], ['p.uniform']),
  c('p.freefall', 'physics', 'Free fall', 'Ελεύθερη πτώση', ['ελευθερη πτωσ', 'free fall', 'πτωση σωματ'], ['p.acceleration']),
  c('p.projectile', 'physics', 'Projectile motion', 'Βολές', ['οριζοντια βολ', 'πλαγια βολ', 'βολη', 'βολες', 'projectile', 'horizontal launch', 'trajector', 'τροχια'], ['p.freefall', 'p.vectors']),
  c('p.newton', 'physics', "Newton's laws", 'Νόμοι του Νεύτωνα', ['νευτων', 'newton', 'νομοι κινησ', 'δυναμ', 'force', 'αδρανει', 'inertia', 'f=ma', 'f = ma'], ['p.acceleration', 'p.vectors']),
  c('p.friction', 'physics', 'Friction', 'Τριβή', ['τριβ', 'friction', 'συντελεστης τριβ'], ['p.newton']),
  c('p.circular', 'physics', 'Circular motion', 'Κυκλική κίνηση', ['κυκλικη κινησ', 'circular motion', 'κεντρομολ', 'centripetal', 'γωνιακη ταχυτ', 'angular velocity'], ['p.newton']),
  c('p.energy', 'physics', 'Work and energy', 'Έργο και ενέργεια', ['εργο', 'ενεργει', 'work', 'energy', 'κινητικη', 'kinetic', 'δυναμικη ενεργ', 'potential energy', 'ισχυς', 'power'], ['p.newton']),
  c('p.conservation', 'physics', 'Conservation of energy', 'Διατήρηση της ενέργειας', ['διατηρηση της μηχαν', 'διατηρηση ενεργ', 'αδμε', 'conservation of energy', 'mechanical energy', 'θμκε', 'θεωρημα μεταβολης'], ['p.energy']),
  c('p.momentum', 'physics', 'Momentum', 'Ορμή', ['ορμη', 'ορμης', 'momentum', 'impulse', 'ωθησ'], ['p.newton']),
  c('p.collisions', 'physics', 'Collisions', 'Κρούσεις', ['κρουσ', 'collision', 'πλαστικη', 'ελαστικη'], ['p.momentum', 'p.conservation']),
  c('p.oscillation', 'physics', 'Oscillations', 'Ταλαντώσεις', ['ταλαντωσ', 'oscillat', 'harmonic', 'αρμονικ', 'ελατηρι', 'spring', 'εκκρεμ', 'pendulum'], ['p.circular', 'p.energy', 'm.trig']),
  c('p.waves', 'physics', 'Waves', 'Κύματα', ['κυμα', 'κυματ', 'wave', 'μηκος κυματ', 'wavelength', 'συμβολ', 'interference', 'στασιμ', 'standing wave'], ['p.oscillation']),
  c('p.charge', 'physics', 'Charge and Coulomb’s law', 'Φορτίο και νόμος του Coulomb', ['coulomb', 'φορτι', 'charge', 'ηλεκτρισ'], ['p.newton']),
  c('p.efield', 'physics', 'Electric field', 'Ηλεκτρικό πεδίο', ['ηλεκτρικο πεδι', 'electric field', 'ενταση πεδι', 'δυναμικο', 'potential difference', 'ταση'], ['p.charge', 'p.energy']),
  c('p.current', 'physics', 'Current and Ohm’s law', 'Ρεύμα και νόμος του Ohm', ['ρευμα', 'current', 'ohm', 'αντισταση', 'resistance', 'ενταση ρευμ'], ['p.efield']),
  c('p.circuits', 'physics', 'Circuits', 'Κυκλώματα', ['κυκλωμα', 'circuit', 'σε σειρα', 'παραλληλ', 'series', 'parallel', 'kirchhoff'], ['p.current']),
];

export const CONCEPT_BY_ID = new Map(CONCEPTS.map((x) => [x.id, x]));

export const foldText = (v: string) =>
  ` ${v
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ς/g, 'σ')
    .replace(/[^\p{L}\p{N}=+]+/gu, ' ')
    .trim()} `;

const ALIASES = CONCEPTS.flatMap((x) => x.aliases.map((a) => ({ concept: x, alias: foldText(a).trim(), spaced: a.endsWith(' ') })))
  .sort((a, b) => b.alias.length - a.alias.length);

/** A stable id for a topic that is not on the map. */
export function topicConceptId(topic: string): string {
  return `t.${foldText(topic).trim().replace(/\s+/g, '-').slice(0, 60) || 'general'}`;
}

/** The map concept a topic is about, or null. The longest matching alias wins. */
export function matchConcept(topic: string): Concept | null {
  const text = foldText(topic);
  if (!text.trim()) return null;
  for (const { concept, alias, spaced } of ALIASES) {
    if (!alias) continue;
    // Short words need a word boundary in front ("ορια" must not match "θεωρια").
    const needle = alias.length <= 4 || spaced ? ` ${alias}${spaced ? ' ' : ''}` : alias;
    if (text.includes(needle)) return concept;
  }
  return null;
}

export interface ResolvedConcept {
  id: string;
  name: string;
  prereqs: string[];
  onMap: boolean;
}

/** The concept for a topic: on the map when it matches, otherwise its own. */
export function resolveConcept(topic: string, lang: 'en' | 'el' = 'el'): ResolvedConcept {
  const hit = matchConcept(topic);
  if (hit) return { id: hit.id, name: hit.name[lang], prereqs: hit.prereqs, onMap: true };
  const name = topic.trim().replace(/\s+/g, ' ').slice(0, 80) || (lang === 'el' ? 'Γενικά' : 'General');
  return { id: topicConceptId(topic), name, prereqs: [], onMap: false };
}

export function conceptName(id: string, lang: 'en' | 'el' = 'el', fallback?: string): string {
  return CONCEPT_BY_ID.get(id)?.name[lang] ?? fallback ?? id;
}

/** Every concept a concept builds on, nearest first (no repeats). */
export function prerequisiteChain(id: string): string[] {
  const out: string[] = [];
  const queue = [...(CONCEPT_BY_ID.get(id)?.prereqs ?? [])];
  while (queue.length) {
    const next = queue.shift()!;
    if (out.includes(next)) continue;
    out.push(next);
    queue.push(...(CONCEPT_BY_ID.get(next)?.prereqs ?? []));
  }
  return out;
}

/** Concepts that build directly on this one. */
export function nextConcepts(id: string): string[] {
  return CONCEPTS.filter((x) => x.prereqs.includes(id)).map((x) => x.id);
}

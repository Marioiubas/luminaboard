import { isInformatics } from '../../shared/informatics';
import { isProgram, loud, mendGlossa, runProgram, startsFromZero, tidyProgram, valueTable, withLoop, type Given, type ProgramLang, type ProgramRun } from '../../shared/lab/program';
import { evenNames, logicalRead, nameTwice, ownTitle, realInWhole, renamed, rightTypes, shortDeclarations, usedOnly, givenOnly, vagueNames, variablesOf } from '../../shared/lab/programNames';
import type { DiagramElement, RoomState, TextElement, VoiceAction } from '../../shared/types';
import { currentAIContext } from '../aiContext';
import { NAMES_PROMPT, PROGRAM_CHECK_PROMPT, PROGRAM_PROMPT } from '../prompts/liveLesson';
import { slideWords } from './boardWriter';
import { askedInEnglish, asksClearNames, renameSaid, showsMessage, usualOrder } from './programAsked';
import { fields, list, text } from './jsonSchema';
import { layoutSpec } from './diagramEngine';
import { organiseStep } from './organiseStep';
import { runConfiguredJsonAI } from './providerRunner';
import { ARRAY_DEFINED, ARRAY_FACTS, ARRAY_LIST_TABLE, DIFFER_ARRAY_LIST, arrayLines, cellRule, exerciseRule, solutionRule, withPlace } from './arraysAndLists';
import { arraySteps, pileHolds } from './arraySteps';
import { arrayProgram, everyArray } from './readyArrays';
import { commandForm, everyReady, readInArray, readyProgram, validCheck, written, type ProgramForm } from './readyPrograms';
import { exactTitle } from '../../shared/diagram/exact';
import { foldedWithDigits } from './spokenNumbers';
import { foldGreek } from './voiceRulesEl';
import { schoolTerms } from './schoolTerms';
import { commandInWords, commandOf, exampleOf, valueOfWords } from './programWords';

/**
 * «Πληροφορική» on the board: programs written with their lines set in, the form of each command,
 * the lists every lesson needs, and, for a program on the slide, its «πίνακας τιμών» and what it
 * writes, worked out by running it. A program the AI writes is run before the class sees it.
 */
type Pointed = { touchedId?: string; selectedIds?: string[]; lab?: unknown };

const said = (raw: string): string => foldedWithDigits(raw).replace(/(?<=^|\s)(καν|γραψ|βαλ|φτιαξ|τρεξ|δειξ|αλλαξ)['’ʼ΄´`]\s*(?=τ)/g, '$1ε ').replace(/[«»"“”;:!?·]+|[.,]+(?!\d)|(?<!\d)[.,]+/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^(?:(?:λουμινα|lumina|παρακαλω|ελα|μπορεισ να|θελω να|θα ηθελα να) )+/, '').replace(/ (?:στον πινακα|στη διαφανεια|παρακαλω)$/, '');
const DO = '(?:γραψ(?:ε|εισ|τε)|βαλ(?:ε|εισ)|δειξ(?:ε|εισ)|φτιαξ(?:ε|εισ)|δωσ(?:ε|εισ)|φερ(?:ε|εισ)|καν(?:ε|εισ)|ξαναγραψ(?:ε|εισ)|υλοποιησ(?:ε|εισ)|αναπτυξ(?:ε|εισ)|διατυπωσε|σημειωσε)(?: (?:μου|μασ|τουσ))? ';
const NOUN = '(?:αλγοριθμο|προγραμμα|κωδικα|ψευδοκωδικα)';
const VERB = new RegExp(`^${DO}`), ASKED = new RegExp(`^${DO}(?:εναν? |τον |το |ενα )?(?:απλο |μικρο |αντιστοιχο |ιδιο |συντομο )*(${NOUN})(?: |$)`);


/** The program meant: the one touched, else the last one written on the slide. */
export function programOnSlide(room: RoomState, pointed: Pointed = {}): TextElement | undefined {
  const all = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((el): el is TextElement => el.kind === 'text' && (el.code ? el.code === 'python' || isProgram(el.text) : isProgram(el.text)));
  return all.find((el) => pointed.selectedIds?.includes(el.id)) ?? all.find((el) => el.id === pointed.touchedId) ?? all[all.length - 1];
}

function formOf(t: string): ProgramForm | null {
  if (/python|παιθον|πυθον|παιτον/.test(t)) return 'python';
  if (/ψευδογλωσσα|ψευδοκωδικα/.test(t)) return 'algorithm';
  return /(?:σε|στη|τησ) γλωσσα(?:σ)?(?= |$)/.test(t) ? 'program' : null;
}
const LANG = / ?(?:σε|στη|στην|με|τησ) (?:γλωσσα (?:προγραμματισμου )?)?(?:python|παιθον|πυθον|παιτον|ψευδογλωσσα|ψευδοκωδικα|γλωσσασ?)(?= |$)/g;

/** «Που διαβάζει δύο αριθμούς και εμφανίζει τον μεγαλύτερο» → «τον μεγαλυτερο απο 2 αριθμουσ». */
function topicOf(rest: string): string {
  const FIND = '(?:βρισκει|βρει|υπολογιζει|υπολογισει|εμφανιζει|εμφανισει|τυπωνει|τυπωσει|γραφει|γραψει|ελεγχει|ελεγξει|δινει|δειχνει|λεει|εντοπιζει|επιστρεφει)';
  let t = rest.replace(LANG, '').replace(/\s+/g, ' ').trim().replace(/^(?:που (?:να |θα )?|ο οποιοσ (?:να |θα )?|το οποιο (?:να |θα )?|για να |για |ωστε να |να )/, '');
  const read = new RegExp(`^(?:διαβαζει|διαβασει|δεχεται|παιρνει|ζηταει) (\\d+|εναν?|ν|n) (?:ακεραι(?:ο|ουσ) |πραγματικ(?:ο|ουσ) |θετικ(?:ο|ουσ) )?(αριθμ(?:ο|ουσ)|βαθμ(?:ουσ)) και (?:να |θα |μετα )?${FIND}(?: στο τελοσ)? (.+?)(?: τουσ| απο αυτουσ| απο τουσ 2)?$`).exec(t);
  if (read) t = /^(?:1|εναν?)$/.test(read[1]) ? read[3] : `${read[3]} απο ${read[1]} ${read[2]}`;
  return t.replace(new RegExp(`^${FIND} `), '').replace(/^(?:την |τον |τη )?(?:ευρεση|υπολογισμο|εμφανιση) (?=τ)/, '').trim();
}

/** What a sentence says goes in: «με είσοδο 5 και 8», «για Ν = 4». */
function givenIn(t: string): Given {
  const numbers = (/(?: για| με) (.*)$/.exec(t)?.[1].match(/(?<![\p{L}\d])-?\d+(?:\.\d+)?/gu) ?? []);
  return numbers.length > 1 ? { numbers, list: numbers } : { numbers };
}

/** What it wrote, or why it stopped, in the class's words. */
const wrote = (run: ProgramRun): string => {
  const out = run.result.output, all = out.every((l) => l.length < 12) && out.length > 3 ? out.join(', ') : out.join('\n');
  return all.length > 420 ? `${all.slice(0, 400)}…` : all;
};
const whichInput = (run: ProgramRun): string => {
  const given = run.input.length ? run.input : [];
  return given.length ? given.slice(0, 14).join(', ') + (given.length > 14 ? ' …' : '') : '';
};

/** «Δεδομένα» as they were filled in: «Ν = 5», «Α = 5, 8, 3». */
function dataSaid(run: ProgramRun): string {
  const lines = run.source.split('\n').map((l) => /^\s*([\p{L}_][\p{L}\p{N}_]*)(\[[^\]]*\])? <- (-?[\d.]+|'[^']*')$/u.exec(l));
  return run.data.map((name) => `${name} = ${lines.filter((m) => m?.[1] === name).map((m) => m![3]).join(', ')}\n`).join('');
}

/** How many times each loop goes round. */
function turns(run: ProgramRun): string {
  const lines = run.source.split('\n'), out: string[] = [];
  lines.forEach((line, i) => {
    const first = line.trim().normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().split(/\s/)[0], mine = run.result.events.filter((e) => e.line === i + 1);
    // «Για» gives its variable a value once for each turn; «Όσο» goes round when its condition holds; the last loop checks once a turn.
    const n = first === 'ΓΙΑ' ? mine.filter((e) => Object.keys(e.set).length).length : first === 'ΟΣΟ' ? mine.filter((e) => e.test).length : first === 'ΜΕΧΡΙΣ_ΟΤΟΥ' ? mine.filter((e) => e.test !== undefined).length : null;
    if (n !== null) out.push(`«${line.trim()}»: ${n} ${n === 1 ? 'φορά' : 'φορές'}`);
  });
  return out.join('\n');
}

const NO_PROGRAM: VoiceAction = { kind: 'none', reply: 'There is no program on this slide yet.' };
const STOPPED = (run: ProgramRun): string => { const e = run.result.error!, line = run.lineOf[e.line - 1] ?? e.line; return `Γραμμή ${line}: ${e.message}`; };

const ITS = `(?: (?:του|για τον|για το|τον|το|ο|αυτ(?:ου|οσ|ο) (?:του|ο|το)) (?:${NOUN}|αλγοριθμου|αλγοριθμοσ|προγραμματοσ))?`, AT_SIDE = '(?: (?:διπλα|απο διπλα|δεξια|στα δεξια|απο κατω))?';
const WITH = '(?: (?:για|με) .+)?';
const TABLE = new RegExp(`^${DO}(?:τον |εναν? |το |ενα )?(?:πινακα(?:κι)? (?:με (?:τισ )?)?τιμ(?:ων|εσ)(?: των μεταβλητων)?)${ITS}${WITH}${AT_SIDE}$`);
const RUN = new RegExp(`^(?:τρεξ(?:ε|εισ)|εκτελεσ(?:ε|εισ))(?: (?:το|τον))?(?: ${NOUN})?${WITH}${AT_SIDE}$`);
const OUTPUT = new RegExp(`^(?:βρεσ |πεσ (?:μου |μασ )?)?(?:τι|ποι(?:α|ο) ειναι (?:η εξοδοσ|το αποτελεσμα))(?: (?:θα |ειναι αυτο που )?(?:εμφανιζει|εμφανισει|εμφανιστει|τυπωνει|τυπωσει|τυπωθει|γραφει|γραψει|βγαζει|βγαλει|δινει|δωσει|επιστρεφει))?${ITS}${WITH}$`);
const TURNS = /^(?:βρεσ |πεσ (?:μου |μασ )?)?(?:ποσεσ φορεσ (?:θα )?(?:εκτελεστει|εκτελειται|εκτελουνται|γινει|γινεται|επαναληφθει|επαναλαμβανεται|τρεξει|τρεχει)|ποσεσ επαναληψεισ (?:θα )?(?:κανει|γινουν|γινονται|εκτελουνται|εκτελεστουν))/;
const MISTAKE = new RegExp(`^(?:βρεσ|δειξε|εντοπισε|ελεγξε)(?: (?:το|τα|μου|μασ|αν υπαρχει))* (?:λαθοσ|λαθη|σφαλμα|σφαλματα)(?: (?:στον|στο|στου) (?:${NOUN}))?$|^(?:ειναι σωστ(?:οσ|ο)|εχει (?:καποιο )?λαθοσ) (?:ο|το) (?:αλγοριθμοσ|προγραμμα|κωδικασ)$`);
const LOOP = new RegExp(`^(?:${DO}|μετατρεψ(?:ε|εισ)(?: (?:μου|μασ))? |αλλαξ(?:ε|εισ) |μετετρεψε )(?:(?:τον |το |την )?(?:ιδιο )?(?:${NOUN} )?)?(?:(?:τη |την |το )?(?:εντολη |δομη )?(?:για|οσο) )?(?:με|σε|χρησιμοποιωντασ) (?:τη |την )?(?:χρηση (?:τησ )?)?(?:εντολη |δομη )?(?:τησ )?(οσο|μεχρισ[ _]?οτου|αρχη[ _]επαναληψησ)(?: (?:αντι|στη θεση)(?: (?:για |τησ |του )*(?:για|οσο))?)?$`);

const FLOW = new RegExp(`^(?:σχεδιασ(?:ε|εισ)|ζωγραφισε|μετατρεψ(?:ε|εισ)|${DO.slice(0, -1)})(?: (?:μου|μασ|το|τον))* (?:(?:το|ενα|σε|ωσ) )?(?:αντιστοιχο )?(?:διαγραμμα(?:τοσ)? ροησ|λογικο διαγραμμα)(?: (.+))?$`);
/** The flowchart of a program, from its own commands. Null: it is not one the app can draw, or too long for the board. */
export function flowOf(code: string, lang: 'el' | 'en'): Pick<VoiceAction, 'label' | 'diagram'> | null {
  const made = layoutSpec({ type: 'programchart', code }, lang);
  if (!made || made.spec.type !== 'programchart') return null;
  const title = exactTitle(made.spec, lang), named = layoutSpec({ ...made.spec, title }, lang);
  return named && { label: title, diagram: named };
}

/** A question or a request about the program on the slide. Undefined: it is not one. */
function aboutProgram(t: string, room: RoomState, pointed: Pointed, raw: string): VoiceAction | undefined {
  const named = /αλγοριθμ|προγραμμα|κωδικ|μεταβλητων/.test(t), here = programOnSlide(room, pointed);
  if (!here && !named && !isInformatics(room)) return undefined;
  const loop = LOOP.exec(t);
  if (loop && here && here.code !== 'python') {
    const next = withLoop(here.text, /οσο/.test(loop[1]) ? 'while' : 'until');
    return next ? { kind: 'write_on_board', text: next, code: 'glossa', near: here.id, side: 'beside' } : undefined;
  }
  // «Άλλαξε το 100 σε 50»: a number or a name of it, wherever it is.
  const change = here && /^(?:αλλαξε|αντικαταστησε|κανε|μετονομασε)(?: (?:στον|στο) \S+)? (?:το ονομα (?:του |τησ )?)?(?:το |τη |την |τον )?(?:μεταβλητησ? )?(\S+) (?:σε|με) (\S+)$/.exec(t);
  if (change && here && !/^(?:αυτ|πιο|πλαισι|python|γλωσσα|ψευδο)/.test(change[2])) {
    const lower = (s: string) => foldGreek(s), folded = lower(here.text), was = change[1], places = [...folded.matchAll(new RegExp(`(?<![\\p{L}\\p{N}_.])${was.replace(/[^\p{L}\p{N}_]/gu, '\\$&')}(?![\\p{L}\\p{N}_])`, 'gu'))].map((m) => m.index!);
    // The new name as it was said, in capitals where the old one was.
    const now = /^[\d.]+$/.test(change[2]) ? change[2] : raw.trim().split(/\s+/).pop()!.replace(/[.;,!]+$/, '');
    if (places.length && folded.length === here.text.length && (/^[\d.]+$/.test(was) === /^[\d.]+$/.test(change[2]))) {
      const text = [...places].reverse().reduce((s, i) => s.slice(0, i) + now + s.slice(i + was.length), here.text);
      return { kind: 'write_on_board', text, code: here.code ?? 'glossa', elementId: here.id };
    }
  }
  const flow = FLOW.exec(t), of = flow?.[1]?.trim();
  if (flow) {
    const lang = room.language === 'en' ? 'en' : 'el', its = !of || new RegExp(`^(?:του|για τον|για το|τον|το|αυτου|αυτου του)(?: (?:${NOUN}|αλγοριθμου|προγραμματοσ))?$|^(?:διπλα|δεξια|στα δεξια|απο διπλα)$`).test(of);
    if (its && !here && !(room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).length) return NO_PROGRAM;
    // Of one of the classic algorithms, by its name; or of the program that is here.
    const code = its ? (here?.code === 'python' ? undefined : here?.text) : readyProgram(topicOf(of.replace(/^(?:(?:για|του|τησ|των|ενοσ|μιασ|που) )?(?:(?:τον|την|το|του|εναν?) )?(?:(?:αλγοριθμο|προγραμμα|αλγοριθμου|προγραμματοσ) )?/, '')), 'algorithm')?.text;
    const drawn = code ? flowOf(code, lang) : null;
    return drawn ? { kind: 'draw_diagram', text: raw.trim().slice(0, 300), ...drawn, ...(its && here ? { near: here.id, side: 'beside' as const } : {}) } : undefined;
  }
  // «Δείξε τι εμφανίζει»: on the board, beside it.
  const shows = /^(?:δειξ(?:ε|εισ)|γραψ(?:ε|εισ)|βαλε|σημειωσε)(?: (?:μου|μασ|τουσ))?(?: (?:διπλα|απο κατω))? (τι (?:θα )?(?:εμφαν|τυπων|τυπωσ|βγαζ|βγαλ|γραφ|γραψ).*)$/.exec(t);
  const kind = TABLE.test(t) ? 'table' : RUN.test(t) || (here && shows && OUTPUT.test(shows[1])) ? 'run' : OUTPUT.test(t) ? 'output' : TURNS.test(t) ? 'turns' : MISTAKE.test(t) ? 'mistake' : null;
  if (!kind) return undefined;
  if (!here) return kind === 'mistake' || /γραψ/.test(t) ? undefined : NO_PROGRAM;
  // Python is not run here: the AI reads it.
  if (here.code === 'python') return undefined;
  const run = runProgram(here.text, givenIn(t));
  if (!run) return undefined;
  if (run.result.error) return { kind: 'answer', reply: STOPPED(run) };
  // It runs; whether it does what was asked, the AI judges.
  if (kind === 'mistake') return undefined;
  const input = whichInput(run);
  if (kind === 'turns') { const all = turns(run); return { kind: 'answer', reply: all ? `${all}${input ? `\n(με είσοδο ${input})` : ''}` : 'Δεν έχει επανάληψη: κάθε εντολή εκτελείται μία φορά.' }; }
  if (kind === 'output') return { kind: 'answer', reply: run.result.output.length ? `${input ? `Με είσοδο ${input} ` : ''}εμφανίζει: ${wrote(run)}`.replace(/^ε/, 'Ε') : 'Δεν εμφανίζει τίποτα.' };
  if (kind === 'run') return { kind: 'write_on_board', text: `${input ? `Είσοδος: ${input}\n` : dataSaid(run)}Έξοδος: ${wrote(run) || '—'}`, near: here.id, side: 'beside' };
  const table = valueTable(run);
  if (!table) return { kind: 'none', reply: 'This program has too many variables for one table.' };
  const known = [...table.given, ...(input && !table.given.length ? [`είσοδος ${input}`] : [])].join(', ');
  const step = organiseStep({ kind: 'organise', layout: 'table', title: `Πίνακας τιμών${known ? ` (${known})` : ''}`, columns: table.columns, rows: table.rows.map((r) => r.map((c) => c.replace(/\|/g, '/')).join(' | ').replace(/[ |]+$/, '')) }, room);
  return step.kind === 'organise' ? { ...step, near: here.id, side: /απο κατω$/.test(t) ? 'under' : 'beside' } : { kind: 'none', reply: 'This program has too many variables for one table.' };
}

/* ---------- What every lesson of informatics writes ---------- */

const FACTS: Array<[RegExp, string]> = [
  [/^(?:τα )?(?:5 )?(?:κριτηρια|χαρακτηριστικα|ιδιοτητεσ)(?: που (?:πρεπει να )?(?:ικανοποιει|εχει))? (?:ενασ |ενοσ |του |των |καθε )?(?:αλγοριθμ(?:ου|ων|οσ))$/, 'Κριτήρια αλγορίθμου\n• Είσοδος: καμία, μία ή περισσότερες τιμές\n• Έξοδος: τουλάχιστον ένα αποτέλεσμα\n• Καθοριστικότητα: κάθε εντολή έχει μία μόνο σημασία\n• Περατότητα: τελειώνει μετά από πεπερασμένα βήματα\n• Αποτελεσματικότητα: κάθε εντολή είναι απλή και εκτελέσιμη'],
  [/^(?:τουσ )?(?:4 )?τυπουσ (?:των )?(?:δεδομενων|μεταβλητων)$/, 'Τύποι δεδομένων της ΓΛΩΣΣΑΣ\n• Ακέραιος: 5, -12\n• Πραγματικός: 3.14, -0.5\n• Χαρακτήρας: \'Άννα\', \'Α1\'\n• Λογικός: ΑΛΗΘΗΣ, ΨΕΥΔΗΣ'],
  [/^(?:τουσ )?αριθμητικουσ (?:τελεστεσ|πραξεισ)$|^(?:τισ )?αριθμητικεσ πραξεισ (?:τησ )?$/, 'Αριθμητικοί τελεστές\n• +   πρόσθεση\n• -   αφαίρεση\n• *   πολλαπλασιασμός\n• /   διαίρεση\n• ^   ύψωση σε δύναμη\n• DIV   ακέραιο πηλίκο\n• MOD   ακέραιο υπόλοιπο'],
  [/^(?:τουσ )?(?:συγκριτικουσ τελεστεσ|τελεστεσ συγκρισησ|σχεσιακουσ τελεστεσ)$/, 'Συγκριτικοί τελεστές\n• =   ίσο\n• <>   διάφορο\n• <   μικρότερο\n• <=   μικρότερο ή ίσο\n• >   μεγαλύτερο\n• >=   μεγαλύτερο ή ίσο'],
  [/^(?:τουσ )?λογικουσ τελεστεσ$|^(?:τισ )?λογικεσ πραξεισ$/, 'Λογικοί τελεστές\n• ΟΧΙ: αντιστρέφει την τιμή (άρνηση)\n• ΚΑΙ: αληθής μόνο όταν είναι αληθείς και οι δύο (σύζευξη)\n• Ή: αληθής όταν είναι αληθής έστω μία (διάζευξη)'],
  [/^(?:την |τη )?(?:ιεραρχια|προτεραιοτητα|σειρα) (?:των )?(?:πραξεων|τελεστων|αριθμητικων πραξεων)$/, 'Ιεραρχία των πράξεων\n1. Παρενθέσεις\n2. Δυνάμεις: ^\n3. Πολλαπλασιασμός, διαίρεση: *  /  DIV  MOD\n4. Πρόσθεση, αφαίρεση: +  -\n5. Συγκρίσεις: =  <>  <  <=  >  >=\n6. Λογικοί τελεστές: ΟΧΙ, μετά ΚΑΙ, μετά Ή\nΊδια προτεραιότητα: από αριστερά προς τα δεξιά'],
  [/^(?:τισ )?(?:ενσωματωμενεσ |ετοιμεσ )?συναρτησεισ (?:τησ )?γλωσσασ$|^(?:τισ )?(?:ενσωματωμενεσ|ετοιμεσ) συναρτησεισ$/, 'Συναρτήσεις της ΓΛΩΣΣΑΣ\n• Α_Μ(x): ακέραιο μέρος\n• Α_Τ(x): απόλυτη τιμή\n• Τ_Ρ(x): τετραγωνική ρίζα\n• ΗΜ(x), ΣΥΝ(x), ΕΦ(x): τριγωνομετρικές\n• Ε(x): eˣ\n• ΛΟΓ(x): φυσικός λογάριθμος'],
  [/^(?:τουσ )?(?:τροπουσ )(?:αναπαραστασησ|παρουσιασησ|περιγραφησ) (?:των |ενοσ |του )?αλγοριθμ(?:ων|ου)$/, 'Τρόποι αναπαράστασης αλγορίθμου\n• Ελεύθερο κείμενο\n• Διαγραμματικές τεχνικές (διάγραμμα ροής)\n• Φυσική γλώσσα κατά βήματα\n• Κωδικοποίηση (ψευδογλώσσα ή γλώσσα προγραμματισμού)'],
  [/^(?:τα )?(?:συμβολα|σχηματα) (?:του |των |ενοσ )?διαγραμματ(?:οσ|ων) ροησ$/, 'Σύμβολα διαγράμματος ροής\n• Έλλειψη: αρχή και τέλος\n• Πλάγιο παραλληλόγραμμο: είσοδος ή έξοδος\n• Ορθογώνιο: εκτέλεση πράξεων\n• Ρόμβος: ερώτηση με δύο εξόδους (ΝΑΙ, ΟΧΙ)\n• Βέλος: η ροή των εντολών'],
  [/^(?:τα )?(?:3 )?(?:σταδια|βηματα) (?:για την |τησ )?(?:αντιμετωπισησ?|επιλυσησ?) (?:ενοσ |του )?προβληματοσ$/, 'Στάδια αντιμετώπισης προβλήματος\n1. Κατανόηση: τι δίνεται και τι ζητείται\n2. Ανάλυση: σε απλούστερα επιμέρους προβλήματα\n3. Επίλυση: σύνθεση των λύσεων των επιμέρους'],
  [/^(?:τισ )?(?:βασικεσ )?(?:λειτουργιεσ|πραξεισ) (?:(?:επι |πανω )?(?:στισ|των) )?δομων δεδομενων$|^(?:τισ )?(?:βασικεσ )?(?:λειτουργιεσ|πραξεισ) (?:επι |πανω )?(?:στισ )?δομεσ δεδομενων$/, 'Λειτουργίες των δομών δεδομένων\n• Προσπέλαση\n• Εισαγωγή\n• Διαγραφή\n• Αναζήτηση\n• Ταξινόμηση\n• Αντιγραφή\n• Συγχώνευση\n• Διαχωρισμός'],
  [/^(?:τη |τισ )?διαφορ(?:α|εσ) (?:τησ |μεταξυ )?(?:στοιβασ|αναμεσα στη στοιβα) (?:και|απο|με) (?:τησ |την |στην )?ουρασ?$|^(?:τη )?διαφορα (?:στοιβασ|μεταξυ στοιβασ) και ουρασ$/, 'Στοίβα και ουρά\n• Στοίβα (LIFO): βγαίνει πρώτο αυτό που μπήκε τελευταίο. Ώθηση και απώθηση στην κορυφή.\n• Ουρά (FIFO): βγαίνει πρώτο αυτό που μπήκε πρώτο. Εισαγωγή στο πίσω άκρο, εξαγωγή από το μπροστινό.'],
  [/^(?:τουσ )?κανονεσ (?:για τα |των )?(?:εμφωλευμενων βροχων|εμφωλευμενουσ βροχουσ)$|^(?:τουσ )?κανονεσ για (?:τουσ )?εμφωλευμενουσ βροχουσ$/, 'Κανόνες για εμφωλευμένους βρόχους\n• Ο εσωτερικός βρόχος βρίσκεται ολόκληρος μέσα στον εξωτερικό\n• Αυτός που αρχίζει τελευταίος τελειώνει πρώτος\n• Κάθε βρόχος έχει τη δική του μεταβλητή'],
];

FACTS.push(
  [/^(?:τισ )?(?:βασικεσ )?(?:λειτουργιεσ|πραξεισ) (?:τησ |στη |μιασ )?στοιβασ?$/, 'Λειτουργίες στοίβας\n• Ώθηση: νέο στοιχείο στην κορυφή. Πρώτα ελέγχουμε αν είναι γεμάτη (υπερχείλιση).\n• Απώθηση: βγαίνει το στοιχείο της κορυφής. Πρώτα ελέγχουμε αν είναι άδεια (υποχείλιση).'],
  [/^(?:τισ )?(?:βασικεσ )?(?:λειτουργιεσ|πραξεισ) (?:τησ |στην |μιασ )?ουρασ?$/, 'Λειτουργίες ουράς\n• Εισαγωγή: νέο στοιχείο στο πίσω άκρο. Πρώτα ελέγχουμε αν είναι γεμάτη.\n• Εξαγωγή: βγαίνει το στοιχείο από το εμπρός άκρο. Πρώτα ελέγχουμε αν είναι άδεια.'],
  [/^(?:τα )?(?:4 )?πλεονεκτηματα (?:του )?τμηματικου προγραμματισμου$/, 'Πλεονεκτήματα του τμηματικού προγραμματισμού\n• Ο αλγόριθμος και το πρόγραμμα αναπτύσσονται πιο εύκολα\n• Το πρόγραμμα κατανοείται και διορθώνεται πιο εύκολα\n• Χρειάζεται λιγότερος χρόνος και κόπος για τη συγγραφή του\n• Τα υποπρογράμματα χρησιμοποιούνται και σε άλλα προγράμματα'],
);

/** «Τις διαφορές Χ και Υ», in every way the two are joined. */
const differ = (a: string, b: string) => new RegExp(`^(?:τη |την |τισ )?(?:διαφορα|διαφορεσ|συγκριση) (?:αναμεσα |μεταξυ )?(?:(?:στη|στην|στισ|τησ|των|μιασ) )?(?:(?:${a}) (?:και|με|απο) (?:(?:στη|στην|στισ|τη|την|τισ|τησ|των|μια|μιασ) )?(?:${b})|(?:${b}) (?:και|με|απο) (?:(?:στη|στην|στισ|τη|την|τισ|τησ|των|μια|μιασ) )?(?:${a}))$`);
/** The theory of Γ΄ Λυκείου that is asked for by name, in our own words. */
FACTS.push(
  [differ('συναρτησ(?:η|ησ|εισ|εων)', 'διαδικασι(?:α|ασ|εσ|ων)'), 'Συνάρτηση και διαδικασία\n• Συνάρτηση: επιστρέφει μία μόνο τιμή, με το όνομά της. Καλείται μέσα σε έκφραση: y ← Εμβαδόν(x)\n• Διαδικασία: κάνει οποιαδήποτε εργασία και επιστρέφει καμία, μία ή περισσότερες τιμές με τις παραμέτρους της. Καλείται με την ΚΑΛΕΣΕ.'],
  [differ('πραγματικ(?:εσ|ων)(?: παραμετρ(?:ουσ|ων|οι))?', 'τυπικ(?:εσ|ων)(?: παραμετρ(?:ουσ|ων|οι))?'), 'Τυπικές και πραγματικές παράμετροι\n• Τυπικές: όσες γράφονται στη δήλωση του υποπρογράμματος\n• Πραγματικές: όσες γράφονται στην κλήση του\n• Έχουν ίδιο πλήθος, ίδια σειρά και αντίστοιχα ίδιο τύπο. Τα ονόματα μπορεί να διαφέρουν.'],
  [/^(?:τουσ )?κανονεσ (?:για τισ |των |για τη λιστα )?παραμετρων?(?:ουσ)?$/, 'Κανόνες για τις παραμέτρους\n• Ίδιο πλήθος τυπικών και πραγματικών\n• Κάθε πραγματική αντιστοιχεί στην τυπική που έχει την ίδια θέση\n• Οι δύο αντίστοιχες έχουν τον ίδιο τύπο'],
  [differ('στατικ(?:εσ|ων)(?: δομ(?:εσ|ων))?(?: δεδομενων)?', 'δυναμικ(?:εσ|ων)(?: δομ(?:εσ|ων))?(?: δεδομενων)?'), 'Στατικές και δυναμικές δομές\n• Στατικές: το μέγεθος ορίζεται από την αρχή και δεν αλλάζει. Τα στοιχεία είναι σε συνεχόμενες θέσεις μνήμης, π.χ. πίνακας.\n• Δυναμικές: το μέγεθος αλλάζει όσο εκτελείται το πρόγραμμα. Οι θέσεις μνήμης δεν είναι απαραίτητα συνεχόμενες, π.χ. συνδεδεμένη λίστα.'],
  [/^(?:τα )?(?:2 |δυο )?μειονεκτηματα (?:(?:απο τη|τησ) χρησησ? )?(?:των )?πινακων$/, 'Μειονεκτήματα των πινάκων\n• Δεσμεύουν μνήμη για όλα τα στοιχεία τους, από την αρχή ως το τέλος του προγράμματος\n• Έχουν σταθερό μέγεθος, που πρέπει να οριστεί από πριν'],
  [/^(?:τισ )?(?:5 )?(?:τυπικεσ |βασικεσ |συνηθισμενεσ )?(?:επεξεργασιεσ|λειτουργιεσ|πραξεισ) (?:των |σε |στουσ |του )?πινακ(?:ων|εσ|α)$/, 'Τυπικές επεξεργασίες πινάκων\n• Υπολογισμός αθροισμάτων\n• Εύρεση μέγιστου ή ελάχιστου\n• Ταξινόμηση\n• Αναζήτηση\n• Συγχώνευση δύο πινάκων'],
  [/^(?:τα )?(?:3 )?(?:ειδη|κατηγοριεσ) (?:των )?(?:λαθων|σφαλματων) (?:σε |ενοσ |του |στον? |τησ |στα |των )?(?:προγραμμα(?:τοσ|τα|των)?|προγραμματισμου?|κωδικα)$/, 'Είδη λαθών\n• Συντακτικά: παραβιάζουν τους κανόνες της γλώσσας. Τα βρίσκει ο μεταγλωττιστής.\n• Κατά την εκτέλεση: σταματούν το πρόγραμμα όσο τρέχει, π.χ. διαίρεση με το 0.\n• Λογικά: το πρόγραμμα τρέχει, αλλά βγάζει λάθος αποτέλεσμα.'],
  [/^(?:τισ |τα )?(?:3 )?(?:ιδιοτητεσ|χαρακτηριστικα) (?:των |ενοσ |του )?υποπρογραμματ(?:ων|οσ)$/, 'Ιδιότητες των υποπρογραμμάτων\n• Έχει μία είσοδο και μία έξοδο\n• Είναι ανεξάρτητο από τα άλλα\n• Δεν είναι πολύ μεγάλο: κάνει μία εργασία'],
);

/** «Γράψε τι είναι η μεταβλητή», «γράψε τον ορισμό του προβλήματος»: one sentence each, in our own words. */
const DEFINED: Array<[RegExp, string]> = [
  [/^αλγοριθμ(?:ου|οσ)$/, 'Αλγόριθμος: μια πεπερασμένη σειρά ενεργειών, αυστηρά καθορισμένων και εκτελέσιμων σε πεπερασμένο χρόνο, που στοχεύουν στην επίλυση ενός προβλήματος.'],
  [/^προβλημα(?:τοσ)?$/, 'Πρόβλημα: μια κατάσταση που θέλουμε να αλλάξει και χρειάζεται λύση, χωρίς η λύση της να είναι γνωστή ή φανερή από την αρχή.'],
  [/^μεταβλητη(?:σ)?$/, 'Μεταβλητή: μια θέση της μνήμης με όνομα και τύπο. Η τιμή της μπορεί να αλλάζει όσο εκτελείται το πρόγραμμα.'],
  [/^σταθερα(?:σ)?$/, 'Σταθερά: μια τιμή με όνομα, που δεν αλλάζει όσο εκτελείται το πρόγραμμα.'],
  [/^δεδομεν(?:ο|ου|α|ων)$/, 'Δεδομένα: στοιχεία που μπορούν να παρατηρηθούν ή να μετρηθούν και δίνονται για επεξεργασία.'],
  [/^πληροφορια(?:σ)?$/, 'Πληροφορία: η γνώση που προκύπτει όταν επεξεργαζόμαστε δεδομένα.'],
  [/^δομη(?:σ)? δεδομενων$/, 'Δομή δεδομένων: ένα σύνολο δεδομένων οργανωμένων με ορισμένο τρόπο, μαζί με τις λειτουργίες που γίνονται πάνω σε αυτά.'],
  [/^(?:μονοδιαστατ(?:οσ|ου) )?πινακα(?:σ)?$/, 'Πίνακας: μια στατική δομή με στοιχεία του ίδιου τύπου και κοινό όνομα. Το πλήθος τους είναι σταθερό. Κάθε στοιχείο βρίσκεται με τη θέση του, π.χ. Α[3].'],
  [/^στοιβα(?:σ)?$/, 'Στοίβα: μια δομή όπου βγαίνει πρώτο το στοιχείο που μπήκε τελευταίο (LIFO). Ώθηση και απώθηση γίνονται στην κορυφή.'],
  [/^ουρα(?:σ)?$/, 'Ουρά: μια δομή όπου βγαίνει πρώτο το στοιχείο που μπήκε πρώτο (FIFO). Εισαγωγή στο πίσω άκρο, εξαγωγή από το μπροστινό.'],
  [/^υποπρογραμμα(?:τοσ)?$/, 'Υποπρόγραμμα: ένα τμήμα προγράμματος με δικό του όνομα, που κάνει μία συγκεκριμένη εργασία και καλείται όσες φορές χρειάζεται.'],
  [/^(?:απλα )?(?:συνδεδεμενη(?:σ)? )?λιστα(?:σ)?$/, 'Συνδεδεμένη λίστα: μια δυναμική δομή από κόμβους. Κάθε κόμβος έχει τα δεδομένα του και έναν δείκτη που δείχνει στον επόμενο.'],
  [/^(?:απλα )?κομβο(?:σ|υ)$/, 'Κόμβος: ένα στοιχείο της δομής. Έχει τα δεδομένα του και έναν ή περισσότερους δείκτες προς άλλους κόμβους.'],
  [/^δεν[δτ]ρο(?:υ)?$/, 'Δένδρο: μια δομή από κόμβους και ακμές, με έναν αρχικό κόμβο, τη ρίζα. Από τη ρίζα υπάρχει ένας μόνο δρόμος προς κάθε άλλον κόμβο.'],
  [/^δυαδικο(?:υ)? δεν[δτ]ρο(?:υ)?$/, 'Δυαδικό δένδρο: ένα δένδρο όπου κάθε κόμβος έχει το πολύ δύο παιδιά, το αριστερό και το δεξί.'],
  [/^(?:δυαδικο(?:υ)? δεν[δτ]ρο(?:υ)? αναζητησησ)$/, 'Δυαδικό δένδρο αναζήτησης: ένα δυαδικό δένδρο όπου, για κάθε κόμβο, αριστερά είναι οι μικρότερες τιμές και δεξιά οι μεγαλύτερες.'],
  [/^(?:γραφο(?:σ|υ)|γραφημα(?:τοσ)?)$/, 'Γράφος: μια δομή από κόμβους και ακμές που τους συνδέουν. Κάθε κόμβος μπορεί να συνδέεται με οποιονδήποτε άλλο.'],
  [/^διαδικασια(?:σ)?$/, 'Διαδικασία: ένα υποπρόγραμμα που κάνει οποιαδήποτε εργασία. Καλείται με την ΚΑΛΕΣΕ και επιστρέφει τιμές με τις παραμέτρους του.'],
  [/^παραμετρο(?:σ|υ)$/, 'Παράμετρος: μια μεταβλητή με την οποία περνά τιμή από ένα τμήμα προγράμματος σε ένα άλλο.'],
  [/^(?:ατερμων(?:οσ)?|ατερμονοσ) βροχο(?:σ|υ)$/, 'Ατέρμων βρόχος: μια επανάληψη που δεν τελειώνει ποτέ, γιατί η συνθήκη της δεν γίνεται ποτέ αυτή που τη σταματά.'],
  [/^δομημενο(?:σ|υ) προγραμματισμο(?:σ|υ)$/, 'Δομημένος προγραμματισμός: κάθε πρόγραμμα γράφεται μόνο με τρεις δομές, την ακολουθία, την επιλογή και την επανάληψη.'],
];
DEFINED.push(...ARRAY_DEFINED);
FACTS.push(...ARRAY_FACTS);
const ASKS_WHAT = /^(?:(?:τον |εναν? )?ορισμο (?:του |τησ |των |ενοσ |μιασ )?(?:εννοιασ )?|τι (?:ειναι|σημαινει|λεμε|ονομαζουμε) (?:(?:ο|η|το|τα|ενασ|μια|ενα|τον|την|τη) )?)(.+)$/;

const AS = new RegExp(`^${DO}(?:τον |το |την )?(?:(?:ιδιο |αυτο |αυτον )?(?:${NOUN}) |ιδιο |αυτον? )?(?:και )?((?:σε |ωσ |στην? )(?:γλωσσασ?|ψευδογλωσσα|ψευδοκωδικα|python|παιθον|πυθον|παιτον)|(?:σε |ωσ )?(?:προγραμμα|αλγοριθμο))$`);
/** One of ours is known in every form; any other is written again by the AI. */
function inForm(here: TextElement, form: ProgramForm, raw: string): VoiceAction {
  const same = [...everyReady(), ...everyArray()].find((p) => (['algorithm', 'program', 'python'] as const).some((f) => written(p, f).text === here.text));
  return same ? { kind: 'write_on_board', ...written(same, form), near: here.id, side: 'beside' } : { kind: 'write_program', text: raw.trim().slice(0, 500), program: form };
}

const DIFFER = /^(?:τη |την |τισ )?(?:διαφορα|διαφορεσ|συγκριση) (?:αναμεσα (?:στο|στη|στην) |μεταξυ (?:τησ |του )?|τησ |του )?(?:εντολησ? |δομησ? )?(?:οσο) (?:και|με|απο) (?:(?:στο|στη|στην|τησ|του|τη|την|το) )?(?:εντολησ? |δομησ? )?(?:μεχρισ[ _]?οτου)$/;

/** «Η Για i από 1 μέχρι 10 με βήμα 3»: how many times it goes round, with no program needed. */
function turnsOfFor(t: string): VoiceAction | null {
  const N = '((?:μειον |πλην |-)?\\d+(?:\\.\\d+)?)', m = new RegExp(`(?:^| )(?:η |το |ο βροχοσ |ο |η εντολη |η επαναληψη )*για(?: ([a-zα-ω]))?(?: απο| =)? ${N} (?:μεχρι|εωσ|ωσ) ${N}(?: με[ _]?βημα ${N})?$`).exec(t);
  if (!m || !TURNS.test(t)) return null;
  const value = (s: string | undefined) => Number((s ?? '1').replace(/^(?:μειον|πλην) /, '-')), from = value(m[2]), to = value(m[3]), by = value(m[4]), v = m[1] ?? 'i';
  if (!by) return { kind: 'answer', reply: from <= to ? 'Άπειρες φορές: με βήμα 0 η μεταβλητή δεν αλλάζει ποτέ.' : 'Καμία φορά: η αρχική τιμή είναι ήδη μεγαλύτερη από την τελική.' };
  const n = Math.max(0, Math.floor((to - from) / by + 1e-9) + 1), at = (k: number) => String(Math.round((from + k * by) * 1e6) / 1e6);
  if (!n) return { kind: 'answer', reply: `Καμία φορά: με ${by > 0 ? 'θετικό' : 'αρνητικό'} βήμα, η αρχική τιμή ${at(0)} είναι ήδη ${by > 0 ? 'μεγαλύτερη' : 'μικρότερη'} από την τελική.` };
  const values = n <= 8 ? Array.from({ length: n }, (_, k) => at(k)).join(', ') : `${at(0)}, ${at(1)}, ${at(2)}, …, ${at(n - 1)}`;
  return { kind: 'answer', reply: `${n} ${n === 1 ? 'φορά' : 'φορές'} (${v} = ${values})` };
}

/** «Τον πίνακα αληθείας του ΚΑΙ και του Ή»: of the operators named, or of all three. */
function truthOfOperators(t: string, room: RoomState): VoiceAction | null {
  const what = new RegExp(`^(?:σχεδιασ(?:ε|εισ)|${DO.slice(0, -1)})(?: (?:μου|μασ))? (?:τον |εναν? |τουσ )?πινακ(?:α|εσ) αληθειασ(?: (.+))?$`).exec(t);
  if (!what) return null;
  const of = ` ${what[1] ?? ''}`;
  if (!/^(?: (?:του|των|τησ|για|τουσ|τα|τισ|τον|το|και|η|οχι|λογικ(?:ων|ουσ|εσ)|τελεστ(?:ων|εσ|η)|πραξ(?:εων|εισ|ησ)|συζευξησ?|διαζευξησ?|αρνησησ?|3))*$/.test(of)) return null;
  const and = /(?:του|το|για|τελεστη|^) και(?= |$)|συζευξ/.test(of), or = / η(?= |$)|διαζευξ/.test(of), not = /οχι|αρνησ/.test(of), all = !and && !or && !not;
  const T = 'Αληθής', F = 'Ψευδής', say = (b: boolean) => (b ? T : F), columns = [...(not && !and && !or ? ['Α'] : ['Α', 'Β']), ...(and || all ? ['Α ΚΑΙ Β'] : []), ...(or || all ? ['Α Ή Β'] : []), ...(not || all ? ['ΟΧΙ Α'] : [])];
  const pairs = columns[1] === 'Β' ? [[true, true], [true, false], [false, true], [false, false]] : [[true, true], [false, true]];
  const step = organiseStep({ kind: 'organise', layout: 'table', title: 'Πίνακας αληθείας', columns, rows: pairs.map(([a, b]) => columns.map((c) => say(c === 'Α' ? a : c === 'Β' ? b : c === 'ΟΧΙ Α' ? !a : c.includes('ΚΑΙ') ? a && b : a || b)).join(' | ')) }, room);
  return step.kind === 'organise' ? step : null;
}

/** «Έναν πίνακα με πέντε θέσεις και τιμές 3, 8, 1», «δισδιάστατο πίνακα 3 επί 4»: cells with their places, not a chart. */
function arrayCells(whole: string, room: RoomState, informatics: boolean): VoiceAction | null {
  // «1,2,3» without blanks is three numbers.
  const t = whole.replace(/(?<![\d,.])-?\d+(?:,-?\d+){2,}(?![\d,.])/g, (s) => s.replace(/,/g, ' ')).replace(/πινακα (?:2|δυο) διαστασεων/, 'δισδιαστατο πινακα').replace(/τετραγωνικο πινακα/, 'δισδιαστατο πινακα');
  const m = new RegExp(`^(?:σχεδιασ(?:ε|εισ)|ζωγραφισε|${DO.slice(0, -1)})(?: (?:μου|μασ))? ?(?:εναν? |τον |ενα )?((?:μονοδιαστατο |δισδιαστατο )?πινακα(?: ακεραιων| αριθμων)?(?: ([a-zα-ω]))?) (.+)$`).exec(t);
  const asArray = m && (/διαστατο|θεσ(?:εισ|εων|ησ)|στοιχεια/.test(t) || (informatics && /τιμεσ|αριθμουσ|\d ?(?:επι|x|χ|×) ?\d/.test(t)));
  if (!m || !asArray || /αληθειασ|στηλεσ .*(?:και|με) .*[α-ω]{4} |συγκρι|πλεονεκτ/.test(t)) return null;
  const name = (m[2] ?? 'α').toUpperCase(), dims = /(\d+) ?(?:επι|x|χ|×) ?(\d+)/.exec(m[3]) ?? /(\d+) γραμμεσ και (\d+) στηλεσ/.exec(m[3]);
  const columns = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));
  if (dims) {
    const [r, c] = [Number(dims[1]), Number(dims[2])], values = m[3].slice(dims.index + dims[0].length).match(/-?\d+(?:\.\d+)?/g) ?? [];
    if (!r || !c || r > 10 || c > 7 || (values.length && values.length !== r * c)) return null;
    const step = organiseStep({ kind: 'organise', layout: 'table', title: `Πίνακας ${name}[${r}, ${c}]`, columns: ['', ...columns(c)], rows: Array.from({ length: r }, (_, i) => [String(i + 1), ...Array.from({ length: c }, (_, k) => values[i * c + k] ?? ' ')].join(' | ')) }, room);
    return step.kind === 'organise' ? step : null;
  }
  // «Δισδιάστατο πίνακα με τιμές 1, 2, 3 και 4, 5, 6»: each group is a row.
  if (/δισδιαστατο/.test(t)) {
    const rows = m[3].replace(/^.*?(?=-?\d)/, '').split(/ (?:και(?: (?:στη|στην|η))?(?: (?:δευτερη|τριτη|τεταρτη|επομενη) γραμμη)?) /).map((g) => g.split(/[ ,]+/));
    if (rows.length < 2 || rows.length > 10 || rows[0].length < 2 || rows[0].length > 7 || rows.some((g) => g.length !== rows[0].length || g.some((v) => !/^-?\d+(?:\.\d+)?$/.test(v)))) return null;
    const step = organiseStep({ kind: 'organise', layout: 'table', title: `Πίνακας ${name}[${rows.length}, ${rows[0].length}]`, columns: ['', ...columns(rows[0].length)], rows: rows.map((g, i) => [String(i + 1), ...g].join(' | ')) }, room);
    return step.kind === 'organise' ? step : null;
  }
  const size = /(\d+) (?:θεσ(?:εισ|εων)|στοιχεια(?! \d))/.exec(m[3]), rest = size ? m[3].slice(0, size.index) + m[3].slice(size.index + size[0].length) : m[3];
  const values = rest.match(/(?<![\p{L}\d])-?\d+(?:\.\d+)?/gu) ?? [], n = Number(size?.[1] ?? values.length);
  if (n < 2 || n > 8 || (values.length && values.length > n)) return null;
  const step = organiseStep({ kind: 'organise', layout: 'table', title: `Πίνακας ${name}[${n}]`, columns: columns(n), rows: [columns(n).map((_, i) => values[i] ?? ' ').join(' | ')] }, room);
  return step.kind === 'organise' ? step : null;
}

/** «Μια στοίβα με τα στοιχεία 5, 7, 2», «μια ουρά με 4 στοιχεία»: its cells, with the ends named. The last one said went in last. */
function pile(t: string, room: RoomState): VoiceAction | null {
  const m = new RegExp(`^(?:σχεδιασ(?:ε|εισ)|ζωγραφισε|${DO.slice(0, -1)})(?: (?:μου|μασ))? ?(?:μια )?(?:νεα |καινουρ(?:γ)?ια )?(στοιβα|ουρα)(?: με (?:τα |τουσ |τισ )?(.+))?$`).exec(t);
  const empty = new RegExp(`^(?:σχεδιασ(?:ε|εισ)|ζωγραφισε|${DO.slice(0, -1)})(?: (?:μου|μασ))? ?(?:μια )?(?:αδεια |κενη )(στοιβα|ουρα)(?: (?:με )?\\d+ θεσ(?:εισ|εων))?$`).exec(t);
  if (empty) return pileOf(empty[1] === 'στοιβα', [NOTHING], room);
  // «Γράψε στοίβα» is the word.
  if (!m || (!m[2] && !/^(?:σχεδιασ|ζωγραφ)| μια /.test(t))) return null;
  const rest = m[2] ?? '', size = /^(\d+) (?:θεσεισ|στοιχεια|αριθμουσ)$/.exec(rest), said = rest.replace(/^(?:στοιχεια|αριθμουσ|τιμεσ) /, '');
  if (rest && !size && !/^(?:-?\d+(?:\.\d+)?|[a-zα-ω])(?:(?: και)? (?:-?\d+(?:\.\d+)?|[a-zα-ω]))*$/.test(said)) return null;
  const values = size || !rest ? ['5', '8', '3', '12', '7', '10', '4', '9'].slice(0, Number(size?.[1] ?? 4)) : said.replace(/ και /g, ' ').split(' ').map((v) => v.toLocaleUpperCase('el'));
  if (values.length > 8 || (size && Number(size[1]) > 8)) return null;
  return pileOf(m[1] === 'στοιβα', values, room);
}
const NOTHING = '(άδεια)';
/** Its cells: of a stack the top one first, of a queue the front one first. */
function pileOf(stack: boolean, values: string[], room: RoomState): VoiceAction | null {
  const step = organiseStep(stack
    ? { kind: 'organise', layout: 'table', title: 'Στοίβα', columns: ['', 'ώθηση ↓ ↑ απώθηση'], rows: [...values].reverse().map((v, i, all) => `${i ? (i === all.length - 1 ? 'βάση' : ' ') : 'κορυφή →'} | ${v}`) }
    : { kind: 'organise', layout: 'table', title: 'Ουρά', columns: values.map((_, i) => (i ? (i === values.length - 1 ? 'πίσω' : ' ') : 'εμπρός')), rows: [values.join(' | ')] }, room);
  return step.kind === 'organise' ? step : null;
}

const INTO = /^(?:κανε |βαλε |προσθεσε )?(?:μια |την )?(?:(ωθηση|ωθησε|push)|(εισαγωγη)) (?:(?:του|το|τον|τησ|στο|με το) )?(?:(?:αριθμου?|στοιχειου?|τιμησ?|τιμη) )?(-?\d+(?:\.\d+)?|[a-zα-ω])(?: στην? (?:στοιβα|ουρα))?$/;
const PUT_IN = /^(?:βαλε|προσθεσε|ριξε|σπρωξε)(?: και)? (?:το |τον |ενα )?(?:αριθμο |στοιχειο )?(-?\d+(?:\.\d+)?|[a-zα-ω]) στην? (?:κορυφη τησ )?(στοιβα|ουρα)$/;
const OUT_OF = /^(?:κανε |βγαλε )?(?:μια |την |αλλη μια )?(?:(απωθηση|απωθησε|pop)|(εξαγωγη))(?: (?:ενοσ|του) στοιχειου| στοιχειου)?(?: (?:απο|στην?)(?: την?)? (?:στοιβα|ουρα))?$|^βγαλε (?:ενα |το |αλλο ενα )?(?:πρωτο |επομενο |πανω )?(?:στοιχειο )?(?:απο|εξω απο) την? (στοιβα|ουρα)$/;
/** «Βάλε το 20 στην ουρά» on a slide without one. Something drawn by hand, or a drawing that speaks of it, may be what is meant. */
function noPile(title: 'Ουρά' | 'Στοίβα', room: RoomState): VoiceAction | undefined {
  const here = room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [], stem = title === 'Ουρά' ? 'ουρα' : 'στοιβα';
  if (!isInformatics(room) || room.language === 'en' || here.some((el) => el.kind === 'stroke' || el.kind === 'image' || el.kind === 'shape' || foldGreek(JSON.stringify(el.kind === 'diagram' ? el.spec : el)).includes(stem))) return undefined;
  return { kind: 'answer', reply: `Δεν υπάρχει ${title === 'Ουρά' ? 'ουρά' : 'στοίβα'} σε αυτή τη διαφάνεια. Πείτε πρώτα «σχεδίασε μια ${title === 'Ουρά' ? 'ουρά' : 'στοίβα'} με 5, 10, 15».` };
}

/** «Κάνε ώθηση το 9», «κάνε απώθηση», «βγάλε ένα στοιχείο από την ουρά»: on the one drawn on the slide. */
function pileMoves(t: string, room: RoomState, pointed: Pointed): VoiceAction | undefined {
  // «Βγάλε το πρώτο», «βάλε το 4»: with a stack or a queue as the last thing drawn, it is about that.
  const last = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((el) => el.kind === 'diagram' || el.kind === 'text').pop(), kind = last?.kind === 'diagram' && last.spec.type === 'table' && /^(?:Στοίβα|Ουρά)$/.test(last.spec.title ?? '') ? last.spec.title! : '';
  if (kind) {
    if (kind === 'Ουρά' && /^(?:βγαλε|αφαιρεσε|σβησε|διαγραψε) τον? τελευταιο(?: στοιχειο)?$/.test(t)) return { kind: 'answer', reply: 'Από την ουρά βγαίνει πάντα το πρώτο στοιχείο, από το εμπρός άκρο.' };
    const more = /^(?:βγαλε|αφαιρεσε|σβησε|διαγραψε) (?:(?:και )?(?:αλλο |αλλον |ακομα )?εναν?(?: ακομα| αλλον?)?|τον? επομενο|(?:τον? )?πρωτο|το πανω(?: πανω)?|τον? τελευταιο)(?: στοιχειο)?$/.test(t) && !(kind === 'Στοίβα' && /πρωτο/.test(t)), letters = last?.kind === 'diagram' && last.spec.type === 'table' && last.spec.rows.every((r) => r.slice(kind === 'Ουρά' ? 0 : 1).every((v) => v === NOTHING || /^\p{L}?$/u.test(v.trim()))), add = new RegExp(`^(?:(?:βαλε|προσθεσε|ριξε) (?:και |μεσα )*|και )(?:το |ενα |τον |τον αριθμο |το στοιχειο )?(-?\\d+${letters ? '|[α-ωa-z]' : ''})(?: ακομα| μεσα)?$`).exec(t);
    const empty = /^(?:αδειασε|καθαρισε) (?:τη |την )?(στοιβα|ουρα)$/.exec(t);
    if (empty && last && foldGreek(kind) === empty[1]) { const step = pileOf(kind === 'Στοίβα', [NOTHING], room); return step ? { ...step, elementId: last.id } : undefined; }
    // «Βγάλε το 9»: only the one at the open end can go.
    const named = /^(?:βγαλε|αφαιρεσε|σβησε|διαγραψε) (?:το |τον |τον αριθμο |το στοιχειο )?(-?\d+|πρωτο|πρωτο στοιχειο)(?: (?:απο|εξω απο) (?:τη|την) (?:στοιβα|ουρα))?$/.exec(t)?.[1];
    if (named && !more && last?.kind === 'diagram' && last.spec.type === 'table') {
      const held = (kind === 'Ουρά' ? last.spec.rows[0] ?? [] : last.spec.rows.map((r) => r[1] ?? '')).filter((v) => v && v !== NOTHING);
      if (held[0] === named) t = kind === 'Ουρά' ? 'εξαγωγη' : 'απωθηση';
      else if (held.length && (held.includes(named) || /πρωτο/.test(named))) return { kind: 'answer', reply: kind === 'Ουρά' ? `Από την ουρά βγαίνει πάντα το πρώτο στοιχείο: τώρα το ${held[0]}.` : `Από τη στοίβα βγαίνει πάντα το πάνω στοιχείο, που μπήκε τελευταίο: τώρα το ${held[0]}.` };
    }
    if (more) t = kind === 'Ουρά' ? 'εξαγωγη' : 'απωθηση';
    else if (add) t = `${kind === 'Ουρά' ? 'εισαγωγη' : 'ωθηση'} ${add[1]}`;
  }
  const into = INTO.exec(t), put = PUT_IN.exec(t), out = OUT_OF.exec(t);
  if (!into && !put && !out) return undefined;
  const queue = into?.[2] || put?.[2] === 'ουρα' || out?.[2] || out?.[3] === 'ουρα' || /ουρα$/.test(t), title = queue ? 'Ουρά' : 'Στοίβα';
  const all = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((el): el is DiagramElement => el.kind === 'diagram' && el.spec.type === 'table' && el.spec.title === title);
  const here = all.find((el) => el.id === pointed.touchedId) ?? all[all.length - 1];
  if (!here || here.spec.type !== 'table') return put || into?.[1] || out?.[1] || /(?:στην?|απο την?) (?:στοιβα|ουρα)$/.test(t) ? noPile(title, room) : undefined;
  const cells = (queue ? here.spec.rows[0] ?? [] : here.spec.rows.map((r) => r[1] ?? '').reverse()).filter((v) => v && v !== NOTHING);
  const value = (into?.[3] ?? put?.[1])?.toLocaleUpperCase('el');
  if (value && cells.length >= 8) return { kind: 'answer', reply: queue ? 'Υπερχείλιση: η ουρά είναι γεμάτη.' : 'Υπερχείλιση: η στοίβα είναι γεμάτη.' };
  if (!value && !cells.length) return { kind: 'answer', reply: queue ? 'Υποχείλιση: η ουρά είναι άδεια.' : 'Υποχείλιση: η στοίβα είναι άδεια.' };
  const next = value ? [...cells, value] : queue ? cells.slice(1) : cells.slice(0, -1);
  const step = pileOf(!queue, next.length ? next : [NOTHING], room);
  return step ? { ...step, elementId: here.id } : undefined;
}

/** «Κάνε απώθηση» with the experiment of stacks and queues open: its own button. */
function pressPile(t: string, lab: { buttons?: string[] }): VoiceAction | undefined {
  const out = OUT_OF.exec(t);
  if (!out) return undefined;
  const name = out[2] || out[3] === 'ουρα' || /ουρα$/.test(t) ? 'εξαγωγη' : 'απωθηση', button = lab.buttons?.find((b) => foldGreek(b).startsWith(name));
  return button ? { kind: 'run_experiment', act: 'press', option: button } : undefined;
}

/** «17 div 5», «πόσο κάνει 17 mod 5», with the division it comes from. */
function divMod(t: string): VoiceAction | null {
  const m = /^(?:(γραψε|βαλε)(?: (?:μου|μασ))? |(?:ποσο |τι )?(?:κανει|ειναι|βγαινει) |ποσο κανει |υπολογισε |βρεσ )?(?:το )?(\d{1,9}) (div|mod|ντιβ|μοντ) (?:το )?(\d{1,9})$/.exec(t);
  if (!m || !Number(m[4])) return null;
  const [a, b] = [Number(m[2]), Number(m[4])], q = Math.floor(a / b), r = a % b, div = /div|ντιβ/.test(m[3]);
  const line = `${a} ${div ? 'div' : 'mod'} ${b} = ${div ? q : r}`;
  return m[1] ? { kind: 'write_on_board', text: line } : { kind: 'answer', reply: `${line}, γιατί ${a} = ${b} · ${q} + ${r}` };
}

/** Code said or typed as it is: «γράψε for i in range(10)», «print hello». Its letters stay small. */
function codeAsSaid(raw: string): VoiceAction | null {
  const m = /^\s*(?:γράψε|γραψε|βάλε|βαλε|write|put)\s+(?:(?:μου|μας)\s+)?(.+?)\s*$/iu.exec(raw)?.[1];
  const said = /^print (?!\()["'«]?([^"'»]+?)["'»]?(?: (?:σε|στην|in) (?:python|πάιθον|παιθον|πύθον))?$/iu.exec(m ?? '');
  if (said) return { kind: 'write_on_board', text: /^(?:\d[\d\s+*/-]*|\w)$/.test(said[1]) ? `print(${said[1]})` : `print("${said[1]}")`, code: 'python' };
  if (!m || !/^(?:for \w+ in \S|while [^α-ωά-ώ]+:|print ?\(|if [^α-ωά-ώ]+:|def \w+ ?\(|import \w+$|from \w+ import |\w+ = (?:int|float|input|\[)[ (\d])/i.test(m)) return null;
  return { kind: 'write_on_board', text: tidyProgram(m, 'python'), code: 'python' };
}

/** «Γράψε Άσκηση: να γραφεί αλγόριθμος που …»: the words of an exercise, for the class to solve. */
function exerciseAsSaid(raw: string): VoiceAction | null {
  const line = raw.trim().replace(/\s+/g, ' '), m = /^(?:γραψε|βαλε|σημειωσε) (?:(?:μου|μασ) )?((?:την )?ασκηση( \d+)?[ :.,]*)?(?=να (?:γραφει|γραψετε|αναπτυχθει|αναπτυξετε|υλοποιηθει|υλοποιησετε|δοθει|σχεδιαστει|σχεδιασετε|κατασκευαστει|κατασκευασετε|διατυπωθει|διατυπωσετε|μετατραπει|μετατρεψετε|συμπληρωθει|συμπληρωσετε) (?:\S+ ){2})/.exec(foldGreek(line));
  if (!m) return null;
  const words = line.slice(m[0].length);
  return { kind: 'write_on_board', text: m[1] ? `Άσκηση${m[2] ?? ''}: ${words}` : words[0].toLocaleUpperCase('el') + words.slice(1) };
}

/** «Μια συνάρτηση που …», «μια διαδικασία για …»: a program that has it and uses it. */
const PART = new RegExp(`^${DO}(?:μια |τη |την |ενα |το )?(?:απλη |απλο |μικρη )?(?:συναρτηση|διαδικασια|υποπρογραμμα) (?:(?:σε|στη) \\S+ )?(?:που|η οποια|το οποιο|για να|για τον|για το|για τη|για την|ωστε) `);

/** «Τι είναι πίνακας», «ποιες είναι οι λειτουργίες της λίστας»: asked without «γράψε». */
const QUESTION = /^(?:(?:εξηγησε|πεσ|θυμισε|αναφερε|εξηγεις)(?: (?:μου|μασ|τουσ))? )?(?:ποι(?:α|εσ|οι|οσ|ο|ουσ|ον) (?:ειναι |εχει |εχουν |κανουμε )?(?=(?:ο|η|οι|το|τα|τισ|τουσ|τη|την) )|(?=(?:πωσ|ποτε|γιατι|τι|που) ))/;
const lastText = (room: RoomState) => (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((e): e is TextElement => e.kind === 'text').pop()?.text ?? '';
/** What a lesson on arrays and lists asks for, wherever it is to go. Null: it is something else. */
function onArrays(t: string, room: RoomState, pointed: Pointed): VoiceAction | null {
  const exercise = exerciseRule(t, room) ?? solutionRule(withPlace(t, room).plain, room, true);
  if (exercise) { const { near, side } = withPlace(t, room).at; return side === 'under' && near ? { ...exercise, near, side } : exercise; }
  const { plain, at } = withPlace(t, room), verb = VERB.exec(plain), rest = verb ? plain.slice(verb[0].length) : plain, asked = QUESTION.exec(rest);
  if (!verb && !asked && !/^(?:εξηγησε|δηλωσε|διαβασε) /.test(plain)) return null;
  const what = (asked ? rest.slice(asked[0].length) : rest.replace(/^(?:εξηγησε) (?:μου |μασ )?/, '')).replace(/^οι /, 'τισ ').replace(/^η /, 'τη ').replace(/^ο /, 'τον ').trim();
  const lines = arrayLines(what, lastText(room));
  if (lines) return { kind: 'write_on_board', ...lines, ...at };
  if (DIFFER_ARRAY_LIST.test(what)) {
    const step = organiseStep({ kind: 'organise', layout: 'table', ...ARRAY_LIST_TABLE }, room);
    return step.kind === 'organise' ? { ...step, ...at } : null;
  }
  if (verb && !at.near && !/^(?:πωσ (?!βρισκ|υπολογιζ|μετρ|αντιστρεφ|ελεγχ)|τι )/.test(what)) {
    // «Γράψε το άθροισμα κάθε γραμμής ενός πίνακα»: the algorithm, also when the word is not said.
    const form = formOf(t), made = !ASKED.test(t) && arrayTopic(what, form ?? 'algorithm');
    if (made) return { kind: 'write_on_board', ...made };
  }
  if (verb && !at.near && !asked) return null;
  const fact = (at.near || asked || /^εξηγησε/.test(plain)) && FACTS.find(([re]) => re.test(what));
  if (fact) return { kind: 'write_on_board', text: fact[1], ...at };
  const defined = ASKS_WHAT.exec(what)?.[1].trim(), meaning = defined && DEFINED.find(([re]) => re.test(defined));
  return meaning ? { kind: 'write_on_board', text: meaning[1], ...at } : null;
}
/** A program about an array, from what it is about; «πίνακα» must be in it, or what only an array has. */
function arrayTopic(what: string, form: ProgramForm): { text: string; code: ProgramLang } | null {
  const topic = what.replace(LANG, '').replace(/\s+/g, ' ').trim();
  const own = arrayProgram(topic, form);
  if (own) return own;
  if (!/πινακα/.test(topic)) return null;
  const one = readyProgram(topicOf(topic).replace(/^(?:ευρεση|υπολογισμο) (?:του |τησ )?/, '').replace(/ (?:σε|του) (?:εναν? )?(?=(?:μονοδιαστατο |μονοδιαστατου )?πινακα$)/, ' ενοσ ').replace(/ των (?:στοιχειων|τιμων) /, ' '), form);
  return one && { text: one.text, code: one.code };
}

/** What informatics needs at once. Null: it is something else, or needs the planner. */
export function programRule(heard: string, room: RoomState, pointed: Pointed = {}): VoiceAction | null {
  const english = askedInEnglish(heard);
  if (english) return showsMessage(heard, english.form) ?? { kind: 'write_program', text: heard.trim().slice(0, 500), program: english.form };
  const raw = programOnSlide(room, pointed) ? renameSaid(usualOrder(heard)) : usualOrder(heard), mine = asksClearNames(foldedWithDigits(raw).trim()) ? programOnSlide(room, pointed) : undefined;
  if (mine) return { kind: 'write_program', text: raw.trim().slice(0, 300), elementId: mine.id, program: mine.code === 'python' ? 'python' : 'algorithm' };
  const typed = codeAsSaid(raw) ?? exerciseAsSaid(raw);
  if (typed) return typed;
  // «Φτιάξε δίπλα τον πίνακα τιμών»: the place first.
  const t = said(raw).replace(/^(\S+(?: μου| μασ)?) (διπλα|απο κατω) ((?:τον |εναν? |το )?(?:πινακα τιμων|διαγραμμα ροησ).*)$/, '$1 $3 $2');
  if (!/[α-ω]/.test(t) && !/ (?:div|mod) /.test(t)) return null;
  const sum = divMod(t);
  if (sum) return sum;
  const counted = turnsOfFor(t);
  if (counted) return counted;
  const pressed = pointed.lab ? pressPile(t, pointed.lab) : undefined;
  if (pressed) return pressed;
  // The open ΓΛΩΣΣΑ workbench has a program of its own to run.
  const about = pointed.lab ? undefined : pileMoves(t, room, pointed) ?? cellRule(t, room, pointed) ?? pileHolds(t, room) ?? (isInformatics(room) ? arraySteps(t, room) : null) ?? aboutProgram(t, room, pointed, raw);
  if (about) return about;
  const informatics = isInformatics(room) || Boolean(programOnSlide(room, pointed));
  const cells = (informatics ? truthOfOperators(t, room) : null) ?? arrayCells(t, room, informatics) ?? pile(t, room) ?? (informatics ? commandInWords(raw, true) ?? valueOfWords(raw) : null);
  if (cells) return cells;
  if (informatics && !pointed.lab) {
    const known = onArrays(t, room, pointed);
    if (known) return known;
  }
  const verb = VERB.exec(t);
  if (!verb) return null;
  // «Γράψε το σε Python», «κάνε τον αλγόριθμο πρόγραμμα»: the one on the slide, in its other form.
  const as = pointed.lab ? null : AS.exec(t), shown = as && programOnSlide(room, pointed);
  if (as && shown) return inForm(shown, formOf(t) ?? (/ψευδο|αλγοριθμο$/.test(as[1]) ? 'algorithm' : 'program'), raw);
  // Something else asked for in the same breath: the planner does both.
  if (/ (?:και (?:μετα |υστερα )?|υστερα |μετα )(?:εξηγησε|σχεδιασε|φτιαξε|βαλε|κανε|τρεξε|δειξε|ανοιξε|γραψε|σβησε|υπογραμμισε)(?: |$)/.test(t)) return null;
  const form = formOf(t), what = t.slice(verb[0].length).replace(LANG, '').replace(/\s+/g, ' ').trim();
  const fact = FACTS.find(([re]) => re.test(what) || re.test(t.slice(verb[0].length)));
  if (fact && (informatics || /αλγοριθμ|γλωσσ|προβληματοσ|διαγραμμα|στοιβα|τελεστ|βροχ|δεδομενων/.test(t))) return { kind: 'write_on_board', text: fact[1] };
  const defined = ASKS_WHAT.exec(what)?.[1].trim(), meaning = defined && (informatics || /αλγοριθμ|προγραμμα|μεταβλητη(?:σ)?$|δεδομενων|βροχο/.test(defined)) ? DEFINED.find(([re]) => re.test(defined)) : undefined;
  if (meaning) return { kind: 'write_on_board', text: meaning[1] };
  if (DIFFER.test(what)) {
    const step = organiseStep({ kind: 'organise', layout: 'table', title: 'Όσο και Μέχρις_ότου', columns: ['', 'Όσο … επανάλαβε', 'Μέχρις_ότου'], rows: ['Έλεγχος | στην αρχή | στο τέλος', 'Λιγότερες φορές | καμία | μία', 'Συνεχίζει όταν η συνθήκη είναι | αληθής | ψευδής', 'Σταματά όταν η συνθήκη είναι | ψευδής | αληθής'] }, room);
    return step.kind === 'organise' ? step : null;
  }
  // «Γράψε Δομή επανάληψης», without its article: a heading.
  const heading = !form && /^(?:δομη|ταξινομηση|αναζητηση|σειριακη|δυαδικη|ευθεια) /.test(what);
  if (heading && !/^δειξ/.test(t)) return null;
  if (informatics && /παραδειγμα/.test(what)) {
    const syntax = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((e): e is TextElement => e.kind === 'text' && e.code === 'glossa' && !isProgram(e.text)).pop();
    const bare = syntax && /^(?:ενα )?(?:απλο |μικρο )?παραδειγμα(?: απο κατω| διπλα| κατω)?$/.test(what), topic = exampleOf(bare ? `παραδειγμα με ${commandOf(syntax.text)}` : what), example = topic ? readyProgram(topic, form ?? 'algorithm') : null;
    if (example) return { kind: 'write_on_board', text: example.text, code: example.code, ...(bare ? { near: syntax.id, side: /κατω$/.test(what) ? 'under' as const : 'beside' as const } : {}) };
    if (/ (?:με|για) (?:τη |την |το )?(?:χρηση |εντολη |δομη )?(?:τησ )?(?:μεχρισ|επιλεξε|διαδικασι|συναρτησ|στοιβα|ουρα|πινακ|εμφωλευμεν)| (?:διαδικασιασ|συναρτησησ)$/.test(what)) return { kind: 'write_program', text: raw.trim().slice(0, 500), program: form ?? (/διαδικασι|συναρτησ/.test(what) ? 'program' : 'algorithm') };
  }
  if (informatics && !pointed.lab && PART.test(t)) return { kind: 'write_program', text: raw.trim().slice(0, 500), program: form === 'python' ? form : 'program' };
  const check = informatics && form !== 'python' ? validCheck(what) : null;
  if (check) return { kind: 'write_on_board', ...check };
  const shape = commandForm(what, form ?? 'algorithm', informatics);
  if (shape) return { kind: 'write_on_board', ...shape };
  const asked = ASKED.exec(t);
  if (!asked) {
    // «Γράψε την ταξινόμηση φυσαλίδας»: by its name, in a lesson of informatics or with the language said.
    const ready = (informatics || form) && /φυσαλιδ|bubble|αναζητησ|επιλογησ|ευκλειδ|αντιμεταθεσ|ανταλλαγησ|συγχωνευσ|ωθησ|(?:εισαγωγη|εξαγωγη).* ουρα/.test(what) ? readyProgram(what, form ?? 'algorithm') : null;
    return ready ? { kind: 'write_on_board', text: ready.text, code: ready.code } : null;
  }
  const rest = t.slice(asked[0].length).trim(), noun = asked[1], theForm: ProgramForm = form ?? (noun === 'προγραμμα' ? 'program' : 'algorithm');
  // «Το πρόγραμμα της εκδρομής» is no program of ours.
  if (/προγραμμα|κωδικα$/.test(noun) && noun !== 'ψευδοκωδικα' && !informatics && !form && !/^(?:που|το οποιο|για να)(?: |$)/.test(rest)) return null;
  if (/^(?:δεξια|αριστερα|στο κεντρο|πιο|με κοκκιν|με μπλε|σε (?:πλαισιο|νεα)|στην? )/.test(rest)) return null;
  // «Κάνε τον αλγόριθμο κόκκινο»: the one on the slide.
  const here = programOnSlide(room, pointed);
  if (here && /^(?:καν|βαλ)/.test(t) && !form && !/^(?:που|για|του|τησ|των|ωστε)(?: |$)/.test(rest)) return null;
  // «… με Όσο αντί για Για», and none here to change: written by hand, perhaps.
  if (LOOP.test(t)) return null;
  const message = showsMessage(raw, theForm);
  if (message) return message;
  const ready = readInArray(rest.replace(LANG, '').replace(/\s+/g, ' ').trim(), theForm) ?? (informatics || form ? arrayTopic(rest, theForm) : null) ?? readyProgram(topicOf(rest), theForm);
  if (ready) return { kind: 'write_on_board', text: ready.text, code: ready.code };
  // «Γράψε τον ίδιο αλγόριθμο σε Python»: one of ours is known in that form too.
  if (here && !rest.replace(LANG, '').trim() && form) return inForm(here, form, raw);
  // «Το πρόγραμμα του μαθήματος» is no code.
  if (noun === 'προγραμμα' && !form && !/^(?:που|το οποιο|για|με|ωστε|να)(?: |$)/.test(rest)) return null;
  return { kind: 'write_program', text: raw.trim().slice(0, 500), program: theForm };
}

/** An exercise of informatics is solved with a program, not with equations. */
export function solvedByProgram(problem: string, room: Pick<RoomState, 'subject'>): boolean {
  const t = foldedWithDigits(problem);
  return /αλγοριθμ|προγραμμα (?:που|το οποιο|σε|γλωσσασ)|(?:σε|τησ) γλωσσα(?:σ)?(?: |$|[.,])|ψευδογλωσσα|κωδικα που|python|\balgorithm\b|\bprogram (?:that|which|in)\b/.test(t)
    || (isInformatics(room) && /διαβα[ζσ]|εμφαν|εισαγει|τυπων|πινακα [α-ωa-z]?\[|\b(?:reads?|prints?)\b/.test(t));
}

/** The names that say nothing, given words of the problem. Only the names change: it stays the program that was tried. */
export async function clearNames(code: string, unclear: string[], problem: string): Promise<string | null> {
  if (!unclear.length) return null;
  const ai = await runConfiguredJsonAI({
    memory: false, systemPrompt: NAMES_PROMPT, schema: fields({ names: list(fields({ old: text(), new: text() })) }),
    userPrompt: `The problem: ${problem.slice(0, 900)}\n\nThe program:\n${code}\n\nNames to change: ${unclear.join(', ')}`,
    maxTokens: 500, fast: true, timeoutMs: 6000,
  }).catch(() => null);
  const names = (Array.isArray(ai?.raw.names) ? ai.raw.names : []) as Array<{ old?: unknown; new?: unknown }>;
  let out = code;
  for (const n of names) {
    if (typeof n.old !== 'string' || typeof n.new !== 'string' || !unclear.includes(n.old.trim())) continue;
    const now = n.new.trim(), next = renamed(out, [{ old: n.old, new: now.length > 2 && now !== now.toUpperCase() ? now[0].toLowerCase() + now.slice(1) : now }]);
    if (next && !vagueNames(next, '').includes(variablesOf(next).find((v) => v.toLowerCase() === now.toLowerCase().replace(/[\s-]+/g, '_')) ?? '')) out = next;
  }
  return out;
}

/** What a program that runs gets wrong, in a sentence. Empty: nothing, or nobody could tell in time. */
async function secondLook(code: string, problem: string, slide: string, el: boolean, timeoutMs: number): Promise<string> {
  const run = runProgram(code), some = (list: string[], sep: string) => `${list.slice(0, 80).join(sep)}${list.length > 80 ? ' …' : ''}`;
  const ai = await runConfiguredJsonAI({
    memory: false, systemPrompt: PROGRAM_CHECK_PROMPT, schema: fields({ wrong: text() }),
    userPrompt: [`Class language: ${el ? 'Greek' : 'English'}`, `The problem: ${problem}`, slide ? `On the slide:\n${slide.slice(0, 1500)}` : '', `The program:\n${code}`, `Typed in, in order: ${some(run?.input ?? [], ', ') || 'nothing'}`, `It showed:\n${some(run?.result.output ?? [], '\n') || 'nothing'}`, 'Does it give the right answer?'].filter(Boolean).join('\n\n'),
    maxTokens: 500, brief: true, timeoutMs,
  }).catch(() => null);
  const said = typeof ai?.raw?.wrong === 'string' ? ai.raw.wrong.replace(/\s+/g, ' ').trim() : '';
  return said.length > 12 ? said.slice(0, 400) : '';
}

/** write_program: the program itself, with nothing around it. ΓΛΩΣΣΑ and the free algorithms are run first; one that does not run is written again. */
export async function writeProgram(step: VoiceAction, room: RoomState): Promise<VoiceAction> {
  const asked = (step.text ?? '').trim().slice(0, 700);
  if (!asked) return { kind: 'none', reply: 'What should the program do?' };
  const el = (currentAIContext()?.language ?? room.language) !== 'en';
  // Only a program is changed into another. Words on the slide, such as the exercise it solves, stay as they are.
  const page = room.pages.find((p) => p.id === room.currentPageId), old = page?.elements.find((e): e is TextElement => e.id === step.elementId && e.kind === 'text' && (Boolean(e.code) || isProgram(e.text)));
  const there = old ?? programOnSlide(room);
  const form: ProgramForm = step.program ?? (/python/i.test(asked) ? 'python' : old?.code === 'python' ? 'python' : 'algorithm');
  const lang: ProgramLang = form === 'python' ? 'python' : 'glossa';
  if (old && lang === 'glossa' && asksClearNames(foldedWithDigits(asked).trim())) {
    const unclear = vagueNames(old.text, ''), named = await clearNames(old.text, unclear.length ? unclear : variablesOf(old.text), slideWords(room));
    return named && named !== old.text ? { kind: 'write_on_board', text: named, code: 'glossa', elementId: old.id } : { kind: 'none', reply: el ? 'Τα ονόματα λένε ήδη τι κρατά η κάθε μεταβλητή.' : 'The names already say what each variable holds.' };
  }
  const began = Date.now(), spent = () => Date.now() - began;
  // The class waits up to 28 seconds (VOICE_SLOW_EXTRA_MS). It thinks first; when that takes too long, it writes at once.
  const ask = (more = '', atOnce = false) => runConfiguredJsonAI({
    memory: false,
    systemPrompt: PROGRAM_PROMPT,
    schema: fields({ lines: list(text()), reply: text() }),
    userPrompt: [
      `Language of the program: ${form === 'python' ? 'Python 3' : form === 'program' ? 'ΓΛΩΣΣΑ (ΠΡΟΓΡΑΜΜΑ … ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ, with ΜΕΤΑΒΛΗΤΕΣ)' : 'ψευδογλώσσα (Αλγόριθμος … Τέλος)'}`,
      `Class language: ${el ? 'Greek' : 'English'}`,
      there ? `The program on the slide${old ? ' (this one is to be changed; give all of it)' : ''}:\n${there.text}` : '',
      `On the slide:\n${slideWords(room) || '(empty)'}`,
      el && form !== 'python' ? schoolTerms(asked, room.subject) : '',
      `Request: ${asked}`,
      more,
    ].filter(Boolean).join('\n\n'),
    maxTokens: 2400,
    ...(atOnce ? { fast: true } : { brief: true }),
    timeoutMs: Math.max(3000, Math.min(atOnce ? 9000 : 15000, 25500 - spent())),
  });
  const read = (ai: Awaited<ReturnType<typeof ask>>): string => {
    const lines = (Array.isArray(ai?.raw.lines) ? ai.raw.lines : []).filter((l): l is string => typeof l === 'string').slice(0, 60).join('\n').replace(/^```\w*\n?|```$/g, '').slice(0, 3600);
    if (lang !== 'glossa') return tidyProgram(lines, lang);
    const typedRight = rightTypes(tidyProgram(mendGlossa(tidyProgram(lines, lang)), lang)), code = shortDeclarations(old ? typedRight : ownTitle(evenNames(givenOnly(usedOnly(typedRight)))));
    // ΓΛΩΣΣΑ has its words in capitals, all of them.
    return form === 'program' ? code.split('\n').map(loud).join('\n') : code;
  };
  const ai = await ask().catch((err) => { if (spent() < 14000) throw err; return ask('', true); });
  if (!ai) return { kind: 'none', reply: 'This needs an AI key.' };
  let code = read(ai);
  if (!code) return { kind: 'none', reply: (typeof ai.raw.reply === 'string' && ai.raw.reply.trim().slice(0, 300)) || 'I couldn’t tell what the program should do.' };
  let doubt: string | undefined;
  if (lang === 'glossa') {
    const typed = (c: string) => { const real = realInWhole(c), twice = nameTwice(c); return real ? `«${real.name}» is declared ΑΚΕΡΑΙΑ and is given a real value.` : twice ? `«${twice}» is a variable and also the name of a function or procedure: capitals make no difference, so they need different names.` : ''; };
    const fault = (c: string) => { const r = runProgram(c); return !r ? 'It has no «Αλγόριθμος» or «ΠΡΟΓΡΑΜΜΑ» line.' : r.result.error ? `Line ${r.lineOf[r.result.error.line - 1] ?? r.result.error.line}: ${r.result.error.message}` : typed(c); };
    let wrong = fault(code);
    // Written again with what went wrong, while the class can still wait for it.
    for (let tries = 0; wrong && tries < 2 && (tries === 0 || spent() < 10000); tries++) {
      console.warn(`[program] does not run (${form}): ${wrong}`);
      const again = read(await ask(`Your last answer does not run:\n${code}\n${wrong}\nWrite the whole program again, correct.`).catch(() => null)), still = again ? fault(again) : wrong;
      if (again && (!still || isProgram(again))) { code = again; wrong = still; }
    }
    const typedIn = wrong || old || spent() > 12000 ? null : logicalRead(code);
    if (typedIn) {
      const again = read(await ask(`Your last answer:\n${code}\n«${typedIn}» is ΛΟΓΙΚΗ and is read from the keyboard. Read the answer as text, 'ΝΑΙ' or 'ΟΧΙ', in a variable of ΧΑΡΑΚΤΗΡΕΣ, compare it with 'ΝΑΙ', and write the whole program again.`).catch(() => null));
      if (again && !fault(again) && !logicalRead(again)) code = again;
    }
    const zero = wrong ? null : startsFromZero(code);
    if (zero) {
      const again = read(await ask(`Your last answer:\n${code}\n«${zero} ← 0» is wrong when every value is negative. Read the first value before the loop, start «${zero}» from it, and write the whole program again.`).catch(() => null));
      if (again && !fault(again) && !startsFromZero(again)) code = again;
      else doubt = el ? `Ελέγξτε το: η μεταβλητή «${zero}» ξεκινά από το 0, λάθος αν όλες οι τιμές είναι αρνητικές` : `Check it: “${zero}” starts from 0, wrong when every value is negative`;
    }
    // It runs: does it give the right answer? One with nothing to decide or repeat has little to get wrong.
    if (!wrong && !doubt && !old && /(?:^|\n)\s*(?:αν|για|οσο|αρχη_επαναληψησ|επιλεξε)(?: |\n)/.test(foldGreek(code))) {
      const not = spent() < 20000 ? await secondLook(code, asked, slideWords(room), el, Math.min(9000, 25500 - spent())) : '';
      if (not) {
        console.warn(`[program] gives a wrong answer (${form}): ${not}`);
        const again = spent() < 17000 ? read(await ask(`Your last answer runs, but it is wrong:\n${code}\n${not}\nWrite the whole program again, correct.`).catch(() => null)) : '';
        if (again && !fault(again)) code = again;
        else doubt = el ? `Ελέγξτε το: ${not}` : `Check it: ${not}`;
      }
    }
    // The teacher's own program keeps its names when something else in it is changed.
    const unclear = vagueNames(code, `${asked}\n${page?.elements.filter((e): e is TextElement => e.kind === 'text' && !e.code && !isProgram(e.text)).map((e) => e.text).join('\n') ?? ''}`).filter((n) => !old || !variablesOf(old.text).includes(n));
    if (unclear.length && !wrong && spent() < 19000) code = (await clearNames(code, unclear, asked)) ?? code;
    if (wrong && !isProgram(code)) return { kind: 'none', reply: 'I couldn’t write a program that runs. Say it in other words.' };
    // It reads well, and stopped with the values we tried: the teacher is told, the class sees the program.
    if (wrong) doubt = el ? `Ελέγξτε το: ${wrong.replace(/^Line/, 'γραμμή')}` : `Check it: ${wrong}`;
  }
  return { kind: 'write_on_board', text: code, code: lang, color: step.color, position: step.position, ...(step.near ? { near: step.near, side: step.side } : there && !old && !step.position ? { near: there.id, side: 'beside' as const } : {}), ...(old ? { elementId: old.id } : {}), ...(doubt ? { teacherNote: doubt } : {}) };
}

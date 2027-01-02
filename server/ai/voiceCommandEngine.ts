import { nextToProgram } from './besideProgram';
import { findCommonFormula } from '../../shared/commonFormulas';
import { isInformatics, repairInformatics, heldBySlide } from '../../shared/informatics';
import type { VoiceCommandContext } from '../../shared/types';
import { GRADE_NAMES } from '../../shared/books';
import { labsForLesson } from '../../shared/books/labs';
import { lessonTitle, type LessonChapter } from '../../shared/books/types';
import { exactFrom, exactRule } from './exactRule';
import { tintRule } from './tintRule';
import { chartSaid } from './chartSaid';
import { askedNumbers, explainStats, wantsWords } from './askedNumbers';
import { boardLayoutRule } from './boardLayoutRule';
import { scoreRule } from './scoreRule';
import { lineRule } from './lineRule';
import { slideRule, wordRule } from './slideRule';
import { placedWriting } from './placedWriting';
import { fractionsSaid, quickAnswer } from './quickAnswers';
import { classRule } from './classRule';
import { adjustTimer, timerRule } from './timerRule';
import { schoolTerms } from './schoolTerms';
import { flowOf, programOnSlide, programRule, solvedByProgram, writeProgram } from './programs';
import { tidyProgram } from '../../shared/lab/program';
import { oneText } from './oneText';
import { organiseStep, wantsOrganised } from './organiseStep';
import { studyRule } from './spokenFormula';
import { findLab } from '../../shared/lab/catalog';
import { spokenArithmetic } from './spokenMath';
import { digitsForNumberWords, foldedWithDigits } from './spokenNumbers';
import type { BoardElement, QuizDelivery, RoomState, VoiceAction } from '../../shared/types';
import { sanitizeVoicePlan, sanitizeVoiceStep } from '../../shared/voiceTools';
import { repairCommand, repairNouns, soundsLikeFormula, repairPhrases } from '../../shared/heardGreek';
import { repairEnglish, repairMathsEnglish } from '../../shared/heardEnglish';
import { diagramParams } from '../../shared/diagram/params';
import type { LabVoice } from '../../shared/lab/voice';
import { bookRule, bookThenLab, labRequest, notesRule } from './bookRule';
import { openBook, placeOf } from './bookUnit';
import { choiceNotSetup, labRule, labSteps, openingSteps, withPlainSettings } from './labRules';
import { besideItem, writtenBesideItem } from './besideItem';
import { graphFact } from './graphFacts';
import { ofTheExperiment, stepWithoutPlace, withoutAside, withoutCardPlace } from './besideCard';
import { aboutOpenLab, madeUpTable, ofOpenLab, onItsSimulation } from './labWords';
import { labIdOf } from '../../shared/lab/widget';
import { experimentShown, namedTopic, notesHere } from './notesHere';
import { cardRule, cardsHere, notOnSlide, placeOfIt } from './cardRule';
import { besideOrAboutIt, withoutBeside } from '../../shared/boardWords';
import { placeRule } from './placeRule';
import { asksForSquare, shapeRule } from './shapeRule';
import { byItsWords, markIt, titleSaid } from './byItsWords';
import { connectRule, keepOnly, markNamed, moveRule, numberLines, showIt, signBeside, unmark, upperCase } from './moveRule';
import { groupSaid } from './groupRule';
import { copiesIt, namedItem } from './itemRule';
import { notWords, twoLists } from './notWords';
import { howWritten, madeSo, severalOf, withHow } from './howWritten';
import { buildVoiceContext, closestName, resolveVoiceStep, TEXT_SHOWN } from './voiceContext';
import { runConfiguredJsonAI } from './providerRunner';
import { FOLLOW_ALONG_RULES, OVERHEARD_RULES, VOICE_COMMANDS_PROMPT } from '../prompts/liveLesson';
import { asksForMore, forNewSlide, forOtherSlide, seams } from './secondRequest';
import { aboutSticky, allNotesRule, noteBeside, stickyRule } from './stickyRule';
import { formulaFromTheSlide, fromTheSlide } from './aboutTheSlide';
import { foldGreek, hasGreek, matchGreekVoiceRule, maybeWantsContentEl, simulationOf, SLIDE_WHERE, normalizeGreekCommand, splitDeliveryEl } from './voiceRulesEl';
import { writeFormula } from './formulaEngine';
import { drawDiagram } from './diagramEngine';
import { visualise, itemShown, writeNotes } from './boardWriter';
import { partsRule } from './partsRule';
import { bareCommand, plainCommand, questionToWrite, withoutNow } from './politeRequest';
import { graphsOnSlide, meansExisting, plotFrom, plotRule, tangentNotGuessed } from './plotRule';
import { findScene } from '../../shared/diagram/scenes';
import { asksExactDrawing, drawnWithItsMeasure, changesExactDrawing, exactDrawing, mentionsNames, wantsNoNames } from './exactDrawing';
import { sheetNamed } from './formulaSheets';
import { addsToTriangle } from './exactTriangle';
import { drawingRule } from './drawingRules';
import { isExact } from '../../shared/diagram/exact';
import { describeModel } from '../../shared/diagram/models';
import { finalSigmas } from '../../shared/greekText';
import { blankAnswer, formulaLabel } from '../../shared/mathText';
import { writeSimulation } from './simulationEngine';
import { say } from '../../shared/sim/spec';
import { isEquationLike, plainToLatex, separateFormulas, toEnglishNotation, toGreekNotation, typedIndices, typedPowers } from '../../shared/mathText';
import { currentAIContext } from '../aiContext';
import { readVoiceLookups } from '../../shared/voiceLookups';
import { learningFor, runVoiceLookups, type VoiceQuizData } from './voiceLookups';
import { calculate, convertUnitsStep, giveHint, lessonSummary, makeGroups, makeTable, pickStudents, similarExercise, solveSteps, studyFunction } from './voiceToolEngines';
import { removeStudentNames } from '../schoolMemory';
import type { VoiceBoardContext } from './voiceContext';
import { listNote } from './listPoint';

/**
 * Turns what the teacher said after "Lumina, ..." into board actions.
 * Common commands are matched instantly by rules; anything else goes to the fast model, which
 * plans up to five steps using only the tools in shared/voiceTools.ts.
 */



const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, half: 0.5,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, last: -1,
};

function toNumber(word: string | undefined): number | null {
  if (!word) return null;
  const w = word.toLowerCase();
  if (/^\d+(\.\d+)?$/.test(w)) return Number(w);
  return w in NUMBER_WORDS ? NUMBER_WORDS[w] : null;
}

const NUM = '(\\d+(?:\\.\\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|half)';

export function normalizeCommand(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"]/g, '')
    .replace(/[.!?,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^(please|can you|could you|would you|now|okay|ok|and|then|um|uh)\s+/g, '')
    .replace(/^(please|can you|could you|would you)\s+/g, '')
    .replace(/\s+please$/, '')
    .trim();
}

const DEVICES_RE =
  /\s*(?:and )?(?:send(?: it)?|put(?: it)?|push(?: it)?)? ?(?:on|onto|to) (?:their|the students'?|students'?|everyone'?s|everybody'?s|the class'?s?) (?:phones?|devices?|tablets?|ipads?|laptops?|chromebooks?|computers?|screens?)$/;
const SCREEN_RE = /\s*(?:and )?(?:show(?: it)?|put(?: it)?)? ?(?:on|onto) (?:the|my) (?:screen|board|projector|whiteboard|smartboard)$/;

/** "... on their phones" / "... on the screen" at the end of a quiz command. */
export function splitDelivery(t: string): { rest: string; delivery?: QuizDelivery } {
  if (DEVICES_RE.test(t)) return { rest: t.replace(DEVICES_RE, '').trim(), delivery: 'devices' };
  if (SCREEN_RE.test(t)) return { rest: t.replace(SCREEN_RE, '').trim(), delivery: 'screen' };
  return { rest: t };
}

/** Instant match for the commands teachers use most. Returns null when the model should decide. */
/**
 * The lesson plan («σχέδιο μαθήματος» is not a drawing). undefined: not about the plan;
 * null: it is, but says more than a rule can read.
 */
export function planRule(raw: string): VoiceAction | null | undefined {
  const said = raw.normalize('NFC').trim().replace(/[.;!?·]+$/, '');
  // Letter by letter, so that a place in `t` is the same place in what was said.
  const t = [...said].map((c) => c.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace('ς', 'σ')).join('');
  const act = (planAct: VoiceAction['planAct']): VoiceAction => ({ kind: 'lesson_plan', planAct });
  if (/^(?:(?:παμε|περνα|περναμε|προχωρα|συνεχισε) )?(?:στο |το )?επομενο μεροσ(?: του (?:μαθηματοσ|σχεδιου))?$|^(?:(?:go|move) (?:on )?to )?(?:the )?next part(?: of the (?:lesson|plan))?$/.test(t)) return act('next');
  if (/^(?:(?:παμε|γυρνα|γυρισε|πηγαινε) )?(?:πισω )?(?:στο |το )?προηγουμενο μεροσ(?: του (?:μαθηματοσ|σχεδιου))?$|^(?:go )?(?:back )?(?:to )?(?:the )?previous part(?: of the (?:lesson|plan))?$/.test(t)) return act('back');
  if (/^(?:ξεκινα|ξεκινησε|αρχισε) (?:το )?σχεδιο(?: του)?(?: μαθηματοσ)?$|^start the (?:lesson )?plan$/.test(t)) return act('start');
  if (/^(?:σταματα|σταματησε) (?:το )?σχεδιο(?: του)?(?: μαθηματοσ)?$|^stop the (?:lesson )?plan$/.test(t)) return act('stop');
  const make = /^(?:(?:φτιαξε|κανε|ετοιμασε|γραψε|δωσε) (?:μου |μασ )?(?:ενα )?(?:σχεδιο|πλανο)(?: του)? μαθηματοσ|(?:make|create|prepare|write) (?:me )?a lesson plan)(.*)$/.exec(t);
  if (!make) return undefined;
  const rest = make[1];
  if (!rest.trim()) return act('make');
  const on = /^ (?:για|πανω σε|σχετικα με|for|on|about) (?:(?:το|τη|την|τον|τισ|τουσ|τα|την|the) )?(?=\S)/.exec(rest);
  // How long, or a second wish: for the planner.
  if (!on || /\d|λεπτ|ωρα|minute|hour|,| και μετα | and then /.test(rest)) return null;
  return { ...act('make'), topic: said.slice(said.length - rest.length + on[0].length).slice(0, 160) };
}

export function matchVoiceRule(raw: string): VoiceAction | null {
  const plan = planRule(raw);
  if (plan !== undefined) return plan;
  if (hasGreek(raw)) return matchGreekVoiceRule(raw);
  // "Solve x^2 - 9 > 0", "study x^3 - 3x": before the signs are taken out of the words.
  const study = studyRule(raw);
  if (study) return study;
  const t = normalizeCommand(raw);
  const said = matchEnglish(t, raw);
  if (said) return said;
  // "two and a half minutes", "ninety seconds": once more with the number words as digits.
  const digits = digitsForNumberWords(t);
  return digits === t ? null : matchEnglish(digits, raw);
}

/** "write the title Newton's second law": the word "title" says what the words are, it is not one of them. */
const TITLE_EN = /^(?:(?:the|a)\s+)?(?:title|heading)(?!\s+(?:of|for|in|on|at|to|is|was|should|goes|here|page|and|or)\b)[\s:,-]+(?=\S)/i;
/** "write a definition of inertia", "write the date": Lumina has to come up with it, not copy the request. */
const ASKS_FOR_CONTENT_EN =
  /^(?:(?:me|us|them)\s|(?:(?:the|a|an|some|two|three|four|five|\d+)\s+)?(?:\w+\s+)?(?:definitions?|examples?|list|steps|date|properties|differences|similarities|units?|pros|cons|advantages|disadvantages|summary|proof|questions?|exercises?|sentences?|explanation|conclusions?|applications?)\b)/i;

/** "three integrals", "a few hard limits", "the first three laws of …": so many of a kind of thing, for Lumina to think of. */
const SO_MANY_EN =
  /^(?:the|an?|some|several|a few|a couple of|another|(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?: more)?|more)\s+(?:[\w-]+\s+){0,2}?(?:problems?|tasks?|integrals?|limits?|derivatives?|equations?|inequalit(?:y|ies)|functions?|sums|fractions?|laws?|principles?|postulates?|theorems?|rules?|reactions?|compounds?|elements?|lines|verbs?|words|phrases?|facts?|reasons?|causes?|effects?|ways|types|kinds|stages|phases|topics?|ideas?|tips|formula[se]?|formulae|dates|events|uses|advantages|differences|statements|names|countries|capitals|inventions|achievements)\b(?!\s*:|\s+(?:is|are|was|were|has|have|had|can|must|will|does|do)\b)/i;
/** "a poem about the sea", "some notes on enzymes", "the meaning of entropy": a thing named and nothing said about it. */
const A_THING_EN = /^(?:about\s+\S|(?:an?|some|several|a few|another)\s+\S|the\s+(?:[\w-]+s|answer|solution|time|formula|definition|conclusion|summary|proof|example)$|the\s+(?:[\w-]+\s+){1,3}(?:of|about|between|for)\s|the\s+first\s+(?:\d+|\w+)\s+\w|the\s+[\w-]+\s+sequence\b|\S+\s+in\s+(?:scientific\s+notation|standard\s+form)\b)/i;
/** "a derivative is a rate of change", "some students are missing": a sentence, dictated. */
const A_SENTENCE_EN = /\b(?:is|are|was|were|has|have|had|can|can[’']?t|must|will|won[’']?t|does|do|don[’']?t|goes|means|equals|starts?|ends?)\b/i;
/** "four key terms of photosynthesis", "five planets": so many of anything, but no amount ("5 kilos of water") and no list of its own ("two apples and three pears"). */
const COUNTED_EN = /^(?:two|three|four|five|six|seven|eight|nine|ten|twelve|[2-9]|1[0-2]|20)\s+(?!(?:div|mod|january|february|march|april|june|july|august|september|october|november|december|more|times|by|to|out|of|and|or|x|am|pm|o|per|percent|degrees?|kilos?|(?:kilo|milli|centi)?(?:grams?|met(?:er|re)s?|lit(?:er|re)s?)|seconds?|minutes?|hours?|days?|weeks?|months?|years?|volts?|amps?|ohms?|newtons?|joules?|watts?|moles?|euros?|miles?|feet|tons?|tonnes?)\b)[a-z-]{3,}(?!.*(?:(?<!\d)\d{1,3}(?!\d)|[:=+]|,\s|\b(?:and|of) (?:a|an|one|two|three|four|five|six)\b))/i;
/** What they are for, or that the answers stay out: said about something Lumina makes. */
const TO_WORK_ON_EN = /\b(?:for (?:practice|exercise|homework)|as (?:an )?exercises?|for (?:them|us|the (?:class|students|kids|children)) to|without (?:the |any |their )?(?:answers?|solutions?|results?))\b/i;
const MORE_OF_IT_EN = /^(?:another|one more|something (?:about|on|for|like|similar)|the same\b)/i;
/** "exercises 3 and 4 page 45": homework, copied as it is said. */
const HOMEWORK_EN = /^(?:homework\b|(?:exercises?|questions?|problems?)\s+\d)|\bpages?\s+\d/i;
/** "… step by step", "0.75 as a fraction", "true or false with five questions": something to be done, not words to copy. */
const TO_BE_DONE_EN = /\s(?:step by step|in detail)$|\sas an? (?:fraction|decimal|percentage)$|^true\s*(?:or|\/|-)\s*false\s+(?:with|about|on|for)\s/i;
/** "Remember units", "Check the steps": an order to the class, in the teacher's own words. */
const TO_THE_CLASS_EN = /^(?:remember|check|bring|mind|revise|study|read|finish|submit|review|learn)\s/i;
const wantsContentEn = (body: string) => !HOMEWORK_EN.test(body) && !TO_THE_CLASS_EN.test(body) && [TO_BE_DONE_EN, ASKS_FOR_CONTENT_EN, SO_MANY_EN, TO_WORK_ON_EN, MORE_OF_IT_EN].some((r) => r.test(body));
/** "The solution under it", "its answer next to it": the place said at the end is no part of what is asked for. */
const PLACE_AT_END_EN = /\s+(?:right |just )?(?:(?:under|below|beneath|underneath|above|over|beside|next to|near|after)(?: (?:it|this|that|them|the (?:exercise|problem|question|text|formula|drawing|graph|diagram|definition|example)))?|at the (?:side|bottom|top)|here)$/i;
const ONLY_A_PLACE_EN = /^(?:(?:right |just )?(?:under|below|beneath|underneath|above|over|beside|next to|near|after)(?: (?:it|this|that|them|the (?:exercise|problem|question|text|formula|drawing|graph|diagram|definition|example)))?|at the (?:side|bottom|top)|here|again)$/i;
const ITS_OWN_EN = /^(?:its|the|their|a|an)\s+(?:full |complete |short |detailed )?(?:solution|answer|formula|equation|definition|explanation|proof|method|working|derivation|steps?|units?|meaning|symbols?|result)(?:\s+(?:step by step|in detail|in (?:one|a) (?:sentence|line)))?$/i;
/** Probably a request, but "a body falls from ten metres" is not: the AI decides, and without it the words are copied. */
const maybeWantsContent = (body: string): boolean => fromTheSlide(hasGreek(body) ? foldGreek(body) : body.replace(PLACE_AT_END_EN, '')) || (!hasGreek(body) && ITS_OWN_EN.test(body.replace(PLACE_AT_END_EN, ''))) || (hasGreek(body) ? maybeWantsContentEl(body) : (COUNTED_EN.test(body) && !A_SENTENCE_EN.test(body.split(/\b(?:that|which|who)\b/i)[0])) || /^(?:what|where|when|why|who|which|how)\b/i.test(body) || (!HOMEWORK_EN.test(body) && A_THING_EN.test(body) && !A_SENTENCE_EN.test(body)));

function matchEnglish(t: string, raw: string): VoiceAction | null {
  if (!t) return { kind: 'none', reply: 'Say a command after “Lumina”.' };

  if (/^(yes|yeah|yep|confirm|confirmed|do it|go ahead|send it|ok send it|okay send it|share it|correct)$/.test(t)) {
    return { kind: 'confirm' };
  }
  if (/^(no|nope|cancel|cancel that|never ?mind|stop|stop it|stop that|don'?t|do not)$/.test(t)) return { kind: 'cancel' };

  if (/^(erase|clear|wipe|delete) (everything|it all|all of it)( (on|from|off|of) (the|this) (board|slide|page|whiteboard))?$/.test(t)) return { kind: 'clear_board' };
  if (/^(undo|undo (that|this|it|the last (one|thing|step|change|action|command))|take that back|go back one step|scratch that)$/.test(t)) return { kind: 'undo' };
  if (/^(redo|redo (it|that)|do it again|put it back|bring it back)$/.test(t)) return { kind: 'redo' };
  if (/^zoom in( a (bit|little))?$|^(make it|make the board) bigger$/.test(t)) return { kind: 'zoom_view', zoom: 'in' };
  if (/^zoom out( a (bit|little))?$|^(make it|make the board) smaller$/.test(t)) return { kind: 'zoom_view', zoom: 'out' };
  if (/^(zoom to fit|fit (the )?(slide|board|page)|show (me )?the (whole|entire|full) (slide|board|page)|reset (the )?zoom|zoom (all the way )?out (to|until i see|and show) (the )?(whole|entire|full) (slide|board|page))$/.test(t)) return { kind: 'zoom_view', zoom: 'fit' };
  if (/^(clear|reset)( all| everyone'?s?| the)? (signals|traffic lights)$|^(clear|reset) (all )?(the )?students'? signals$/.test(t)) return { kind: 'clear_signals' };
  if (/^(clear|wipe|erase|clean)( (the|this))? (board|slide|page|whiteboard)( clean)?$|^(clear|wipe) everything$/.test(t)) return { kind: 'clear_board' };

  if (/^((go|move|skip) (on )?to )?(the )?next (slide|page|one)$|^next$|^(go )?forward( one slide)?$/.test(t)) {
    return { kind: 'next_slide' };
  }
  const goToOrdinal = t.match(/^(go to|show|open|jump to) (the )?(first|second|third|fourth|fifth|last) (slide|page)$/);
  if (goToOrdinal) {
    const n = toNumber(goToOrdinal[3]);
    if (n) return { kind: 'go_to_slide', slideNumber: n };
  }
  if (/^((go|move) (back )?to )?(the )?(previous|last|prior) (slide|page|one)$|^(go )?back( one slide)?$|^previous$/.test(t)) {
    return { kind: 'previous_slide' };
  }
  const goTo = t.match(new RegExp(`^(go to|show|open|jump to|switch to) (slide|page) (number )?${NUM}$`));
  if (goTo) {
    const n = toNumber(goTo[4]);
    if (n && n >= 1) return { kind: 'go_to_slide', slideNumber: Math.round(n) };
  }

  if (/^(add|make|create|give me|insert) (a|another|one more) (slide|page)$|^(?:go|move|switch|take us|jump) (?:on )?to (?:a|the|another) (?:new|blank|clean|empty) (?:slide|page)$/.test(t)) return { kind: 'new_slide' };
  const newSlide = t.match(/^(make |add |create |give me |start )?(a )?(new|blank|fresh|empty) (slide|page)( called (.+)| titled (.+)| for (.+)| about (.+))?$/);
  if (newSlide) {
    if (SLIDE_WHERE.test(t)) return null;
    const title = (newSlide[6] || newSlide[7] || newSlide[8] || newSlide[9] || '').trim();
    return title ? { kind: 'new_slide', title: capitalize(title).slice(0, 80) } : { kind: 'new_slide' };
  }

  if (/^(stop|cancel|clear|end|reset) (the )?timer$/.test(t)) return { kind: 'stop_timer' };
  const timer =
    t.match(new RegExp(`^(start |set |put on |give them |give us )?(a |an )?${NUM}[ -](minute|min|second|sec)s?( timer| countdown)?$`)) ||
    t.match(new RegExp(`^(start |set )?(a )?(timer|countdown) (for |of )?${NUM} (minute|min|second|sec)s?$`));
  if (timer) {
    const numWord = timer[3] && !/timer|countdown/.test(timer[3]) ? timer[3] : timer[5];
    const unit = timer[3] && !/timer|countdown/.test(timer[3]) ? timer[4] : timer[6];
    const n = toNumber(numWord);
    if (n && n > 0) {
      const seconds = Math.round(/^sec/.test(unit) ? n : n * 60);
      return { kind: 'start_timer', seconds: Math.min(seconds, 3 * 3600) };
    }
  }

  if (/^(pause|stop|mute) (listening|the mic|the microphone|recording)$|^stop listening for now$/.test(t)) {
    return { kind: 'pause_listening' };
  }
  if (/^(end|stop|finish) (the )?(live )?(lesson|class|session)$/.test(t)) return { kind: 'end_live_lesson' };

  if (/^(show|open|go to) (me )?(the )?(live )?notes( slide)?$/.test(t)) return { kind: 'show_notes' };
  if (/^(close|hide|dismiss|exit)( (this|that|it|the (quiz|handout|window|panel|popup|results)))?$/.test(t)) return { kind: 'close' };

  if (/^(group|sort|cluster|organi[sz]e) (the |these |all the |our )?(sticky notes|stickies|sticky|post[- ]?its|notes on this slide|ideas)$/.test(t)) {
    return { kind: 'group_stickies' };
  }
  if (/^(make|create|build|write|turn this into|generate) (a |the )?(lesson )?handout$|^handout$/.test(t)) {
    return { kind: 'lesson_handout' };
  }

  if (/^(send|push|put|give) (it|this|that|the quiz|the test|the quick test) (to|on|onto) (their|the students'?|students'?|everyone'?s|everybody'?s|the class'?s?) ?(phones?|devices?|tablets?|ipads?|laptops?|chromebooks?|computers?|screens?)?$|^(send|push) (it|this|that) to (the class|everyone|everybody|the students|students)$/.test(t)) {
    return { kind: 'share_with_class' };
  }
  if (/^(show|reveal|give them|tell them) (the|all the)? ?(answers|correct answers|answer key|solutions)$/.test(t)) {
    return { kind: 'reveal_answers', show: true };
  }
  if (/^(hide|cover) (the )?(answers|answer key|solutions)$/.test(t)) return { kind: 'reveal_answers', show: false };

  const { rest: quizText, delivery } = splitDelivery(t);
  const quiz = quizText.match(
    /^(?:let'?s |let us )?(?:make|give|create|start|run|do|have|set)(?: them| us| me| the class)?(?: a| an)?(?: quick| short| little| pop)?(?: (\S+)[ -]question)?(?: quick| short| little| pop)? (quiz|test|quick test|check for understanding|exit ticket)(?: (?:on|about|for) (.+))?$/
  );
  // Short spoken forms: "quick test", "pop quiz", "let's see what you've understood, quick test".
  const shortQuiz = quizText.match(/(?:^|\s)(?:a |the )?(?:quick test|quick quiz|pop quiz|quiz time|test time)(?: (?:on|about) (.+))?$/);
  if (!quiz && shortQuiz) {
    const action: VoiceAction = { kind: 'make_quiz' };
    if (delivery) action.delivery = delivery;
    const topic = shortQuiz[1]?.trim();
    if (topic) action.topic = topic.slice(0, 160);
    return action;
  }
  if (quiz) {
    const n = toNumber(quiz[1]);
    const topic = quiz[3]?.trim();
    const action: VoiceAction = { kind: 'make_quiz' };
    if (delivery) action.delivery = delivery;
    if (n && n >= 1) action.questionCount = Math.min(15, Math.round(n));
    if (topic && !/^(this|that|it|what we did|today|this lesson|the lesson)$/.test(topic)) action.topic = topic.slice(0, 160);
    return action;
  }

  // "write the formula for kinetic energy" / "show the equation of motion"
  const formula = t.match(
    /^(?:write|show|put up|give me|give us|display|add)(?: me| us)?(?: down)? (?:the |a )?(?:formula|equation|law|expression)(?: (?:for|of|that gives|giving))? (.+?)(?: on the board)?$/
  );
  if (formula) {
    const what = formula[1].trim();
    // "The formula under it": which one, the slide says.
    if (ONLY_A_PLACE_EN.test(what) || formulaFromTheSlide(what)) return null;
    if (what) return { kind: 'write_formula', text: what.slice(0, 200) };
  }

  // "open the collisions experiment" / "show us the pendulum simulation": from the laboratory.
  if (/^(?:please )?(?:open|show|start|launch|bring up|put up)\b/.test(t) && /\b(?:experiment|simulation|simulator|lab|laboratory)\b/.test(t) && t.split(/\s+/).length <= 12) {
    const lab = findLab(t);
    if (lab) return { kind: 'open_lab', lab: lab.id };
  }

  // "build a simulation of …": a ready experiment when it is one, else a new one.
  const sim = t.match(/^(?:please )?(?:build|make|create|write)(?: me| us)? (?:a |an )?(?:new )?simulation (?:of |for |about |where |with |in which )?(.+)$/);
  if (sim) return simulationOf(sim[1], raw.trim().replace(/^.*?simulation\s+/i, ''));

  // "draw a free-body diagram of a box on an incline" / "plot y = x^2" / "sketch a series circuit"
  const draw = t.match(/^(?:please )?(?:draw|sketch|plot|graph|make|show)(?: me| us)?(?: on the board)? (.+)$/);
  if (draw && /^(?:attention|a (?:conclusion|distinction|comparison|parallel)|conclusions)\b/.test(draw[1])) return null;
  if (draw && (/^(?:draw|sketch|plot|graph) /.test(t.replace(/^please /, '')) || /\b(?:diagram|graph|plot|circuit|flowchart|flow chart|sketch)\b/.test(draw[1]))) {
    const what = raw.trim().replace(/^(?:please\s+)?(?:draw|sketch|plot|graph|make|show)(?:\s+(?:me|us))?(?:\s+on the board)?\s+/i, '').replace(/[.!]+$/, '').trim();
    if (what) return { kind: 'draw_diagram', text: what.slice(0, 300) };
  }

  const write = raw.trim().match(/^(?:please\s+)?(?:write|put|add)\s+(?:this\s+|that\s+)?(?:on|onto|to)\s+the\s+board[\s:,-]+(.+)$/i)
    || raw.trim().match(/^(?:please\s+)?write(?:\s+down)?(?:\s+(?:(?:below|beneath|underneath|under)\s+(?:it|this|that|the\s+(?:graph|drawing|diagram|figure|plot))|(?:below|underneath)(?!\s+(?:zero|average|the)\b)))?[\s:,-]+(.+)$/i);
  if (write && wantsContentEn(write[1].trim())) return null;
  if (write && /^(?:how much is|what(?:'s| is)\s+\d|the (?:result|answer) (?:of|to)|work out|calculate|a hint|a similar)\b/i.test(write[1].trim())) return null;
  if (write) {
    const text = capitalize(write[1].trim().replace(/^(?:(?:um+|uh+|er+)[\s,.…]+)+/i, '').replace(/^["“]|["”]$/g, '').replace(/^that\s+/i, '').replace(TITLE_EN, ''));
    // "write more clearly", "write bigger" is how, not what.
    if (text && !/^(on|onto|to) the board$|^(?:a (?:bit|little) )?(?:more \w+ly|bigger|larger|smaller|neater|slower|faster)$/i.test(text)) return { kind: 'write_on_board', text: text.slice(0, 400) };
  }

  return null;
}

function capitalize(s: string): string {
  // «v = s/t»: a letter of a formula stays as it is.
  if (/^\p{L}[₀-₉0-9]?\s*(?:[=<>≤≥(^²³]|equals\b)/u.test(s)) return s;
  // «mv», «r»: a quantity keeps its small letters.
  return /^(?:[a-z]|[b-df-hj-np-tv-xz]{2,3})$/.test(s) ? s : s.charAt(0).toUpperCase() + s.slice(1);
}

export const VOICE_SYSTEM_PROMPT = VOICE_COMMANDS_PROMPT;

type Handwriting = { items: Array<{ where: string; text: string }>; stale: boolean };
/** What the pen wrote, asked for only when a plan needs it: an instant command never waits for a reading. */
const handwritten = async (req: VoiceCommandRequest): Promise<Handwriting | undefined> =>
  typeof req.handwriting === 'function' ? req.handwriting() : req.handwriting;

export interface VoiceCommandRequest {
  text: string;
  /** The recogniser's other guesses at the same words, likeliest first. */
  alsoHeard?: string[];
  room: RoomState;
  openArtifactTitle?: string;
  pendingConfirmation?: string;
  recent?: string[];
  /** What the teacher has selected on the open slide (element ids). */
  selectedIds?: string[];
  /** The item Lumina last added or changed (element id). */
  touchedId?: string;
  /** The experiment open on the slide, as the teacher's screen describes it. */
  lab?: LabVoice;
  /** A tap on a place of the school book, instead of words. */
  book?: VoiceCommandContext['book'];
  /** Phase 17: what the handwriting on the open slide says (read from a picture). */
  handwriting?: Handwriting | (() => Promise<Handwriting | undefined>);
  /** Names of students who answered the quiz shown to the class. */
  quizSubmitters?: string[];
  /** Phase 12: heard during the lesson without «Λούμινα»; the AI decides who it was for. */
  overheard?: boolean;
  /** With overheard: Lumina may offer the formula or graph the teacher just described. */
  followAlong?: boolean;
  /** With overheard: the last few lesson sentences before this one, oldest first. */
  speech?: string[];
  /** The latest quiz in the room and its answers, for look-ups and "pick someone who got it wrong". */
  quiz?: VoiceQuizData;
  /** Current poll: who chose what (server-side only). */
  pollChoices?: Map<string, string>;
  /** pageId → ms open in this lesson. */
  slideTimes?: Map<string, number>;
  /** Phase 24: the class learning picture for the class_mastery look-up. */
  learning?: () => Promise<string>;
  /** The teacher's own files for the my_files look-up. */
  files?: (query: string) => string;
  /** Called when the plan holds something that takes longer (a picture, full notes), so it is given the time. */
  onSlow?: () => void;
}

export type Addressee = 'lumina' | 'student' | 'class' | 'self';

/** Kept for older callers and tests: one action, checked against its tool. */
export function sanitizeVoiceAction(input: unknown): VoiceAction {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  return sanitizeVoiceStep(src.action && typeof src.action === 'object' ? src.action : src);
}

/** Several things in one sentence ("… and then …"): the rules handle single commands only. */
const MULTI_STEP =
  /(?:^|[\s,])(?:και (?:μετά|ύστερα|έπειτα|μετα|υστερα|επειτα)|μετά από αυτό|έπειτα|and then|then|after that|afterwards)\s/i;
const AND_VERB =
  /(?:,|\s)(?:και|and)\s+(?:κάνε|κανε|φτιάξε|φτιαξε|γράψε|γραψε|βάλε|βαλε|δείξε|δειξε|στείλε|στειλε|σβήσε|σβησε|πήγαινε|πηγαινε|άνοιξε|ανοιξε|κλείσε|κλεισε|σχεδίασε|σχεδιασε|πρόσθεσε|προσθεσε|μετακίνησε|μετακινησε|make|write|draw|send|show|go|add|start|open|close|put|clear|move|delete)(?=[\s,.!?]|$)/i;
/**
 * «Σχεδίασε την καρδιά και εξήγησε την κυκλοφορία»: the second half is work of its own, not a part of the drawing. After «γράψε …» the
 * same words are what is written: «γράψε διαβάστε και λύστε τις ασκήσεις».
 */
const AND_TELL =
  /(?:,|\s)(?:και|and)\s+(?:(?:μετά|μετα|ύστερα|υστερα|then)\s+)?(?:εξήγησ[εέ]|εξηγησε|εξηγήστε|πες|περίγραψε|περιγραψε|λύσε|λυσε|βρες|υπολόγισε|υπολογισε|explain|describe|tell|solve|find|calculate)(?=[\s,.!?]|$)/i;
const COPIES = /^\s*(?:(?:lumina|λούμινα|λουμινα|παρακαλώ|please)[,\s]+)*(?:γράψ|γραψ|σημείωσ|σημειωσ|write|note|βάλε|βαλε|put|στείλ|στειλ|send|πες|tell)/i;
/** Colour, place or size words: a plain "write …" rule would write them as text. */
const STYLE_WORDS =
  /(?:κόκκιν|κοκκιν|μπλε|πράσιν|πρασιν|μαύρ|μαυρ|πορτοκαλ|μωβ|καφέ|καφε|γκρι|άσπρ|ασπρ|λευκ|πάνω|πανω|κάτω|κατω|δεξιά|δεξια|αριστερά|αριστερα|στο κέντρο|στη μέση|μεγάλ|μεγαλ|μικρ|\bred\b|\bblue\b|\bgreen\b|\bblack\b|\borange\b|\bpurple\b|\bbig(?:ger)?\b|\blarge\b|\bsmall(?:er)?\b|top|bottom|\bleft\b|\bright\b|\bcent(?:er|re)\b)/i;

const PLAIN_SHAPE =
  /^(?:draw|make|add|put|σχεδίασε|σχεδιάσε|κάνε|ζωγράφισε|βάλε)\s+(?:(?:a|an|one|ένα|έναν|μια|μία)\s+)?(?:\S+\s+)?(?:circle|square|rectangle|box|triangle|oval|ellipse|arrow|line|diamond|κύκλο|τετράγωνο|ορθογώνιο|τρίγωνο|βέλος|γραμμή|ρόμβο|έλλειψη)(?=[\s,.!?]|$)/i;
const DIAGRAM_WORDS =
  /(?:\b(?:radius|diameter|angles?|tangent|chord|inscribed|forces?|graph|circuit)\b|ακτίνα|διάμετρο|γωνία|εφαπτομένη|χορδή|εγγεγραμμέν|δύναμ|γράφημα|κύκλωμα|πλευρ|κάθετ|υποτείνουσα|ισόπλευρ|ισοσκελ|ορθογώνιο τρίγωνο|\bsides?\b|hypotenuse|equilateral|isosceles|\bright(?:-angled)? triangle)/i;

/** «… και δίπλα ένα παράδειγμα», "… and next to it an example": one more thing, without a verb. */
const AND_MORE = /(?:^|[\s,])(?:και|and)\s+(?:δίπλα|διπλα|από κάτω|απο κατω|από πάνω|απο πανω|μετά|μετα|επίσης|επισης|next to|below|under(?:neath)?|above|beside|also)(?=[\s,.!?]|$)/i;
/** «γράψε μπλε, όχι, πράσινο», "… sorry, I mean …": only the last version counts. */
const CHANGED_MIND = /[\s,](?:συγγνώμη|συγνώμη|συγγνωμη|συγνωμη|λάθος,|εννοώ|εννοω|όχι,|ή μάλλον|η μαλλον|ή καλύτερα|καλύτερα|sorry|i mean|no wait|actually|scratch that)(?=[\s,.!?]|$)/i;

/**
 * A rule matched, but the sentence says more than the rule can do: a "write" with a colour, size
 * or place, or "draw a circle" (one plain shape, not a geometry diagram). `said`: what the rule would write.
 */
export function ruleNeedsPlanner(text: string, kind: string, said?: string): boolean {
  // The rules can only copy the words, in the language they were said.
  if (/^(?:write_on_board|add_sticky|new_slide|rename_slide)$/.test(kind) && asksForTranslation(text)) return true;
  // «σβήσ' τα όλα εκτός από την εξίσωση»
  if (kind === 'clear_board' && /εκτοσ|(?<!\p{L})(?:πλην|κρατα|αλλα)|\b(?:except|but|keep|apart from)\b/u.test(foldGreek(text))) return true;
  // A table, a chart, a number line…: the AI writes what goes in it, the app lays it out.
  if (/^(?:draw_diagram|write_on_board|make_table)$/.test(kind) && wantsOrganised(text)) return true;
  if (/^(?:write_on_board|write_formula|draw_diagram|new_slide|make_quiz)$/.test(kind) && (AND_MORE.test(text) || CHANGED_MIND.test(text))) return true;
  // «γράψε χείσων ύψεων μηδέν…»: a formula heard wrong. Copied as it stands it would be nonsense on the board.
  if (kind === 'write_on_board' && soundsLikeFormula(text) && !isSpokenEquation(text)) return true;
  if (kind === 'write_on_board' && maybeWantsContent(said ?? '')) return true;
  if (kind === 'write_on_board' && NAMES_A_RULE_EN.test(said ?? '') && !/\b(?:title|heading)\b/i.test(text) && !NOT_ITS_NAME.test((said ?? '').replace(/^the\s+/i, ''))) return true;
  if (kind === 'write_on_board' || kind === 'write_formula') return STYLE_WORDS.test(text);
  if (kind === 'draw_diagram') return PLAIN_SHAPE.test(text) && !DIAGRAM_WORDS.test(text);
  return false;
}

/** Said in front of the formula's name, it is a sentence to copy or another thing, not a formula to write. */
const NOT_ITS_NAME = /^(?:today|tomorrow|homework|remember|learn|study|use|know|how|why|we|you|i|this|that|a|an|another|same|new|next|last|title|heading)\b/i;
/**
 * "write the quadratic formula", «γράψε το πυθαγόρειο θεώρημα»: the formula itself is asked for, not its name.
 * In Greek only with the article: «γράψε νόμος του Ωμ» is a title. Null when it is anything else.
 */
export function namedFormula(text: string): VoiceAction | null {
  if (STYLE_WORDS.test(text)) return null;
  const said = text.trim().replace(/[\s.!;]+$/, '');
  if (hasGreek(said)) {
    // foldGreek keeps the length, so the name can be cut from the words as they were said.
    const t = foldGreek(said);
    const m = /^(?:γραψε|γραψτε|βαλε|δειξε|δωσε)(?: (?:μου|μασ|τουσ))?(?: στον? πινακα)? (?:τον|την|τη|το) (?=\S)/.exec(t);
    const end = t.replace(/ στον? πινακα$/, '').length;
    if (!m || !/(?:^| )(?:τυπο|νομο|θεωρημα|εξισωση|ταυτοτητα)(?= |$)/.test(t.slice(m[0].length, end))) return null;
    const name = said.slice(m[0].length, end);
    return findCommonFormula(name) ? { kind: 'write_formula', text: name } : null;
  }
  const m = /^(?:please\s+)?(?:write|put|show|give|display)(?:\s+(?:down|up))?(?:\s+(?:me|us|them))?(?:\s+on\s+the\s+board)?[\s:,-]+(?:the\s+)?(.+?)(?:\s+(?:up\s+)?on\s+the\s+board)?(?:\s+please)?$/i.exec(said);
  const name = m?.[1] ?? '';
  // "the quadratic equation" is ax² + bx + c = 0, not the formula for its roots.
  if (!name || NOT_ITS_NAME.test(name) || /\bquadratic equation\b/i.test(name) || !/\b(?:formula|equation|law|theorem|rule|identity)\b/i.test(name)) return null;
  if (findCommonFormula(name)) return { kind: 'write_formula', text: name };
  // "Exercise under the second formula": a place, not a name.
  if (/\b(?:under|below|above|over|beside|next to|near|around|in|on|and)\b/i.test(name)) return null;
  return /^(?:[\p{L}'’-]+\s+){1,4}formula$/iu.test(name) ? { kind: 'write_formula', text: name } : null;
}
/** "write Hooke's law", "write the quadratic equation": a name of a rule. The AI decides; without it the words are copied. */
const NAMES_A_RULE_EN = /^(?:the\s+)?(?:[\p{L}'’-]+\s+){1,4}(?:equation|law|theorem|rule|identity)$/iu;

export function needsPlanner(text: string): boolean {
  // «κάνε ένα κουίζ και στείλ' το στα κινητά» is one thing: where the quiz goes is part of it.
  if (hasGreek(text) ? /κουιζ|quiz|τεστ/.test(foldGreek(text)) : /quiz|test/i.test(text)) {
    const { rest, delivery } = hasGreek(text) ? splitDeliveryEl(foldGreek(text).replace(/[.!,;'’]+/g, ' ').replace(/\s+/g, ' ').trim()) : splitDelivery(normalizeCommand(text));
    if (delivery) return MULTI_STEP.test(rest) || AND_VERB.test(rest);
  }
  return MULTI_STEP.test(text) || AND_VERB.test(text) || asksForMore(text) || (AND_TELL.test(text) && !COPIES.test(text));
}

export interface VoicePlanResult {
  steps: VoiceAction[];
  say?: string;
  source: 'rules' | 'ai' | 'offline';
  providerUsed: string | null;
  /** Overheard sentences only: who the AI thinks it was for, and how sure it is. */
  addressee?: { for: Addressee; sure: number };
  /** Follow-along: something Lumina offers to put on the board (never placed by itself). */
  offer?: VoiceAction;
  /** Read-only look-ups the AI asked for before planning. */
  looked?: string[];
}

type AIRaw = Record<string, unknown>;

/**
 * «απάντησα στη Μαρία», «η ερώτηση του Νίκου απαντήθηκε», "I answered Maria": ticks off that
 * student's open question. Only when it is clear which one: one student by that name, with one
 * open question under their name. Anything else is left to the planner.
 */
export function answeredQuestion(text: string, room: Pick<RoomState, 'questions' | 'students'>): VoiceAction | null {
  const t = foldGreek(text).replace(/[.!,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  const name = '(\\p{L}+(?: \\p{L}+)?)';
  const m =
    new RegExp(`^(?:(?:οκ|ωραια|λοιπον|μολισ|ηδη|την|τησ|του) )*απαντησα(?: ηδη| μολισ)? (?:στην?|στον?|(?:στην?|την?) ερωτηση (?:τησ|του)) ${name}$`, 'u').exec(t) ||
    new RegExp(`^(?:η )?ερωτηση (?:τησ|του) ${name} (?:εχει )?(?:ηδη )?απαντη(?:θηκε|θει)$`, 'u').exec(t) ||
    new RegExp(`^(?:εχει )?απαντη(?:θηκε|θει) η ερωτηση (?:τησ|του) ${name}$`, 'u').exec(t) ||
    new RegExp(`^(?:ok )?i(?: just|(?: ha|['’])ve(?: just| already)?)? answered ${name}(?:['’]?s question)?$`, 'u').exec(t) ||
    new RegExp(`^${name}['’]?s question (?:is|was|has been) answered$`, 'u').exec(t);
  if (!m) return null;
  const said = m[1].replace(/['’]s$/, '');
  const open = room.questions.filter((q) => !q.answered && !q.anonymous);
  const authors = [...new Set(open.map((q) => q.authorName))].filter((who) => closestName(said, [{ name: who }]));
  // «στη Μαρία» must not tick off Μαρίνα's question because Maria has none.
  const best = closestName(said, [...room.students, ...authors.map((n) => ({ name: n }))]);
  if (authors.length !== 1 || best?.name !== authors[0]) return null;
  const theirs = open.filter((q) => q.authorName === authors[0]);
  return theirs.length === 1 ? { kind: 'qa_answered', questionId: theirs[0].id } : null;
}

/** What "it" can mean: the teacher's selection, else what Lumina last added or changed. */
type Pointed = Pick<VoiceCommandRequest, 'selectedIds' | 'touchedId' | 'lab' | 'pendingConfirmation'>;
function pointedElement(room: Pick<RoomState, 'pages' | 'currentPageId'>, pointed: Pointed) {
  const selected = pointed.selectedIds || [];
  if (selected.length > 1) return undefined;
  const id = selected[0] || pointed.touchedId;
  return id ? room.pages.find((p) => p.id === room.currentPageId)?.elements.find((e) => e.id === id) : undefined;
}
/** The experiment, book page or tool "it" means: the one just opened or changed, with nothing selected. */
const pointedCard = (room: Partial<Pick<RoomState, 'pages' | 'pinnedWidgets' | 'currentPageId'>>, pointed: Pointed) =>
  pointed.selectedIds?.length ? undefined : (room.pinnedWidgets ?? []).find((w) => w.id === pointed.touchedId && w.pageId === room.currentPageId) ?? onlyThing(room);
/** The one card of a slide with nothing else on it: "it" can mean nothing else. */
function onlyThing(room: Partial<Pick<RoomState, 'pages' | 'pinnedWidgets' | 'currentPageId'>>) {
  const cards = (room.pinnedWidgets ?? []).filter((w) => w.pageId === room.currentPageId);
  return cards.length === 1 && room.pages?.find((p) => p.id === room.currentPageId)?.elements.length === 0 ? cards[0] : undefined;
}

const IT_COLORS: Array<[RegExp, NonNullable<VoiceAction['color']>]> = [
  [/^(?:κοκκιν[οηα]|red)$/, 'red'],
  [/^(?:μπλε|blue)$/, 'blue'],
  [/^(?:πρασιν[οηα]|green)$/, 'green'],
  [/^(?:μαυρ[οηα]|black)$/, 'black'],
  [/^(?:πορτοκαλι|orange)$/, 'orange'],
  [/^(?:μωβ|μοβ|purple)$/, 'purple'],
  [/^(?:καφε|brown)$/, 'brown'],
  [/^(?:γκρι|gray|grey)$/, 'gray'],
];

/**
 * «κάνε το κόκκινο», "make it bigger": nothing but a pronoun and one colour or size. The AI had to
 * guess which item that was and sometimes took the newest one. When the screen knows, it is done
 * at once; otherwise the AI plans it.
 */
export function restyleIt(text: string, room: Pick<RoomState, 'pages' | 'currentPageId'> & Partial<Pick<RoomState, 'pinnedWidgets'>>, pointed: Pointed): VoiceAction | null {
  const t = foldGreek(text).replace(/[.!,;'’]+/g, ' ').replace(/\s+/g, ' ').trim();
  const m =
    /^(?:καν(?:ε)? ?(?:το|τη|την|τον)|κανε (?:τα γραμματα|το κειμενο|τη γραμματοσειρα)|κανε αυτ[οη]ν?|βαψ(?:ε)? ?(?:το|τη|την|τον)) (?:λιγο |πολυ |κι αλλο |ακομα )?((?:πιο )?\S+)(?: και (?:λιγο )?((?:πιο )?\S+))?$/.exec(t) ||
    /^(?:make|turn|colou?r) (?:it|this|that|the (?:text|letters|writing|font)) (?:a (?:bit|little|lot) |much |even )?(\S+)(?: and (?:a (?:bit|little) )?(\S+))?$/.exec(t);
  if (!m) return null;
  const said = [m[1], m[2]].filter(Boolean), colorOf = (w: string) => IT_COLORS.find(([re]) => re.test(w))?.[1];
  const sizeOf = (w: string): 'bigger' | 'smaller' | undefined => /^(?:μεγαλυτερ[οηα]|πιο μεγαλ[οηα]|bigger|larger)$/.test(w) ? 'bigger' : /^(?:μικροτερ[οηα]|πιο μικρ[οηα]|smaller)$/.test(w) ? 'smaller' : undefined;
  const color = said.map(colorOf).find(Boolean), size = said.map(sizeOf).find(Boolean);
  if (Number(Boolean(color)) + Number(Boolean(size)) !== said.length) return null;
  // «Κάνε τα γράμματα πιο μεγάλα» with one text on the slide needs no pointing.
  const texts = /γραμματα|κειμενο|γραμματοσειρα|\bthe (?:text|letters|writing|font)\b/.test(t) ? (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((e) => e.kind === 'text') : [];
  const el = pointedElement(room, pointed) ?? (texts.length === 1 && !pointed.selectedIds?.length ? texts[0] : undefined);
  const card = el || color || texts.length ? undefined : pointedCard(room, pointed);
  if (card) return { kind: 'edit_element', elementId: card.id, size };
  // Pictures and diagrams have no single colour to change.
  if (!el || (color && (el.kind === 'image' || el.kind === 'diagram'))) return null;
  return { kind: 'edit_element', elementId: el.id, ...(color ? { color } : {}), ...(size ? { size } : {}) };
}

const DELETE_IT_EL = new RegExp(
  '^(?:(?:σβησ|διαγραψ|βγαλ|αφαιρεσ)(?:τε|ε)? ?(?:το|τη|την|τον|αυτο|αυτη|αυτην|αυτον)|πετα(?:ξε)? ?(?:το|τη|την|τον)|(?:να )?(?:το|τη|την|τον) (?:σβησ|διαγραψ|βγαλ|αφαιρεσ)(?:εισ|ετε))' +
    '(?: εδω)?(?: απο (?:εδω|εκει|τον πινακα|τη διαφανεια|την διαφανεια))?(?: τωρα)?$'
);
const CLOSE_IT = /^(?:κλεισ(?:ε|τε)? ?(?:το|τη|την|τον|αυτο|αυτη|αυτην)|close (?:it|this|that))$/;
const DELETE_LAST = /^(?:σβησε|διαγραψε|βγαλε|αφαιρεσε|delete|erase|remove) (?:το τελευταιο|the last (?:one|thing|item))(?: (?:που|that) (?:εγραψεσ|εβαλεσ|σχεδιασεσ|εκανεσ|you (?:wrote|drew|added|put|did)))?$/;
const DELETE_IT_EN = /^(?:delete|erase|remove|clear|wipe|get rid of) (?:it|this|that)(?: one)?(?: (?:from|off) (?:here|the (?:board|slide|page|screen)))?(?: now)?$/;
/** «σβήσε το», "delete it": nothing but a pronoun to remove. «σβήσε το σχήμα» and «σβήσε τον πίνακα» are not. */
export function asksToDeleteIt(text: string): boolean {
  if (DELETE_LAST.test(foldGreek(text).replace(/[.!,;'’]+/g, ' ').replace(/\s+/g, ' ').trim())) return true;
  return hasGreek(text) ? DELETE_IT_EL.test(normalizeGreekCommand(text)) : DELETE_IT_EN.test(normalizeCommand(text).replace(/ now$/, ''));
}

/**
 * Removes what "it" means: the selection, else what Lumina last wrote or changed. Null when the
 * screen doesn't know; then the AI plans it. "It" is one item, so it never clears the board, and
 * it is no undo: with something selected that took back an unrelated step.
 */
export function deleteIt(text: string, room: Pick<RoomState, 'pages' | 'currentPageId'> & Partial<Pick<RoomState, 'pinnedWidgets'>>, pointed: Pointed): VoiceAction | null {
  if (!asksToDeleteIt(text)) return null;
  // «Το τελευταίο» is what came last on the slide, whatever is selected.
  const last = DELETE_LAST.test(foldGreek(text).replace(/[.!,;'’]+/g, ' ').replace(/\s+/g, ' ').trim());
  const id = last ? room.pages.find((p) => p.id === room.currentPageId)?.elements.at(-1)?.id : pointedElement(room, pointed)?.id ?? pointedCard(room, pointed)?.id;
  return id ? { kind: 'delete_element', elementId: id } : null;
}
const DELETE_IT_NOTE = 'This asks to remove one item ("it"), never the whole board: delete_element with its ref (or undo, when the last thing Lumina did was not an item on the board). Not clear_board. When you can\'t tell which item, ask which one.';

/**
 * The teacher says what they did themselves («απάντησα στη Μαρία», "I answered her") and the AI
 * replies «Καταγράφηκε» without a step that records anything. That reply is not true.
 */
export function claimsUndoneWork(said: string, steps: VoiceAction[]): boolean {
  if (!steps.length || steps.some((s) => s.kind !== 'answer' && s.kind !== 'none')) return false;
  if (!/^(?:\S+ ){0,2}\p{L}{2,}(?:σα|ξα|ψα)(?= |$)|^(?:\S+ )?i(?: |['’]ve )/u.test(foldGreek(said).replace(/[.!,]+/g, ' ').replace(/\s+/g, ' ').trim())) return false;
  return steps.some((s) =>
    /^(?:(?:οκ|ενταξει|εγινε|ωραια|ok|okay|done|got it)[\s,.!:]+)?(?:(?:το |την |τον )?(?:καταγραφηκε|καταγραψα|σημειωθηκε|σημειωσα|αποθηκευτηκε|αποθηκευσα|ενημερωθηκε|ενημερωσα)|(?:i(?: have|['’]ve)? )?(?:noted|recorded|marked|saved|updated))(?!\p{L})/u.test(foldGreek(s.reply || ''))
  );
}

/** A request for a definition: the AI tends to answer it with the bare formula. */
export function asksForDefinition(text: string): boolean {
  return /^(?:\S+ ){0,4}ορισμο(?:υσ)?(?: |$)|\bdefin(?:e|ition)\b/.test(foldGreek(text));
}
/** «Σχεδίασε … και εξήγησε …», «γράψε σημειώσεις δίπλα στο πείραμα»: the notes share the slide with the drawing or the card, so they are short unless a full page was asked for. */
const FULL_PAGE = /αναλυτικ|λεπτομερ|πληρεισ|ολοκληρη|\b(?:detail\w*|full|complete|thorough\w*|in depth)\b/;
export const besideDrawing = (step: VoiceAction, steps: VoiceAction[], said: string, room?: Pick<RoomState, 'pinnedWidgets' | 'currentPageId'>): VoiceAction =>
  (steps.some((s) => /^(?:draw_diagram|visualise|organise|plot)$/.test(s.kind) && !s.elementId) || (room && besideOrAboutIt(said) && cardsHere(room).length)) && !FULL_PAGE.test(foldGreek(said)) ? { ...step, length: 'short', ...(step.text ? { text: withoutBeside(step.text) } : {}) } : step;

/** What the exact drawing of the same plan has in it, so that the words beside it speak of the same body, not of one with other numbers. */
export function whatItShows(steps: VoiceAction[], el: boolean): string | undefined {
  const spec = steps.map((s) => (s.kind === 'draw_diagram' && !s.elementId && s.text ? exactDrawing(s.text) : null)).find((d) => d?.type === 'model');
  if (spec?.type !== 'model') return undefined;
  const letters = spec.kind === 'slope' ? (el ? '; letters: φ, B, B_x, B_y, N, T for the friction' : '; letters: φ, W, W_x, W_y, N, f for the friction') : '';
  return `${describeModel(spec)}${letters}`;
}

/** «Νέα διαφάνεια με τίτλο Εποχές και σχεδίασε τις εποχές»: what is asked for on the new slide. */
export function onNewSlide(text: string, room: RoomState): { slide: VoiceAction; rest: string } | null {
  const own = forNewSlide(text);
  if (own) return { slide: { kind: 'new_slide' }, rest: own };
  for (const [head, rest] of seams(text)) {
    const slide = instantAction(head, room).action;
    if (slide?.kind === 'new_slide') return { slide, rest };
  }
  return null;
}

/** What needs nothing that is already on the slide, and nothing from the request before it. */
const ON_ITS_OWN = new Set<VoiceAction['kind']>(['new_slide', 'draw_diagram', 'start_timer', 'go_to_slide', 'set_background', 'open_tool', 'organise', 'write_on_board', 'write_formula', 'split_board', 'instrument', 'add_shape', 'add_sticky']);
/** With the item found by its name, or by «το» right after a step on it: «κάνε το γράφημα πιο μικρό και πήγαινέ το αριστερά». */
const ON_ITEM = new Set<VoiceAction['kind']>(['edit_element', 'move_element', 'delete_element', 'copy_element', 'highlight_element']);
/**
 * Several requests in one sentence, each of which the app understands by itself: done in their order, at once, without the AI
 * (which once opened an experiment for «νέα διαφάνεια με τίτλο Εποχές και σχεδίασε τις εποχές»). One it does not know → all to the AI.
 */
export function oneByOne(text: string, room: RoomState, parts = 4, last?: VoiceAction): VoiceAction[] | null {
  if (parts < 2) return null;
  text = bareCommand(text) ?? text;
  // «Βάλε τρία αυτοκόλλητα που λένε …», «έναν κύκλο και ένα τρίγωνο».
  const alike = severalOf(text);
  if (alike) return alike;
  // «Γράψε ορμή με κόκκινο και ενέργεια με μπλε», «γράψε αριστερά Υπέρ και δεξιά Κατά»: two texts, each with a place or a colour of its own.
  const verb = /^(?:γράψε|γραψε|write)(?: (?:μου|μας|me|us))? /iu.exec(text)?.[0];
  for (const m of verb ? text.matchAll(/\s*,\s*(?:(?:και|and)\s+)?|\s+(?:και|κι|and)\s+/gu) : []) {
    const two = [text.slice(0, m.index), `${verb}${text.slice(m.index + m[0].length)}`].map((s) => instantAction(s, room).action ?? headingAt(s));
    if (two.every((s) => s && /^write_(?:on_board|formula)$/.test(s.kind)) && ((two[0]!.position && two[1]!.position) || (two[0]!.color && two[1]!.color) || (two[0]!.near && two[1]!.near && two[0]!.near !== two[1]!.near))) return two as VoiceAction[];
  }
  const group = asksForMore(text) ? null : groupSaid(text, room, (said, only) => instantAction(said, only).action);
  if (group) return group;
  const numbered = numberLines(text, room);
  if (numbered) return numbered;
  // «Κάνε όλα τα κείμενα μπλε», "make all the text bigger".
  const every = /^((?:κάνε|κανε|βάψε|βαψε|make|colou?r|paint|turn) )(?:όλα τα κείμενα|ολα τα κειμενα|όλα τα γράμματα|ολα τα γραμματα|all (?:of )?the (?:texts?|words|writing|letters)) (\S+(?: \S+)?)$/iu.exec(text);
  const texts = every ? (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).filter((e) => e.kind === 'text' && !e.boxColor && /[\p{L}\d]/u.test(e.text)) : [];
  if (every && texts.length && texts.length <= 10) {
    const all = texts.map((e) => restyleIt(`${every[1]}${/[α-ω]/i.test(every[1]) ? 'το' : 'it'} ${every[2]}`, room, { touchedId: e.id }));
    if (all.every((s) => s?.kind === 'edit_element')) return all as VoiceAction[];
  }
  // «Κάνε το Υπέρ πράσινο και το Κατά κόκκινο», «σβήσε το γράφημα και τον τίτλο»: the same done to two items.
  const same = /^(?:κάν(?:ε)|κανε|βάψε|βαψε|σβήσε|σβησε|διάγραψε|διαγραψε|βγάλε|βγαλε|κύκλωσε|κυκλωσε|υπογράμμισε|υπογραμμισε|μεγάλωσε|μεγαλωσε|μίκρυνε|μικρυνε|αντίγραψε|αντιγραψε|make|colou?r|paint|delete|remove|erase|circle|underline|highlight|enlarge|shrink|copy)(?: (?:μου|μας))? /iu.exec(text)?.[0];
  for (const m of same ? text.matchAll(/\s*,\s*(?:(?:και|and)\s+)?|\s+(?:και|κι|and)\s+/gu) : []) {
    const two = [text.slice(0, m.index), `${same}${text.slice(m.index + m[0].length)}`].map((s) => instantAction(s, room).action);
    if (two.every((s) => s?.elementId && /^(?:edit|delete|highlight|copy)_element$/.test(s.kind)) && two[0]!.kind === two[1]!.kind && two[0]!.elementId !== two[1]!.elementId) return two as VoiceAction[];
    // «Κάνε το Υπέρ μεγάλο και κόκκινο»: one item, both at once.
    const it = two[0]?.kind === 'edit_element' && /^(?:κάνε|κανε|make) /iu.test(same!) ? restyleIt(`${same}${/[α-ω]/i.test(same!) ? 'το' : 'it'} ${text.slice(m.index + m[0].length)}`, room, { touchedId: two[0].elementId }) : null;
    if (it?.kind === 'edit_element') return [{ ...two[0]!, ...it }];
  }
  const alone = (said: string, r: RoomState, before?: VoiceAction): VoiceAction | null => {
    const it = before && (before.kind === 'edit_element' || before.kind === 'move_element' || before.kind === 'highlight_element') ? { touchedId: before.elementId } : {}, a = instantAction(said, r, it).action;
    return a && (ON_ITEM.has(a.kind) ? a.elementId : ON_ITS_OWN.has(a.kind) && !a.elementId && !a.target) ? a : null;
  };
  const own = forNewSlide(text);
  for (const [head, rest] of own ? [['', own]] : seams(text)) {
    const first: VoiceAction | null = own ? { kind: 'new_slide' } : alone(head, room, last);
    if (!first) continue;
    // «Γράψε Κύματα και κάνε το κόκκινο»: one step.
    const so = madeSo(first, rest);
    if (so) return [so];
    const next = first.kind === 'new_slide' ? { ...room, pages: room.pages.map((p) => (p.id === room.currentPageId ? { ...p, elements: [] } : p)) } : room;
    const one = alone(rest, next, first), others = one ? [one] : oneByOne(rest, next, parts - 1, first);
    if (!others) continue;
    const all = [first, ...others];
    // Words that go with a drawing are placed by the plan as one explanation; two texts may be one dictated sentence.
    if (all.filter((s) => s.kind === 'write_on_board').length > 1) return null;
    if (all.some((s) => s.kind === 'draw_diagram' || s.kind === 'organise' || s.kind === 'add_shape') && all.some((s) => s.kind === 'write_on_board' || s.kind === 'write_formula')) return null;
    return all;
  }
  return null;
}

const DEFINITION_NOTE = 'This asks for a definition: write_on_board with one full sentence in words saying what it is (its formula may follow in the same text), not write_formula.';

const LANGUAGE_NAME =
  /(?:^|\s)(?:(?:στα|στην|στη) (?:αγγλικ|ελληνικ|γαλλικ|γερμανικ|ιταλικ|ισπανικ|λατινικ|αλβανικ|τουρκικ|ρωσικ)[αη](?:\s|$)|(?:in|into|to) (?:english|greek|french|german|italian|spanish|latin|albanian|turkish|russian)(?:\s|$))/;
/** «μετάφρασε τον τίτλο στα αγγλικά», "write … in Greek": a text in another language, not a switch of the lesson. */
export function asksForTranslation(text: string): boolean {
  const t = foldGreek(text).replace(/[.!,;:'’«»"]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/(?:^|\s)(?:μεταφρα[σζ]|translat)/.test(t)) return true;
  return LANGUAGE_NAME.test(t) && /(?:^|\s)(?:γραψ|βαλ|καν|write|put|make)\S*(?:\s|$)/.test(t) && !/γλωσσα|language/.test(t);
}
const TRANSLATION_NOTE =
  'This asks for a text in another language: give the translated words as "text". An item already on the board -> edit_element with its ref (the title on the board, not rename_slide); new text -> write_on_board, without the words that name the language. Do it although the class speaks another language.';

/**
 * One planner call, plus at most one more when the AI first asks to look something up
 * ({"look":[...]}): the server runs the read-only look-ups and asks again with the results.
 */
/** Longest a command may take on the server, both planner calls included. */
export const VOICE_COMMAND_BUDGET_MS = 14000;

async function askPlanner(
  systemPrompt: string,
  userPrompt: string,
  req: VoiceCommandRequest
): Promise<{ raw: AIRaw; providerUsed: string | null; looked: string[] } | null> {
  // One deadline for the whole command, look-up round included, so the answer (or a clear
  // "took too long") always arrives before the teacher's screen gives up on it.
  const deadline = Date.now() + VOICE_COMMAND_BUDGET_MS;
  const ask = (prompt: string) =>
    runConfiguredJsonAI({
      memory: false, // planning board actions needs no memory, and this call must stay fast
      systemPrompt,
      userPrompt: prompt,
      maxTokens: 1400,
      fast: true,
      timeoutMs: Math.max(1500, Math.min(9000, deadline - Date.now())),
    });
  const first = await ask(userPrompt);
  if (!first) return null;
  const raw = (first.raw && typeof first.raw === 'object' ? first.raw : {}) as AIRaw;
  const looks = readVoiceLookups(raw);
  if (!looks.length) return { raw, providerUsed: first.providerUsed, looked: [] };
  // Heard without the name and not meant for Lumina: nothing to look up.
  if (req.overheard && readAddressee(raw).for !== 'lumina') return { raw, providerUsed: first.providerUsed, looked: [] };
  const results = runVoiceLookups(looks, { room: req.room, quiz: req.quiz, pollChoices: req.pollChoices, slideTimes: req.slideTimes, learning: await learningFor(looks, req.learning), files: req.files });
  const second = await ask(`${userPrompt}\n\nLook-up results:\n${results}\n\nNow reply with the plan. No more look-ups.`);
  const looked = looks.map((l) => l.kind);
  if (!second) return { raw: { steps: [{ kind: 'none', reply: 'I looked it up but couldn’t finish. Try again.' }] }, providerUsed: first.providerUsed, looked };
  const raw2 = (second.raw && typeof second.raw === 'object' ? second.raw : {}) as AIRaw;
  // The second answer may leave out "for"/"sure"; keep the first one's then.
  if (req.overheard && raw2.for === undefined) Object.assign(raw2, { for: raw.for, sure: raw.sure });
  return { raw: raw2, providerUsed: second.providerUsed, looked };
}

/** Words that ask for a colour, or for something to stand out. Folded Greek, or English. */
const COLOR_WORDS =
  /χρωμα|κοκκιν|μπλε|γαλαζι|πρασιν|μαυρ|πορτοκαλ|μωβ|μοβ|καφε|γκρι|κιτριν|ροζ|τονισ|εντον|σημαντικ|colou?r|\b(?:red|blue|green|black|orange|purple|brown|gr[ae]y|yellow|pink|highlight|bold|important|stand out)\b/;

/** Words that name a place on the slide. Folded Greek, or English. */
const PLACE_WORDS =
  /πανω|κατω|δεξι|αριστερ|κεντρ|μεση|γωνι|διπλα|πλαι|κορυφ|στηλ|\b(?:top|bottom|left|right|cent(?:er|re)|middle|corner|above|below|under(?:neath)?|beside|next to|side|columns?)\b/;

/** Small habits of the AI, put right: a "cancel" before the real command, a colour or a place nobody asked for. */
const ONLY_DOTS = /^(?:\s|\$|\\(?:[lcvd]?dots[cbmio]?|quad|qquad)(?![a-zA-Z])|\\[,;: ]|[.…,;])*(?:\\[lcvd]?dots[cbmio]?|…|\.{3})(?:\s|\$|\\[,;: ]|[.…])*$/;
export function tidySteps(steps: VoiceAction[], text: string): VoiceAction[] {
  // The live voice calls a tool directly and has no sentence to compare with.
  if (!text.trim()) return steps;
  // «ναι, αλλά με πέντε ερωτήσεις»: the new quiz already takes the place of what was offered.
  // «\dots» as a formula of its own, for the formulas it did not know: nothing to write.
  const known = steps.filter((s) => !(steps.length > 1 && (s.kind === 'write_formula' || s.kind === 'write_on_board') && ONLY_DOTS.test(s.latex || s.text || '')));
  const real = known.length > 1 && known[0].kind === 'cancel' ? known.slice(1) : known;
  const said = foldGreek(text);
  const placed = PLACE_WORDS.test(said) ? real : real.map((s) => {
    // Without a place the board puts each line under the last one, instead of the three corners of the slide.
    if (!s.position || s.kind === 'move_element') return s;
    const { position: _unasked, ...rest } = s;
    return rest;
  });
  if (COLOR_WORDS.test(said)) return placed;
  return placed.map((s) => {
    if (s.kind !== 'write_on_board' || !s.color) return s;
    const { color: _unasked, ...rest } = s;
    return rest;
  });
}

/**
 * «βάλε έναν τίτλο που να λέει Κρούσεις» while another slide is already called «Κρούσεις»: giving
 * that slide the name it has does nothing, so the open slide is the one that was meant.
 */
export function titleOpenSlide(steps: VoiceAction[], pages: Array<{ title: string }>): VoiceAction[] {
  return steps.map((s) => {
    if (s.kind !== 'rename_slide' || !s.slideNumber || !s.title) return s;
    const named = pages[s.slideNumber - 1]?.title;
    if (!named || foldGreek(named).trim() !== foldGreek(s.title).trim()) return s;
    const { slideNumber: _other, ...rest } = s;
    return rest;
  });
}

/** Resolves refs and finishes each step on the server (names, groups, tables, solutions, formulas). */
/** «πάρε τις σημειώσεις από το βιβλίο … και βρες ένα πείραμα»: the notes are the book's unit's, and the experiment is that unit's. */
function withBook(steps: VoiceAction[], said: string, room: RoomState): VoiceAction[] {
  if (/(?:^|[^\p{L}])(?:βιβλι(?:ο|ου|α)|(?:text)?book)(?![\p{L}])/u.test(foldGreek(said)) && !steps.some((s) => s.kind === 'open_book')) {
    const at = steps.findIndex((s) => s.kind === 'write_notes' && s.text);
    if (at >= 0 && !('reply' in placeOf({ kind: 'open_book', text: steps[at].text }, room))) steps = steps.map((s, i): VoiceAction => (i === at ? { ...s, kind: 'open_book', part: 'notes' } : s));
  }
  if (!steps.some((s) => s.kind === 'open_book')) return steps;
  return steps.map((s): VoiceAction => (s.kind === 'none' && s.reply === 'Which experiment?' ? { kind: 'open_lab', lab: 'for_unit' } : s));
}

const SOMEONE = /(?<!\p{L})(?:(?:man|woman|person|people|boy|girl|child|children|kid|worker|cyclist|runner|swimmer|diver|skier|student)s?|ανθρωπ(?:οσ|ο|ου|οι|ουσ)|αντρασ?|γυναικα|παιδι(?:α)?|αγορι|κοριτσι|εργατησ?|ποδηλατησ?|δρομεασ?|κολυμβητησ?|σκιερ|μαθητησ?|μαθητρια)(?!\p{L})/u;

/** "draw a lever in balance" is no experiment about balancing equations: one that the words do not name is drawn. */
/** Someone doing something. The forces on them stay a diagram: a body and its arrows. */
const someoneDoing = (said: string): boolean => { const t = foldGreek(said); return SOMEONE.test(t) && !/δυναμ|forces?\b/.test(t); };

export function drawnNotOpened(steps: VoiceAction[], said: string): VoiceAction[] {
  const t = foldGreek(said);
  if (!/^(?:(?:lumina|λουμινα|σε|παρακαλω|please|can you|μπορεισ να)[ ,]+)*(?:draw|sketch|σχεδιασ\S*|ζωγραφισ\S*)(?= )/.test(t) || /πειραμα|προσομοιωσ|εργαστηρι|experiment|simulation|\blab\b/.test(t)) return steps;
  // Someone doing something is a picture, whatever experiment the rest of the words name («a man pulling a suitcase with friction»).
  if (SOMEONE.test(t)) return steps.map((s): VoiceAction => ((s.kind === 'open_lab' && s.lab !== 'for_unit') || (s.kind === 'draw_diagram' && !s.target && someoneDoing(said)) ? { kind: 'visualise', text: said.slice(0, 300) } : s));
  // «… and label its parts»: names on a picture, not an experiment.
  if (/(?<!\p{L})(?:label|name the|ονομασε|σημειωσε τα (?:μερη|ονοματα))(?!\p{L})/u.test(t)) steps = steps.map((s): VoiceAction => (s.kind === 'open_lab' && s.lab !== 'for_unit' ? { kind: 'draw_diagram', text: said.slice(0, 300) } : s));
  return steps.map((s): VoiceAction => (s.kind === 'open_lab' && s.lab !== 'for_unit' && (findLab(said)?.id !== s.lab || exactDrawing(said) || asksExactDrawing(said.split(CLAUSE)[0])) ? { kind: 'draw_diagram', text: said.slice(0, 300) } : s));
}

/** The solution planned before its exercise: the exercise is written first, or the class reads the answer to nothing. */
export function questionFirst(steps: VoiceAction[]): VoiceAction[] {
  const writes = (s: VoiceAction) => s.kind === 'write_on_board' || s.kind === 'write_formula';
  const asks = (s: VoiceAction) => s.kind === 'write_on_board' && /^(?:ασκηση|προβλημα|εκφωνηση|exercise|problem)(?: \d+)? ?[:.\n]/.test(foldGreek(s.text ?? '').trim());
  const at = steps.findIndex(asks), first = steps.findIndex(writes);
  if (at <= first || steps.filter(asks).length !== 1 || !steps.slice(first, at).every(writes)) return steps;
  return [...steps.slice(0, first), steps[at], ...steps.slice(first, at), ...steps.slice(at + 1)];
}

/** «Εξήγησε τη δεύτερη», "explain the first cause": two or three sentences on that one point, not a page of notes. */
const EXPLAIN_ONE = /^(?:(?:lumina|λουμινα|παρακαλω|please|can you|could you|μπορεισ να)[ ,]+)*(?:explain|εξηγησε|εξηγησεισ|εξηγηστε|αναλυσε)(?: (?:to us|μου|μασ|us))? (?:the |την? |το |τον )?(?:first|second|third|fourth|fifth|last|πρωτ[ηοα]|δευτερ[ηοα]|τριτ[ηοα]|τεταρτ[ηοα]|πεμπτ[ηοα]|τελευται[αο]|[1-5](?:st|nd|rd|th|η|ο)?)(?: (?:one|1|cause|reason|point|line|step|sentence|item|example|effect|αιτια|αιτιο|λογο|σημειο|γραμμη|βημα|προταση|παραδειγμα|συνεπεια))?[.!;?]*$/;
export const onePointExplained = (steps: VoiceAction[], said: string): VoiceAction[] =>
  steps.length === 1 && steps[0].kind === 'write_notes' && !steps[0].near && EXPLAIN_ONE.test(foldGreek(said).trim()) ? [{ ...steps[0], length: 'aside' }] : steps;

/**
 * «Γράψε μια άσκηση για την ταχύτητα» planned as the exercise and «υ = s/t =» under it: the class is to think of the formula.
 * Only a formula in letters under an exercise with numbers; an integral or an equation to be worked on is the exercise itself.
 */
export function methodNotGiven(steps: VoiceAction[], said: string): VoiceAction[] {
  const t = foldGreek(said);
  if (!/(?:ασκησ|προβλημα|\b(?:exercise|problem)s?\b)/.test(t) || /(?:τυπο|σχεση|εξισωσ|λυσ|λυμεν|απαντησ|υποδειξ|βοηθ|εξηγ|θεωρια|μεθοδο|\b(?:formula|equation|solution|solved?|answer|hint|help|explain|theory|method|with)\b)/.test(t)) return steps;
  const at = steps.findIndex((s) => s.kind === 'write_on_board' && (s.text?.match(/\d+(?:[.,]\d+)?/g) ?? []).length >= 2);
  if (at < 0) return steps;
  const LAW = /^(?:\\[a-zA-Z]+|[\p{L}])(?:_(?:\{[^{}]*\}|[\p{L}\d]))?=[^=]+=?$/u;
  const law = (latex: string) => {
    // «Δx = x₂ − x₁» is a law about places, «x² − 4» is not.
    const bare = latex.replace(/\\Delta\s*(?:x|\\vec\{x\})|x\((?:t(?:_\{?\w+\}?)?|\d+)\)|x(?=_)/g, 's').replace(/\\(?:,|;|!|quad|displaystyle|left|right|cdot|times|Delta)|\s/g, '').replace(/\\[td]?frac(?:\{1\}\{2\}|12)|\^(?:2|\{2\})/g, '');
    return LAW.test(bare) && !/\d|x|\\(?:int|lim|sum|sqrt\{\})|\\\\/.test(bare.replace(/_(?:\{[^{}]*\}|\d)/g, ''));
  };
  return steps.filter((s, i) => !(i > at && s.kind === 'write_formula' && s.latex && law(s.latex)));
}

/** «Γράψε μια άσκηση με πίνακες για την τάξη» planned as the exercise and the program that solves it: the class is to write the program. */
export function solutionNotGiven(steps: VoiceAction[], said: string): VoiceAction[] {
  const t = foldGreek(said);
  if (!/(?:ασκησ|προβλημα|\b(?:exercise|problem)s?\b)/.test(t) || /(?:λυσ|λυμεν|απαντησ|προγραμμα|αλγοριθμ|κωδικα|\b(?:solution|solved?|answer|program|algorithm|code)\b)/.test(t)) return steps;
  const at = steps.findIndex((s) => (s.kind === 'write_on_board' && !s.code && (s.text ?? '').length > 40) || (s.kind === 'write_notes' && s.length === 'exercise'));
  return at < 0 ? steps : steps.filter((s, i) => i <= at || !(s.kind === 'write_program' || s.kind === 'solve_steps'));
}

const HELPS = /^(?:υποδειξη|βοηθεια|παρατηρηση|hint|note|remark)$/;
/**
 * A sentence planned as a formula («\text{Λύστε την εξίσωση: } t^2 - 7t + 12 = 0 \text{ (δοκιμάστε …)}»): a formula is one line and
 * ran off the board. As text it is broken into lines. Formulas in rows and a few words beside a formula stay.
 */
export function wordsAsText(steps: VoiceAction[]): VoiceAction[] {
  const bare = (x: string) => x.replace(/^(?:\\[,;! ]|\s)+|(?:\\[,;! ]|\s)+$/g, '');
  return steps.map((s) => {
    if (s.kind !== 'write_formula' || !s.latex || /\\begin|\\\\/.test(s.latex)) return s;
    const parts = s.latex.split(/\\text\{([^{}]*)\}/), words = parts.filter((_, i) => i % 2).join(' ').match(/\p{L}{2,}/gu) ?? [];
    // Inside a fraction or an index the words belong to the formula.
    if (words.length < 5 || parts.some((x, i) => i % 2 === 0 && (x.match(/\{/g) ?? []).length !== (x.match(/\}/g) ?? []).length)) return s;
    const text = parts.map((x, i) => (i % 2 ? x.trim() : bare(x) && `$${bare(x)}$`)).filter(Boolean).join(' ').replace(/ ([.,;:)])/g, '$1').trim();
    const { latex: _signs, label, ...rest } = s;
    const head = label && HELPS.test(foldGreek(label)) && !foldGreek(text).startsWith(foldGreek(label)) ? `${label}: ` : '';
    return { ...rest, kind: 'write_on_board', text: head + text };
  });
}

/** «γράψε πόσο είναι το διάστημα» planned as a sum and a line that stops before its result: the result ends the line. */
export function withResult(steps: VoiceAction[], planned: VoiceAction[]): VoiceAction[] {
  if (steps.length !== 2 || planned[0]?.kind !== 'calculate' || steps[0].kind !== 'answer' || steps[1].kind !== 'write_on_board') return steps;
  const value = /= ([^=]+)$/.exec(steps[0].reply ?? '')?.[1].trim();
  const text = (steps[1].text ?? '').trim();
  const number = value?.split(' ')[0];
  if (!value || !number || text.includes(number) || /(?:_{2,}|\.{3}|…|;|\?)$/.test(text)) return steps;
  if (/[:=]$/.test(text)) return [{ ...steps[1], text: `${text} ${value}` }];
  return /=/.test(text) ? [{ ...steps[1], text: `${text} = ${value}` }] : steps;
}

/** The numbers said about an experiment reach it, also when the plan left them out. */
function withDetails(step: VoiceAction, steps: VoiceAction[], said: string): VoiceAction {
  if (steps.filter((s) => s.kind === 'open_lab').length > 1 || steps.some((s) => s.kind === 'set_parameter' || s.kind === 'animate_parameter')) return step;
  const numbers = (t: string): string[] => foldedWithDigits(foldGreek(t)).match(/\d+(?:[.,]\d+)?/g) ?? [];
  const has = numbers(step.details ?? '');
  // Only what is said about the experiment itself, when other things were asked for too.
  const parts = said.split(/\s*[,;·]\s+|\s+(?:και|and|then|μετά|ύστερα)\s+/i).filter(Boolean);
  const first = parts.findIndex((p) => numbers(p).length || /(?:^|\s)(?:χωρίς|without|no)\s/i.test(p));
  if (first < 0 || steps.length > 1 || !numbers(said).some((n) => !has.includes(n))) return step;
  const from = said.indexOf(parts[first]);
  return { ...step, details: said.slice(from).replace(/[.!;]+$/, '').slice(0, 240) };
}

const SIMULATED = new Set(['Φυσική', 'Χημεία', 'Βιολογία', 'Οικονομία']);
const canSimulate = (l: LessonChapter): boolean => SIMULATED.has(l.subject) && !labsForLesson(l).length;
const simulationFor = (l: LessonChapter, greek: boolean): string =>
  greek
    ? `Προσομοίωση για την ενότητα «${lessonTitle(l)}» (${l.subject}, ${GRADE_NAMES[l.grade].el}): το πιο χαρακτηριστικό φαινόμενο της ενότητας, με τα μεγέθη που αλλάζει ο καθηγητής.`
    : `A simulation for the unit «${lessonTitle(l)}» (${l.subject}, ${GRADE_NAMES[l.grade].en}): the most typical phenomenon of the unit, with the quantities the teacher changes.`;

const CLAUSE = /(?:,\s*|\s+)(?:και|and)\s+(?=(?:(?:μετά|μετα|ύστερα|υστερα|έπειτα|επειτα|then)\s+)?(?:γράψ|γραψ|εξήγησ|εξηγησ|πες|πρότειν|προτειν|κάνε ένα κουίζ|κανε ενα κουιζ|βάλε χρονόμετρο|βαλε χρονομετρο|write|explain|tell|suggest|start a timer|set a timer|make a quiz))/iu;
/**
 * «Σχεδίασε την ομαλή κυκλική κίνηση και γράψε δίπλα τους τύπους»: the AI tells the drawing tool more than was said, and what
 * the app draws exactly is not recognised any more. When the teacher's own words for the one drawing are enough, those are used.
 */
export function drawnAsSaid(steps: VoiceAction[], text: string): VoiceAction[] {
  const drawings = steps.filter((s) => (s.kind === 'draw_diagram' && !s.elementId && !s.target) || s.kind === 'visualise');
  // The curves of supply and demand plotted as two plain lines: the drawing the app has of them is asked for.
  if (!drawings.length && steps.length > 1) {
    const head = text.split(CLAUSE)[0], plotted = steps.find((s) => s.kind === 'plot' && !s.elementId && !s.target);
    if (plotted && head !== text && asksExactDrawing(head)?.type === 'model') return steps.flatMap((s): VoiceAction[] => (s === plotted ? [{ kind: 'draw_diagram', text: head }] : s.kind === 'plot' ? [] : [s]));
  }
  if (drawings.length !== 1 || steps.length < 2 || exactDrawing(drawings[0].text || '')) return steps;
  const said = text.split(CLAUSE)[0];
  return said !== text && asksExactDrawing(said) ? steps.map((s): VoiceAction => (s === drawings[0] ? { ...s, kind: 'draw_diagram', text: said } : s)) : steps;
}

/** «Σχεδίασε … και εξήγησε …» and the AI only drew: the explanation is written too, never dropped without a word. */
export function explainedToo(steps: VoiceAction[], text: string): VoiceAction[] {
  const [drawing, ...more] = text.split(CLAUSE), rest = more.join(' ').trim();
  if (!/^(?:(?:μετα|υστερα|επειτα|then)\s+)?(?:εξηγησ|explain)/.test(foldGreek(rest)) || !steps.some((s) => (s.kind === 'draw_diagram' && !s.elementId && !s.target) || s.kind === 'visualise')) return steps;
  if (steps.some((s) => /^(?:write_|answer$|add_sticky$|solve_steps$|open_book$|make_table$|organise$)/.test(s.kind))) return steps;
  return [...steps, { kind: 'write_notes', text: `${drawing.replace(/^\s*(?:(?:λούμινα|lumina)[,\s]+)?\S+\s+/i, '')}: ${rest}`.slice(0, 300), length: 'short' }];
}

/** The explanation beside an inclined plane speaks of friction: then the drawing has it too, unless a smooth one was asked for. */
function sameFriction(steps: VoiceAction[], text: string): VoiceAction[] {
  const smooth = /λει(?:ο|ου)(?!\p{L})|smooth|frictionless|(?:χωρισ|διχωσ|no|without) (?:τριβ|friction)/u;
  const words = steps.filter((s) => s.kind === 'write_on_board').map((s) => foldGreek(s.text ?? '')).join(' ');
  if (!/τριβ|friction/.test(words) || smooth.test(words) || smooth.test(foldGreek(text))) return steps;
  return steps.map((s): VoiceAction => {
    const spec = s.kind === 'draw_diagram' && !s.elementId && !s.target ? exactDrawing(s.text || '') : null;
    return spec?.type === 'model' && spec.kind === 'slope' && !spec.c && !smooth.test(foldGreek(s.text!)) ? { ...s, text: `${s.text!.replace(/[.!\s]+$/, '')} ${/[α-ω]/i.test(s.text!) ? 'με τριβή' : 'with friction'}` } : s;
  });
}

export async function finishVoiceSteps(steps: VoiceAction[], req: VoiceCommandRequest, ctx: VoiceBoardContext): Promise<VoiceAction[]> {
  const subject = req.room.subject;
  steps = titleOpenSlide(tidySteps(steps, req.text), req.room.pages).map((s) => stepWithoutPlace(s, req.room));
  steps = writtenBesideItem(steps, req.text, req.room);
  steps = twoLists(steps, !req.room.pages.find((p) => p.id === req.room.currentPageId)?.elements.length && !(req.room.pinnedWidgets ?? []).length);
  if (asksForSquare(req.text)) steps = steps.map((s) => (s.kind === 'add_shape' && s.shape === 'rect' ? { ...s, equal: true } : s));
  // «Βάλε τη γωνία 40 και ξεκίνα το» planned as pause, set, start: an experiment that stands still is not paused first.
  if (steps.length > 1 && req.lab?.playing === false) steps = steps.filter((s, i) => !(s.kind === 'run_experiment' && s.act === 'pause' && steps.slice(0, i).every((x) => x.kind !== 'run_experiment') && steps.length > i + 1));
  if (claimsUndoneWork(req.text, steps)) return [{ kind: 'none', reply: 'I haven’t changed anything. Tell me what to mark or write.' }];
  if (asksToDeleteIt(req.text)) {
    const it = deleteIt(req.text, req.room, req);
    if (it) return [it];
    steps = steps.map((s): VoiceAction => (s.kind === 'clear_board' ? { kind: 'none', reply: 'Which item should I remove?' } : s));
  }
  const fresh = steps[0]?.kind === 'new_slide' && steps.length > 1 ? onNewSlide(req.text, req.room) : null, asked = fresh?.rest ?? req.text;
  // On a new slide a drawing is a new one: the one of the slide before is not there to be changed.
  if (steps[0]?.kind === 'new_slide') steps = steps.map((s): VoiceAction => { if (s.kind !== 'draw_diagram' || !(s.target || s.elementId)) return s; const { target: _t, elementId: _e, ...rest } = s; return rest; });
  steps = onePointExplained(wordsAsText(solutionNotGiven(methodNotGiven(questionFirst(drawnNotOpened(withBook(steps, req.text, req.room), asked)), asked), asked)), asked);
  // «Σχεδίασε το πείραμα στον πίνακα» planned as opening the one that is open: a picture of it, no second one over it.
  if (/^(?:(?:lumina|λουμινα|παρακαλω|please|can you|μπορεισ να)[ ,]+)*(?:draw|sketch|σχεδιασ\S*|ζωγραφισ\S*) /.test(foldGreek(asked))) steps = steps.map((s): VoiceAction => (s.kind === 'open_lab' && cardsHere(req.room).some((w) => labIdOf(w.widgetKind) === s.lab) ? { kind: 'run_experiment', act: 'picture_on_board' } : s));
  // The explanation first: with it the drawing can be told from its words, and is the exact one that was asked for.
  steps = sameFriction(drawnAsSaid(explainedToo(steps, asked), asked), req.text);
  // An experiment «for it» goes with the unit named in the same breath, not with the one before.
  const place = steps.filter((s) => s.kind === 'open_book' && s.part !== 'close').map((s) => placeOf(s, req.room)).pop();
  const unit = place && 'chapter' in place ? place.chapter : undefined;
  if (place && !unit) steps = steps.map((s): VoiceAction => (s.kind === 'open_lab' && s.lab === 'for_unit' ? { kind: 'none', reply: 'When the unit is chosen I will suggest its experiment.' } : s));
  steps = steps.map((s) => (s.kind === 'open_lab' ? withDetails(s, steps, req.text) : s));
  if (steps.some((s) => ['visualise', 'write_notes', 'write_program', 'open_book', 'draw_diagram', 'build_simulation', 'lesson_summary'].includes(s.kind))) req.onSlow?.();
  // A tool may finish as several steps (lesson_summary = a new slide, then its text).
  const done = await Promise.all(
    steps.map(async (raw): Promise<VoiceAction | VoiceAction[]> => {
      const step = aboutOpenLab(onItsSimulation(tangentNotGuessed(resolveVoiceStep(raw, req.room, ctx), req.text, req.room), req.text, req.room), req.room, req.lab, req.text);
      // «Πέτα το πείραμα» where there is none: never something else instead.
      const absent = step.kind === 'delete_element' && step.elementId ? notOnSlide(req.text, req.room) : null;
      if (absent) return absent;
      switch (step.kind) {
        case 'pick_student':
          return pickStudents(step, req.room, req.quiz);
        case 'make_groups':
          return makeGroups(step, req.room);
        case 'make_table':
          return madeUpTable(step, req.text) ? { kind: 'run_experiment', act: 'show_measurements' } : makeTable(step, req.room);
        case 'organise':
          return organiseStep(step, req.room, req.touchedId);
        case 'edit_element':
          return editFormula(step, req.room);
        case 'study_function':
          return studyFunction(step);
        case 'solve_steps':
          return solvedByProgram(step.text ?? '', req.room) ? writeProgram({ ...step, text: step.text }, req.room) : solveSteps(step, subject);
        case 'calculate':
          return calculate(unitSaid(step, req), req.room);
        case 'similar_exercise':
          return similarExercise(step, subject);
        case 'give_hint':
          return giveHint(step, subject);
        case 'convert_units':
          return convertUnitsStep(step, req.room);
        case 'visualise': {
          const exact = step.text ? exactFrom(step.text, req.room) : null;
          if (exact) return { ...exact, color: step.color };
          // «μια πίτα με τη σύσταση του αέρα» is a chart with numbers, not a picture of one.
          const chart = [step.text, steps.length < 3 ? req.text : ''].find((s) => s && wantsOrganised(s));
          return chart ? completeFormula({ ...step, kind: 'draw_diagram', text: chart }, subject, req) : visualise(step, req.room);
        }
        case 'write_notes':
          if (step.length === 'aside') return writeNotes(step, req.room, undefined, itemShown(step.near, steps, req.room));
          return step.notes ? step : writeNotes(step.length === 'exercise' || step.length === 'solved' ? step : namedTopic(besideDrawing(step, steps, req.text, req.room), req.room, req.lab?.title), req.room, undefined, whatItShows(steps, req.room.language !== 'en') ?? experimentShown(req.lab, req.room, req.text));
        case 'lesson_summary':
          return lessonSummary(step, req.room);
        case 'remember':
          // Memory is about the class, never about one student.
          return { ...step, text: removeStudentNames(step.text || '', req.room.students.map((s) => s.name)) };
        default:
          return completeFormula(step, subject, unit && step.kind === 'open_lab' ? { ...req, room: { ...req.room, lesson: unit } } : req);
      }
    })
  );
  const page = req.room.pages.find((p) => p.id === req.room.currentPageId);
  // Names are hidden to quiz the class, only when the teacher says so: the AI once asked for a drawing «με κενά» on its own.
  const shown = req.text && !mentionsNames(req.text) ? done.flat().map((s): VoiceAction => { if (s.kind !== 'draw_diagram' || s.naming !== 'hide') return s; const { naming: _, ...rest } = s; return rest; }) : done.flat();
  const out = oneText(countedWords(withResult(ownLetters(toldOnce(shown), (currentAIContext()?.language ?? req.room.language) === 'en', page?.elements), steps), req), Boolean(page?.elements.some((e) => e.kind === 'diagram')));
  // In a plan, a step that came back as `none` (its item or student isn't there, its engine
  // failed) is a failed step: kept and marked, so the teacher sees which part was not done.
  if (out.some((s) => s.kind !== 'none')) return out.map((s) => (s.kind === 'none' && s.reply ? { ...s, failed: true } : withoutArrows(s)));
  return out;
}

/** «Δx⃗» in a sentence: the letters of the board have no such arrow and show an empty box. In a formula it stays. «⏎» is how the AI was shown a new line. */
const withoutArrows = (s: VoiceAction): VoiceAction => (s.text && !s.code && ['write_on_board', 'edit_element', 'add_sticky'].includes(s.kind) ? { ...s, text: s.text.replace(/[\u20D6\u20D7]/g, '').replace(/\s*⏎\s*/g, '\n') } : s);

/** Beside a formula the words are its explanation: «Εξήγηση:» in front of each says nothing. */
export const toldOnce = (steps: VoiceAction[]): VoiceAction[] => steps.map((s, i) => { const plain = s.kind === 'write_on_board' && steps[i - 1]?.kind === 'write_formula' ? s.text?.replace(/^\s*(?:εξήγηση|επεξήγηση|explanation)\s*:\s*/iu, '') : undefined; return plain && plain !== s.text ? { ...s, text: plain[0].toUpperCase() + plain.slice(1) } : s; });

/** The English inclined plane has W and f on it; the AI, with Greek lessons in mind, wrote B and T beside it. */
export function ownLetters(steps: VoiceAction[], english: boolean, there: BoardElement[] = []): VoiceAction[] {
  // Drawn now, or there already with these words beside it.
  const drawn = [...steps.map((s) => s.diagram?.spec), ...there.filter((e) => steps.some((s) => s.near === e.id)).map((e) => (e.kind === 'diagram' ? e.spec : undefined))];
  if (!english || !drawn.some((d) => d?.type === 'model' && d.kind === 'slope')) return steps;
  const said = steps.map((s) => `${s.text ?? ''} ${s.label ?? ''}`).join(' '), named = /\bf\b/.test(said);
  const fix = (s: string) => {
    const w = s.replace(/(?<![\p{L}\\_])B(?=_|[^\p{L}]|$)/gu, 'W');
    return named || !/friction/i.test(said) ? w : w.replace(/(?<![\p{L}\\_])T(?=_|[^\p{L}]|$)/gu, 'f');
  };
  return steps.map((s) => (s.kind === 'write_on_board' && s.text ? { ...s, text: fix(s.text) } : s.kind === 'write_formula' && s.latex ? { ...s, latex: fix(s.latex) } : s));
}
/** «Κάνε ιστόγραμμα … και σχολίασέ το»: the remarks come from the numbers of the drawing, not from the AI's guess at them. */
function countedWords(steps: VoiceAction[], req: Pick<VoiceCommandRequest, 'text' | 'room'>): VoiceAction[] {
  const drawn = steps.map((s) => s.diagram?.spec).find((s) => s?.type === 'stats');
  if (drawn?.type !== 'stats' || !wantsWords(req.text)) return steps;
  const at = steps.findIndex((s) => (s.kind === 'write_on_board' && (s.text ?? '').length > 40) || s.kind === 'write_notes' || (s.kind === 'answer' && s.reply)), words = explainStats(drawn, (currentAIContext()?.language ?? req.room.language) !== 'en');
  return at < 0 ? [...steps, { kind: 'write_on_board', text: words }] : steps.map((s, i): VoiceAction => (i !== at ? s : s.kind === 'answer' ? { ...s, reply: words } : { kind: 'write_on_board', text: words, color: s.color }));
}
/** «Κύκλος ακτίνας 4, βρες το εμβαδόν»: nobody said metres, so the result has none. */
function unitSaid(step: VoiceAction, req: Pick<VoiceCommandRequest, 'text' | 'room'>): VoiceAction {
  if (!/^(?:[cmk]?m|μ|εκ)[²³]?(?:\^[23])?$/.test((step.unit ?? '').trim())) return step;
  const page = req.room.pages.find((p) => p.id === req.room.currentPageId), there = `${req.text} ${(page?.elements ?? []).map((e) => ('text' in e ? e.text : 'latex' in e ? e.latex : e.kind === 'diagram' ? JSON.stringify(e.spec) : '')).join(' ')}`;
  return /μ[έε]τρ|εκατοστ|π[όο]ντ|χιλιοστ|χιλι[όο]μ|\d\s*(?:[cmk]?m|μ|εκ)(?!\p{L})|(?<!\p{L})[cmk]m(?!\p{L})|met(?:er|re)|\b(?:feet|miles?|km)\b/iu.test(there) ? step : { ...step, unit: undefined };
}

/** The AI's "who was this for" answer, checked. Unknown means "not for Lumina". */
export function readAddressee(raw: unknown): { for: Addressee; sure: number } {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const who = typeof src.for === 'string' ? src.for.trim().toLowerCase() : '';
  const n = typeof src.sure === 'number' ? src.sure : typeof src.sure === 'string' ? Number(src.sure) : NaN;
  return {
    for: (['lumina', 'student', 'class', 'self'] as const).find((w) => w === who) || 'self',
    sure: Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0,
  };
}

/**
 * Greek speech says function names as letters: «εφ του χι» is f(x), «γκι του χι» g(x),
 * «εφ τόνος του χι» f′(x). Without this the AI often reads «εφ» as the tangent function.
 * The tangent itself is said «εφαπτομένη» or «εφ χι» (no «του»), which is left alone.
 */
export function spokenFunctionNames(text: string): string {
  const v = '(χι|χ|x|τι|t)';
  const name: Record<string, string> = { 'εφ': 'f', 'γκι': 'g', 'γκ': 'g', 'τζι': 'g', 'έιτς': 'h' };
  return text.replace(
    new RegExp(`(?<![\\p{L}])(εφ|γκι|γκ|τζι|έιτς)(\\s+(?:τόνος|τονούμενο))?\\s+του\\s+${v}(?![\\p{L}])`, 'giu'),
    (_m, f: string, prime: string | undefined, x: string) => {
      const arg = /^(χι|χ|x)$/i.test(x) ? 'x' : 't';
      return `${name[f.toLowerCase()]}${prime ? '′' : ''}(${arg})`;
    }
  );
}

/** «Το εμβαδόν», "the area" beside a figure: the thing itself is wanted, not its name. The AI works it out. With a verb it is a sentence, written as it was said. */
const DEFINITE = /^(?!.* (?:is|are|was|were|has|have|equals?|moves?|stays?|ειναι|εχουν|ισον|\p{L}{2,}(?:ται|ει|ουν))(?: |$))(?:το|τον|τη|την|τα|τισ|τουσ|the) /u;

/** Their text says what about, not the words themselves. */
const TOPIC = new Set<VoiceAction['kind']>(['draw_diagram', 'write_formula', 'write_notes', 'open_book', 'organise', 'build_simulation', 'plot', 'visualise', 'write_program']);

/** «Γράψε τη λέξη Περίοδος δίπλα στο πείραμα»: the word as it is, without where it goes. */
function theWord(words: string, room: RoomState): VoiceAction | null {
  const said = `${/[α-ωά-ώ]/i.test(words) ? 'γράψε' : 'write'} ${words}`, item = besideItem(said, room), plain = (withoutCardPlace(said, room) ?? withoutAside(said) ?? item?.plain ?? said).replace(/^\S+ /, '').replace(/[»"”']+$/, '');
  if (item?.doubt || item?.more) return null;
  return { kind: 'write_on_board', text: plain[0].toUpperCase() + plain.slice(1), ...(item?.near ? { near: item.near, side: item.side } : {}) };
}

/** «… ένα αυτοκόλλητο που λέει Περίοδος δίπλα στο πείραμα», «σχεδίασε έναν κύκλο δίπλα στο τρίγωνο»: a note or a shape, and what it goes next to. */
function besideThat(text: string, room: RoomState): VoiceAction | null {
  // «Βάλε ένα αυτοκόλλητο δίπλα στο Υπέρ που λέει προσοχή»: the place last.
  text = text.replace(/^(.*?(?:αυτοκόλλητο|αυτοκολλητο|sticky(?: note)?|note)) ((?:δίπλα|διπλα|κάτω|κατω|πάνω|πανω|next to|beside|under|below|above) .+?) ((?:που λέει|που λεει|that says|saying) .+)$/iu, '$1 $3 $2');
  const note = noteBeside(text), word = note && theWord(note.text!, room);
  if (note) return word && word.text !== note.text && word.text!.split(/\s+/).length <= 3 ? { ...note, text: word.text, ...(word.near ? { near: word.near, side: word.side } : {}) } : null;
  const verb = /^(?:σχεδίασε|σχεδιασε|ζωγράφισε|ζωγραφισε|βάλε|βαλε|φτιάξε|φτιαξε|draw|sketch|put|add|make)(?: (?:μου|μας|me|us))? /iu.exec(text)?.[0], item = verb ? besideItem(`${/[α-ω]/i.test(verb) ? 'γράψε' : 'write'} ${text.slice(verb.length)}`, room) : null;
  if (!item?.near || item.doubt || item.more) return null;
  const shape = shapeRule(`${verb}${item.plain.replace(/^\S+ /, '')}`);
  // A line under the title underlines it: another tool.
  return shape && shape.shape !== 'line' && !shape.position ? { ...shape, near: item.near, side: item.side } : null;
}

/** «Pros on the left» when another heading goes on the right: a word or two without an article is the heading itself, not something to work out. */
function headingAt(said: string): VoiceAction | null {
  const it = placedWriting(said), words = it?.plain.replace(/^\S+(?: (?:μου|μας|me|us))? /iu, '').trim();
  if (!it || !words || words.split(/\s+/).length > 2 || /^(?:το|τα|τη|την|τον|τις|τους|οι|η|ο|ένα|έναν|μια|the|an?|some|it|this|that|two|three|\d+)(?: |$)/iu.test(words)) return null;
  return { kind: 'write_on_board', text: words[0].toUpperCase() + words.slice(1), position: it.position };
}

/**
 * What is done at once, without asking the AI: a spoken sum, more time on the timer, or a phrase
 * the rules know. `backup`: the closest rule for something the AI should plan, for when there is none.
 */
export function instantAction(text: string, room: RoomState, pointed: Pointed = {}): { action: VoiceAction | null; backup?: VoiceAction } {
  const said = bareCommand(text);
  if (said) return instantAction(said, room, pointed);
  // Before the words are read as words: «γράψε τον αλγόριθμο της φυσαλίδας», «17 mod 5», «κάνε τον πίνακα τιμών».
  const program = programRule(text, room, pointed);
  if (program) return { action: program };
  const now = withoutNow(text), done = now ? instantAction(now, room, pointed).action : null;
  if (done && (!HAS_WORDS(done) || TOPIC.has(done.kind))) return { action: done };
  // «Πόσο είναι το 200 στο δυαδικό, γράψ' το στον πίνακα»: the question, answered in writing.
  const toWrite = pointed.lab ? null : questionToWrite(text), written = toWrite && instantRule(toWrite, room, pointed).action;
  if (written && (written.kind === 'write_formula' || written.kind === 'organise' || (written.kind === 'write_on_board' && !foldGreek(text).includes(foldGreek(written.text ?? ''))))) return { action: written };
  // «Γράψε Ορμή σε νέα διαφάνεια»: two steps, see oneByOne.
  if (!pointed.lab && forNewSlide(text)) {
    // «Βάλε το πείραμα σε νέα διαφάνεια»: what lies here goes there.
    const sent = asksForMore(text) ? null : placeRule(text, room, { ids: pointed.selectedIds?.length ? pointed.selectedIds : pointed.touchedId ? [pointed.touchedId] : [], lab: pointed.touchedId });
    return { action: sent?.kind === 'move_to_slide' ? sent : null };
  }
  const itsId = pointed.lab ? undefined : pointedElement(room, pointed)?.id, signed = asksForMore(text) ? null : signBeside(text, room, itsId) ?? upperCase(text, room, itsId);
  if (signed) return { action: signed };
  const titled = asksForMore(text) ? null : titleSaid(text, room);
  if (titled) return { action: titled };
  const other = asksForMore(text) ? null : notWords(text);
  if (other) return { action: other === 'ai' ? null : other };
  // «Γράψε Κύματα στον πίνακα με κόκκινο»: how it is written, apart from what.
  const how = asksForMore(text) ? null : howWritten(text);
  if (how && (!pointed.lab || !how.plain || how.color || how.size || how.capitals || how.literal)) return { action: how.plain ? withHow(how.literal ? theWord(how.plain, room) : instantAction(how.plain, room, pointed).action, how) : null };
  const beside = asksForMore(text) ? null : besideThat(text, room);
  if (beside) return { action: beside };
  const bare = asksForMore(text) || notesHere(text, room) ? null : withoutCardPlace(text, room) ?? withoutAside(text);
  if (bare) return instantAction(bare, room, pointed);
  const place = pointed.lab || asksForMore(text) ? null : besideItem(text, room);
  const fact = pointed.lab || (place && !place.near) ? undefined : graphFact(place?.plain ?? text, room, pointed);
  if (fact !== undefined) return { action: fact && place?.near ? { ...fact, near: place.near, side: place.side } : fact };
  if (place) {
    const it = instantRule(place.plain, room, pointed).action;
    if (place.alone) return { action: it };
    // Named, but not to be found among what the app knows of the slide (drawn by hand): the AI looks.
    return { action: place.near && !place.doubt && !place.more && it && (it.kind === 'write_formula' || (it.kind === 'write_on_board' && !DEFINITE.test(foldGreek(it.text ?? '')))) ? { ...it, near: place.near, side: place.side } : null };
  }
  const asSaid = instantRule(text, room, pointed);
  if (asSaid.action?.kind === 'write_on_board' && forOtherSlide(text)) return { action: null };
  // «Γράψε δίπλα στον κύκλο ακτίνα»: where the place ends and the text begins, the AI sees on the slide.
  if (asSaid.action?.kind === 'write_on_board' && !text.includes(':') && /^(?:διπλα (?:στ|σε |απο )|(?:κατω|πανω) απο |(?:next to|below|above|under|beside) (?:the|this) )/.test(foldGreek(asSaid.action.text ?? ''))) return { action: null };
  // «Γράψε αριστερά Θεωρία»: read without its place, and put there.
  if (asSaid.action && asSaid.action.kind !== 'write_on_board') return asSaid;
  const placed = pointed.lab ? null : placedWriting(text), there = placed && instantRule(placed.plain, room, pointed).action;
  if (there && !there.position && (there.kind === 'write_formula' || (there.kind === 'write_on_board' && (!placed.atEnd || (there.text ?? '').split(/\s+/).length <= 3)))) return { action: { ...there, position: placed.position } };
  if (asSaid.action || asSaid.backup) return asSaid;
  // «Θέλω να μου σχεδιάσεις …» is «σχεδίασε μου …».
  const plain = plainCommand(text);
  return plain ? instantRule(plain, room, pointed) : asSaid;
}

function instantRule(text: string, room: RoomState, pointed: Pointed): { action: VoiceAction | null; backup?: VoiceAction } {
  const fractions = needsPlanner(text) ? null : fractionsSaid(text, room);
  if (fractions) return { action: fractions };
  const sum = spokenArithmetic(text);
  if (sum) {
    const step = calculate({ kind: 'calculate', expr: sum.expr, onBoard: sum.onBoard }, room);
    if (step.kind !== 'none') return { action: step };
  }
  const timer = adjustTimer(text, room) ?? timerRule(text);
  if (timer) return { action: timer };
  // «Κρύψε τα ονόματα», «το 3 είναι ο πυρήνας»: the names on a drawing.
  const named = needsPlanner(text) || pointed.lab ? null : partsRule(text, room, pointed);
  if (named) return { action: named };
  // A sticky note is another tool: its name is never written on the board as if it were the text.
  if (aboutSticky(foldGreek(text))) { const note = asksForMore(text) ? null : allNotesRule(text) ?? stickyRule(text, (s) => maybeWantsContent(s) || (!hasGreek(s) && wantsContentEn(s))); if (note) return { action: note }; if (/^(?:(?:λουμινα|lumina|παρακαλω|please)[, ]+)*(?:γραψε|σημειωσε|write)\s/.test(foldGreek(text))) return { action: null }; }
  // «Σβήσε το πείραμα», «κάνε το βιβλίο πιο μικρό»: a card that lies on the slide.
  const cardTouched = pointed.lab?.title ?? pointedCard(room, pointed)?.id;
  const card = asksForMore(text) ? null : cardRule(text, room, cardTouched);
  if (card) return { action: card };
  const placed = asksForMore(text) ? null : placeRule(text, room, { ids: pointed.selectedIds?.length ? pointed.selectedIds : pointed.touchedId ? [pointed.touchedId] : [], selected: pointed.selectedIds?.length, lab: cardTouched });
  if (placed) return { action: placed };
  // «Κλείσε τη», "close it": the card just used. What is open in front of the board goes first (below).
  const shut = !room.activeArtifactId && CLOSE_IT.test(foldGreek(text).replace(/[.!,;]+/g, ' ').replace(/\s+/g, ' ').trim()) ? pointedCard(room, pointed) : undefined;
  if (shut) return { action: { kind: 'delete_element', elementId: shut.id } };
  const itsId = pointed.lab ? undefined : pointedElement(room, pointed)?.id, moves = asksForMore(text) ? null : moveRule(text, room, itsId) ?? connectRule(text, room) ?? unmark(text, room, itsId) ?? showIt(text, room) ?? keepOnly(text, room, itsId);
  if (moves) return { action: moves };
  const position = asksForMore(text) ? null : placeOfIt(text), it = position && (pointedElement(room, pointed) ?? pointedCard(room, pointed));
  if (it && position) return { action: { kind: 'move_element', elementId: it.id, position } };
  // «Σβήσε το γράφημα», "make the triangle bigger": the one item of that name, then as for "it".
  const link = asksForMore(text) ? null : markIt(text, pointedElement(room, pointed));
  if (link) return { action: link };
  const byWords = asksForMore(text) ? null : byItsWords(text, room);
  if (byWords && 'action' in byWords) return byWords;
  const marked = byWords || asksForMore(text) ? null : markNamed(text, room, pointedElement(room, pointed)?.id);
  if (marked) return { action: marked };
  const item = byWords?.item ?? (asksForMore(text) ? null : namedItem(text, room));
  if (item) {
    const it = { touchedId: item.id ?? room.pages.find((p) => p.id === room.currentPageId)?.elements.at(-1)?.id };
    // The title stays at the top: «στο κέντρο» is the middle of its line.
    const said = placeOfIt(item.said), AT_TOP = { center: 'top', left: 'top-left', right: 'top-right' } as const, position = said && said in AT_TOP && /(?:^| )(?:τιτλο|επικεφαλιδα|title|heading)(?: |$)/.test(foldGreek(text)) ? AT_TOP[said as keyof typeof AT_TOP] : said;
    const step: VoiceAction | null = item.copy ? { kind: 'copy_element', elementId: item.id } : position ? { kind: 'move_element', elementId: item.id, position } : deleteIt(item.said, room, it) ?? restyleIt(item.said, room, it) ?? (it.touchedId ? placeRule(item.said, room, { ids: [it.touchedId] }) : null);
    // Two of that name: the AI sees the whole slide.
    if (step) return { action: item.id ? step : null };
  }
  const copied = copiesIt(text) ? pointedElement(room, pointed) : undefined;
  if (copied) return { action: { kind: 'copy_element', elementId: copied.id } };
  const ofLab = asksForMore(text) || needsPlanner(text) ? null : ofOpenLab(text, room, pointed.lab);
  if (ofLab) return { action: ofLab };
  const everyday = needsPlanner(text) ? null : classRule(text, room) ?? slideRule(text, room) ?? scoreRule(text, room) ?? wordRule(text, room, pointed.selectedIds) ?? (pointed.lab ? null : lineRule(text, room, [...(pointed.selectedIds ?? []), pointed.touchedId])) ?? boardLayoutRule(text, room) ?? quickAnswer(text, room);
  if (everyday) return { action: everyday };
  const notesOnIt = asksForMore(text) ? null : notesHere(text, room, pointed.lab?.title);
  if (notesOnIt) return { action: notesOnIt };
  const measured = drawnWithItsMeasure(text);
  if (measured) return { action: { kind: 'draw_diagram', text: measured } };
  const charted = pointed.lab ? null : chartSaid(text, room);
  if (charted) return { action: charted };
  // «Ποια τιμή είναι η πιο συχνή;», about the numbers of a drawing on the slide.
  const asked = needsPlanner(text) || pointed.lab ? null : askedNumbers(text, room, pointed.touchedId);
  if (asked) return { action: asked };
  const answered = answeredQuestion(text, room);
  if (answered) return { action: answered };
  if (pointed.lab && !needsPlanner(text)) {
    const page = room.pages.find((p) => p.id === room.currentPageId);
    // With a live diagram beside it, «κάνε το α 3» could mean either: the AI sees both.
    const diagram = page?.elements.some((el) => el.kind === 'diagram' && diagramParams(el.spec).length > 0);
    const shown = room.artifacts.find((a) => a.id === room.activeArtifactId);
    const step = labRule(text, pointed.lab, { busy: shown?.kind === 'quiz' || Boolean(room.activePoll), waiting: Boolean(pointed.pendingConfirmation) });
    if (step && !(diagram && step.kind === 'set_parameter')) return { action: step };
  }
  const ofIt = asksForMore(text) ? null : ofTheExperiment(text, room, pointed.lab?.title);
  if (ofIt) return ofIt;
  const drawn = needsPlanner(text) || pointed.lab ? undefined : graphsOnSlide(room, pointed).pop();
  // «σχεδίασε τα ύψη του τριγώνου», with a triangle on the slide: in that one.
  if (drawn && addsToTriangle(drawn.spec, text)) return { action: { kind: 'draw_diagram', elementId: drawn.id, text } };
  // «δείξε το συμπλήρωμα του Α», "a short-sighted eye": in the two sets, or the eye, that are there. «Σχεδίασε …» makes a new one.
  if (!needsPlanner(text) && drawn && isExact(drawn.spec) && (drawn.spec.type === 'model' || drawn.spec.type === 'nodes' || (drawn.spec.type === 'figure' && drawn.spec.kind === 'sets')) && changesExactDrawing(drawn.spec, text)) return { action: { kind: 'draw_diagram', elementId: drawn.id, text } };
  // «Σχεδίασε ένα βέλος», «βάλε έναν κόκκινο κύκλο κάτω δεξιά»: one plain shape.
  const plain = shapeRule(text);
  if (plain) return { action: plain };
  // An atom, a molecule, two vectors, the trigonometric circle: drawn exactly, also where an experiment has the same name.
  if (!needsPlanner(text) && asksExactDrawing(text)) return { action: { kind: 'draw_diagram', text } };
  // «κάνε το χλώριο», with the atom of calcium on the slide: that drawing is changed. Beside an experiment the AI sees both.
  if (drawn && isExact(drawn.spec) && changesExactDrawing(drawn.spec, text)) return { action: { kind: 'draw_diagram', elementId: drawn.id, text } };
  // «διπλασίασε την ταχύτητα», «δείξε τι γίνεται όσο μεγαλώνει η γωνία»: a number of a drawing on the slide.
  const moved = needsPlanner(text) || pointed.lab ? null : drawingRule(text, graphsOnSlide(room, pointed));
  if (moved) return { action: moved };
  const tinted = tintRule(text, room, pointed.touchedId);
  if (tinted) return { action: tinted };
  const restyled = restyleIt(text, room, pointed);
  if (restyled) return { action: restyled };
  const book = needsPlanner(text) ? null : bookRule(text) ?? labRequest(text) ?? notesRule(text);
  if (book) return { action: book };
  if (asksToDeleteIt(text)) return { action: deleteIt(text, room, pointed), backup: { kind: 'undo' } };
  const exact = exactRule(text, room);
  if (exact) return { action: exact };
  const plotted = needsPlanner(text) || wantsOrganised(text) ? null : plotRule(text, room, pointed);
  if (plotted) return { action: plotted };
  const formula = needsPlanner(text) ? null : namedFormula(text);
  if (formula) return { action: formula };
  const ruled = needsPlanner(text) ? null : matchVoiceRule(text);
  if (ruled && ruleNeedsPlanner(text, ruled.kind, ruled.text)) return { action: null, backup: ruled };
  return { action: ruled };
}

/** Steps whose words come from the teacher: those are only ever taken as they were first heard. */
const HAS_WORDS = (a: VoiceAction) => Boolean(a.text || a.title || a.latex);
/** Steps that remove something: never run on a second guess. */
const REMOVES = new Set(['clear_board', 'delete_slide', 'delete_element', 'end_live_lesson']);

/**
 * `instantAction` for words as a recogniser wrote them. When the rules don't know the first guess,
 * the command is put right by sound («γράψει τον τύπο»), then the other guesses are tried. Words to
 * write on the board are never changed.
 */
export function heardAction(text: string, alsoHeard: string[], room: RoomState, pointed: Pointed = {}): { action: VoiceAction | null; backup?: VoiceAction; text: string } {
  if (!hasGreek(text)) text = repairMathsEnglish(text);
  else if (isInformatics(room)) text = repairInformatics(text, heldBySlide(room));
  // «Σχεδίασε τρία βέλη»: one step for each, see oneByOne. Not another guess at one of them.
  if (!pointed.lab && severalOf(text)) return { action: null, text };
  const first = instantAction(text, room, pointed);
  if (first.action) return { ...first, text };
  if (!hasGreek(text)) return heardEnglish(text, first.backup, alsoHeard, room, pointed);
  const phrased = repairPhrases(text), ended = repairPhrases(repairCommand(phrased) ?? phrased);
  const repaired = ended === text ? null : ended;
  const said = repaired ?? text;
  const second = repaired ? instantAction(repaired, room, pointed) : first;
  if (second.action) return { ...second, text: said };
  const backup = second.backup ?? first.backup;
  if (backup) return { action: null, backup, text: said };
  const nouns = repairNouns(said);
  for (const guess of [nouns, ...alsoHeard.slice(0, 4).flatMap((g) => [g, repairNouns(repairPhrases(repairCommand(g) ?? g))])]) {
    if (guess === said) continue;
    const { action } = instantAction(guess, room, pointed);
    if (action && !HAS_WORDS(action) && !REMOVES.has(action.kind)) return { action, text: said };
  }
  return { action: null, text: said };
}

/** The same for English («right the formula», «clear the bored»). */
function heardEnglish(text: string, ruled: VoiceAction | undefined, alsoHeard: string[], room: RoomState, pointed: Pointed): { action: VoiceAction | null; backup?: VoiceAction; text: string } {
  const repaired = repairEnglish(text), said = repaired ?? text;
  const second = repaired ? instantAction(repaired, room, pointed) : null;
  if (second?.action) return { ...second, text: said };
  const backup = second?.backup ?? ruled;
  if (backup) return { action: null, backup, text: said };
  for (const guess of alsoHeard.slice(0, 4).flatMap((g) => [g, repairEnglish(g) ?? g])) {
    if (guess === said || guess === text) continue;
    const { action } = instantAction(guess, room, pointed);
    if (action && !HAS_WORDS(action) && !REMOVES.has(action.kind)) return { action, text: said };
  }
  return { action: null, text: said };
}

/** An experiment that was just opened is set from what was said about it. Only its settings can come out of this. */
async function setUpFromWords(req: VoiceCommandRequest, lab: LabVoice): Promise<VoicePlanResult> {
  const { steps, left } = openingSteps(req.text, lab);
  // An answer always has a step: the words only named the experiment, so there is nothing to set.
  if (!left.length) return { steps: steps.length ? steps : [{ kind: 'none' }], source: 'rules', providerUsed: null };
  const unknown = (parts: string[]): VoiceAction[] => parts.map((reply) => ({ kind: 'none', reply }));
  const ctx = buildVoiceContext(req.room, { lab });
  const ai = await askPlanner(VOICE_SYSTEM_PROMPT, [
    ctx.text,
    '',
    `The experiment "${lab.title}" was opened a moment ago. The teacher described it with: "${left.join(', ')}"`,
    'Reply only with set_parameter steps for its settings (or one run_experiment setup) that these words ask for. Do not open anything. What none of its settings can do: leave it out.',
  ].join('\n'), req);
  const asked = ai ? choiceNotSetup(sanitizeVoicePlan(ai.raw).steps, req.text, lab).filter((s) => s.kind === 'set_parameter' || (s.kind === 'run_experiment' && s.act === 'setup')) : [];
  const have = new Set(steps.map((s) => s.param));
  const more = asked.filter((s) => s.kind === 'run_experiment' || !have.has(s.param));
  const setup = more.filter((s) => s.kind === 'run_experiment');
  return { steps: [...setup, ...steps, ...more.filter((s) => s.kind !== 'run_experiment'), ...(more.length ? [] : unknown(left))], source: ai ? 'ai' : 'rules', providerUsed: ai?.providerUsed ?? null };
}

export async function interpretVoiceCommand(req: VoiceCommandRequest): Promise<VoicePlanResult> {
  req = { ...req, text: spokenFunctionNames(req.text) };
  if (req.overheard) return interpretOverheard(req);
  const subject = req.room.subject;
  if (req.book) {
    if (req.book.part === 'notes') req.onSlow?.();
    return { steps: [await openBook({ kind: 'open_book', part: req.book.part, bookKey: req.book.key, length: req.book.length, about: req.book.about }, req.room)], source: 'rules', providerUsed: null };
  }
  const asHeard = req.text;
  if (req.lab?.opening) return setUpFromWords(req, req.lab);
  const both = bookThenLab(req.text);
  if (both) {
    req.onSlow?.();
    return { steps: await finishVoiceSteps(both, req, buildVoiceContext(req.room, { lab: req.lab })), source: 'rules', providerUsed: null };
  }
  const { action: known, backup: ruled, text: said } = heardAction(req.text, req.alsoHeard || [], req.room, req);
  const instant = known && aboutOpenLab(onItsSimulation(known, req.text, req.room), req.room, req.lab);
  req = { ...req, text: said };
  const others = [...new Set([asHeard, ...(req.alsoHeard || [])])].filter((t) => t !== said).slice(0, 3);
  // «γωνία 30 μοίρες, μάζα 2 κιλά και χωρίς τριβή»: several settings of the open experiment at once.
  const settings = !instant && req.lab ? labSteps(req.text, req.lab) : null;
  if (settings) return { steps: settings, source: 'rules', providerUsed: null };
  if (instant) {
    if (instant.kind === 'draw_diagram' || instant.kind === 'write_program' || (instant.kind === 'write_notes' && !instant.notes) || (instant.kind === 'open_book' && instant.part === 'notes') || (instant.kind === 'open_lab' && instant.lab === 'for_unit' && !labsForLesson(req.room.lesson).length)) req.onSlow?.();
    const conclusion = instant.length === 'conclusion';
    const written = instant.kind !== 'write_notes' || instant.notes ? instant : await writeNotes(conclusion || instant.length === 'exercise' || instant.length === 'solved' ? instant : namedTopic(besideDrawing(instant, [], req.text, req.room), req.room, req.lab?.title), req.room, undefined, experimentShown(req.lab, req.room, conclusion ? 'το πείραμα' : req.text));
    const done = written.kind === 'write_notes' || written.kind === 'none' ? written : await completeFormula(written, subject, req);
    return { steps: [done], source: 'rules', providerUsed: null };
  }

  const several = req.lab ? null : oneByOne(req.text, req.room);
  if (several) {
    if (several.some((s) => s.kind === 'draw_diagram')) req.onSlow?.();
    return { steps: await Promise.all(several.map((s) => completeFormula(s, subject, req))), source: 'rules', providerUsed: null };
  }

  const ctx = buildVoiceContext(req.room, { recent: req.recent, selectedIds: req.selectedIds, touchedId: req.touchedId, handwriting: await handwritten(req), quizSubmitters: req.quizSubmitters, slideTimes: req.slideTimes, lab: req.lab });
  const userPrompt = [
    ctx.text,
    req.openArtifactTitle ? `Open on the teacher's screen: ${req.openArtifactTitle}` : '',
    req.pendingConfirmation ? `Waiting for the teacher to confirm: ${req.pendingConfirmation}` : '',
    '',
    `Teacher said: "Lumina, ${req.text}"`,
    others.length ? `The recogniser's other guesses at the same words: ${others.map((t) => `"${t}"`).join(' / ')}` : '',
    (currentAIContext()?.language ?? req.room.language) !== 'en' ? schoolTerms(req.text, subject) : '',
    asksForDefinition(req.text) ? DEFINITION_NOTE : '',
    asksForTranslation(req.text) ? TRANSLATION_NOTE : '',
    asksToDeleteIt(req.text) ? DELETE_IT_NOTE : '',
    listNote(req.text, req.room, ctx, req.touchedId),
  ]
    .filter(Boolean)
    .join('\n');

  const ai = await askPlanner(VOICE_SYSTEM_PROMPT, userPrompt, req);
  if (!ai) {
    // Without AI a plain "write …" still works, just without the styling.
    if (ruled) return { steps: [await completeFormula(ruled, subject, req)], source: 'rules', providerUsed: null };
    return {
      steps: [{ kind: 'none', reply: 'Without an AI key I know: next slide, new slide, timer, undo, write …' }],
      source: 'offline',
      providerUsed: null,
    };
  }
  const plan = sanitizeVoicePlan(ai.raw);
  // A step whose item or student can't be found stays in as `none`, so the teacher hears why.
  const steps = nextToProgram(await finishVoiceSteps(req.lab ? withPlainSettings(choiceNotSetup(plan.steps, req.text, req.lab), req.text, req.lab) : plan.steps, req, ctx), req.text, req.room);
  return { steps, say: plan.say, source: 'ai', providerUsed: ai.providerUsed, looked: ai.looked.length ? ai.looked : undefined };
}

/**
 * Formulas go on the board typeset. Words to write that read as a formula ("F = μ·N") become a
 * formula without AI; "the formula for kinetic energy" is written by the formula engine.
 */
const SPOKEN_EQUATION = /(?:^|\s)(?:ίσον|ίσο με|ισούται με|ισούται|equals|is equal to)(?:\s|$)/i;
export const isSpokenEquation = (text: string): boolean => SPOKEN_EQUATION.test(text) && text.split(/\s+/).length <= 14;

/** «δύο μπάλες που συγκρούονται», "two carts colliding". Not «το διάγραμμα ορμής στην κρούση» or a named kind of drawing. */
export function showsCollision(text: string): boolean {
  const t = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
  return /συγκρου(?:ονται|ομεν)|που (?:πεφτουν η μια|χτυπ(?:ουν|ιουνται))|collid|crash(?:ing)? into|bump(?:ing)? into/.test(t) && !/διαγραμμα|γραφ|δυναμ|βελ(?:οσ|ος|η)|diagram|graph|force|arrow|plot/.test(t);
}

/** «άλλαξε το πέντε σε επτά στην εξίσωση»: a formula is changed as a formula, also when only words came. */
function editFormula(step: VoiceAction, room: RoomState): VoiceAction {
  const el = room.pages.flatMap((p) => p.elements).find((e) => e.id === step.elementId);
  if (el?.kind === 'text' && el.code && step.text) return { ...step, text: tidyProgram(step.text.replace(/ ?⏎/g, '\n'), el.code) };
  if (el?.kind === 'text' && step.latex && !step.text) return { ...step, text: `$${step.latex}$`, latex: undefined };
  // The AI saw only its beginning: written again, the rest would be lost.
  if (el?.kind === 'text' && step.text && el.text.length > TEXT_SHOWN + 60) return { kind: 'none', reply: 'That text is too long to be written again without losing some of it. Tell me which line to change.' };
  if (el?.kind !== 'math') return step;
  const latex = step.latex ? blankAnswer(step.latex) : step.text ? blankAnswer(/\\[a-z]/i.test(step.text) ? step.text.replace(/^\$+|\$+$/g, '') : plainToLatex(step.text)) : undefined;
  return { ...step, text: undefined, latex: latex && room.language !== 'en' ? toGreekNotation(latex) : latex };
}

export async function completeFormula(action: VoiceAction, subject?: string, board?: Pointed & { room: RoomState }): Promise<VoiceAction> {
  if (action.kind === 'open_book' && board) return openBook(action, board.room);
  if (action.kind === 'write_notes' && board) return writeNotes(action, board.room);
  if (action.kind === 'write_program' && board) return writeProgram(action, board.room);
  // A program is written as it is.
  if (action.kind === 'write_on_board' && action.code) return action;
  if (action.kind === 'open_lab' && action.lab === 'for_unit') {
    const there = new Set((board?.room.pinnedWidgets ?? []).filter((w) => w.pageId === board?.room.currentPageId).map((w) => w.widgetKind));
    const lab = labsForLesson(board?.room.lesson).find((l) => !there.has(`lab:${l.id}`));
    if (lab) return { ...action, lab: lab.id };
    // Nothing ready for this unit: a simulation of what it teaches is made, where there is something to simulate.
    if (board?.room.lesson && canSimulate(board.room.lesson)) return completeFormula({ kind: 'build_simulation', text: simulationFor(board.room.lesson, board.room.language !== 'en') }, subject, board);
    return { kind: 'none', reply: board?.room.lesson ? 'No other experiment of the laboratory belongs to this unit. Name one, or describe it and I will build it.' : 'Which experiment? Name it, or open a unit of the book first.' };
  }
  if (action.kind === 'draw_diagram' && action.diagram && action.label) return action;
  if (action.kind === 'draw_diagram') {
    const said = action.text || '';
    // «Σχεδίασε το διάγραμμα ροής του», with a program on the slide: of that one.
    const program = board && !action.elementId && /διαγραμμα(?:τοσ)? ροησ|flow ?chart/.test(foldGreek(said)) && !/ που | για (?:την?|το) /.test(foldGreek(said)) ? programOnSlide(board.room, board) : undefined;
    const exactFlow = program && program.code !== 'python' ? flowOf(program.text, board!.room.language === 'en' ? 'en' : 'el') : null;
    if (program && exactFlow) return { ...action, ...exactFlow, near: program.id, side: 'beside' };
    // «Ένα διάγραμμα ροής που βρίσκει …»: its algorithm first, run like every other; the chart is drawn from that.
    if (board && !program && !action.elementId && !action.diagram && board.room.language !== 'en' && /διαγραμμα ροησ .*(?:διαβαζ|υπολογιζ|εμφανιζ|βρισκ|αριθμ|αλγοριθμ|που )/.test(foldGreek(said)) && solvedByProgram(`αλγόριθμο που ${said}`, board.room)) {
      const made = await writeProgram({ kind: 'write_program', text: said.replace(/διάγραμμα ροής/iu, 'αλγόριθμο'), program: 'algorithm' }, { ...board.room, pages: board.room.pages.map((p) => (p.id === board.room.currentPageId ? { ...p, elements: [] } : p)) });
      const drawn = made.kind === 'write_on_board' && made.text ? flowOf(made.text, 'el') : null;
      if (drawn) return { ...action, ...drawn };
    }
    if (program) {
      const flow = await drawDiagram({ request: said, subject, about: program.text });
      if (flow.spec && flow.layout) return { ...action, label: flow.spec.title, diagram: { spec: flow.spec, layout: flow.layout } };
    }
    if (board) {
      // «τα ύψη του τριγώνου», with a triangle on the slide: in that one, whichever words the tool was given.
      const last = action.elementId ? undefined : graphsOnSlide(board.room, board).pop();
      if (last && addsToTriangle(last.spec, said, true)) action = { ...action, elementId: last.id };
      const known = !action.elementId && exactDrawing(said);
      if (known) {
        const { spec, layout } = await drawDiagram({ request: said, subject });
        if (spec && layout) return { ...action, label: spec.title, diagram: { spec, layout }, ...(wantsNoNames(said) ? { naming: 'hide' as const } : {}) };
      }
      const exact = action.elementId ? null : exactFrom(said, board.room);
      if (exact) return { ...exact, color: action.color };
      // "x squared on the existing graph" is a plot, whichever tool was picked for it.
      const plotted = wantsOrganised(said) ? null : plotFrom(said, graphsOnSlide(board.room, board).some((el) => el.spec.type === 'graph'));
      if (plotted) return { ...plotted, elementId: action.elementId, color: action.color };
      if (!wantsOrganised(said) && findScene(said, 'en')) return visualise({ ...action, kind: 'visualise' }, board.room);
      if (!action.elementId && !wantsOrganised(said) && !meansExisting(said) && someoneDoing(said)) return visualise({ ...action, kind: 'visualise' }, board.room);
      // Something else on the drawing that is already there: that one is changed, not a new one made.
      const existing = action.elementId ?? (meansExisting(said) ? graphsOnSlide(board.room, board).pop()?.id : undefined);
      const before = existing ? board.room.pages.flatMap((p) => p.elements).find((el) => el.id === existing) : undefined;
      if (before?.kind === 'diagram') {
        const changed = await drawDiagram({ request: said, subject, previous: before.spec });
        if (!changed.spec || !changed.layout) return { kind: 'none', reply: changed.reply || 'I couldn’t tell what to draw.' };
        return { ...action, elementId: before.id, label: changed.spec.title, diagram: { spec: changed.spec, layout: changed.layout } };
      }
      action = { ...action, elementId: undefined };
    }
    // Bodies running into each other can't be shown in a still force diagram; the experiment does it.
    if (showsCollision(action.text || '')) return { kind: 'open_lab', lab: 'collision' };
    const result = await drawDiagram({ request: action.text || '', subject });
    if (!result.spec || !result.layout) {
      // «δύο μπάλες που συγκρούονται» can't be drawn, but the laboratory shows exactly that.
      const lab = result.source === 'ai' && result.providerUsed ? findLab(action.text || '') : null;
      if (lab) return { kind: 'open_lab', lab: lab.id };
    }
    // Not one of the exact kinds of drawing, or the AI had no way to do it with them: a picture of the idea.
    if ((result.picture || (!result.spec && result.source === 'ai' && result.providerUsed)) && board) return visualise({ ...action, kind: 'visualise' }, board.room);
    if (!result.spec || !result.layout) return { kind: 'none', reply: result.reply || 'I couldn’t tell what to draw.' };
    return { ...action, label: result.spec.title, diagram: { spec: result.spec, layout: result.layout }, ...(wantsNoNames(action.text || '') ? { naming: 'hide' as const } : {}) };
  }
  if (action.kind === 'build_simulation') {
    const { spec, reply } = await writeSimulation({ request: action.text || '' });
    if (!spec) return { kind: 'none', reply: reply || 'What should I simulate?' };
    return { ...action, label: say(spec.title, 'el'), simulation: JSON.stringify(spec) };
  }
  if (action.kind === 'write_on_board' && action.text) action = { ...action, text: finalSigmas(action.text) };
  // A sentence that has an equation in it («1ος νόμος: Q = ΔU + W») stays a sentence.
  if (action.kind === 'write_on_board' && action.text && isEquationLike(action.text) && !/(?<![\\\p{L}])\p{L}{5,}/u.test(action.text)) {
    return { ...action, kind: 'write_formula', latex: blankAnswer(plainToLatex(action.text)) };
  }
  if (action.kind === 'write_on_board' && action.text) action = { ...action, text: separateFormulas(typedPowers(typedIndices(action.text))) };
  // Spoken math ("F ίσον μ επί N", "v equals d over t"): the formula engine writes it; without AI
  // the words go on the board as said. Words the formula writer can't read are asked about, not written.
  if (action.kind === 'write_on_board' && action.text && isSpokenEquation(action.text)) {
    const result = await writeFormula({ request: action.text, subject });
    if (result.latex) return { ...action, kind: 'write_formula', latex: result.latex, label: result.label };
    return result.providerUsed && result.reply ? { kind: 'none', reply: result.reply } : action;
  }
  // «Οι αξιοσημείωτες ταυτότητες», «οι κανόνες παραγώγισης»: the app has these lists.
  const sheet = action.kind === 'write_formula' && !action.latex && action.text ? sheetNamed(action.text, (currentAIContext()?.language ?? board?.room.language) !== 'en') : null;
  if (sheet) return { ...action, ...sheet };
  if (action.kind === 'write_formula' && action.latex) {
    const latex = blankAnswer(action.latex);
    const language = currentAIContext()?.language ?? board?.room.language;
    return { ...action, label: formulaLabel(action.label), latex: language === 'el' ? toGreekNotation(latex) : language === 'en' ? toEnglishNotation(latex) : latex };
  }
  if (action.kind !== 'write_formula') return action;
  const request = action.text || '';
  if (isEquationLike(request)) return { ...action, latex: blankAnswer(plainToLatex(request)) };
  const result = await writeFormula({ request, subject });
  if (!result.latex) return { kind: 'none', reply: result.reply || 'I couldn’t tell which formula you meant.' };
  return { ...action, latex: blankAnswer(result.latex), label: formulaLabel(action.label || result.label) };
}

/**
 * A sentence heard without Lumina's name. Never answered by the instant rules (lesson talk like
 * «στην επόμενη διαφάνεια θα δούμε…» would trip them): one AI call decides who it was for and,
 * when it was for Lumina, plans the steps. Without AI nothing happens.
 */
async function interpretOverheard(req: VoiceCommandRequest): Promise<VoicePlanResult> {
  const subject = req.room.subject;
  const ctx = buildVoiceContext(req.room, { recent: req.recent, selectedIds: req.selectedIds, touchedId: req.touchedId, handwriting: await handwritten(req), quizSubmitters: req.quizSubmitters, slideTimes: req.slideTimes, lab: req.lab });
  const speech = (req.speech || []).filter(Boolean).slice(-4);
  const userPrompt = [
    ctx.text,
    req.openArtifactTitle ? `Open on the teacher's screen: ${req.openArtifactTitle}` : '',
    speech.length ? `Recent lesson speech (oldest first):\n${speech.map((l) => `- ${l}`).join('\n')}` : '',
    '',
    `Heard (no name said): "${req.text}"`,
    (currentAIContext()?.language ?? req.room.language) !== 'en' ? schoolTerms(req.text, subject) : '',
    asksForDefinition(req.text) ? `If it is for you: ${DEFINITION_NOTE}` : '',
    asksForTranslation(req.text) ? `If it is for you: ${TRANSLATION_NOTE}` : '',
    asksToDeleteIt(req.text) ? `If it is for you: ${DELETE_IT_NOTE}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const ai = await askPlanner([VOICE_SYSTEM_PROMPT, OVERHEARD_RULES, req.followAlong ? FOLLOW_ALONG_RULES : ''].filter(Boolean).join('\n\n'), userPrompt, req);
  if (!ai) return { steps: [{ kind: 'none' }], source: 'offline', providerUsed: null, addressee: { for: 'self', sure: 0 } };
  const addressee = readAddressee(ai.raw);
  const raw = ai.raw && typeof ai.raw === 'object' ? (ai.raw as Record<string, unknown>) : {};
  let offer: VoiceAction | undefined;
  if (req.followAlong && addressee.for === 'self' && raw.offer && typeof raw.offer === 'object') {
    const step = sanitizeVoiceStep(raw.offer);
    if (step.kind === 'write_formula' || step.kind === 'draw_diagram') {
      const done = await completeFormula(step, subject, req);
      if (done.kind !== 'none') offer = done;
    }
  }
  if (addressee.for !== 'lumina') return { steps: [{ kind: 'none' }], source: 'ai', providerUsed: ai.providerUsed, addressee, offer };
  const plan = sanitizeVoicePlan(ai.raw);
  const steps = nextToProgram(await finishVoiceSteps(req.lab ? withPlainSettings(choiceNotSetup(plan.steps, req.text, req.lab), req.text, req.lab) : plan.steps, req, ctx), req.text, req.room);
  return { steps, say: plan.say, source: 'ai', providerUsed: ai.providerUsed, addressee, looked: ai.looked.length ? ai.looked : undefined };
}


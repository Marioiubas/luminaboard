/**
 * Greek language support: voice commands, wake word, server messages, templates and the
 * client dictionary. Run with `npm test`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchVoiceRule } from '../server/ai/voiceCommandEngine';
import { translate, translateFields } from '../server/i18n';
import { TEMPLATE_CATALOG, buildTemplatePage } from '../server/templates';
import { localizeCatalog, localizeTemplatePage, missingTemplateTexts } from '../server/templatesEl';
import { languageInstruction } from '../server/prompts';
import { normalizeLessonLanguage, type TemplateId } from '../shared/types';
import { splitWakePhrase } from '../client/src/utils/wakePhrase';
import { el } from '../client/src/i18n/el';
import { setLang, t, tn } from '../client/src/i18n';

test('Greek voice commands map to board actions', () => {
  const cases: Array<[string, Record<string, unknown> | null]> = [
    ['Επόμενη διαφάνεια', { kind: 'next_slide' }],
    ['σε παρακαλώ επόμενη διαφάνεια', { kind: 'next_slide' }],
    ['πίσω', { kind: 'previous_slide' }],
    ['Πήγαινε στη διαφάνεια τρία', { kind: 'go_to_slide', slideNumber: 3 }],
    ['δείξε την τελευταία διαφάνεια', { kind: 'go_to_slide', slideNumber: -1 }],
    ['νέα διαφάνεια με τίτλο Οριζόντια βολή', { kind: 'new_slide', title: 'Οριζόντια βολή' }],
    ['φτιάξε μια καινούρια διαφάνεια για την ελεύθερη πτώση', { kind: 'new_slide', title: 'Ελεύθερη πτώση' }],
    ['βάλε χρονόμετρο πέντε λεπτά', { kind: 'start_timer', seconds: 300 }],
    ['χρονόμετρο για 30 δευτερόλεπτα', { kind: 'start_timer', seconds: 30 }],
    ['σταμάτα το χρονόμετρο', { kind: 'stop_timer' }],
    ['Ναι', { kind: 'confirm' }],
    ['άκυρο', { kind: 'cancel' }],
    ['σβήσε τον πίνακα', { kind: 'clear_board' }],
    ['καθάρισε τη διαφάνεια', { kind: 'clear_board' }],
    ['σβήσε το', { kind: 'undo' }],
    ['γράψε τίτλο ηλεκτρικό ρεύμα', { kind: 'write_on_board', text: 'Ηλεκτρικό ρεύμα' }],
    ['αναίρεση', { kind: 'undo' }],
    ['σταμάτα να ακούς', { kind: 'pause_listening' }],
    ['τέλος μαθήματος', { kind: 'end_live_lesson' }],
    ['δείξε τις σημειώσεις', { kind: 'show_notes' }],
    ['ομαδοποίησε τα αυτοκόλλητα', { kind: 'group_stickies' }],
    ['φτιάξε ένα φυλλάδιο', { kind: 'lesson_handout' }],
    ['στείλ’το στα κινητά', { kind: 'share_with_class' }],
    ['δείξε τις απαντήσεις', { kind: 'reveal_answers', show: true }],
    ['κρύψε τις απαντήσεις', { kind: 'reveal_answers', show: false }],
    ['κάνε ένα γρήγορο τεστ', { kind: 'make_quiz' }],
    [
      'κάνε ένα κουίζ με πέντε ερωτήσεις για την οριζόντια βολή',
      { kind: 'make_quiz', questionCount: 5, topic: 'οριζόντια βολή' },
    ],
    ['γρήγορο τεστ στα κινητά τους', { kind: 'make_quiz', delivery: 'devices' }],
    ['κάνε ένα τεστ τριών ερωτήσεων στην οθόνη', { kind: 'make_quiz', delivery: 'screen', questionCount: 3 }],
    ['Γράψε στον πίνακα: υ = υ₀ + α·t', { kind: 'write_on_board', text: 'υ = υ₀ + α·t' }],
    // Not a board command: left to the AI.
    ['εξήγησε τι είναι η ορμή', null],
  ];
  for (const [phrase, expected] of cases) {
    assert.deepEqual(matchVoiceRule(phrase), expected, phrase);
  }
});

test('English voice commands still work', () => {
  assert.deepEqual(matchVoiceRule('next slide'), { kind: 'next_slide' });
  assert.deepEqual(matchVoiceRule('set a timer for 5 minutes'), { kind: 'start_timer', seconds: 300 });
});

test('the wake word is heard in Greek and English', () => {
  assert.deepEqual(splitWakePhrase('Λούμινα, επόμενη διαφάνεια'), { before: '', command: 'επόμενη διαφάνεια' });
  assert.deepEqual(splitWakePhrase('λοιπόν παιδιά λουμίνα βάλε χρονόμετρο πέντε λεπτά'), {
    before: 'λοιπόν παιδιά',
    command: 'βάλε χρονόμετρο πέντε λεπτά',
  });
  assert.deepEqual(splitWakePhrase('Χέι Λούμινα κάνε ένα γρήγορο τεστ'), { before: '', command: 'κάνε ένα γρήγορο τεστ' });
  assert.deepEqual(splitWakePhrase('Lumina next slide'), { before: '', command: 'next slide' });
  assert.equal(splitWakePhrase('φωτεινή μέρα'), null);
  // Spellings Greek recognisers produce for the name, and a real word that must not wake Lumina.
  assert.equal(splitWakePhrase('Λου μίνα επόμενη διαφάνεια')?.command, 'επόμενη διαφάνεια');
  assert.equal(splitWakePhrase('Λιουμίνα φτιάξε κουίζ')?.command, 'φτιάξε κουίζ');
  assert.equal(splitWakePhrase('Λουμίνας γράψε γεια')?.command, 'γράψε γεια');
  assert.equal(splitWakePhrase('ας δούμε τα λυμένα παραδείγματα'), null);
});

test('server messages are translated for Greek lessons', () => {
  assert.notEqual(translate('el', 'Classroom not found.'), 'Classroom not found.');
  assert.equal(translate('en', 'Classroom not found.'), 'Classroom not found.');
  const out = translateFields('el', { error: 'Classroom not found.', code: 'ABC123' });
  assert.equal(out.code, 'ABC123');
  assert.match(out.error, /[α-ω]/);
  assert.equal(normalizeLessonLanguage('el-GR'), 'el');
  assert.equal(normalizeLessonLanguage('greek'), 'el');
  assert.equal(normalizeLessonLanguage('en-US'), 'en');
});

test('Greek lessons ask the AI for Greek with Greek notation', () => {
  const block = languageInstruction('el');
  assert.match(block, /ημ/);
  assert.match(block, /JSON/);
  assert.equal(languageInstruction('en'), '');
});

test('every template text has Greek', () => {
  const texts = new Set<string>();
  const collect = (value: unknown, key = ''): void => {
    if (typeof value === 'string') {
      if (['text', 'title', 'label', 'description', 'subject', 'tags'].includes(key) && /[A-Za-z]{2,}/.test(value)) {
        texts.add(value);
      }
    } else if (Array.isArray(value)) value.forEach((v) => collect(v, key));
    else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => collect(v, k));
  };
  for (const tpl of TEMPLATE_CATALOG) {
    collect(tpl);
    collect(buildTemplatePage(tpl.id as TemplateId));
  }
  // Texts with only symbols, numbers and formulas stay as they are.
  const missing = missingTemplateTexts([...texts]).filter((x) => /[A-Za-z]{3,}/.test(x.replace(/\b(log|sin|cos|lim|max|Na|Cl|CH|H₂O|O₂)\b/g, '')));
  assert.deepEqual(missing, []);
  const greekCards = localizeCatalog(TEMPLATE_CATALOG, 'el');
  assert.equal(greekCards[0].category, TEMPLATE_CATALOG[0].category, 'category stays English for filtering');
  assert.notEqual(greekCards[0].title, TEMPLATE_CATALOG[0].title);
  const page = localizeTemplatePage(buildTemplatePage('physics-projectile'), 'el');
  assert.equal(page.title, 'Πλάγια βολή');
});

test('the Greek dictionary keeps every placeholder', () => {
  const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  const broken = Object.entries(el).filter(([en, gr]) => names(en).join() !== names(gr).join());
  assert.deepEqual(broken, []);
  const empty = Object.entries(el).filter(([, gr]) => !gr.trim());
  assert.deepEqual(empty, []);
});

test('t and tn translate and fill placeholders', () => {
  setLang('el');
  assert.equal(t('Language'), 'Γλώσσα');
  assert.equal(tn(1, '{n} slide', '{n} slides'), '1 διαφάνεια');
  assert.equal(tn(3, '{n} slide', '{n} slides'), '3 διαφάνειες');
  assert.equal(t('No such text {x}', { x: 2 }), 'No such text 2');
  setLang('en');
  assert.equal(t('Language'), 'Language');
});

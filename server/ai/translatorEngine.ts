import {
  AIProviderMode,
  ClassroomIntelligence,
  SupportedLanguage,
} from '../../shared/types';
import { currentAIContext, demoOr, runWithAIContext } from '../aiContext';
import { fields, list, text } from './jsonSchema';
import { runConfiguredJsonAI } from './providerRunner';

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: 'English',
  el: 'Ελληνικά (Greek)',
  es: 'Español (Spanish)',
  fr: 'Français (French)',
  de: 'Deutsch (German)',
  ar: 'العربية (Arabic)',
  zh: '中文 (Chinese)',
  hi: 'हिन्दी (Hindi)',
};

const DEMO_PREFIXES: Record<SupportedLanguage, { exam: string; note: string; clear: string }> = {
  en: { exam: '', note: '', clear: '' },
  el: { exam: '[SOS Εξετάσεων] ', note: '[Σημειώσεις AI] ', clear: '[Διευκρινίστηκε] ' },
  es: { exam: '[Alerta de Examen] ', note: '[Notas AI] ', clear: '[Aclarado] ' },
  fr: { exam: '[Alerte Examen] ', note: '[Notes IA] ', clear: '[Clarifié] ' },
  de: { exam: '[Prüfungshinweis] ', note: '[KI-Notizen] ', clear: '[Geklärt] ' },
  ar: { exam: '[تنبيه اختبار] ', note: '[ملاحظات الذكاء] ', clear: '[تم التوضيح] ' },
  zh: { exam: '[考试重点] ', note: '[AI 笔记] ', clear: '[已澄清] ' },
  hi: { exam: '[परीक्षा संकेत] ', note: '[AI नोट्स] ', clear: '[स्पष्ट किया गया] ' },
};

const PHRASE_MAP: Partial<Record<SupportedLanguage, Array<[RegExp, string]>>> = {
  el: [
    [/horizontal velocity/gi, 'οριζόντια ταχύτητα'],
    [/vertical velocity/gi, 'κατακόρυφη ταχύτητα'],
    [/constant/gi, 'σταθερή'],
    [/gravity/gi, 'βαρύτητα'],
    [/apex/gi, 'κορυφή'],
    [/exam alert/gi, 'Προσοχή στις εξετάσεις'],
  ],
  es: [
    [/horizontal velocity/gi, 'velocidad horizontal'],
    [/vertical velocity/gi, 'velocidad vertical'],
    [/constant/gi, 'constante'],
    [/gravity/gi, 'gravedad'],
    [/apex/gi, 'punto más alto'],
    [/exam alert/gi, 'Alerta de examen'],
  ],
  fr: [
    [/horizontal velocity/gi, 'vitesse horizontale'],
    [/vertical velocity/gi, 'vitesse verticale'],
    [/constant/gi, 'constante'],
    [/gravity/gi, 'gravité'],
    [/apex/gi, 'sommet'],
  ],
};

function demoTranslateText(text: string, lang: SupportedLanguage, prefix = ''): string {
  if (lang === 'en') return text;
  let out = text;
  const rules = PHRASE_MAP[lang];
  if (rules) {
    for (const [rx, rep] of rules) {
      out = out.replace(rx, rep);
    }
  }
  return `${prefix}${out}`;
}

/** The rules of a Greek class ("write every word in Greek") stay out of a text meant for a student who reads another language. */
export function inLanguage<T>(language: SupportedLanguage, fn: () => T): T {
  const ctx = currentAIContext();
  return ctx ? runWithAIContext({ ...ctx, language: language === 'el' ? 'el' : 'en' }, fn) : fn();
}

const FORM = fields({
  examSignals: list(fields({ id: text(), quote: text(), concept: text() })),
  backgroundNotes: list(fields({ id: text(), topic: text(), summary: text(), bullets: list(text()) })),
  studentClarifications: list(fields({ id: text(), topic: text(), beforeConfusion: text(), nowClear: text() })),
});

/** What a class has had translated already: thirty students of one class ask for the same words. */
const done = new Map<string, Promise<Awaited<ReturnType<typeof runConfiguredJsonAI>>>>();

/** The words of the reply on the item they belong to; what the reply left out stays as it was. */
function put<T extends { id: string }>(items: T[], reply: unknown, names: Array<keyof T & string>): T[] {
  const said = (Array.isArray(reply) ? reply : []).filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'));
  return items.map((item) => {
    const r = said.find((x) => x.id === item.id);
    const good = (v: unknown, was: unknown) => (Array.isArray(was) ? Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string') : typeof v === 'string' && Boolean(v.trim()));
    return r ? { ...item, ...Object.fromEntries(names.filter((n) => good(r[n], item[n])).map((n) => [n, r[n]])) } : item;
  });
}

export async function translateClassroomIntelligence(params: {
  intelligence: ClassroomIntelligence;
  language: SupportedLanguage;
  /** The language the class is taught in: nothing to translate into it. */
  original?: SupportedLanguage;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<ClassroomIntelligence> {
  const { intelligence, language } = params;
  if (language === (params.original ?? 'en')) return intelligence;
  if (!intelligence.examSignals.length && !intelligence.backgroundNotes.length && !intelligence.studentClarifications.length) return intelligence;

  const langName = LANGUAGE_LABELS[language] || language;
  const systemPrompt = `Translate the classroom examSignals, backgroundNotes, and studentClarifications cleanly into ${langName}, keeping formulas ($...$) and math variables (vx, vy, g, θ) intact. Every item given comes back, with its own id.
Return ONLY valid JSON:
{
  "examSignals": [{ "id": "as given", "quote": "translated", "concept": "translated" }],
  "backgroundNotes": [{ "id": "as given", "topic": "translated", "summary": "translated", "bullets": ["translated"] }],
  "studentClarifications": [{ "id": "as given", "topic": "translated", "beforeConfusion": "translated", "nowClear": "translated" }]
}`;

  const userPrompt = JSON.stringify({
    examSignals: intelligence.examSignals.slice(0, 12).map(({ id, quote, concept }) => ({ id, quote, concept })),
    backgroundNotes: intelligence.backgroundNotes.slice(0, 12).map(({ id, topic, summary, bullets }) => ({ id, topic, summary, bullets })),
    studentClarifications: intelligence.studentClarifications.slice(0, 12).map(({ id, topic, beforeConfusion, nowClear }) => ({ id, topic, beforeConfusion, nowClear })),
  });

  try {
    const ask = () => inLanguage(language, () => runConfiguredJsonAI({
      provider: params.provider,
      geminiKey: params.geminiKey,
      geminiModel: params.geminiModel,
      anthropicKey: params.anthropicKey,
      anthropicModel: params.anthropicModel,
      systemPrompt,
      userPrompt,
      maxTokens: 5000,
      schema: FORM,
    }));
    const ownKey = Boolean(params.geminiKey?.trim() || params.anthropicKey?.trim() || params.provider === 'demo');
    const key = `${language}\n${userPrompt}`;
    let asked = ownKey ? ask() : done.get(key);
    if (!asked) {
      asked = ask();
      done.set(key, asked);
      asked.then((out) => { if (!out) done.delete(key); }, () => done.delete(key));
      if (done.size > 100) done.delete([...done.keys()][0]);
    }
    const aiOut = await asked;

    if (aiOut) {
      const r = aiOut.raw;
      return {
        ...intelligence,
        examSignals: put(intelligence.examSignals, r.examSignals, ['quote', 'concept']),
        backgroundNotes: put(intelligence.backgroundNotes, r.backgroundNotes, ['topic', 'summary', 'bullets']),
        studentClarifications: put(intelligence.studentClarifications, r.studentClarifications, ['topic', 'beforeConfusion', 'nowClear']),
      };
    }
  } catch (err) {
    // Built-in phrase translator: development and demo classrooms only.
    demoOr('translate the notes', () => null, err);
  }
  demoOr('translate the notes', () => null);

  const pfx = DEMO_PREFIXES[language] || DEMO_PREFIXES.en;
  return {
    ...intelligence,
    examSignals: intelligence.examSignals.map((s) => ({
      ...s,
      concept: demoTranslateText(s.concept, language, pfx.exam),
      quote: demoTranslateText(s.quote, language, ''),
    })),
    backgroundNotes: intelligence.backgroundNotes.map((bn) => ({
      ...bn,
      topic: demoTranslateText(bn.topic, language, pfx.note),
      summary: demoTranslateText(bn.summary, language, ''),
      bullets: bn.bullets.map((b) => demoTranslateText(b, language, '')),
    })),
    studentClarifications: intelligence.studentClarifications.map((c) => ({
      ...c,
      topic: demoTranslateText(c.topic, language, pfx.clear),
      beforeConfusion: demoTranslateText(c.beforeConfusion, language, ''),
      nowClear: demoTranslateText(c.nowClear, language, ''),
    })),
  };
}

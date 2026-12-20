import {
  AIProviderMode,
  ClassroomIntelligence,
  SupportedLanguage,
} from '../../shared/types';
import { demoOr } from '../aiContext';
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

export async function translateClassroomIntelligence(params: {
  intelligence: ClassroomIntelligence;
  language: SupportedLanguage;
  provider?: AIProviderMode;
  geminiKey?: string;
  geminiModel?: string;
  anthropicKey?: string;
  anthropicModel?: string;
}): Promise<ClassroomIntelligence> {
  const { intelligence, language } = params;
  if (language === 'en') return intelligence;

  const langName = LANGUAGE_LABELS[language] || language;
  const systemPrompt = `Translate the classroom examSignals, backgroundNotes, and studentClarifications cleanly into ${langName}, keeping math variables (vx, vy, g, θ) intact.
Return ONLY valid JSON with keys: examSignals, backgroundNotes, studentClarifications matching the input structure.`;

  const userPrompt = JSON.stringify({
    examSignals: intelligence.examSignals.slice(0, 6),
    backgroundNotes: intelligence.backgroundNotes.slice(0, 3),
    studentClarifications: intelligence.studentClarifications.slice(0, 5),
  });

  try {
    const aiOut = await runConfiguredJsonAI({
      provider: params.provider,
      geminiKey: params.geminiKey,
      geminiModel: params.geminiModel,
      anthropicKey: params.anthropicKey,
      anthropicModel: params.anthropicModel,
      systemPrompt,
      userPrompt,
      maxTokens: 2200,
    });

    if (aiOut) {
      const r = aiOut.raw;
      return {
        ...intelligence,
        examSignals: Array.isArray(r.examSignals)
          ? (r.examSignals as ClassroomIntelligence['examSignals'])
          : intelligence.examSignals,
        backgroundNotes: Array.isArray(r.backgroundNotes)
          ? (r.backgroundNotes as ClassroomIntelligence['backgroundNotes'])
          : intelligence.backgroundNotes,
        studentClarifications: Array.isArray(r.studentClarifications)
          ? (r.studentClarifications as ClassroomIntelligence['studentClarifications'])
          : intelligence.studentClarifications,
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

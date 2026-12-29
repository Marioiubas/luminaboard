import type { RoomState, VoiceAction } from '../../shared/types';
import { organiseStep } from './organiseStep';
import { foldGreek } from './voiceRulesEl';

/** «Κάνε ένα ραβδόγραμμα με 5 κόκκινα, 8 μπλε και 3 πράσινα», "a pie chart: walking 12, bus 8": when every name has its number, nothing is left for an AI to decide. */
const CHART = /^(?:(?:lumina|λουμινα|παρακαλω|please)[, ]+)?(?:(?:κανε|φτιαξε|σχεδιασε|βαλε|δειξε|ζωγραφισε|make|draw|create|show|add)(?: (?:μου|μασ|me|us))? )(?:ενα |μια |το |a |an |the )?(ραβδογραμμα|διαγραμμα με ραβδουσ|πιτα|κυκλικο διαγραμμα|bar chart|bar graph|pie chart)(?: (?:για|of|for|about|with) ([^:\d]{2,40})(?=:))?(?::| (?:με|with|of|for|για)|,)? (?=\S)/;

/** «τον πληθυσμό» → «πληθυσμός», «τον αριθμό μαθητών» → «αριθμός μαθητών»; what has no certain form gives no title. */
function asName(about: string): string {
  const m = /^(?:τον|τους)\s+(\S+)(.*)$/iu.exec(about);
  if (!m) return about;
  const sure = /^τον/iu.test(about) && /[οό]$/u.test(m[1]) && !/^\s+\S*(?:[οό]|η|ή)(?:\s|$)/u.test(m[2]);
  return sure ? `${m[1]}ς${m[2]}` : '';
}

export function chartSaid(raw: string, room: RoomState): VoiceAction | null {
  const text = raw.trim().replace(/[.!;?\s]+$/, ''), folded = foldGreek(text);
  // Folding keeps the length, so the names can be taken as they were said.
  const m = folded.length === text.length ? CHART.exec(folded) : null;
  if (!m) return null;
  // «… με τον πληθυσμό: Αθήνα 640, Πάτρα 170»: what the numbers are, then the names.
  const said = text.slice(m[0].length), topic = m[2] ? null : /^([^:\d,;]{3,40}):\s+(?=\p{L})/u.exec(said);
  const parts = said.slice(topic?.[0].length ?? 0).split(/\s*[,;]\s+|\s*,\s*(?!\d)|\s+(?:και|and)\s+/i).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 12) return null;
  const NUMBER = '\\d+(?:[.,]\\d+)?', read = parts.map((p) => {
    const x = new RegExp(`^(${NUMBER})\\s*(%|τοις εκατό|percent)?\\s+([^\\d]+)$`, 'iu').exec(p), y = new RegExp(`^([^\\d]+?)\\s*[:=]?\\s+(${NUMBER})\\s*(%|τοις εκατό|percent)?$`, 'iu').exec(p);
    return x ? { name: x[3], value: x[1], percent: Boolean(x[2]) } : y ? { name: y[1], value: y[2], percent: Boolean(y[3]) } : null;
  });
  if (!read.every((r) => r !== null)) return null;
  const rows = read.map((r) => ({ ...r!, name: r!.name.replace(/^(?:το|τα|η|οι|ο|τους|τις|την|the|τοις εκατό|percent|of)\s+/iu, '').trim() }));
  // «5 κόκκινα στην πρώτη ομάδα που …» is a story, not a name.
  if (rows.some((r) => !r.name || r.name.split(/\s+/).length > 3) || new Set(rows.map((r) => foldGreek(r.name))).size < rows.length || new Set(rows.map((r) => r.percent)).size > 1) return null;
  const pie = /πιτα|κυκλικ|pie/.test(m[1]), sum = rows.reduce((s, r) => s + Number(r.value.replace(',', '.')), 0);
  if (pie && (!sum || (rows[0].percent && sum > 100.5))) return null;
  const about = m[2] ? text.slice(m.index + m[0].indexOf(m[2]), m.index + m[0].indexOf(m[2]) + m[2].length).trim() : topic?.[1].trim() ?? '';
  // «για τις πωλήσεις» reads the same as a title; «για τον πληθυσμό» would not.
  const named = /^(?:το|τα|τη|την|τις|the|an?)\s+(.+)$/iu.exec(about)?.[1] ?? asName(about);
  const step = organiseStep({ kind: 'organise', layout: pie ? 'pie_chart' : 'bar_chart', ...(named ? { title: named.charAt(0).toUpperCase() + named.slice(1) } : {}), rows: rows.map((r) => `${r.name.charAt(0).toUpperCase() + r.name.slice(1)} | ${r.value}`), ...(rows[0].percent ? { unit: '%' } : {}) }, room);
  return step.kind === 'organise' ? step : null;
}

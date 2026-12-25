import { NothingUsable } from './errors';
import crypto from 'node:crypto';
import { ClusterGroup, ClusterNote, ClusterRequest, ClusterResponse } from '../../shared/types';
import { fields, list, text } from './jsonSchema';
import { ownWords } from '../aiContext';
import { runConfiguredJsonAI } from './providerRunner';

const MAX_GROUPS = 8;
/** The group for what fits nowhere, in the language of the class. */
const otherLabel = () => ownWords('Other ideas');

const FORM = fields({ groups: list(fields({ label: text(), summary: text(), noteIds: list(text()) })), insight: text() });

function makeId(): string {
  return `clu-${crypto.randomUUID().slice(0, 8)}`;
}

function buildSystemPrompt(req: ClusterRequest): string {
  const count = req.groupCount
    ? `Use exactly ${req.groupCount} groups (fewer only if there are not enough notes).`
    : 'Choose a sensible number of groups, usually 3-6.';
  return `You are LuminaBoard's affinity-mapping assistant. A teacher collected sticky notes from a class brainstorm, discussion or exit tickets and wants them grouped by theme.
Return ONLY one JSON object, no markdown fences, matching:
{
  "groups": [{ "label": "2-4 word theme name", "summary": "one short sentence on what these notes share", "noteIds": ["id", ...] }],
  "insight": "one sentence for the teacher: what the class focused on most, and any notable gap or misconception"
}
Rules:
- Every note id must appear in exactly one group. Never invent ids.
- ${count}
- Group by meaning, not by shared words. Put near-duplicates together.
- Labels are short, specific and student-friendly (e.g. "Plastic in oceans", not "Theme 1").
- A note that fits nowhere goes in a group labelled "${otherLabel()}".
- Order groups from largest to smallest.`;
}

function buildUserPrompt(req: ClusterRequest): string {
  const lines: string[] = [];
  if (req.roomTitle) lines.push(`Lesson: ${req.roomTitle}`);
  if (req.subject) lines.push(`Subject: ${req.subject}`);
  if (req.prompt?.trim()) lines.push(`Teacher's instruction for grouping: ${req.prompt.trim()}`);
  lines.push(
    'Sticky notes (id: text):\n' + req.notes.map((n) => `${n.id}: ${n.text.replace(/\s+/g, ' ').trim()}`).join('\n')
  );
  return lines.join('\n\n');
}

/** Makes an AI answer safe to use: known ids only, each once, every note placed. */
function normalizeGroups(rawGroups: unknown, notes: ClusterNote[]): ClusterGroup[] {
  const known = new Set(notes.map((n) => n.id));
  const used = new Set<string>();
  const groups: ClusterGroup[] = [];
  for (const g of Array.isArray(rawGroups) ? rawGroups : []) {
    if (!g || typeof g !== 'object') continue;
    const rec = g as Record<string, unknown>;
    const ids = [...new Set((Array.isArray(rec.noteIds) ? rec.noteIds : []).map((id) => String(id).trim()))]
      .filter((id) => known.has(id) && !used.has(id));
    if (ids.length === 0) continue;
    ids.forEach((id) => used.add(id));
    groups.push({
      label: String(rec.label || '').trim().slice(0, 48) || ownWords('Theme'),
      summary: String(rec.summary || '').trim().slice(0, 180),
      noteIds: ids,
    });
  }
  // Nothing placed is no answer, not one big group of odd notes.
  if (!groups.length) return [];
  const missing = notes.filter((n) => !used.has(n.id)).map((n) => n.id);
  if (missing.length > 0) {
    const other = groups.find((g) => g.label.toLowerCase() === otherLabel().toLowerCase());
    if (other) other.noteIds.push(...missing);
    else groups.push({ label: otherLabel(), summary: ownWords('Notes that did not fit a clear theme.'), noteIds: missing });
  }
  return capGroups(groups);
}

function capGroups(groups: ClusterGroup[]): ClusterGroup[] {
  const sorted = [...groups].sort((a, b) => {
    const aOther = a.label === otherLabel() ? 1 : 0;
    const bOther = b.label === otherLabel() ? 1 : 0;
    return aOther - bOther || b.noteIds.length - a.noteIds.length;
  });
  if (sorted.length <= MAX_GROUPS) return sorted;
  const keep = sorted.filter((g) => g.label !== otherLabel()).slice(0, MAX_GROUPS - 1);
  const overflow = sorted.filter((g) => !keep.includes(g)).flatMap((g) => g.noteIds);
  return [...keep, { label: otherLabel(), summary: ownWords('Smaller themes and one-off ideas.'), noteIds: overflow }];
}

// ---------------------------------------------------------------------------
// Offline grouping: keyword + spelling similarity with average-linkage merging
// ---------------------------------------------------------------------------

const STOPWORDS = new Set(
  `a about above after again against all also am an and any are aren't as at be because been before being below between both
but by can can't cannot could did do does doing don't down during each even every few for from further get gets got had has
have having he her here hers him his how i i'd i'm if in into is isn't it it's its itself just let lets like made make makes
many may me more most much must my no nor not now of off often on once one only or other our ours out over own people really
same she should so some such than that that's the their theirs them then there these they they're thing things think this those
through to too under until up us use used using very was wasn't we were what when where which while who whom why will with
would you your yours yourself able always maybe something someone way ways lot lots get getting need needs want wants
school class classes student students teacher teachers kids lesson idea ideas`
    .split(/\s+/)
    .filter(Boolean)
);

function stem(word: string): string {
  let w = word;
  if (w.length > 5 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 4 && /(sses|xes|ches|shes)$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  if (w.length > 5 && /(tion|sion)$/.test(w)) w = w.slice(0, -3);
  return w;
}

interface NoteFeatures {
  id: string;
  stems: string[];
  surface: Map<string, string>;
  trigrams: Map<string, number>;
}

function featuresFor(note: ClusterNote): NoteFeatures {
  const surface = new Map<string, string>();
  const stems: string[] = [];
  const words = note.text
    .toLowerCase()
    .split(/[^\p{L}\p{N}']+/u)
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  for (const w of words) {
    const s = stem(w);
    stems.push(s);
    if (!surface.has(s)) surface.set(s, w);
  }
  const trigrams = new Map<string, number>();
  for (const w of words) {
    const padded = ` ${w} `;
    for (let i = 0; i + 3 <= padded.length; i++) {
      const tri = padded.slice(i, i + 3);
      trigrams.set(tri, (trigrams.get(tri) || 0) + 1);
    }
  }
  return { id: note.id, stems, surface, trigrams };
}

function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  a.forEach((v, k) => {
    na += v * v;
    const bv = b.get(k);
    if (bv) dot += v * bv;
  });
  b.forEach((v) => {
    nb += v * v;
  });
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

function titleCase(words: string[]): string {
  const text = words.join(' & ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Maps longer stems onto a shorter stem they contain ("microplastic" → "plastic", "pollution" ↔ "pollute"). */
function canonicalizeStems(feats: NoteFeatures[]): void {
  const all = [...new Set(feats.flatMap((f) => f.stems))].sort((a, b) => a.length - b.length);
  const canon = new Map<string, string>();
  for (const s of all) {
    if (canon.has(s)) continue;
    canon.set(s, s);
    if (s.length < 5) continue;
    for (const longer of all) {
      if (longer.length > s.length && !canon.has(longer) && longer.includes(s)) canon.set(longer, s);
    }
  }
  for (const f of feats) {
    f.stems = f.stems.map((s) => canon.get(s) || s);
    const surface = new Map<string, string>();
    f.surface.forEach((word, s) => {
      const c = canon.get(s) || s;
      if (!surface.has(c) || c === s) surface.set(c, word);
    });
    f.surface = surface;
  }
}

export function clusterNotesOffline(notes: ClusterNote[], groupCount?: number): { groups: ClusterGroup[]; insight: string } {
  const feats = notes.map(featuresFor);
  canonicalizeStems(feats);
  const docFreq = new Map<string, number>();
  feats.forEach((f) => new Set(f.stems).forEach((s) => docFreq.set(s, (docFreq.get(s) || 0) + 1)));
  const n = feats.length;
  const tfidf = feats.map((f) => {
    const vec = new Map<string, number>();
    f.stems.forEach((s) => vec.set(s, (vec.get(s) || 0) + 1));
    vec.forEach((tf, s) => vec.set(s, tf * Math.log(1 + n / (docFreq.get(s) || 1))));
    return vec;
  });

  const sim: number[][] = feats.map((_, i) =>
    feats.map((__, j) => (i === j ? 1 : 0.72 * cosine(tfidf[i], tfidf[j]) + 0.28 * cosine(feats[i].trigrams, feats[j].trigrams)))
  );

  // Notes with no content words, or nothing in common with any other note, go to "Other".
  const isOutlier = (i: number) =>
    feats[i].stems.length === 0 || (n > 2 && Math.max(...sim[i].filter((_, j) => j !== i)) < 0.07);
  const empty = feats.filter((_, i) => isOutlier(i)).map((f) => f.id);
  let clusters: number[][] = feats.map((_, i) => (isOutlier(i) ? [] : [i])).filter((c) => c.length > 0);

  const linkage = (a: number[], b: number[]) => {
    let total = 0;
    for (const i of a) for (const j of b) total += sim[i][j];
    return total / (a.length * b.length);
  };

  const target = groupCount ? Math.max(1, Math.min(groupCount, clusters.length)) : 0;
  const threshold = 0.16;
  while (clusters.length > 1) {
    let best = -1;
    let bi = 0;
    let bj = 1;
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const s = linkage(clusters[i], clusters[j]);
        if (s > best) {
          best = s;
          bi = i;
          bj = j;
        }
      }
    }
    if (target ? clusters.length <= target : best < threshold) break;
    clusters[bi] = [...clusters[bi], ...clusters[bj]];
    clusters.splice(bj, 1);
  }

  // Without a fixed count, single notes become "Other ideas" rather than one-note themes.
  const otherIdx: number[] = [];
  if (!target) {
    clusters = clusters.filter((c) => {
      if (c.length > 1) return true;
      otherIdx.push(...c);
      return false;
    });
  }

  const usedLabels = new Set<string>();
  const groups: ClusterGroup[] = clusters.map((members) => {
    const weight = new Map<string, { score: number; notes: number }>();
    members.forEach((i) => {
      new Set(feats[i].stems).forEach((s) => {
        const entry = weight.get(s) || { score: 0, notes: 0 };
        entry.score += tfidf[i].get(s) || 0;
        entry.notes += 1;
        weight.set(s, entry);
      });
    });
    const ranked = [...weight.entries()]
      .filter(([s]) => !usedLabels.has(s))
      .sort((a, b) => b[1].notes - a[1].notes || b[1].score - a[1].score);
    const shared = ranked.filter(([, w]) => w.notes > 1 || members.length === 1);
    const picks = (shared.length ? shared : ranked).slice(0, 2).map(([s]) => s);
    picks.forEach((s) => usedLabels.add(s));
    const surfaceFor = (s: string) => {
      for (const i of members) {
        const w = feats[i].surface.get(s);
        if (w) return w;
      }
      return s;
    };
    const words = picks.map(surfaceFor);
    return {
      label: words.length ? titleCase(words).slice(0, 48) : ownWords('Theme'),
      summary: words.length
        ? ownWords(`Words in common: ${words.join(', ')}.`)
        : '',
      noteIds: members.map((i) => feats[i].id),
    };
  });

  const leftovers = [...otherIdx.map((i) => feats[i].id), ...empty];
  if (leftovers.length > 0) {
    groups.push({ label: otherLabel(), summary: ownWords('Notes that did not share a theme with others.'), noteIds: leftovers });
  }

  const capped = capGroups(groups);
  const themed = capped.filter((g) => g.label !== otherLabel());
  const largest = themed[0];
  const otherCount = capped.find((g) => g.label === otherLabel())?.noteIds.length || 0;
  const insight = largest
    ? [
        ownWords(`Biggest theme: ${largest.label} (${largest.noteIds.length} of ${notes.length} notes).`),
        otherCount ? ownWords(`Notes without a theme: ${otherCount}.`) : '',
        ownWords('These groups come from the words the notes share, not from their meaning.'),
      ].filter(Boolean).join(' ')
    : ownWords('These notes have few words in common.');
  return { groups: capped, insight };
}

export async function clusterStickyNotes(req: ClusterRequest): Promise<ClusterResponse> {
  const aiOut = await runConfiguredJsonAI({
    provider: req.provider,
    geminiKey: req.geminiKey,
    geminiModel: req.geminiModel,
    anthropicKey: req.anthropicKey,
    anthropicModel: req.anthropicModel,
    systemPrompt: buildSystemPrompt(req),
    userPrompt: buildUserPrompt(req),
    maxTokens: 2048,
    schema: FORM,
  });

  if (!aiOut) {
    const offline = clusterNotesOffline(req.notes, req.groupCount);
    return {
      id: makeId(),
      groups: offline.groups,
      insight: offline.insight,
      providerUsed: ownWords('Grouped without AI'),
      createdAt: Date.now(),
    };
  }

  const groups = normalizeGroups(aiOut.raw.groups, req.notes);
  if (groups.length === 0) {
    throw new NothingUsable('The AI could not group these notes. Try again or add more detail to the notes.');
  }
  return {
    id: makeId(),
    groups,
    insight: String(aiOut.raw.insight || '').trim().slice(0, 240),
    providerUsed: aiOut.providerUsed,
    createdAt: Date.now(),
  };
}

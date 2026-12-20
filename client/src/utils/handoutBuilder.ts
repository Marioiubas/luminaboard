import { latexToHtml, richTextToHtml } from './latex';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BoardPage,
  FlashcardItem,
  HandoutPageInput,
  LessonHandout,
  NotesArtifact,
  TextElement,
} from '@shared/types';
import { drawBoardBackground, drawBoardElement, getElementBounds, preloadMathImages } from './canvasRenderer';
import { t as tr } from '../i18n';

/** Slide footers such as "2 / 5" added by the slide builder are not lesson content. */
const PAGE_NUMBER_RE = /^\s*\d+\s*\/\s*\d+\s*$/;

/** Text and formulas of a slide in reading order (rows top to bottom, then left to right). */
export function collectHandoutPage(page: BoardPage): HandoutPageInput {
  const titleKey = page.title.trim().toLowerCase();
  const isNoise = (t: string) => !t || PAGE_NUMBER_RE.test(t) || t.toLowerCase() === titleKey;

  // Slides arranged by "Group stickies" are summarised per theme: "Theme: note; note; note".
  const headings = page.elements
    .filter((el): el is TextElement => el.kind === 'text' && el.id.startsWith('cluh-'))
    .sort((a, b) => a.x - b.x);
  const themed = new Map<string, string[]>();
  const themeOf = (el: TextElement): TextElement | undefined => {
    if (!el.boxColor || headings.length === 0) return undefined;
    let owner: TextElement | undefined;
    for (const h of headings) if (h.x <= el.x + 1 && el.y > h.y) owner = h;
    return owner;
  };

  const items = page.elements
    .filter((el) => (el.kind === 'text' && !el.id.startsWith('cluh-')) || el.kind === 'math')
    .map((el) => ({ el, b: getElementBounds(el) }))
    .sort((a, b) => {
      const rowA = Math.round(a.b.y / 40);
      const rowB = Math.round(b.b.y / 40);
      return rowA - rowB || a.b.x - b.b.x;
    });
  const texts: string[] = [];
  const formulas: string[] = [];
  for (const { el } of items) {
    if (el.kind === 'text') {
      const t = el.text.trim();
      if (isNoise(t)) continue;
      const theme = themeOf(el);
      if (theme) {
        const list = themed.get(theme.id) || [];
        list.push(t.replace(/\s*\n\s*/g, ' '));
        themed.set(theme.id, list);
      } else {
        texts.push(t);
      }
    } else if (el.kind === 'math') {
      if (el.label?.trim()) texts.push(`${el.label.trim()}:`);
      formulas.push(el.latex);
    }
  }
  headings.forEach((h) => {
    const notes = themed.get(h.id);
    if (!notes?.length) return;
    const label = h.text.replace(/\s*\n\s*/g, ' ').replace(/\s*\(\d+\)\s*$/, '').trim();
    texts.push(`${label}: ${notes.join('; ')}`);
  });
  return { title: page.title, texts, formulas };
}

/** "Slide 2 · Forces", or just "Slide 2" when the slide still has its default name. */
export function slideCaption(index: number, title: string): string {
  const base = tr('Slide {n}', { n: index + 1 });
  const t = title.trim();
  return !t || /^slide\s*\d+$/i.test(t) ? base : `${base} · ${t}`;
}

function loadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = src;
  });
}

/** Renders a slide off-screen (images are preloaded so they are not drawn as placeholders). */
export async function renderPageImage(page: BoardPage, width = 800, type: 'image/jpeg' | 'image/png' = 'image/jpeg'): Promise<string> {
  const imageEls = page.elements.filter((el) => el.kind === 'image');
  if (imageEls.length) {
    await Promise.all(imageEls.map((el) => (el.kind === 'image' ? loadImage(el.dataUrl) : Promise.resolve())));
  }
  await preloadMathImages(page.elements);
  const full = document.createElement('canvas');
  full.width = BOARD_WIDTH;
  full.height = BOARD_HEIGHT;
  const ctx = full.getContext('2d')!;
  drawBoardBackground(ctx, page.background);
  page.elements.forEach((el) => drawBoardElement(ctx, el));
  // Draw a second pass for images that finished decoding during the first one.
  if (imageEls.length) {
    drawBoardBackground(ctx, page.background);
    page.elements.forEach((el) => drawBoardElement(ctx, el));
  }
  const out = document.createElement('canvas');
  out.width = width;
  out.height = Math.round((width * BOARD_HEIGHT) / BOARD_WIDTH);
  const octx = out.getContext('2d')!;
  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, out.width, out.height);
  octx.drawImage(full, 0, 0, out.width, out.height);
  return out.toDataURL(type, 0.82);
}

/** One image holding numbered thumbnails of up to 12 slides, so a single vision call can read them all. */
export async function buildContactSheet(pages: BoardPage[]): Promise<string | undefined> {
  const shown = pages.slice(0, 12);
  if (shown.length === 0) return undefined;
  const cols = shown.length === 1 ? 1 : shown.length <= 4 ? 2 : 3;
  const rows = Math.ceil(shown.length / cols);
  const cellW = cols === 1 ? 1200 : cols === 2 ? 760 : 520;
  const cellH = Math.round((cellW * BOARD_HEIGHT) / BOARD_WIDTH);
  const gap = 16;
  const label = 30;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellW + (cols + 1) * gap;
  canvas.height = rows * (cellH + label) + (rows + 1) * gap;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < shown.length; i++) {
    const url = await renderPageImage(shown[i], cellW, 'image/png');
    const img = new Image();
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = url;
    });
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = gap + col * (cellW + gap);
    const y = gap + row * (cellH + label + gap);
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(tr('Slide {n}: {title}', { n: i + 1, title: shown[i].title }).slice(0, 60), x, y + 2);
    ctx.drawImage(img, x, y + label, cellW, cellH);
  }
  return canvas.toDataURL('image/jpeg', 0.8);
}

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** MathML needs no stylesheet, so formulas print correctly in the stand-alone handout window. */
function mathMl(latex: string): string {
  return latexToHtml(latex, { display: true, output: 'mathml' });
}

/** Text with $…$ formulas, typeset as MathML. */
function rich(text: string): string {
  return richTextToHtml(text, { output: 'mathml' });
}

export interface HandoutPrintOptions {
  subject?: string;
  classCode?: string;
  includeAnswers: boolean;
  snapshots?: Array<{ title: string; dataUrl: string }>;
}

export function buildHandoutHtml(handout: LessonHandout, opts: HandoutPrintOptions): string {
  const date = new Date(handout.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const meta = [opts.subject, date, opts.classCode ? tr('Class {code}', { code: opts.classCode }) : '']
    .filter((part): part is string => Boolean(part))
    .map(esc)
    .join(' · ');

  const sections = handout.sections
    .map(
      (s, i) => `<section class="sec">
  <h2><span class="num">${i + 1}</span>${esc(s.heading)}</h2>
  ${s.points.length ? `<ul>${s.points.map((p) => `<li>${rich(p)}</li>`).join('')}</ul>` : ''}
  ${s.formulas.map((f) => `<div class="formula">${mathMl(f)}</div>`).join('')}
</section>`
    )
    .join('\n');

  const terms = handout.keyTerms.length
    ? `<section class="box terms"><h2>${esc(tr('Key terms'))}</h2><dl>${handout.keyTerms
        .map((k) => `<div class="term"><dt>${esc(k.term)}</dt><dd>${rich(k.definition)}</dd></div>`)
        .join('')}</dl></section>`
    : '';

  const takeaways = handout.takeaways.length
    ? `<section class="box takeaways"><h2>${esc(tr('Remember'))}</h2><ul>${handout.takeaways.map((t) => `<li>${rich(t)}</li>`).join('')}</ul></section>`
    : '';

  const practice = handout.practice.length
    ? `<section class="practice"><h2>${esc(tr('Check your understanding'))}</h2><ol>${handout.practice
        .map((p) => `<li><p>${rich(p.question)}</p><div class="lines"><span></span><span></span><span></span></div></li>`)
        .join('')}</ol></section>`
    : '';

  const answers =
    opts.includeAnswers && handout.practice.length
      ? `<section class="answers"><h2>${esc(tr('Answer key'))}</h2><ol>${handout.practice
          .map((p) => `<li><strong>${rich(p.question)}</strong><p>${rich(p.answer)}</p></li>`)
          .join('')}</ol></section>`
      : '';

  const snaps = opts.snapshots?.length
    ? `<section class="snaps-wrap"><h2>${esc(tr('From the board'))}</h2><div class="snaps">${opts.snapshots
        .map((s, i) => `<figure><img src="${s.dataUrl}" alt="${esc(slideCaption(i, s.title))}" /><figcaption>${esc(slideCaption(i, s.title))}</figcaption></figure>`)
        .join('')}</div></section>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(handout.title)}</title>
<style>
  :root { --ink: #0f172a; --muted: #475569; --line: #e2e8f0; --accent: #4f46e5; --accent-soft: #eef2ff; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f1f5f9; color: var(--ink); font: 15px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  .page { max-width: 820px; margin: 24px auto; background: #fff; padding: 40px 48px; border-radius: 12px; box-shadow: 0 1px 3px rgba(15,23,42,.08); }
  .bar { max-width: 820px; margin: 16px auto 0; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 14px; background: var(--accent-soft); border-radius: 10px; font-weight: 600; color: #3730a3; font-size: 13px; }
  .bar button { background: var(--accent); color: #fff; border: 0; padding: 8px 14px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 13px; }
  .head { display: flex; justify-content: space-between; gap: 24px; border-bottom: 3px solid var(--ink); padding-bottom: 14px; margin-bottom: 18px; }
  h1 { margin: 0 0 4px; font-size: 28px; line-height: 1.2; letter-spacing: -0.01em; }
  .meta { color: var(--muted); font-size: 13px; }
  .fill { font-size: 13px; color: var(--muted); white-space: nowrap; line-height: 2.2; }
  .fill span { display: inline-block; width: 150px; border-bottom: 1px solid #94a3b8; }
  .overview { font-size: 16px; margin: 0 0 22px; }
  h2 { font-size: 17px; margin: 0 0 8px; display: flex; align-items: center; gap: 10px; }
  .num { display: inline-flex; width: 26px; height: 26px; align-items: center; justify-content: center; border-radius: 50%; background: var(--accent); color: #fff; font-size: 13px; flex: none; }
  .sec { margin: 0 0 20px; break-inside: avoid; }
  ul, ol { margin: 0; padding-left: 22px; }
  li { margin: 4px 0; }
  .formula { margin: 10px 0; padding: 10px 14px; background: var(--accent-soft); border-left: 4px solid var(--accent); border-radius: 6px; overflow-x: auto; font-size: 18px; }
  .box { border: 1px solid var(--line); border-radius: 10px; padding: 14px 18px; margin: 0 0 20px; break-inside: avoid; }
  .terms dl { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 22px; }
  .term dt { font-weight: 700; }
  .term dd { margin: 0; color: #334155; font-size: 14px; }
  .takeaways { background: #f0fdf4; border-color: #bbf7d0; }
  .practice li { margin-bottom: 14px; break-inside: avoid; }
  .practice p { margin: 0 0 6px; }
  .lines span { display: block; height: 26px; border-bottom: 1px solid #cbd5e1; }
  .answers { break-before: page; padding-top: 8px; }
  .answers p { margin: 2px 0 10px; color: #334155; }
  .snaps-wrap { break-before: page; }
  .snaps { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  figure { margin: 0; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; break-inside: avoid; }
  figure img { width: 100%; display: block; }
  figcaption { font-size: 12px; color: var(--muted); padding: 6px 10px; font-weight: 600; }
  .foot { margin-top: 26px; font-size: 11px; color: #64748b; border-top: 1px solid var(--line); padding-top: 8px; }
  @media (max-width: 640px) { .page { padding: 24px 18px; margin: 12px; } .head { flex-direction: column; } .terms dl, .snaps { grid-template-columns: 1fr; } }
  @media print { body { background: #fff; } .bar { display: none; } .page { box-shadow: none; margin: 0; max-width: none; padding: 0; border-radius: 0; } }
  @page { margin: 16mm 14mm; }
</style>
</head>
<body>
  <div class="bar"><span>Your handout is ready. Print it or choose “Save as PDF”.</span><button onclick="window.print()">Print / Save PDF</button></div>
  <main class="page">
    <header class="head">
      <div><h1>${esc(handout.title)}</h1><div class="meta">${meta}</div></div>
      <div class="fill">Name <span></span><br />Date <span></span></div>
    </header>
    ${handout.overview ? `<p class="overview">${rich(handout.overview)}</p>` : ''}
    ${sections}
    ${terms}
    ${takeaways}
    ${practice}
    ${snaps}
    ${answers}
    <div class="foot">Made with LuminaBoard</div>
  </main>
</body>
</html>`;
}

/** Opens the handout in a new tab ready to print; downloads it as an HTML file if pop-ups are blocked. */
export function openPrintableHandout(handout: LessonHandout, opts: HandoutPrintOptions): void {
  const html = buildHandoutHtml(handout, opts);
  const win = window.open('', '_blank');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    return;
  }
  downloadFile(`${slugify(handout.title)}-handout.html`, html, 'text/html;charset=utf-8');
}

export function handoutToMarkdown(handout: LessonHandout, includeAnswers: boolean): string {
  const lines: string[] = [`# ${handout.title}`, ''];
  if (handout.overview) lines.push(handout.overview, '');
  handout.sections.forEach((s, i) => {
    lines.push(`## ${i + 1}. ${s.heading}`);
    s.points.forEach((p) => lines.push(`- ${p}`));
    s.formulas.forEach((f) => lines.push('', `$$${f}$$`));
    lines.push('');
  });
  if (handout.keyTerms.length) {
    lines.push('## Key terms');
    handout.keyTerms.forEach((k) => lines.push(`- **${k.term}**: ${k.definition}`));
    lines.push('');
  }
  if (handout.takeaways.length) {
    lines.push('## Remember');
    handout.takeaways.forEach((t) => lines.push(`- ${t}`));
    lines.push('');
  }
  if (handout.practice.length) {
    lines.push('## Check your understanding');
    handout.practice.forEach((p, i) => lines.push(`${i + 1}. ${p.question}`));
    lines.push('');
    if (includeAnswers) {
      lines.push('## Answer key');
      handout.practice.forEach((p, i) => lines.push(`${i + 1}. ${p.answer}`));
      lines.push('');
    }
  }
  return lines.join('\n');
}

/** Student-facing copy for the class: it appears in their Notes and feeds Study Lab flashcards. */
export function handoutToNotesArtifact(handout: LessonHandout, sourceThumbnail?: string): NotesArtifact {
  const flashcards: FlashcardItem[] = [
    ...handout.keyTerms.map((k, i) => ({ id: `${handout.id}-t${i}`, front: k.term, back: k.definition, tag: tr('Key term') })),
    ...handout.practice.map((p, i) => ({ id: `${handout.id}-p${i}`, front: p.question, back: p.answer, tag: tr('Practice') })),
  ];
  return {
    id: `art-${handout.id}`,
    kind: 'notes',
    title: handout.title,
    createdAt: Date.now(),
    providerUsed: handout.providerUsed,
    liveOnStudents: false,
    sourceThumbnail,
    summary: handout.overview || handout.title,
    keyPoints: [
      ...handout.sections.flatMap((s) => s.points.map((p) => `${s.heading}: ${p}`)),
      ...handout.takeaways.map((t) => tr('Remember: {text}', { text: t })),
    ].slice(0, 40),
    formulas: handout.sections.flatMap((s) => s.formulas).slice(0, 20),
    flashcards,
  };
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'lesson';
}

export function downloadFile(filename: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

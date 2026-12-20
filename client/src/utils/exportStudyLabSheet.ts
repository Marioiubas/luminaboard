import { StudySpace } from '@shared/types';
import { t as tr } from '../i18n';

function computeReadinessPct(space: StudySpace): number {
  const gaps = space.gaps || [];
  const openGaps = gaps.filter((g) => g.status === 'open').length;
  const masteredGaps = gaps.filter((g) => g.status === 'mastered').length;
  const totalGaps = openGaps + masteredGaps;
  const cards = space.flashcards || [];
  const hasNotesOrSlides =
    (space.importedNotes?.length || 0) > 0 ||
    (space.pages || []).some((p) => (p.elements?.length || 0) > 0);

  const notesPts = hasNotesOrSlides ? 20 : 0;
  const gapPts =
    totalGaps > 0
      ? (masteredGaps / totalGaps) * 35
      : (space.assessments?.length || 0) > 0 || hasNotesOrSlides
      ? 25
      : 0;
  const allPcts = (space.assessments || []).flatMap((a) =>
    (a.attempts || []).map((att) => att.percentage)
  );
  const bestPct = allPcts.length > 0 ? Math.max(...allPcts) : null;
  const examPts = bestPct !== null ? bestPct * 0.3 : 0;
  const masteredCards = cards.filter(
    (c) => c.confidence === 'good' || c.confidence === 'easy'
  ).length;
  const cardPts = cards.length > 0 ? (masteredCards / cards.length) * 15 : 0;

  return Math.min(100, Math.round(notesPts + gapPts + examPts + cardPts));
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildStudyLabMarkdown(space: StudySpace): string {
  const readiness = computeReadinessPct(space);
  const openGaps = space.gaps.filter((g) => g.status === 'open');
  const masteredGaps = space.gaps.filter((g) => g.status === 'mastered');
  const cards = space.flashcards || [];

  const lines: string[] = [];
  lines.push(`# ${space.title} — Study Lab Cheat Sheet`);
  lines.push(
    `**Subject:** ${space.subject} | **Student:** ${space.studentName} | **Exam Readiness:** ${readiness}%`
  );
  lines.push('');

  if (space.importedNotes.length > 0) {
    lines.push('## Imported Lesson Summaries & Key Formulas');
    for (const note of space.importedNotes) {
      lines.push(`### ${note.title}`);
      if (note.summary) lines.push(note.summary);
      if (note.keyPoints?.length) {
        lines.push('**Key Points:**');
        for (const kp of note.keyPoints) lines.push(`- ${kp}`);
      }
      if (note.formulas?.length) {
        lines.push('**Formulas:**');
        for (const f of note.formulas) lines.push(`- ${f}`);
      }
      if (note.examSignals?.length) {
        lines.push('**Exam Priorities:**');
        for (const sig of note.examSignals) lines.push(`- ${sig}`);
      }
      lines.push('');
    }
  }

  if (openGaps.length > 0 || masteredGaps.length > 0) {
    lines.push('## Knowledge Gap Tracker');
    if (openGaps.length > 0) {
      lines.push('### Open Focus Gaps');
      for (const g of openGaps) {
        lines.push(`- [ ] **${g.topic}**: ${g.description}`);
      }
    }
    if (masteredGaps.length > 0) {
      lines.push('### Mastered Topics');
      for (const g of masteredGaps) {
        lines.push(`- [x] **${g.topic}**: ${g.description}`);
      }
    }
    lines.push('');
  }

  if (cards.length > 0) {
    lines.push('## Active-Recall Flashcards');
    cards.forEach((c, idx) => {
      lines.push(`${idx + 1}. **[${c.topic}]** Q: ${c.front}`);
      lines.push(`   - **Answer:** ${c.back}`);
    });
    lines.push('');
  }

  if (space.assessments.length > 0) {
    lines.push('## Practice & Mock Exam History');
    for (const ass of space.assessments) {
      const best =
        ass.attempts.length > 0
          ? `${Math.max(...ass.attempts.map((a) => a.percentage))}%`
          : tr('Not attempted yet');
      lines.push(`- **${ass.title}** (${ass.questions.length} Qs) — Best Score: ${best}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function downloadStudyLabMarkdown(space: StudySpace): void {
  const md = buildStudyLabMarkdown(space);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (space.title || 'study-cheat-sheet')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  a.href = url;
  a.download = `${safeName || 'study-lab'}-cheat-sheet.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printStudyLabCheatSheet(space: StudySpace): void {
  const win = window.open('', '_blank', 'width=900,height=760');
  if (!win) return;

  const readiness = computeReadinessPct(space);
  const openGaps = space.gaps.filter((g) => g.status === 'open');
  const masteredGaps = space.gaps.filter((g) => g.status === 'mastered');
  const cards = space.flashcards || [];

  const notesHtml = space.importedNotes
    .map(
      (n) => `
      <div class="card">
        <h3>${escapeHtml(n.title)}</h3>
        ${n.summary ? `<p>${escapeHtml(n.summary)}</p>` : ''}
        ${
          n.keyPoints?.length
            ? `<ul>${n.keyPoints.map((kp) => `<li>${escapeHtml(kp)}</li>`).join('')}</ul>`
            : ''
        }
        ${
          n.formulas?.length
            ? `<div class="formulas">${n.formulas
                .map((f) => `<code>${escapeHtml(f)}</code>`)
                .join(' ')}</div>`
            : ''
        }
      </div>`
    )
    .join('');

  const gapsHtml =
    openGaps.length + masteredGaps.length === 0
      ? '<p class="muted">No knowledge gaps logged.</p>'
      : `<ul>
          ${openGaps
            .map(
              (g) =>
                `<li class="gap-open"><strong>[Open] ${escapeHtml(g.topic)}:</strong> ${escapeHtml(
                  g.description
                )}</li>`
            )
            .join('')}
          ${masteredGaps
            .map(
              (g) =>
                `<li class="gap-ok"><strong>[Mastered] ${escapeHtml(
                  g.topic
                )}:</strong> ${escapeHtml(g.description)}</li>`
            )
            .join('')}
        </ul>`;

  const cardsHtml =
    cards.length === 0
      ? ''
      : `<h2>Active-Recall Flashcards (${cards.length})</h2>
         <table>
           <thead><tr><th>Topic</th><th>Prompt</th><th>Answer</th></tr></thead>
           <tbody>
             ${cards
               .map(
                 (c) =>
                   `<tr><td>${escapeHtml(c.topic)}</td><td>${escapeHtml(
                     c.front
                   )}</td><td>${escapeHtml(c.back)}</td></tr>`
               )
               .join('')}
           </tbody>
         </table>`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(space.title)} — Cheat Sheet</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 20px; }
    .badge { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; padding: 4px 10px; border-radius: 999px; font-weight: 700; font-size: 13px; }
    h1 { margin: 0 0 4px 0; font-size: 22px; }
    h2 { font-size: 15px; text-transform: uppercase; letter-spacing: 0.05em; color: #334155; margin-top: 24px; }
    .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; page-break-inside: avoid; }
    .card h3 { margin: 0 0 6px 0; font-size: 14px; color: #1e293b; }
    code { display: inline-block; background: #eef2ff; color: #3730a3; padding: 2px 6px; border-radius: 5px; margin: 2px 4px 2px 0; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 9px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: 700; }
    .gap-open { color: #9f1239; margin-bottom: 4px; }
    .gap-ok { color: #065f46; margin-bottom: 4px; }
    .muted { color: #64748b; font-size: 13px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(space.title)}</h1>
      <div class="muted">${escapeHtml(space.subject)} &bull; Student: ${escapeHtml(
    space.studentName
  )}</div>
    </div>
    <div class="badge">Exam Readiness: ${readiness}%</div>
  </div>
  ${notesHtml ? `<h2>Lesson Summaries &amp; Formulas</h2>${notesHtml}` : ''}
  <h2>Knowledge Gap Tracker</h2>
  ${gapsHtml}
  ${cardsHtml}
  <script>window.addEventListener('load', () => setTimeout(() => window.print(), 200));</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

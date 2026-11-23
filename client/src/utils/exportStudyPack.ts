import {
  NotesArtifact,
  PrivateStickyNote,
  QuizArtifact,
  RoomState,
  TextElement,
} from '@shared/types';

export interface StudyPackData {
  room: RoomState;
  personalNotes: PrivateStickyNote[];
  personalFreeformText?: string;
}

function collectBoardTexts(room: RoomState): Array<{ pageTitle: string; lines: string[] }> {
  return room.pages
    .map((page) => ({
      pageTitle: page.title,
      lines: page.elements
        .filter((el): el is TextElement => el.kind === 'text')
        .map((el) => el.text.trim())
        .filter(Boolean),
    }))
    .filter((entry) => entry.lines.length > 0);
}

export function buildStudyPackMarkdown({ room, personalNotes, personalFreeformText }: StudyPackData): string {
  const lines: string[] = [];
  const dateStr = new Date(room.createdAt).toLocaleString();

  lines.push(`# ${room.title} — Study Pack`);
  lines.push(`**Subject:** ${room.subject}  |  **Room Code:** ${room.code}  |  **Date:** ${dateStr}`);
  lines.push('');

  if (room.intelligence?.examSignals?.length > 0) {
    lines.push('## ⭐ Exam Alerts & Teacher-Emphasized Concepts');
    room.intelligence.examSignals.forEach((sig) => {
      lines.push(`- **[${sig.importance.toUpperCase()}] ${sig.concept}**: "${sig.quote}"`);
    });
    lines.push('');
  }

  if (room.intelligence?.backgroundNotes?.length > 0) {
    lines.push('## AI Classroom Listener — Background Notes');
    room.intelligence.backgroundNotes.forEach((bn) => {
      lines.push(`### ${bn.topic}`);
      lines.push(bn.summary);
      bn.bullets.forEach((b) => lines.push(`- ${b}`));
      lines.push('');
    });
  }

  if (room.intelligence?.studentClarifications?.length > 0) {
    lines.push('## Confused Earlier → Now Clarified');
    room.intelligence.studentClarifications.forEach((c) => {
      lines.push(`- **${c.topic}**: *Before:* ${c.beforeConfusion} → *Clarified:* ${c.nowClear}`);
    });
    lines.push('');
  }

  const notesArtifacts = room.artifacts.filter((a): a is NotesArtifact => a.kind === 'notes');
  if (notesArtifacts.length > 0) {
    lines.push('## AI Structured Notes & Summaries');
    for (const art of notesArtifacts) {
      lines.push(`### ${art.title}`);
      lines.push(art.summary);
      if (art.keyPoints.length > 0) {
        lines.push('');
        lines.push('**Key Takeaways:**');
        art.keyPoints.forEach((pt) => lines.push(`- ${pt}`));
      }
      if (art.formulas.length > 0) {
        lines.push('');
        lines.push('**Key Formulas / Definitions:**');
        art.formulas.forEach((f) => lines.push(`- \`${f}\``));
      }
      if (art.flashcards.length > 0) {
        lines.push('');
        lines.push('**Flashcards:**');
        art.flashcards.forEach((fc) => lines.push(`- **Q:** ${fc.front} → **A:** ${fc.back}`));
      }
      lines.push('');
    }
  }

  const boardTexts = collectBoardTexts(room);
  if (boardTexts.length > 0) {
    lines.push('## Whiteboard Transcript');
    for (const page of boardTexts) {
      lines.push(`### ${page.pageTitle}`);
      page.lines.forEach((t) => lines.push(`- ${t.replace(/\n/g, ' / ')}`));
      lines.push('');
    }
  }

  if (personalNotes.length > 0 || personalFreeformText?.trim()) {
    lines.push('## My Personal Study Notes');
    if (personalFreeformText?.trim()) {
      lines.push(personalFreeformText.trim());
      lines.push('');
    }
    personalNotes.forEach((note) => {
      lines.push(`- [Pinned Sticky] ${note.text}`);
    });
    lines.push('');
  }

  const quizzes = room.artifacts.filter((a): a is QuizArtifact => a.kind === 'quiz');
  if (quizzes.length > 0) {
    lines.push('## Classroom Quiz Review');
    for (const qz of quizzes) {
      lines.push(`### ${qz.title}`);
      qz.questions.forEach((q, idx) => {
        lines.push(`${idx + 1}. **${q.prompt}**`);
        q.options.forEach((opt, oIdx) => {
          const mark = oIdx === q.correctIndex ? ' ✓' : '';
          lines.push(`   - ${opt}${mark}`);
        });
        lines.push(`   *Explanation:* ${q.explanation}`);
      });
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function downloadMarkdownStudyPack(data: StudyPackData): void {
  const md = buildStudyPackMarkdown(data);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${data.room.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-study-pack.md`;
  a.click();
  URL.revokeObjectURL(url);
}

function escHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportPrintableStudySheet(data: StudyPackData): void {
  const { room, personalNotes, personalFreeformText } = data;
  const notesArtifacts = room.artifacts.filter((a): a is NotesArtifact => a.kind === 'notes');
  const quizzes = room.artifacts.filter((a): a is QuizArtifact => a.kind === 'quiz');
  const boardTexts = collectBoardTexts(room);

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escHtml(room.title)} — Study Sheet</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; max-width: 900px; margin: 32px auto; padding: 0 24px; line-height: 1.55; }
  h1 { margin: 0 0 4px; font-size: 26px; color: #1e1b4b; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 24px; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; }
  h2 { font-size: 18px; color: #312e81; margin-top: 28px; border-left: 4px solid #4f46e5; padding-left: 10px; }
  .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px; margin: 12px 0; }
  code { background: #eef2ff; color: #3730a3; padding: 2px 6px; border-radius: 4px; font-size: 13px; }
  .snaps { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; margin-top: 12px; }
  .snap { border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #fff; page-break-inside: avoid; }
  .snap img { width: 100%; display: block; }
  .snap .cap { padding: 6px 10px; font-size: 12px; color: #475569; font-weight: 600; }
  @media print { .no-print { display: none; } body { margin: 0; } }
</style>
</head>
<body>
  <div class="no-print" style="margin-bottom:16px;padding:10px 14px;background:#eef2ff;border-radius:8px;display:flex;justify-content:space-between;align-items:center;">
    <span style="font-size:13px;color:#3730a3;font-weight:600;">Ready to print or Save as PDF</span>
    <button onclick="window.print()" style="background:#4f46e5;color:#fff;border:0;padding:8px 14px;border-radius:6px;cursor:pointer;font-weight:600;">Print / Save PDF</button>
  </div>
  <h1>${escHtml(room.title)}</h1>
  <div class="meta">Subject: ${escHtml(room.subject)} &bull; Classroom Code: ${escHtml(room.code)} &bull; Captured ${new Date(room.createdAt).toLocaleString()}</div>

  ${
    room.intelligence?.examSignals?.length
      ? `<h2>&#11088; Exam Alerts &amp; Emphasized Concepts</h2><div class="card"><ul>${room.intelligence.examSignals
          .map((s) => `<li><strong>${escHtml(s.concept)}</strong> &mdash; <em>&ldquo;${escHtml(s.quote)}&rdquo;</em></li>`)
          .join('')}</ul></div>`
      : ''
  }

  ${
    room.intelligence?.backgroundNotes?.length
      ? `<h2>AI Background Lesson Notes</h2>${room.intelligence.backgroundNotes
          .map(
            (bn) => `<div class="card"><strong>${escHtml(bn.topic)}</strong><p>${escHtml(bn.summary)}</p>${
              bn.bullets.length ? `<ul>${bn.bullets.map((b) => `<li>${escHtml(b)}</li>`).join('')}</ul>` : ''
            }</div>`
          )
          .join('')}`
      : ''
  }

  ${
    room.intelligence?.studentClarifications?.length
      ? `<h2>Confused Earlier &rarr; Now Clarified</h2><div class="card"><ul>${room.intelligence.studentClarifications
          .map((c) => `<li><strong>${escHtml(c.topic)}:</strong> ${escHtml(c.beforeConfusion)} &rarr; <em>${escHtml(c.nowClear)}</em></li>`)
          .join('')}</ul></div>`
      : ''
  }

  ${notesArtifacts
    .map(
      (n) => `
    <h2>${escHtml(n.title)}</h2>
    <div class="card">
      <p>${escHtml(n.summary)}</p>
      ${n.keyPoints.length ? `<ul>${n.keyPoints.map((p) => `<li>${escHtml(p)}</li>`).join('')}</ul>` : ''}
      ${n.formulas.length ? `<p><strong>Formulas:</strong> ${n.formulas.map((f) => `<code>${escHtml(f)}</code>`).join(' ')}</p>` : ''}
    </div>`
    )
    .join('')}

  ${
    boardTexts.length
      ? `<h2>Whiteboard Notes</h2>` +
        boardTexts
          .map(
            (b) => `<div class="card"><strong>${escHtml(b.pageTitle)}</strong><ul>${b.lines
              .map((l) => `<li>${escHtml(l)}</li>`)
              .join('')}</ul></div>`
          )
          .join('')
      : ''
  }

  ${
    personalNotes.length || personalFreeformText?.trim()
      ? `<h2>My Personal Notes</h2><div class="card">${
          personalFreeformText?.trim() ? `<p>${escHtml(personalFreeformText)}</p>` : ''
        }${
          personalNotes.length
            ? `<ul>${personalNotes.map((p) => `<li>${escHtml(p.text)}</li>`).join('')}</ul>`
            : ''
        }</div>`
      : ''
  }

  ${
    quizzes.length
      ? `<h2>Quiz Review</h2>` +
        quizzes
          .map(
            (qz) => `<div class="card"><strong>${escHtml(qz.title)}</strong><ol>${qz.questions
              .map(
                (q) =>
                  `<li><div><strong>${escHtml(q.prompt)}</strong></div><div>Answer: <em>${escHtml(
                    q.options[q.correctIndex] || ''
                  )}</em> — ${escHtml(q.explanation)}</div></li>`
              )
              .join('')}</ol></div>`
          )
          .join('')
      : ''
  }

  ${
    room.snapshots.length
      ? `<h2>Board Snapshots</h2><div class="snaps">${room.snapshots
          .slice(-6)
          .map(
            (s) =>
              `<div class="snap"><img src="${s.thumbnailDataUrl}" alt="${escHtml(s.label)}" /><div class="cap">${escHtml(
                s.label
              )} (${new Date(s.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</div></div>`
          )
          .join('')}</div>`
      : ''
  }
</body>
</html>`;

  const win = window.open('', '_blank');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  } else {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${room.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-study-sheet.html`;
    a.click();
    URL.revokeObjectURL(url);
  }
}

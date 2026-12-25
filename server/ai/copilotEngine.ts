import { NothingUsable } from './errors';
import crypto from 'node:crypto';
import { demoOr, ownWords } from '../aiContext';
import {
  CopilotBlock,
  CopilotBlockType,
  CopilotMode,
  CopilotRequest,
  CopilotResponse,
  CopilotSlidePlan,
} from '../../shared/types';
import { fields, list, text } from './jsonSchema';
import { runConfiguredJsonAI } from './providerRunner';

export const COPILOT_MODES: CopilotMode[] = [
  'chat',
  'explain',
  'solve',
  'hint',
  'examples',
  'misconceptions',
  'warmup',
  'outline',
];

const BLOCK_TYPES = new Set<CopilotBlockType>(['heading', 'text', 'bullet', 'step', 'math', 'question']);

const MODE_INSTRUCTIONS: Record<CopilotMode, string> = {
  chat: 'Answer the question directly and helpfully. Use text and bullet blocks; add a math block only for a key formula.',
  explain:
    'Explain the concept simply: 1 short intro text block, 3-5 bullet blocks with the key ideas, the key formula as a math block if relevant, and finish with 1 question block that checks understanding.',
  solve:
    'Give a fully worked solution. If no specific problem is visible or asked, first state a representative problem in a text block starting "Problem:". Then use step blocks (one action per step, no numbering prefix), math blocks for key equations, and end with a text block starting "Answer:".',
  hint:
    'Give a 3-rung hint ladder as step blocks, from a gentle nudge to a specific pointer. Never reveal the final answer or the final numeric result.',
  examples:
    'Give 4 vivid real-world examples or analogies as bullet blocks that connect the concept to students\' lives, then 1 question block a teacher could ask about one of them.',
  misconceptions:
    'List 3-4 common student misconceptions as bullet blocks, each written as "Misconception → fix", then 1 question block that diagnoses the most common one.',
  warmup:
    'Write 3-4 quick warm-up or exit-ticket questions as question blocks of mixed difficulty. End each with " (Answer: …)" so the teacher has the key.',
  outline:
    'Plan a 4-6 slide mini-lesson. Fill "slides" (title, 2-4 short bullets, optional LaTeX "formula"). Mirror it in blocks: a heading block per slide followed by its bullet blocks.',
};

function makeId(): string {
  return `cop-${crypto.randomUUID().slice(0, 8)}`;
}

function stripMathDelimiters(latex: string): string {
  return latex
    .trim()
    .replace(/^\$\$|\$\$$/g, '')
    .replace(/^\$|\$$/g, '')
    .replace(/^\\\[|\\\]$/g, '')
    .trim();
}

const FORM = fields({
  title: text(),
  blocks: list(fields({ type: text(['heading', 'text', 'bullet', 'step', 'math', 'question']), content: text() })),
  slides: list(fields({ title: text(), bullets: list(text()), formula: text() })),
  followUps: list(text()),
});

function buildSystemPrompt(req: CopilotRequest): string {
  const audience =
    req.audience === 'student'
      ? 'You are speaking directly to a student studying on their own board. Be encouraging and clear.'
      : 'You are speaking to a teacher in the middle of a live lesson. Be concise and classroom-ready.';
  return `You are LuminaBoard Teaching Copilot, an expert instructional assistant for STEM and humanities classrooms.
${audience}
Return ONLY one JSON object, no markdown fences, matching:
{
  "title": "short title (max 60 characters)",
  "blocks": [{ "type": "heading" | "text" | "bullet" | "step" | "math" | "question", "content": "string" }],
  "slides": [{ "title": "string", "bullets": ["string"], "formula": "LaTeX, or empty" }],
  "followUps": ["3 short follow-up requests the user might ask next"]
}
Rules:
- Board-ready writing: short sentences, at most 200 characters per block, 4-12 blocks in total.
- "math" blocks contain ONLY KaTeX-compatible LaTeX without $ delimiters and without prose.
- In non-math blocks write maths in plain inline notation (e.g. v = u + at), never LaTeX.
- Be factually accurate and age-appropriate. If the board capture is unclear, state your assumption in one text block.
- Only include "slides" when the mode is outline; otherwise use an empty array.
Mode: ${req.mode.toUpperCase()}. ${MODE_INSTRUCTIONS[req.mode]}`;
}

function buildUserPrompt(req: CopilotRequest): string {
  const lines: string[] = [
    `Lesson: ${req.roomTitle || 'Classroom session'}`,
    `Subject: ${req.subject || 'General'}`,
  ];
  if (req.gradeLevel && req.gradeLevel !== 'all') lines.push(`Level: ${req.gradeLevel}`);
  if (req.extractedText?.trim()) {
    lines.push(`Text detected on the whiteboard:\n"""\n${req.extractedText.trim().slice(0, 3000)}\n"""`);
  }
  if (req.transcriptSnippet?.trim()) {
    lines.push(`What the teacher said recently:\n"""\n${req.transcriptSnippet.trim().slice(0, 1500)}\n"""`);
  }
  if (req.history?.length) {
    const convo = req.history
      .slice(-6)
      .map((h) => `${h.role === 'user' ? 'User' : 'Copilot'}: ${h.text.slice(0, 800)}`)
      .join('\n');
    lines.push(`Conversation so far:\n${convo}`);
  }
  if (req.imageBase64) {
    lines.push('An image of the current whiteboard (or the selected region) is attached. Use handwriting, diagrams and text from it.');
  }
  lines.push(`Request: ${req.question?.trim() || defaultQuestion(req.mode)}`);
  return lines.join('\n\n');
}

function defaultQuestion(mode: CopilotMode): string {
  switch (mode) {
    case 'explain':
      return 'Explain the main concept on the board simply.';
    case 'solve':
      return 'Solve the problem on the board step by step.';
    case 'hint':
      return 'Give a hint ladder for the problem on the board.';
    case 'examples':
      return 'Give real-world examples of the concept on the board.';
    case 'misconceptions':
      return 'What misconceptions should I watch for with this topic?';
    case 'warmup':
      return 'Write warm-up questions on this topic.';
    case 'outline':
      return 'Plan a short lesson on this topic.';
    default:
      return 'Help me teach what is on the board.';
  }
}

function normalizeResponse(
  raw: Record<string, unknown>,
  mode: CopilotMode,
  providerUsed: string
): CopilotResponse {
  const blocks: CopilotBlock[] = (Array.isArray(raw.blocks) ? raw.blocks : [])
    .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
    .map((b) => {
      const type = BLOCK_TYPES.has(b.type as CopilotBlockType) ? (b.type as CopilotBlockType) : 'text';
      const content = String(b.content ?? '').trim().slice(0, 600);
      return { type, content: type === 'math' ? stripMathDelimiters(content) : content };
    })
    .filter((b) => b.content.length > 0)
    .slice(0, 18);

  const slides: CopilotSlidePlan[] | undefined =
    mode === 'outline' && Array.isArray(raw.slides)
      ? raw.slides
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .slice(0, 8)
          .map((s, idx) => ({
            title: String(s.title || `${ownWords('Slide')} ${idx + 1}`).slice(0, 80),
            bullets: (Array.isArray(s.bullets) ? s.bullets : [])
              .map((b) => String(b).trim().slice(0, 160))
              .filter(Boolean)
              .slice(0, 5),
            formula: s.formula ? stripMathDelimiters(String(s.formula)).slice(0, 240) || undefined : undefined,
          }))
      : undefined;

  if (blocks.length === 0 && !(slides && slides.length > 0)) {
    throw new NothingUsable('The AI response did not include any usable content. Try rephrasing the request.');
  }

  const followUps = (Array.isArray(raw.followUps) ? raw.followUps : [])
    .map((f) => String(f).trim().slice(0, 90))
    .filter(Boolean)
    .slice(0, 3);

  return {
    id: makeId(),
    mode,
    title: String(raw.title || ownWords('Lumina’s answer')).slice(0, 80),
    blocks:
      blocks.length > 0
        ? blocks
        : (slides || []).flatMap((s) => [
            { type: 'heading' as const, content: s.title },
            ...s.bullets.map((b) => ({ type: 'bullet' as const, content: b })),
          ]),
    slides: slides && slides.length > 0 ? slides : undefined,
    followUps,
    providerUsed,
    createdAt: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// Offline demo copilot: curated, fact-checked teaching packs per topic
// ---------------------------------------------------------------------------

interface TopicPack {
  topic: string;
  intro: string;
  keyIdeas: string[];
  formula?: string;
  check: string;
  problem: string;
  steps: Array<string | { math: string }>;
  answer: string;
  hints: string[];
  examples: string[];
  misconceptions: string[];
  warmups: string[];
  slides: CopilotSlidePlan[];
}

type TopicKey =
  | 'projectile'
  | 'waves'
  | 'quadratic'
  | 'mitosis'
  | 'moles'
  | 'sorting'
  | 'argument'
  | 'energy';

const PACKS: Record<TopicKey, TopicPack> = {
  projectile: {
    topic: 'Projectile motion',
    intro: 'A projectile follows two independent motions at once: steady sideways motion and accelerated vertical motion.',
    keyIdeas: [
      'Horizontally there is no force (ignoring air resistance), so vx = v0·cos θ stays constant.',
      'Vertically gravity accelerates it downward at g ≈ 9.8 m/s², so vy drops by 9.8 m/s every second.',
      'At the top of the path vy = 0, but vx is unchanged: the object is never at rest mid-flight.',
      'On level ground the range is largest at a 45° launch angle.',
    ],
    formula: String.raw`R = \frac{v_0^2 \sin(2\theta)}{g}`,
    check: 'At the highest point, which velocity component is zero, and which one is not?',
    problem: 'Problem: a ball is launched at 20 m/s, 30° above level ground. Find the flight time and range (g = 9.8 m/s²).',
    steps: [
      'Split the launch velocity: vx = 20·cos 30° ≈ 17.3 m/s and vy = 20·sin 30° = 10 m/s.',
      'Time to the top: vy reaches 0 when t = 10 ÷ 9.8 ≈ 1.02 s.',
      'On level ground the flight is symmetric, so total time T ≈ 2 × 1.02 ≈ 2.04 s.',
      { math: String.raw`T = \frac{2 v_0 \sin\theta}{g} \approx 2.04\ \text{s}` },
      'Range: R = vx × T ≈ 17.3 × 2.04 ≈ 35.3 m (the range formula gives 35.3 m too).',
    ],
    answer: 'Answer: flight time ≈ 2.04 s, range ≈ 35.3 m.',
    hints: [
      'Which velocity component does gravity change: horizontal or vertical?',
      'Split v0 into vx = v0·cos θ and vy = v0·sin θ before anything else.',
      'At the top vy = 0 — use vy = v0·sin θ − g·t to find the time to the top, then double it.',
    ],
    examples: [
      'Basketball free throws: players use a high arc so the ball drops into the hoop at a steeper angle.',
      'Long jumpers take off at roughly 20°, well below 45°, because they trade angle for run-up speed.',
      'Tilting a garden hose changes how far the water reaches, with the farthest spray near 45°.',
      'A ball rolled off a table and one dropped from the same height land at the same moment.',
    ],
    misconceptions: [
      '“The ball stops at the top” → only vy is zero; vx keeps the ball moving sideways.',
      '“Heavier objects fall faster” → without air resistance every mass has the same acceleration g.',
      '“A sideways push keeps it up longer” → fall time depends only on vertical motion.',
      '“45° always gives maximum range” → only when launch and landing heights are equal and air resistance is negligible.',
    ],
    warmups: [
      'A ball is thrown horizontally off a 20 m cliff. How long until it lands? (Answer: t = √(2h/g) ≈ 2.0 s)',
      'True or false: at the top of its path a projectile has zero velocity. (Answer: false — vx is still v0·cos θ)',
      'Which launch angle gives the same range as 30° on level ground? (Answer: 60°)',
    ],
    slides: [
      { title: 'Two motions at once', bullets: ['Horizontal: constant velocity', 'Vertical: constant acceleration g', 'They happen independently'] },
      { title: 'Horizontal motion', bullets: ['No horizontal force (ignore air)', 'vx = v0 cos θ stays constant'], formula: String.raw`x = v_0 \cos\theta \, t` },
      { title: 'Vertical motion', bullets: ['Gravity pulls down at 9.8 m/s²', 'vy = 0 at the top of the path'], formula: String.raw`y = v_0 \sin\theta \, t - \tfrac{1}{2} g t^2` },
      { title: 'Range & time of flight', bullets: ['Level ground: symmetric path', 'Maximum range at 45°'], formula: String.raw`R = \frac{v_0^2 \sin 2\theta}{g}` },
      { title: 'Practice & exit ticket', bullets: ['Worked example: 20 m/s at 30°', 'Exit ticket: horizontal throw from a cliff'] },
    ],
  },
  waves: {
    topic: 'Sine waves',
    intro: 'A sine wave is a smooth pattern that repeats forever, rising and falling around a midline.',
    keyIdeas: [
      'Amplitude A is the height from the midline to a peak.',
      'The period T is the length of one full cycle; frequency f = 1/T counts cycles per unit.',
      'Angular frequency ω = 2π/T sets how quickly it cycles.',
      'A phase shift φ slides the whole wave left or right without changing its shape.',
    ],
    formula: String.raw`y(x) = A\sin(\omega x + \phi), \quad T = \frac{2\pi}{\omega}`,
    check: 'If ω doubles, what happens to the period?',
    problem: 'Problem: find the amplitude, period, maximum and minimum of y = 3 sin(2x) + 1.',
    steps: [
      'Amplitude is the coefficient of sine: A = 3.',
      'ω = 2, so the period is T = 2π ÷ 2 = π.',
      'The + 1 shifts the midline up to y = 1.',
      'Maximum = 1 + 3 = 4 and minimum = 1 − 3 = −2.',
    ],
    answer: 'Answer: A = 3, T = π, max = 4, min = −2.',
    hints: [
      'Which number multiplies the sine? That controls the height.',
      'The period is 2π divided by the number multiplying x.',
      'The added constant moves the midline — add and subtract A from it.',
    ],
    examples: [
      'Sound: a higher-pitched note is a wave with a higher frequency.',
      'Mains electricity alternates as a sine wave at 50 or 60 Hz depending on the country.',
      'The height of a Ferris wheel seat over time traces a sine curve.',
      'Most coasts see two high tides roughly every 24 hours and 50 minutes.',
    ],
    misconceptions: [
      '“A bigger amplitude means a faster wave” → amplitude is height; wave speed depends on the medium.',
      '“Period and frequency are the same thing” → they are reciprocals: f = 1/T.',
      '“sin(2x) is twice as tall as sin(x)” → the 2 squeezes it horizontally; the height is still 1.',
    ],
    warmups: [
      'What is the period of y = sin(4x)? (Answer: π/2)',
      'A wave has f = 5 Hz. What is its period? (Answer: 0.2 s)',
      'How does y = −2 sin x differ from y = sin x? (Answer: twice as tall and flipped upside down)',
    ],
    slides: [
      { title: 'Periodic patterns', bullets: ['Repeats at regular intervals', 'Examples: sound, tides, seasons'] },
      { title: 'Amplitude & midline', bullets: ['A = distance from midline to peak', 'Vertical shift moves the midline'] },
      { title: 'Period & frequency', bullets: ['T = length of one cycle', 'f = 1/T'], formula: String.raw`T = \frac{2\pi}{\omega}` },
      { title: 'Phase shift', bullets: ['φ slides the wave sideways', 'Shape stays the same'], formula: String.raw`y = A\sin(\omega x + \phi)` },
      { title: 'Check for understanding', bullets: ['Sketch y = 2 sin(x) + 1', 'Identify A, T and the midline'] },
    ],
  },
  quadratic: {
    topic: 'Quadratic functions',
    intro: 'A quadratic f(x) = ax² + bx + c graphs as a parabola, a symmetric U-shaped curve.',
    keyIdeas: [
      'If a > 0 the parabola opens upward (minimum); if a < 0 it opens downward (maximum).',
      'The vertex is at x = −b/(2a), where the slope f′(x) = 2ax + b equals zero.',
      'The discriminant b² − 4ac tells you whether there are 2, 1 or 0 real roots.',
    ],
    formula: String.raw`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`,
    check: 'What does a negative discriminant tell you about the graph?',
    problem: 'Problem: solve 2x² − 7x + 3 = 0 and find the vertex.',
    steps: [
      'Identify a = 2, b = −7, c = 3.',
      'Discriminant: b² − 4ac = 49 − 24 = 25, so there are two real roots.',
      { math: String.raw`x = \frac{7 \pm 5}{4}` },
      'So x = 12/4 = 3 or x = 2/4 = 1/2.',
      'Vertex: x = −b/(2a) = 7/4 = 1.75, and f(1.75) = −3.125.',
    ],
    answer: 'Answer: x = 3 or x = 1/2; vertex at (1.75, −3.125).',
    hints: [
      'Write down a, b and c first, keeping track of the signs.',
      'Work out the discriminant b² − 4ac: is it positive, zero or negative?',
      'Substitute into (−b ± √disc) ÷ 2a and simplify both the + and − cases.',
    ],
    examples: [
      'The height of a thrown ball over time is a downward-opening parabola.',
      'A rectangle with a fixed perimeter has its largest area when it is a square — the vertex of a quadratic.',
      'Satellite dishes and car headlights use parabolic shapes to focus signals and light.',
      'Revenue = price × quantity often forms a parabola, and the vertex is the best price.',
    ],
    misconceptions: [
      'Finding only one root → remember the ± gives two solutions when the discriminant is positive.',
      'Sign slips with −b when b is negative → −(−7) = +7.',
      'Assuming every parabola crosses the x-axis → if b² − 4ac < 0 there are no real roots.',
    ],
    warmups: [
      'How many real roots does x² + 4x + 5 = 0 have? (Answer: none — discriminant = −4)',
      'Find the vertex of y = x² − 6x + 2. (Answer: (3, −7))',
      'Factor x² − 5x + 6. (Answer: (x − 2)(x − 3))',
    ],
    slides: [
      { title: 'Meet the parabola', bullets: ['f(x) = ax² + bx + c', 'Sign of a sets the direction'] },
      { title: 'The vertex', bullets: ['Axis of symmetry x = −b/2a', 'Minimum or maximum value'], formula: String.raw`x_v = -\frac{b}{2a}` },
      { title: 'Finding roots', bullets: ['Factor when you can', 'Otherwise use the formula'], formula: String.raw`x = \frac{-b \pm \sqrt{b^2-4ac}}{2a}` },
      { title: 'The discriminant', bullets: ['> 0: two roots', '= 0: one root', '< 0: no real roots'], formula: String.raw`\Delta = b^2 - 4ac` },
      { title: 'Practice', bullets: ['Solve 2x² − 7x + 3 = 0', 'Sketch and label the vertex'] },
    ],
  },
  mitosis: {
    topic: 'Mitosis',
    intro: 'Mitosis divides one nucleus into two genetically identical nuclei so organisms can grow and repair.',
    keyIdeas: [
      'DNA is copied during the S phase of interphase, before mitosis begins.',
      'The phases are prophase, metaphase, anaphase and telophase (PMAT).',
      'Cytokinesis then splits the cytoplasm into two cells.',
      'Each daughter cell is diploid (2n) and identical to the parent cell.',
    ],
    formula: String.raw`\text{Parent } (2n) \longrightarrow 2 \times \text{Daughter } (2n)`,
    check: 'During which phase do sister chromatids separate?',
    problem: 'Problem: a human cell with 46 chromosomes undergoes mitosis. How many chromatids are there at metaphase, and how many chromosomes in each daughter cell?',
    steps: [
      'In S phase every chromosome is copied, so the 46 chromosomes each carry 2 sister chromatids.',
      'At metaphase the 46 chromosomes line up at the middle: 46 × 2 = 92 chromatids.',
      'In anaphase the sister chromatids separate and move to opposite poles.',
      'After telophase and cytokinesis each daughter cell has 46 chromosomes.',
    ],
    answer: 'Answer: 92 chromatids at metaphase; 46 chromosomes in each daughter cell.',
    hints: [
      'When is DNA copied — before mitosis or during it?',
      'Count chromatids, not just chromosomes, at metaphase.',
      'What exactly separates during anaphase, and where does it go?',
    ],
    examples: [
      'Your skin constantly replaces worn-out cells through mitosis.',
      'Healing a cut relies on nearby cells dividing to fill the gap.',
      'Onion root tips divide rapidly, which is why they are used to view mitosis in class.',
      'Cancer involves cells dividing out of control when checkpoints fail.',
    ],
    misconceptions: [
      'Mixing up mitosis and meiosis → meiosis makes 4 haploid gametes; mitosis makes 2 identical diploid cells.',
      '“DNA is copied during prophase” → replication happens earlier, in the S phase of interphase.',
      '“Interphase is a resting phase” → the cell is growing and copying its DNA.',
    ],
    warmups: [
      'Put these in order: anaphase, prophase, telophase, metaphase. (Answer: prophase, metaphase, anaphase, telophase)',
      'True or false: the two daughter cells are genetically identical. (Answer: true)',
      'In which phase do chromosomes line up across the middle of the cell? (Answer: metaphase)',
    ],
    slides: [
      { title: 'Why cells divide', bullets: ['Growth', 'Repair', 'Asexual reproduction'] },
      { title: 'Interphase first', bullets: ['G1: growth', 'S: DNA is copied', 'G2: preparation'] },
      { title: 'PMAT', bullets: ['Prophase: chromosomes condense', 'Metaphase: line up', 'Anaphase: chromatids separate', 'Telophase: nuclei re-form'] },
      { title: 'Cytokinesis', bullets: ['Cytoplasm splits', 'Two identical diploid cells'], formula: String.raw`2n \rightarrow 2 \times 2n` },
      { title: 'Check', bullets: ['Label the phases on a diagram', 'Mitosis vs meiosis: one difference'] },
    ],
  },
  moles: {
    topic: 'Moles & stoichiometry',
    intro: 'The mole lets chemists count particles by weighing them.',
    keyIdeas: [
      'One mole is 6.022 × 10²³ particles (Avogadro\'s number).',
      'Molar mass in g/mol converts between grams and moles.',
      'Coefficients in a balanced equation give mole ratios, not mass ratios.',
    ],
    formula: String.raw`n = \frac{m}{M}`,
    check: 'Why must the equation be balanced before you use it?',
    problem: 'Problem: how many grams of water form when 4.0 g of H₂ reacts with excess O₂? (2H₂ + O₂ → 2H₂O)',
    steps: [
      'Moles of H₂: n = 4.0 g ÷ 2.016 g/mol ≈ 1.98 mol.',
      'The mole ratio H₂ : H₂O is 2 : 2, so 1.98 mol of H₂O forms.',
      { math: String.raw`m = nM = 1.98 \times 18.015 \approx 35.7\ \text{g}` },
    ],
    answer: 'Answer: about 35.7 g of water.',
    hints: [
      'Convert the mass you are given into moles first.',
      'Use the coefficients of the balanced equation as a ratio.',
      'Convert the moles of product back into grams with its molar mass.',
    ],
    examples: [
      'Following a recipe is like using mole ratios: twice the eggs needs twice the flour.',
      'Classic car airbags inflate when sodium azide decomposes into nitrogen gas.',
      'Hospitals report some blood tests, such as glucose, in millimoles per litre.',
      'A teaspoon of water (about 5 g) holds roughly 1.7 × 10²³ molecules — about 0.28 mol.',
    ],
    misconceptions: [
      'Using mass ratios from the equation → the coefficients are mole ratios.',
      'Forgetting diatomic elements → H₂, N₂, O₂, F₂, Cl₂, Br₂ and I₂ exist as pairs.',
      'Mixing up subscripts and coefficients → subscripts fix the formula; coefficients balance the equation.',
    ],
    warmups: [
      'What is the molar mass of CO₂? (Answer: 44.01 g/mol)',
      'How many moles are in 36 g of water? (Answer: about 2.0 mol)',
      'How many atoms are in 1 mol of helium? (Answer: 6.022 × 10²³)',
    ],
    slides: [
      { title: 'Counting by weighing', bullets: ['A mole is a counting unit', '6.022 × 10²³ particles'] },
      { title: 'Molar mass', bullets: ['Add atomic masses from the periodic table', 'Units: g/mol'], formula: String.raw`n = \frac{m}{M}` },
      { title: 'Mole ratios', bullets: ['Balance the equation first', 'Coefficients give ratios'] },
      { title: 'The three-step method', bullets: ['grams → moles', 'moles → moles (ratio)', 'moles → grams'] },
      { title: 'Practice', bullets: ['4.0 g H₂ → ? g H₂O', 'Exit ticket: molar mass of CO₂'] },
    ],
  },
  sorting: {
    topic: 'Sorting algorithms',
    intro: 'A sorting algorithm puts items in order by repeatedly comparing and moving them.',
    keyIdeas: [
      'Bubble sort swaps neighbouring items and takes O(n²) comparisons in the worst case.',
      'Merge sort splits the list, sorts each half and merges them in O(n log n).',
      'Big-O describes how the work grows as n grows, not the exact running time.',
    ],
    formula: String.raw`T(n) = 2T\!\left(\tfrac{n}{2}\right) + O(n) \;\Rightarrow\; O(n \log n)`,
    check: 'After one full pass of bubble sort, which item is guaranteed to be in its final place?',
    problem: 'Problem: trace the first pass of bubble sort on [5, 1, 4, 2, 8].',
    steps: [
      'Compare 5 and 1 → swap: [1, 5, 4, 2, 8].',
      'Compare 5 and 4 → swap: [1, 4, 5, 2, 8].',
      'Compare 5 and 2 → swap: [1, 4, 2, 5, 8].',
      'Compare 5 and 8 → no swap. The largest value, 8, is now in its final position.',
    ],
    answer: 'Answer: after pass 1 the list is [1, 4, 2, 5, 8].',
    hints: [
      'Bubble sort only ever compares neighbouring pairs.',
      'Swap a pair when the left item is larger than the right item.',
      'After a full pass, look at the end of the list — what is guaranteed?',
    ],
    examples: [
      'Search engines sort results by relevance before showing them.',
      'Game leaderboards sort players by score.',
      'Your contacts app keeps names in alphabetical order.',
      'Databases keep indexes sorted so lookups stay fast.',
    ],
    misconceptions: [
      '“O(n log n) is always faster” → for tiny lists a simple sort like insertion sort can win.',
      '“Big-O is the exact running time” → it describes growth, ignoring constants.',
      '“Every sort keeps equal items in order” → only stable sorts do.',
    ],
    warmups: [
      'What is bubble sort\'s worst-case complexity? (Answer: O(n²))',
      'For a million items, which grows slower: O(n²) or O(n log n)? (Answer: O(n log n))',
      'What does it mean for a sort to be stable? (Answer: equal items keep their original order)',
    ],
    slides: [
      { title: 'Why sort?', bullets: ['Faster searching', 'Readable output'] },
      { title: 'Bubble sort', bullets: ['Compare neighbours', 'Largest bubbles to the end'] },
      { title: 'Merge sort', bullets: ['Divide in half', 'Sort each half', 'Merge'], formula: String.raw`O(n \log n)` },
      { title: 'Comparing growth', bullets: ['n² vs n log n', 'Try n = 1,000,000'] },
      { title: 'Practice', bullets: ['Trace [5, 1, 4, 2, 8]', 'Count comparisons'] },
    ],
  },
  argument: {
    topic: 'Building an argument',
    intro: 'A strong argument links a debatable claim to evidence through clear reasoning.',
    keyIdeas: [
      'Claim: the position you defend. It must be debatable, not a plain fact.',
      'Evidence: facts, data, quotations or examples from credible sources.',
      'Reasoning: explains why the evidence supports the claim.',
      'Answering a counterclaim with a rebuttal shows depth and fairness.',
    ],
    check: 'What turns a piece of evidence into support for a claim?',
    problem: 'Model paragraph: build a C-E-R argument for “Schools should start later in the morning.”',
    steps: [
      'Claim: secondary schools should start at 8:30 a.m. or later.',
      'Evidence: the American Academy of Pediatrics recommended start times of 8:30 a.m. or later in a 2014 policy statement.',
      'Reasoning: teenagers\' sleep cycles shift later, so later starts protect sleep, which supports attention and learning.',
      'Counterclaim and rebuttal: bus schedules get harder, but timetables can be redesigned while lost sleep affects every school day.',
    ],
    answer: 'Answer: claim → evidence → reasoning → counterclaim → rebuttal, each in one or two sentences.',
    hints: [
      'Could someone reasonably disagree with your claim? If not, it may be a fact.',
      'Does each piece of evidence directly support the claim?',
      'Add the “because”: explain how the evidence proves your point.',
    ],
    examples: [
      'Newspaper opinion columns argue a claim with evidence.',
      'Lawyers\' closing arguments link evidence to a verdict.',
      'Scientists defend conclusions in the discussion section of a paper.',
      'Product reviews argue whether something is worth buying.',
    ],
    misconceptions: [
      '“The evidence speaks for itself” → reasoning must explain the link.',
      '“Mentioning the other side weakens my essay” → a rebuttal makes it stronger.',
      '“Any opinion is a claim” → a claim must be debatable and supportable with evidence.',
    ],
    warmups: [
      'Claim or fact: “Water boils at 100 °C at sea level.” (Answer: fact)',
      'Write a one-sentence debatable claim about school uniforms. (Answer: varies — check it can be argued both ways)',
      'Name two kinds of credible evidence. (Answer: e.g. statistics from a reputable source, expert testimony)',
    ],
    slides: [
      { title: 'What makes an argument?', bullets: ['Debatable claim', 'Credible evidence', 'Clear reasoning'] },
      { title: 'Claim', bullets: ['Specific and arguable', 'One sentence'] },
      { title: 'Evidence & reasoning', bullets: ['Quote or data', 'Explain the “because”'] },
      { title: 'Counterclaim & rebuttal', bullets: ['Name the other side fairly', 'Answer it with evidence'] },
      { title: 'Write it', bullets: ['Draft a C-E-R paragraph', 'Peer check with a checklist'] },
    ],
  },
  energy: {
    topic: 'Balancing the power grid',
    intro: 'Electricity grids must match supply to demand every second of the day.',
    keyIdeas: [
      'Solar output peaks around midday, while demand often peaks in the early evening.',
      'Net load = demand − (solar + wind) is what other sources must cover.',
      'Batteries can store midday solar energy and release it in the evening.',
      'Power (kW) is a rate; energy (kWh) is power multiplied by time.',
    ],
    formula: String.raw`\text{Net load} = P_{\text{demand}} - \left(P_{\text{solar}} + P_{\text{wind}}\right)`,
    check: 'Why does the net load rise sharply around sunset?',
    problem: 'Problem: at 6 pm demand is 30 GW, solar supplies 2 GW and wind 6 GW. Batteries discharge 5 GW. How much must other plants supply?',
    steps: [
      'Renewable supply: 2 + 6 = 8 GW.',
      'Net load: 30 − 8 = 22 GW.',
      'Subtract the battery output: 22 − 5 = 17 GW.',
    ],
    answer: 'Answer: other plants must supply 17 GW.',
    hints: [
      'Add up all the renewable sources first.',
      'Net load is what is left of demand after renewables.',
      'Storage reduces what other plants must supply.',
    ],
    examples: [
      'The “duck curve”: midday solar dips net load, then evening demand ramps it back up.',
      'Home solar panels with a battery shift daytime energy to the evening.',
      'Charging an electric car at midday can soak up surplus solar power.',
      'Hydro dams can ramp up quickly to cover sudden demand.',
    ],
    misconceptions: [
      '“Installed capacity equals output” → capacity factor and weather limit real output.',
      '“Renewables can\'t run at night” → wind, hydro, storage and transmission all help.',
      'Mixing up power (kW) and energy (kWh) → energy = power × time.',
    ],
    warmups: [
      'A 2 kW heater runs for 3 hours. How much energy does it use? (Answer: 6 kWh)',
      'Why does solar output drop in winter? (Answer: shorter days and a lower Sun angle)',
      'What does net load measure? (Answer: demand left after solar and wind)',
    ],
    slides: [
      { title: 'Supply meets demand', bullets: ['Balanced every second', 'Demand changes through the day'] },
      { title: 'Daily patterns', bullets: ['Solar peaks at noon', 'Demand peaks in the evening'] },
      { title: 'Net load', bullets: ['What other sources must cover'], formula: String.raw`P_{\text{net}} = P_{\text{demand}} - (P_{\text{solar}} + P_{\text{wind}})` },
      { title: 'Storage', bullets: ['Batteries shift energy in time', 'Power vs energy'] },
      { title: 'Data task', bullets: ['Plot a 24-hour load curve', 'Find the evening ramp'] },
    ],
  },
};

function detectTopic(text: string, subject: string): TopicKey | null {
  const lower = `${text} ${subject}`.toLowerCase();
  if (/mitosis|meiosis|cell div|chromatid|chromosome|prophase|metaphase|anaphase|telophase|cytokinesis/.test(lower)) return 'mitosis';
  if (/projectile|kinematic|trajectory|launch angle|free fall|\brange\b|\bv0\b|g = 9\.8|gravity/.test(lower)) return 'projectile';
  if (/\bmoles?\b|molar|stoichiometr|avogadro|reactant|chemical equation|balanc(e|ing) (the |an )?equation/.test(lower)) return 'moles';
  if (/\bsort|algorithm|big-?o|complexity|bubble|merge sort|quick ?sort/.test(lower)) return 'sorting';
  if (/solar|wind power|renewable|power grid|\bgrid\b|net load|battery|climate|energy|kwh/.test(lower)) return 'energy';
  if (/argument|\bclaim|evidence|essay|thesis|debate|rhetoric|history|humanities|persuasive/.test(lower)) return 'argument';
  if (/sine|cosine|\bwaves?\b|amplitude|frequency|\bperiod\b|phase shift|trig|unit circle/.test(lower)) return 'waves';
  if (/quadratic|parabola|vertex|discriminant|derivative|f\(x\)|ax\^?2|polynomial|calculus/.test(lower)) return 'quadratic';
  if (/biology|βιολογ/.test(lower)) return 'mitosis';
  if (/chem|χημ/.test(lower)) return 'moles';
  if (/physics|φυσικ/.test(lower)) return 'projectile';
  if (/computer|coding|programming/.test(lower)) return 'sorting';
  if (/math|algebra|μαθηματ|άλγεβρ|αλγεβρ/.test(lower)) return 'quadratic';
  return null;
}

const FOLLOW_UPS: Record<CopilotMode, string[]> = {
  chat: ['Explain it more simply', 'Give a worked example', 'Turn this into warm-up questions'],
  explain: ['Show a worked example', 'What misconceptions should I watch for?', 'Give real-world examples'],
  solve: ['Give a hint ladder instead', 'Make a similar practice problem', 'Explain the key idea simply'],
  hint: ['Show the full solution', 'Explain the concept behind it', 'Write a similar problem'],
  examples: ['Turn one example into a problem', 'Explain the concept simply', 'Write warm-up questions'],
  misconceptions: ['Write a diagnostic quiz', 'Explain the concept simply', 'Give real-world examples'],
  warmup: ['Make them harder', 'Plan a short lesson outline', 'Explain the key idea simply'],
  outline: ['Write warm-up questions for slide 1', 'Give a worked example for slide 3', 'List likely misconceptions'],
};

function packToBlocks(pack: TopicPack, mode: CopilotMode, question: string): { title: string; blocks: CopilotBlock[] } {
  const bullets = (items: string[]): CopilotBlock[] => items.map((content) => ({ type: 'bullet', content }));
  switch (mode) {
    case 'solve':
      return {
        title: `Worked example: ${pack.topic}`,
        blocks: [
          { type: 'text', content: pack.problem },
          ...pack.steps.map<CopilotBlock>((s) =>
            typeof s === 'string' ? { type: 'step', content: s } : { type: 'math', content: s.math }
          ),
          { type: 'text', content: pack.answer },
        ],
      };
    case 'hint':
      return {
        title: `Hint ladder: ${pack.topic}`,
        blocks: [
          { type: 'text', content: pack.problem },
          ...pack.hints.map<CopilotBlock>((h, i) => ({ type: 'step', content: `Hint ${i + 1}: ${h}` })),
        ],
      };
    case 'examples':
      return {
        title: `${pack.topic} in real life`,
        blocks: [...bullets(pack.examples), { type: 'question', content: `Which of these have you seen? How does it show ${pack.topic.toLowerCase()}?` }],
      };
    case 'misconceptions':
      return {
        title: `Watch for: ${pack.topic}`,
        blocks: [...bullets(pack.misconceptions), { type: 'question', content: pack.check }],
      };
    case 'warmup':
      return {
        title: `Warm-up: ${pack.topic}`,
        blocks: pack.warmups.map<CopilotBlock>((q) => ({ type: 'question', content: q })),
      };
    case 'outline':
      return {
        title: `Lesson plan: ${pack.topic}`,
        blocks: pack.slides.flatMap<CopilotBlock>((s) => [
          { type: 'heading', content: s.title },
          ...bullets(s.bullets),
        ]),
      };
    case 'chat':
      return {
        title: question ? question.slice(0, 60) : pack.topic,
        blocks: [
          { type: 'text', content: pack.intro },
          ...bullets(pack.keyIdeas.slice(0, 3)),
          ...(pack.formula ? [{ type: 'math' as const, content: pack.formula }] : []),
          { type: 'question', content: pack.check },
        ],
      };
    case 'explain':
    default:
      return {
        title: `${pack.topic}, simply`,
        blocks: [
          { type: 'text', content: pack.intro },
          ...bullets(pack.keyIdeas),
          ...(pack.formula ? [{ type: 'math' as const, content: pack.formula }] : []),
          { type: 'question', content: pack.check },
        ],
      };
  }
}

function genericDemo(req: CopilotRequest): CopilotResponse {
  const focus = (req.question || req.extractedText || req.roomTitle || req.subject || 'this topic').trim().slice(0, 80);
  const scaffold: Record<CopilotMode, CopilotBlock[]> = {
    chat: [
      { type: 'text', content: `Here is a quick way to approach “${focus}”.` },
      { type: 'bullet', content: 'Start from what students already know and name the one big idea.' },
      { type: 'bullet', content: 'Show one concrete example before the general rule.' },
      { type: 'bullet', content: 'Check understanding with a short question before moving on.' },
    ],
    explain: [
      { type: 'text', content: `Big idea: describe “${focus}” in one sentence a 12-year-old would understand.` },
      { type: 'bullet', content: 'Define the key terms on the board.' },
      { type: 'bullet', content: 'Connect it to an everyday situation.' },
      { type: 'bullet', content: 'Show one worked example, then one with a twist.' },
      { type: 'question', content: 'Ask: “How would you explain this to a friend?”' },
    ],
    solve: [
      { type: 'step', content: 'Read the problem and list what is given and what is asked.' },
      { type: 'step', content: 'Choose the rule, formula or strategy that links them.' },
      { type: 'step', content: 'Substitute carefully, keeping units and signs.' },
      { type: 'step', content: 'Check the answer: is it reasonable? Are the units right?' },
    ],
    hint: [
      { type: 'step', content: 'Hint 1: What are you given, and what are you trying to find?' },
      { type: 'step', content: 'Hint 2: Which idea from today\'s lesson connects those two things?' },
      { type: 'step', content: 'Hint 3: Try that idea on a simpler version of the problem first.' },
    ],
    examples: [
      { type: 'bullet', content: `Find where “${focus}” shows up at home, in sport, or online.` },
      { type: 'bullet', content: 'Use a short news story or video clip as a hook.' },
      { type: 'bullet', content: 'Ask students to bring their own example to the next lesson.' },
    ],
    misconceptions: [
      { type: 'bullet', content: 'Memorising steps without understanding why → ask “why does this work?”' },
      { type: 'bullet', content: 'Over-generalising a rule → show a counter-example.' },
      { type: 'bullet', content: 'Confusing similar-sounding terms → build a comparison table.' },
    ],
    warmup: [
      { type: 'question', content: `In one sentence, what do you already know about ${focus}?` },
      { type: 'question', content: 'What is one question you have about today\'s topic?' },
      { type: 'question', content: 'Rate your confidence from 1–5 and explain why.' },
    ],
    outline: [
      { type: 'heading', content: 'Hook' },
      { type: 'bullet', content: 'A question or image that sparks curiosity' },
      { type: 'heading', content: 'Key idea' },
      { type: 'bullet', content: 'Define and illustrate the core concept' },
      { type: 'heading', content: 'Guided practice' },
      { type: 'bullet', content: 'Work one example together' },
      { type: 'heading', content: 'Check' },
      { type: 'bullet', content: 'Exit ticket with 2 quick questions' },
    ],
  };
  const slides: CopilotSlidePlan[] | undefined =
    req.mode === 'outline'
      ? [
          { title: 'Hook', bullets: ['A question or image that sparks curiosity'] },
          { title: 'Key idea', bullets: ['Define the core concept', 'Show one example'] },
          { title: 'Guided practice', bullets: ['Work an example together', 'Think-pair-share'] },
          { title: 'Check for understanding', bullets: ['Exit ticket: 2 questions'] },
        ]
      : undefined;
  return {
    id: makeId(),
    mode: req.mode,
    title: req.mode === 'outline' ? `Lesson plan: ${focus}` : focus || 'Teaching scaffold',
    blocks: [
      ...scaffold[req.mode],
      {
        type: 'text',
        content: 'Demo Copilot gave a general scaffold. Add a Gemini or Claude key in AI Settings for answers specific to your board.',
      },
    ],
    slides,
    followUps: FOLLOW_UPS[req.mode].map(ownWords),
    providerUsed: 'Demo Copilot',
    createdAt: Date.now(),
  };
}

function demoCopilot(req: CopilotRequest): CopilotResponse {
  const contextText = [req.question, req.extractedText, req.roomTitle, req.transcriptSnippet].filter(Boolean).join(' ');
  const topic = detectTopic(contextText, req.subject || '');
  if (!topic) return genericDemo(req);
  const pack = PACKS[topic];
  const { title, blocks } = packToBlocks(pack, req.mode, req.question?.trim() || '');
  return {
    id: makeId(),
    mode: req.mode,
    title,
    blocks,
    slides: req.mode === 'outline' ? pack.slides : undefined,
    followUps: FOLLOW_UPS[req.mode].map(ownWords),
    providerUsed: 'Demo Copilot',
    createdAt: Date.now(),
  };
}

export async function runTeachingCopilot(req: CopilotRequest): Promise<CopilotResponse> {
  const aiOut = await runConfiguredJsonAI({
    provider: req.provider,
    geminiKey: req.geminiKey,
    geminiModel: req.geminiModel,
    anthropicKey: req.anthropicKey,
    anthropicModel: req.anthropicModel,
    systemPrompt: buildSystemPrompt(req),
    userPrompt: buildUserPrompt(req),
    imageBase64: req.imageBase64,
    maxTokens: req.mode === 'outline' ? 3072 : 2048,
    schema: FORM,
  });

  if (!aiOut) {
    return demoOr('help with that', () => demoCopilot(req));
  }

  const response = normalizeResponse(aiOut.raw, req.mode, aiOut.providerUsed);
  if (response.followUps.length === 0) {
    response.followUps = FOLLOW_UPS[req.mode].map(ownWords);
  }
  return response;
}

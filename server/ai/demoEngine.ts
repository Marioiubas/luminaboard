import crypto from 'node:crypto';
import {
  AIAction,
  AIArtifact,
  AnimationArtifact,
  DashboardArtifact,
  NotesArtifact,
  QuizArtifact,
} from '../../shared/types';
import {
  getEnergyAnimationHtml,
  getMitosisAnimationHtml,
  getProjectileAnimationHtml,
  getQuadraticAnimationHtml,
  getWavesAnimationHtml,
} from './demoAnimations';

type TopicKey = 'projectile' | 'waves' | 'mitosis' | 'energy' | 'quadratic';

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function detectTopic(contextText: string): TopicKey {
  const lower = contextText.toLowerCase();
  if (/mitosis|cell|chromatid|prophase|metaphase|anaphase|telophase|biology|dna/.test(lower)) {
    return 'mitosis';
  }
  if (/projectile|kinematics|trajectory|apex|launch angle|v_x|v_y|gravity|free fall/.test(lower)) {
    return 'projectile';
  }
  if (/solar|wind|renewable|grid|carbon|battery|climate|twh|gw|clean energy/.test(lower)) {
    return 'energy';
  }
  if (/sine|cosine|trig|wave|unit circle|frequency|amplitude|superposition|period/.test(lower)) {
    return 'waves';
  }
  if (/quadratic|parabola|derivative|tangent|slope|calculus|vertex|f\(x\)/.test(lower)) {
    return 'quadratic';
  }
  return 'projectile';
}

export function generateDemoArtifact(params: {
  action: AIAction;
  extractedText?: string;
  prompt?: string;
  subject?: string;
  roomTitle?: string;
  sourceThumbnail?: string;
}): AIArtifact {
  const combined = `${params.roomTitle || ''} ${params.subject || ''} ${params.extractedText || ''} ${params.prompt || ''}`;
  const topic = detectTopic(combined);
  const now = Date.now();
  const base = {
    createdAt: now,
    providerUsed: 'Smart Demo Engine',
    liveOnStudents: false,
    sourceThumbnail: params.sourceThumbnail,
  };

  if (params.action === 'quiz') {
    const quizzes: Record<TopicKey, Omit<QuizArtifact, 'id' | 'kind' | keyof typeof base>> = {
      projectile: {
        title: 'Quick Check: 2D Projectile Motion',
        sourceSummary: 'Generated from kinematics & parabolic trajectory board notes.',
        revealed: false,
        questions: [
          {
            id: 'q1',
            type: 'mcq',
            prompt: 'At the exact apex (highest point) of a projectile’s trajectory, which statement is true?',
            options: [
              'Both horizontal and vertical velocities are zero.',
              'Vertical velocity vᵧ = 0 while horizontal velocity vₓ stays constant.',
              'Acceleration becomes zero.',
              'Horizontal velocity reaches its maximum.',
            ],
            correctIndex: 1,
            explanation: 'Gravity only acts vertically, so vᵧ drops to 0 at the apex while vₓ = v₀ cos(θ) remains unchanged (ignoring air drag).',
          },
          {
            id: 'q2',
            type: 'mcq',
            prompt: 'On level ground without air resistance, which launch angle maximizes horizontal range?',
            options: ['30°', '45°', '60°', '75°'],
            correctIndex: 1,
            explanation: 'Range R = v₀² sin(2θ) / g is maximized when sin(2θ) = 1, which occurs at 2θ = 90° → θ = 45°.',
          },
          {
            id: 'q3',
            type: 'tf',
            prompt: 'True or False: Doubling the initial launch speed v₀ doubles the maximum range (with θ and g fixed).',
            options: ['True', 'False'],
            correctIndex: 1,
            explanation: 'False! Because R ∝ v₀², doubling the initial speed increases the range by a factor of 4.',
          },
        ],
      },
      waves: {
        title: 'Quick Check: Trigonometric Waves',
        sourceSummary: 'Generated from unit circle & sinusoidal wave notes.',
        revealed: false,
        questions: [
          {
            id: 'q1',
            type: 'mcq',
            prompt: 'In y(x) = A · sin(ωx + φ), what happens if angular frequency ω is doubled?',
            options: [
              'The amplitude doubles.',
              'The period T is halved.',
              'The wave shifts upward.',
              'The period T doubles.',
            ],
            correctIndex: 1,
            explanation: 'Period T = 2π / ω, so doubling ω compresses the wave horizontally and cuts the period in half.',
          },
          {
            id: 'q2',
            type: 'mcq',
            prompt: 'When two identical waves meet completely out of phase (180° / π rad apart), what occurs?',
            options: [
              'Constructive interference (double amplitude)',
              'Destructive interference (cancellation)',
              'Frequency doubling',
              'Resonance amplification',
            ],
            correctIndex: 1,
            explanation: 'Peaks align with troughs (sin(x) + sin(x + π) = 0), producing destructive interference.',
          },
          {
            id: 'q3',
            type: 'tf',
            prompt: 'True or False: The vertical coordinate on the unit circle corresponds to sin(θ).',
            options: ['True', 'False'],
            correctIndex: 0,
            explanation: 'True! On a unit circle (r = 1), (x, y) = (cos θ, sin θ).',
          },
        ],
      },
      mitosis: {
        title: 'Quick Check: Mitosis & Cell Division',
        sourceSummary: 'Generated from PMAT cell cycle diagram on the whiteboard.',
        revealed: false,
        questions: [
          {
            id: 'q1',
            type: 'mcq',
            prompt: 'During which phase do sister chromatids line up along the equator (metaphase plate) of the cell?',
            options: ['Prophase', 'Metaphase', 'Anaphase', 'Telophase'],
            correctIndex: 1,
            explanation: 'In Metaphase ("M for Middle"), spindle fibers align all chromosomes across the equatorial plane.',
          },
          {
            id: 'q2',
            type: 'mcq',
            prompt: 'What is the ploidy of the two daughter cells produced by mitotic division of a diploid (2n) cell?',
            options: ['Haploid (n)', 'Diploid (2n), genetically identical', 'Triploid (3n)', 'Variable depending on cytokinesis'],
            correctIndex: 1,
            explanation: 'Mitosis preserves chromosome number, yielding two genetically identical 2n daughter cells.',
          },
          {
            id: 'q3',
            type: 'tf',
            prompt: 'True or False: DNA replication occurs during Prophase.',
            options: ['True', 'False'],
            correctIndex: 1,
            explanation: 'False! DNA replicates earlier during the S phase of Interphase before mitosis starts.',
          },
        ],
      },
      energy: {
        title: 'Quick Check: Clean Energy Transition',
        sourceSummary: 'Generated from classroom clean energy & grid storage metrics.',
        revealed: false,
        questions: [
          {
            id: 'q1',
            type: 'mcq',
            prompt: 'Why is utility-scale battery storage critical as solar share rises above 40%?',
            options: [
              'Solar panels only work in winter.',
              'It shifts midday solar surplus to cover evening peak demand after sunset.',
              'Batteries generate new electricity from heat.',
              'Wind turbines cannot connect to AC grids without batteries.',
            ],
            correctIndex: 1,
            explanation: 'Solar peaks around noon while residential demand spikes in the evening; storage bridges that timing gap.',
          },
          {
            id: 'q2',
            type: 'mcq',
            prompt: 'Based on the board data (24% in 2019 → 52% in 2025), how much did renewable share grow?',
            options: ['+14 percentage points', '+28 percentage points', '+52 percentage points', '+8 percentage points'],
            correctIndex: 1,
            explanation: '52% - 24% = +28 percentage points (more than doubling renewable share).',
          },
          {
            id: 'q3',
            type: 'tf',
            prompt: 'True or False: Higher renewable penetration correlates with reduced grid carbon intensity.',
            options: ['True', 'False'],
            correctIndex: 0,
            explanation: 'True — displacing coal and gas generation lowers gCO₂ emitted per kWh delivered.',
          },
        ],
      },
      quadratic: {
        title: 'Quick Check: Quadratics & Derivatives',
        sourceSummary: 'Generated from parabola & tangent slope board notes.',
        revealed: false,
        questions: [
          {
            id: 'q1',
            type: 'mcq',
            prompt: 'For f(x) = ax² + bx + c, what is the slope of the tangent line right at the vertex?',
            options: ['2a', '0', 'b', 'c'],
            correctIndex: 1,
            explanation: 'At the vertex x = -b/(2a), the curve switches from decreasing to increasing (or vice versa), so f\'(x) = 0.',
          },
          {
            id: 'q2',
            type: 'mcq',
            prompt: 'If a < 0 in f(x) = ax² + bx + c, the parabola opens:',
            options: ['Upward with a minimum', 'Downward with a maximum', 'Sideways', 'As a straight line'],
            correctIndex: 1,
            explanation: 'Negative leading coefficient a causes the arms to open downward, making the vertex a global maximum.',
          },
          {
            id: 'q3',
            type: 'tf',
            prompt: 'True or False: Changing the constant c shifts the parabola vertically without changing its derivative f\'(x).',
            options: ['True', 'False'],
            correctIndex: 0,
            explanation: 'True! The derivative of a constant c is 0, so f\'(x) = 2ax + b is independent of c.',
          },
        ],
      },
    };

    return {
      id: makeId('quiz'),
      kind: 'quiz',
      ...base,
      ...quizzes[topic],
    };
  }

  if (params.action === 'dashboard') {
    if (topic === 'projectile') {
      return {
        id: makeId('dash'),
        kind: 'dashboard',
        ...base,
        title: 'Kinematics Trajectory & Range Explorer',
        subtitle: 'Interactive live equation plotter + angle comparison across launch conditions',
        kpis: [
          { label: 'Range @ 45°', value: '63.7 m', delta: 'Optimal angle', tone: 'indigo' },
          { label: 'Max Apex', value: '15.9 m', delta: 'v₀ = 25 m/s', tone: 'emerald' },
          { label: 'Flight Time', value: '3.60 s', delta: 'g = 9.81 m/s²', tone: 'amber' },
          { label: 'Horizontal vₓ', value: '17.7 m/s', delta: 'Constant', tone: 'indigo' },
        ],
        formulaPlot: {
          title: 'Live Trajectory Explorer: y(x) = x·tan(θ) - (g · x²) / (2 · v₀² · cos²(θ))',
          xMin: 0,
          xMax: 90,
          xLabel: 'Distance x (m)',
          yLabel: 'Height y (m)',
          equations: [
            {
              label: 'Height y(x)',
              expr: 'x * tan(theta * pi / 180) - (g * x^2) / (2 * v0^2 * (cos(theta * pi / 180))^2)',
              color: '#4f46e5',
            },
          ],
          sliders: [
            { name: 'v0', label: 'Launch Speed v₀', min: 12, max: 36, step: 1, defaultValue: 25, unit: 'm/s' },
            { name: 'theta', label: 'Launch Angle θ', min: 15, max: 80, step: 1, defaultValue: 45, unit: '°' },
            { name: 'g', label: 'Gravity g', min: 1.6, max: 18, step: 0.2, defaultValue: 9.8, unit: 'm/s²' },
          ],
        },
        charts: [
          {
            id: 'c-range',
            title: 'Range (m) vs Launch Angle (v₀ = 25 m/s)',
            chartType: 'bar',
            xKey: 'angle',
            series: [{ key: 'range', label: 'Range (m)', color: '#4f46e5' }],
            data: [
              { angle: '15°', range: 31.9 },
              { angle: '30°', range: 55.2 },
              { angle: '45°', range: 63.7 },
              { angle: '60°', range: 55.2 },
              { angle: '75°', range: 31.9 },
            ],
          },
          {
            id: 'c-vel',
            title: 'Velocity Components Over Flight Time',
            chartType: 'line',
            xKey: 't',
            series: [
              { key: 'vx', label: 'vₓ (m/s)', color: '#10b981' },
              { key: 'vy', label: 'vᵧ (m/s)', color: '#e11d48' },
            ],
            data: [
              { t: '0.0s', vx: 17.7, vy: 17.7 },
              { t: '0.9s', vx: 17.7, vy: 8.8 },
              { t: '1.8s', vx: 17.7, vy: 0.0 },
              { t: '2.7s', vx: 17.7, vy: -8.8 },
              { t: '3.6s', vx: 17.7, vy: -17.7 },
            ],
          },
        ],
        insights: [
          'Complementary angles (30° and 60°) yield the exact same horizontal range of 55.2 m.',
          'Drag the v₀ or gravity sliders above to see how Lunar gravity (1.6 m/s²) dramatically extends flight distance.',
        ],
      } satisfies DashboardArtifact;
    }

    if (topic === 'waves' || topic === 'quadratic') {
      const isWaves = topic === 'waves';
      return {
        id: makeId('dash'),
        kind: 'dashboard',
        ...base,
        title: isWaves ? 'Sinusoidal Wave & Interference Dashboard' : 'Quadratic & Derivative Analysis',
        subtitle: isWaves
          ? 'Real-time wave function plotter with amplitude, frequency & phase controls'
          : 'Live polynomial explorer comparing f(x) and slope f\'(x)',
        kpis: isWaves
          ? [
              { label: 'Default Amplitude', value: '1.50', delta: 'Peak height', tone: 'indigo' },
              { label: 'Angular Freq ω', value: '2.0 rad/u', delta: 'T = π', tone: 'emerald' },
              { label: 'Phase Shift φ', value: '0.0 rad', delta: 'Origin aligned', tone: 'amber' },
              { label: 'Max Constructive', value: '2.50', delta: 'y₁ + y₂', tone: 'indigo' },
            ]
          : [
              { label: 'Function Form', value: 'ax² + bx + c', delta: 'Degree 2', tone: 'indigo' },
              { label: 'Derivative', value: '2ax + b', delta: 'Linear slope', tone: 'emerald' },
              { label: 'Vertex x', value: '-b / 2a', delta: 'Critical point', tone: 'amber' },
              { label: 'Concavity', value: 'sign(a)', delta: 'f\'\'(x) = 2a', tone: 'indigo' },
            ],
        formulaPlot: isWaves
          ? {
              title: 'Live Wave Plotter: y₁ = A·sin(ωx + φ) vs Superposition y₁ + y₂',
              xMin: 0,
              xMax: 10,
              xLabel: 'x (rad)',
              yLabel: 'y',
              equations: [
                { label: 'Primary y₁', expr: 'A * sin(w * x + phi)', color: '#4f46e5' },
                { label: 'Superposition y₁ + 0.8sin(2x)', expr: 'A * sin(w * x + phi) + 0.8 * sin(2 * x)', color: '#10b981' },
              ],
              sliders: [
                { name: 'A', label: 'Amplitude A', min: 0.2, max: 3, step: 0.1, defaultValue: 1.5 },
                { name: 'w', label: 'Frequency ω', min: 0.5, max: 4, step: 0.1, defaultValue: 2.0 },
                { name: 'phi', label: 'Phase φ', min: -3.1, max: 3.1, step: 0.1, defaultValue: 0, unit: 'rad' },
              ],
            }
          : {
              title: 'Live Function & Derivative: f(x) = ax² + bx + c and f\'(x) = 2ax + b',
              xMin: -6,
              xMax: 6,
              xLabel: 'x',
              yLabel: 'Value',
              equations: [
                { label: 'f(x)', expr: 'a * x^2 + b * x + c', color: '#4f46e5' },
                { label: "Slope f'(x)", expr: '2 * a * x + b', color: '#e11d48' },
              ],
              sliders: [
                { name: 'a', label: 'Coefficient a', min: -2, max: 2, step: 0.1, defaultValue: 1 },
                { name: 'b', label: 'Coefficient b', min: -5, max: 5, step: 0.5, defaultValue: -2 },
                { name: 'c', label: 'Intercept c', min: -5, max: 5, step: 0.5, defaultValue: -1 },
              ],
            },
        charts: [
          {
            id: 'c-wave',
            title: isWaves ? 'Harmonic Energy Distribution' : 'Sample Evaluation Points',
            chartType: 'area',
            xKey: 'label',
            series: [{ key: 'val', label: isWaves ? 'Energy Index' : '|f(x)|', color: '#6366f1' }],
            data: [
              { label: 'P1', val: 1.2 },
              { label: 'P2', val: 2.8 },
              { label: 'P3', val: 1.9 },
              { label: 'P4', val: 3.6 },
              { label: 'P5', val: 2.4 },
            ],
          },
        ],
        insights: [
          'Adjust the sliders directly to observe real-time shifts in extrema, period, and superposition.',
          'Both teacher and students can explore the curve independently when pushed live.',
        ],
      } satisfies DashboardArtifact;
    }

    if (topic === 'mitosis') {
      return {
        id: makeId('dash'),
        kind: 'dashboard',
        ...base,
        title: 'Cell Cycle & Mitosis Duration Analytics',
        subtitle: 'Phase breakdown of a typical 24-hour proliferating human somatic cell',
        kpis: [
          { label: 'Total Cell Cycle', value: '24.0 hrs', delta: 'Somatic average', tone: 'indigo' },
          { label: 'Interphase Share', value: '91.7%', delta: '22 hours', tone: 'emerald' },
          { label: 'Mitosis (M-Phase)', value: '2.0 hrs', delta: 'PMAT + Cyto', tone: 'amber' },
          { label: 'DNA Ploidy Output', value: '2 × 2n', delta: 'Identical clones', tone: 'indigo' },
        ],
        charts: [
          {
            id: 'c-cycle',
            title: 'Time Spent Per Cell Cycle Stage (Hours)',
            chartType: 'bar',
            xKey: 'stage',
            series: [{ key: 'hours', label: 'Hours', color: '#10b981' }],
            data: [
              { stage: 'G1 Growth', hours: 10 },
              { stage: 'S (DNA Rep)', hours: 8 },
              { stage: 'G2 Prep', hours: 4 },
              { stage: 'Mitosis (M)', hours: 2 },
            ],
          },
          {
            id: 'c-mphase',
            title: 'Minutes Inside M-Phase Sub-stages',
            chartType: 'line',
            xKey: 'substage',
            series: [{ key: 'minutes', label: 'Duration (min)', color: '#6366f1' }],
            data: [
              { substage: 'Prophase', minutes: 45 },
              { substage: 'Metaphase', minutes: 28 },
              { substage: 'Anaphase', minutes: 14 },
              { substage: 'Telophase', minutes: 33 },
            ],
          },
        ],
        insights: [
          'Cells spend over 90% of their lifetime in Interphase (G1, S, G2) growing and duplicating chromosomes.',
          'Anaphase is the fastest stage (~14 min), rapidly pulling sister chromatids apart before nuclear membranes reform.',
        ],
      } satisfies DashboardArtifact;
    }

    // energy
    return {
      id: makeId('dash'),
      kind: 'dashboard',
      ...base,
      title: 'Clean Energy Grid Transition Dashboard',
      subtitle: 'Interactive telemetry from board observations (2019–2025)',
      kpis: [
        { label: '2025 Renewable Share', value: '52%', delta: '+28 pts vs 2019', tone: 'emerald' },
        { label: 'Solar YoY Growth', value: '+34%', delta: 'Fastest source', tone: 'amber' },
        { label: 'Wind Output', value: '2,150 TWh', delta: 'Global capacity', tone: 'indigo' },
        { label: 'Carbon Intensity', value: '-18%', delta: 'gCO₂ / kWh drop', tone: 'emerald' },
      ],
      charts: [
        {
          id: 'c-mix',
          title: 'Renewable Share & Carbon Intensity Trend (2019–2025)',
          chartType: 'area',
          xKey: 'year',
          series: [
            { key: 'renewablePct', label: 'Renewables (%)', color: '#10b981' },
            { key: 'fossilPct', label: 'Fossil (%)', color: '#64748b' },
          ],
          data: [
            { year: '2019', renewablePct: 24, fossilPct: 76 },
            { year: '2021', renewablePct: 31, fossilPct: 69 },
            { year: '2023', renewablePct: 39, fossilPct: 61 },
            { year: '2024', renewablePct: 45, fossilPct: 55 },
            { year: '2025', renewablePct: 52, fossilPct: 48 },
          ],
        },
        {
          id: 'c-storage',
          title: 'Grid Battery Storage Deployment (GWh)',
          chartType: 'bar',
          xKey: 'year',
          series: [{ key: 'gwh', label: 'Storage (GWh)', color: '#4f46e5' }],
          data: [
            { year: '2019', gwh: 18 },
            { year: '2021', gwh: 45 },
            { year: '2023', gwh: 96 },
            { year: '2024', gwh: 142 },
            { year: '2025', gwh: 190 },
          ],
        },
      ],
      insights: [
        'Battery storage grew more than 10× between 2019 (18 GWh) and 2025 (190 GWh), enabling evening dispatch of solar power.',
        '2025 marks the crossover point where renewables surpass 50% of total generation in the modeled dataset.',
      ],
    } satisfies DashboardArtifact;
  }

  if (params.action === 'animation') {
    const map: Record<TopicKey, Omit<AnimationArtifact, 'id' | 'kind' | keyof typeof base>> = {
      projectile: {
        title: 'Interactive Projectile Motion Lab',
        description: 'Live physics canvas showing parabolic trajectory, split velocity vectors (vₓ, vᵧ), apex, and range.',
        learningGoals: [
          'See why horizontal velocity vₓ stays constant while vᵧ reverses at the apex',
          'Test how launch angle θ = 45° maximizes range on flat ground',
          'Compare Earth vs Moon gravity (1.6 m/s²)',
        ],
        interactionHints: [
          'Drag Angle, Speed, and Gravity sliders to relaunch',
          'Use Pause to inspect velocity vector arrows mid-flight',
        ],
        htmlCode: getProjectileAnimationHtml(),
      },
      waves: {
        title: 'Unit Circle & Wave Superposition Studio',
        description: 'Synchronized rotating unit circle projecting onto a live sinusoidal wave with interference mode.',
        learningGoals: [
          'Connect circular rotation angle θ directly to wave height sin(θ)',
          'Visualize how frequency ω compresses period T = 2π / ω',
          'Toggle 2nd wave to observe constructive & destructive interference',
        ],
        interactionHints: [
          'Adjust Amplitude, Frequency, and Phase sliders',
          'Click "+ 2nd Wave" to see real-time wave superposition',
        ],
        htmlCode: getWavesAnimationHtml(),
      },
      mitosis: {
        title: 'Interactive Cell Mitosis Animator',
        description: 'Continuous cellular simulation from Interphase through Prophase, Metaphase, Anaphase, Telophase, and Cytokinesis.',
        learningGoals: [
          'Track how chromosomes condense, align at the equator, and separate',
          'Observe spindle fiber attachment from centrosomes',
          'Understand how cytokinesis yields two identical 2n daughter cells',
        ],
        interactionHints: [
          'Click any stage pill (Prophase, Metaphase...) to jump straight there',
          'Drag the bottom scrubber slowly to watch chromatids separate',
        ],
        htmlCode: getMitosisAnimationHtml(),
      },
      quadratic: {
        title: 'Quadratic & Tangent Derivative Explorer',
        description: 'Interactive parabola f(x) = ax² + bx + c with live tangent line and slope f\'(x₀).',
        learningGoals: [
          'Observe tangent slope turning zero at the vertex',
          'See how changing a flips concavity and steepness',
          'Verify that vertical shift c never alters the tangent slope',
        ],
        interactionHints: [
          'Drag sliders for a, b, c or manually slide Tangent x₀',
          'Toggle Sweep x₀ to watch the slope sweep across the curve',
        ],
        htmlCode: getQuadraticAnimationHtml(),
      },
      energy: {
        title: '24-Hour Clean Energy Grid Simulator',
        description: 'Day-night simulation balancing solar output, spinning wind turbines, demand curve, and battery charge.',
        learningGoals: [
          'See how midday solar surplus charges grid-scale batteries',
          'Observe evening discharge keeping clean share high after sunset',
          'Balance Solar, Wind, and Storage capacities for grid stability',
        ],
        interactionHints: [
          'Increase Battery Storage to prevent evening drops in Clean Share',
          'Adjust Solar and Wind capacity sliders in real time',
        ],
        htmlCode: getEnergyAnimationHtml(),
      },
    };

    return {
      id: makeId('anim'),
      kind: 'animation',
      ...base,
      ...map[topic],
    };
  }

  // notes
  const notesMap: Record<TopicKey, Omit<NotesArtifact, 'id' | 'kind' | keyof typeof base>> = {
    projectile: {
      title: 'Structured Study Notes: Projectile Motion',
      summary:
        'A projectile moves simultaneously along two independent axes: uniform horizontal motion (zero acceleration) and uniformly accelerated vertical free-fall under gravity.',
      keyPoints: [
        'Decompose initial velocity v₀ into vₓ = v₀ cos(θ) and vᵧ₀ = v₀ sin(θ) before solving.',
        'At maximum height (apex), vertical velocity vᵧ = 0 while gravity remains -9.81 m/s².',
        'Total flight time on flat ground depends solely on vertical motion: T = 2v₀ sin(θ) / g.',
        'Complementary angles (e.g., 30° and 60°) share identical horizontal range when air resistance is neglected.',
      ],
      formulas: [
        'x(t) = v₀ cos(θ) · t',
        'y(t) = v₀ sin(θ) · t - ½ g t²',
        'R = (v₀² · sin(2θ)) / g',
        'H_max = (v₀² · sin²(θ)) / (2g)',
      ],
      flashcards: [
        {
          id: 'fc-1',
          front: 'What is the vertical velocity at the peak of a projectile’s arc?',
          back: 'vᵧ = 0 m/s (vertical acceleration remains g = 9.81 m/s² downward).',
          tag: 'Kinematics',
        },
        {
          id: 'fc-2',
          front: 'Which launch angle produces maximum horizontal range on level ground?',
          back: 'θ = 45° (because sin(2θ) = sin(90°) = 1).',
          tag: 'Formulas',
        },
        {
          id: 'fc-3',
          front: 'Does horizontal velocity vₓ change during flight (no air drag)?',
          back: 'No! There is no horizontal acceleration, so vₓ = v₀ cos(θ) stays constant.',
          tag: 'Core Concept',
        },
      ],
    },
    waves: {
      title: 'Structured Study Notes: Trig Waves & Interference',
      summary:
        'Sinusoidal waves model periodic oscillation directly from circular motion on the unit circle, parameterized by amplitude, angular frequency, and phase shift.',
      keyPoints: [
        'Amplitude A controls vertical peak displacement from equilibrium.',
        'Angular frequency ω sets how fast the angle advances; period is T = 2π / ω.',
        'Phase shift φ translates the wave horizontally without altering its shape.',
        'Wave superposition adds displacements pointwise: y_total(x) = y₁(x) + y₂(x).',
      ],
      formulas: ['y(x) = A · sin(ωx + φ)', 'T = 2π / ω', 'f = 1 / T = ω / (2π)'],
      flashcards: [
        {
          id: 'fc-1',
          front: 'How do you find the period T of y = A sin(ωx + φ)?',
          back: 'T = 2π / ω.',
          tag: 'Trigonometry',
        },
        {
          id: 'fc-2',
          front: 'What causes destructive interference between two waves?',
          back: 'A phase difference of π radians (180°), aligning crests of one wave with troughs of the other.',
          tag: 'Waves',
        },
      ],
    },
    mitosis: {
      title: 'Structured Study Notes: Mitosis & Cell Cycle',
      summary:
        'Mitosis accurately partitions replicated chromosomes into two genetically identical diploid (2n) daughter nuclei through four coordinated phases (PMAT), followed by cytokinesis.',
      keyPoints: [
        'DNA is duplicated during Interphase (S phase) prior to entering Prophase.',
        'Prophase: chromosomes condense and mitotic spindle fibers assemble.',
        'Metaphase: chromosomes align along the cell equator for equal division.',
        'Anaphase: sister chromatids separate toward opposite poles; Telophase & Cytokinesis complete two cells.',
      ],
      formulas: ['Parent Cell (2n) → S-Phase Replication → Mitosis → 2 × Daughter Cells (2n)'],
      flashcards: [
        {
          id: 'fc-1',
          front: 'Remember PMAT: What are the four stages of mitosis in order?',
          back: 'Prophase → Metaphase → Anaphase → Telophase.',
          tag: 'Biology',
        },
        {
          id: 'fc-2',
          front: 'When does DNA replicate before cell division?',
          back: 'During the S (Synthesis) phase of Interphase, before Prophase starts.',
          tag: 'Cell Cycle',
        },
      ],
    },
    energy: {
      title: 'Structured Study Notes: Clean Energy Grid Transition',
      summary:
        'Rapid growth in solar PV and wind capacity is pushing renewable shares past 50%, requiring grid-scale battery storage to bridge evening demand after sunset.',
      keyPoints: [
        'Renewable share climbed from 24% (2019) to 52% (2025) in the classroom dataset.',
        'Solar PV leads annual growth at +34% YoY due to sharp manufacturing cost declines.',
        'Battery storage (190 GWh) absorbs midday solar surpluses to stabilize evening peaks.',
        'Grid carbon intensity dropped 18% as fossil fuel dispatch decreased.',
      ],
      formulas: ['Net Load = Total Demand - (Solar + Wind)', 'Clean Share (%) = (Clean Supply / Demand) × 100'],
      flashcards: [
        {
          id: 'fc-1',
          front: 'Why are utility batteries paired with solar farms?',
          back: 'To store excess midday solar electricity and discharge it during evening demand hours.',
          tag: 'Grid Storage',
        },
        {
          id: 'fc-2',
          front: 'How much did global renewable share rise from 2019 to 2025 in our board data?',
          back: 'From 24% to 52% (+28 percentage points).',
          tag: 'Data',
        },
      ],
    },
    quadratic: {
      title: 'Structured Study Notes: Quadratics & Tangent Slopes',
      summary:
        'Quadratic curves f(x) = ax² + bx + c exhibit smoothly varying slopes described by their linear derivative f\'(x) = 2ax + b, vanishing at the vertex.',
      keyPoints: [
        'Leading coefficient a determines direction (up if a > 0, down if a < 0) and width.',
        'Vertex occurs at x = -b / (2a), where instantaneous tangent slope equals zero.',
        'The constant c shifts the graph vertically without affecting slope f\'(x).',
      ],
      formulas: ['f(x) = ax² + bx + c', "f'(x) = 2ax + b", 'x_vertex = -b / (2a)'],
      flashcards: [
        {
          id: 'fc-1',
          front: 'What is the derivative f\'(x) of f(x) = ax² + bx + c?',
          back: "f'(x) = 2ax + b.",
          tag: 'Calculus',
        },
        {
          id: 'fc-2',
          front: 'How do you locate the vertex x-coordinate of a parabola?',
          back: 'Set f\'(x) = 0 → x = -b / (2a).',
          tag: 'Algebra',
        },
      ],
    },
  };

  return {
    id: makeId('notes'),
    kind: 'notes',
    ...base,
    ...notesMap[topic],
  };
}

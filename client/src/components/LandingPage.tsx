import { StudentIdentity } from './StudentIdentity';
import { shortcutKey } from '../utils/keyboardShortcuts';
import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LABS } from '@shared/lab/catalog';
import { labAbout, labTitle } from './lab';
import {
  AISettings,
  AuthUser,
  BoardBackground,
  CourseLink,
  CourseProfile,
  GradeLevel,
  RoomSummary,
  SessionMode,
  SessionRecap,
  TemplateId,
  TemplateMetadata,
} from '@shared/types';
import { getTeacherToken, loadAISettings, saveAISettings, setTeacherToken } from '../utils/aiSettingsStorage';
import { fetchAuthStatus, logoutAccount } from '../utils/authApi';
import { notOk, passing } from '../utils/said';
import { ImportedSlidePayload } from '../utils/pdfImporter';
import { AISettingsModal } from './AISettingsModal';
import { ArchiveSessionsSection } from './ArchiveSessionsSection';
import { AuthModal } from './AuthModal';
import { schoolDomainOf } from '@shared/schoolDomain';
import { EmailVerifyNotice } from './EmailVerifyNotice';
import { BookPaperImportModal, SmartSourceImportResult } from './BookPaperImportModal';
import { CommandItem, CommandPaletteModal } from './CommandPaletteModal';
import { CoursesManagerView } from './CoursesManagerView';
import { GuidedTourModal } from './GuidedTourModal';
import { LiveBoardCreationWizard } from './LiveBoardCreationWizard';
import { StudyLabHubView } from './StudyLabHubView';
import { SystemReadinessModal } from './SystemReadinessModal';
import { SchoolMemoryModal } from './SchoolMemoryModal';

const LibraryModal = React.lazy(() => import('./library/LibraryModal'));
import { SchoolPrivacyModal } from './SchoolPrivacyModal';
import {
  Archive,
  ArrowRight,
  BookOpen,
  Brain,
  FileText,
  Check,
  Clock,
  Cpu,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  Layers,
  LogIn,
  LogOut,
  PenTool,
  Play,
  PlayCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { PrismCard } from './fx/PrismCard';
import { studentCodeHere } from '../utils/studentProfiles';
import { t as tr } from '../i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { Dialog } from './Dialog';

type StudioTab = 'studio' | 'study' | 'books' | 'lab' | 'courses' | 'archive';
const TABS: StudioTab[] = ['studio', 'study', 'books', 'lab', 'courses', 'archive'];
const BooksTab = lazy(() => import('./books/BooksTab'));
const LabTab = lazy(() => import('./lab/LabPage').then((m) => ({ default: m.LabTab })));

/** The tab named in the address (?tab=lab), so Back from an experiment returns to it. */
function tabFromUrl(): StudioTab {
  const tab = new URLSearchParams(window.location.search).get('tab') as StudioTab | null;
  return tab && TABS.includes(tab) ? tab : 'studio';
}

/** On a phone the tabs scroll: the open one is brought into view. */
const bringIntoView = (tab: HTMLButtonElement | null) => {
  const row = tab?.parentElement;
  if (row && row.scrollWidth > row.clientWidth) row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2 });
};

interface LandingPageProps {
  initialRoomCode?: string;
  initialCourseCode?: string;
  onOpenStudySpace?: (studySpaceId: string) => void;
  onCreatedRoom: (roomCode: string, teacherToken: string) => void;
  onJoinStudent: (roomCode: string, studentName: string) => void;
  onOpenLab: (id: string) => void;
}

const GRADE_LABELS: Record<GradeLevel | 'all', string> = {
  all: tr('All Levels'),
  middle: tr('Middle School'),
  high_ap: tr('High School / AP'),
  university: tr('University'),
};

const PAPER_LABELS: Record<BoardBackground | 'auto', string> = {
  auto: tr('Template Default'),
  white: tr('Clean White'),
  dots: tr('Dotted Grid'),
  grid: tr('Graph Paper'),
  lined: tr('Notebook Lined'),
  cornell: tr('Cornell Notes'),
  split: tr('Split Compare'),
  chalkboard: tr('Chalkboard'),
};

const FALLBACK_TEMPLATES: TemplateMetadata[] = [
  {
    id: 'physics-projectile',
    title: tr('AP Physics: Projectile Motion'),
    subject: tr('Physics & Kinematics'),
    category: 'Physics',
    gradeLevel: 'high_ap',
    description: tr('Parabolic trajectory, velocity vectors & vertical/horizontal equations.'),
    defaultBackground: 'dots',
    tags: ['kinematics', 'vectors', 'gravity'],
  },
  {
    id: 'math-waves',
    title: tr('Pre-Calc: Trig & Wave Functions'),
    subject: 'Pre-Calculus',
    category: 'Math',
    gradeLevel: 'high_ap',
    description: tr('Unit circle geometry, sine waves & amplitude superposition.'),
    defaultBackground: 'grid',
    tags: ['trig', 'waves', 'sine'],
  },
  {
    id: 'calc-integrals',
    title: tr('Calculus II: Riemann Sums & Integrals'),
    subject: tr('Calculus II'),
    category: 'Math',
    gradeLevel: 'high_ap',
    description: tr('Area under f(x), Fundamental Theorem of Calculus & integral notation.'),
    defaultBackground: 'grid',
    tags: ['calculus', 'integrals', 'area'],
  },
  {
    id: 'biology-mitosis',
    title: tr('AP Biology: Mitosis Stages'),
    subject: tr('Cell Biology'),
    category: 'Biology',
    gradeLevel: 'high_ap',
    description: tr('PMAT chromosome alignment and cell cycle phase checkpoints.'),
    defaultBackground: 'dots',
    tags: ['cells', 'dna', 'mitosis'],
  },
  {
    id: 'chem-orbitals',
    title: tr('General Chemistry: Orbitals & Bonding'),
    subject: tr('Chemistry'),
    category: 'Chemistry',
    gradeLevel: 'university',
    description: tr('Hybrid sp3/sp2 orbital diagrams, Lewis structures & polarity.'),
    defaultBackground: 'dots',
    tags: ['chemistry', 'orbitals', 'bonds'],
  },
  {
    id: 'cs-sorting',
    title: tr('Computer Science: Merge Sort & Big-O'),
    subject: tr('Algorithms & CS'),
    category: 'Computer Science',
    gradeLevel: 'university',
    description: tr('Divide-and-conquer recursion tree, time complexity & live pseudocode.'),
    defaultBackground: 'split',
    tags: ['algorithms', 'recursion', 'cs'],
  },
  {
    id: 'energy-dashboard',
    title: tr('Env Science: Clean Energy Grid Data'),
    subject: tr('Environmental Science'),
    category: 'Data & Climate',
    gradeLevel: 'high_ap',
    description: tr('2019–2025 renewables mix, solar cost curves & storage policy.'),
    defaultBackground: 'cornell',
    tags: ['energy', 'climate', 'data'],
  },
  {
    id: 'humanities-argument',
    title: tr('Humanities: Cornell Essay & Claim Map'),
    subject: tr('Literature & History'),
    category: 'Humanities',
    gradeLevel: 'high_ap',
    description: tr('Thesis, evidence cue column, counterargument & rubric synthesis.'),
    defaultBackground: 'cornell',
    tags: ['essay', 'rhetoric', 'cornell'],
  },
];

const DELIVERY_MODES: Array<{
  id: SessionMode;
  title: string;
  desc: string;
}> = [
  {
    id: 'classroom',
    title: tr('Classroom'),
    desc: tr('Teacher-led board, heatmaps & Study Packs'),
  },
  {
    id: 'tutoring',
    title: tr('1-on-1 Tutoring'),
    desc: tr('Auto Co-Draw & live named cursors'),
  },
  {
    id: 'online',
    title: tr('Online Cohort'),
    desc: tr('Waiting Room guard, Mini-Boards & audio'),
  },
];

function getPaperPatternStyle(bg: BoardBackground): React.CSSProperties {
  if (bg === 'dots') {
    return {
      backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
      backgroundSize: '10px 10px',
    };
  }
  if (bg === 'grid') {
    return {
      backgroundImage:
        'linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)',
      backgroundSize: '12px 12px',
    };
  }
  if (bg === 'lined') {
    return {
      backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 11px, #e2e8f0 11px 12px)',
    };
  }
  return {};
}

const TemplatePaperPreview: React.FC<{
  background: BoardBackground;
  templateId?: TemplateId | '';
  selected: boolean;
}> = ({ background, templateId, selected }) => {
  const isDarkPaper = background === 'chalkboard';
  const strokeMain = isDarkPaper ? '#e2e8f0' : '#4f46e5';
  const strokeAccent = isDarkPaper ? '#34d399' : '#047857';
  const strokeSoft = isDarkPaper ? '#64748b' : '#94a3b8';

  return (
    <div
      style={getPaperPatternStyle(background)}
      className={`relative h-16 w-full overflow-hidden rounded-lg border ${
        isDarkPaper
          ? 'border-slate-700 bg-slate-800'
          : selected
          ? 'border-indigo-200 bg-white'
          : 'border-slate-200 bg-white'
      }`}
    >
      {/* Paper structure overlays */}
      {background === 'lined' && (
        <div className="pointer-events-none absolute inset-y-0 left-5 w-px bg-rose-300/70" />
      )}
      {background === 'cornell' && (
        <div className="pointer-events-none absolute inset-0">
          <div className="h-3.5 border-b border-slate-200 bg-slate-50/80" />
          <div className="absolute bottom-0 left-[28%] top-3.5 w-px bg-indigo-200" />
          <div className="absolute left-[34%] right-3 top-6 space-y-2">
            <div className="h-px bg-slate-200" />
            <div className="h-px bg-slate-200" />
            <div className="h-px bg-slate-200" />
          </div>
        </div>
      )}
      {background === 'split' && (
        <div className="pointer-events-none absolute inset-0 flex">
          <div className="w-1/2 border-r border-dashed border-slate-300 bg-slate-50/70" />
          <div className="w-1/2" />
        </div>
      )}

      {/* Lightweight subject diagram thumbnail */}
      <svg
        viewBox="0 0 180 64"
        className="relative z-10 h-full w-full"
        aria-hidden="true"
      >
        {!templateId && (
          <>
            <path
              d="M26 42 Q 62 18, 94 34 T 152 24"
              fill="none"
              stroke={strokeSoft}
              strokeWidth="1.75"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
            <circle cx="152" cy="24" r="3" fill={strokeMain} opacity="0.7" />
          </>
        )}
        {templateId === 'physics-projectile' && (
          <>
            <line x1="18" y1="52" x2="156" y2="52" stroke={strokeSoft} strokeWidth="1.2" />
            <line x1="22" y1="12" x2="22" y2="54" stroke={strokeSoft} strokeWidth="1.2" />
            <path
              d="M22 52 Q 86 4, 148 52"
              fill="none"
              stroke={strokeMain}
              strokeWidth="2"
              strokeDasharray="3 3"
            />
            <line x1="22" y1="52" x2="54" y2="26" stroke={strokeAccent} strokeWidth="2" />
            <circle cx="85" cy="28" r="3.5" fill={strokeMain} />
          </>
        )}
        {templateId === 'math-waves' && (
          <>
            <circle cx="34" cy="32" r="16" fill="none" stroke={strokeSoft} strokeWidth="1.2" />
            <line x1="34" y1="32" x2="45" y2="21" stroke={strokeAccent} strokeWidth="1.8" />
            <line x1="62" y1="32" x2="164" y2="32" stroke={strokeSoft} strokeWidth="1" />
            <path
              d="M64 32 Q 76 12, 88 32 T 112 32 T 136 32 T 160 32"
              fill="none"
              stroke={strokeMain}
              strokeWidth="2"
            />
          </>
        )}
        {templateId === 'calc-integrals' && (
          <>
            <rect x="34" y="34" width="16" height="18" fill={strokeMain} opacity="0.16" stroke={strokeMain} strokeWidth="0.9" />
            <rect x="50" y="24" width="16" height="28" fill={strokeMain} opacity="0.22" stroke={strokeMain} strokeWidth="0.9" />
            <rect x="66" y="18" width="16" height="34" fill={strokeMain} opacity="0.26" stroke={strokeMain} strokeWidth="0.9" />
            <rect x="82" y="22" width="16" height="30" fill={strokeMain} opacity="0.2" stroke={strokeMain} strokeWidth="0.9" />
            <rect x="98" y="30" width="16" height="22" fill={strokeMain} opacity="0.14" stroke={strokeMain} strokeWidth="0.9" />
            <path
              d="M22 44 Q 68 8, 128 38 T 160 20"
              fill="none"
              stroke={strokeAccent}
              strokeWidth="2"
            />
            <line x1="20" y1="52" x2="162" y2="52" stroke={strokeSoft} strokeWidth="1.2" />
          </>
        )}
        {templateId === 'biology-mitosis' && (
          <>
            <circle cx="42" cy="32" r="14" fill="none" stroke={strokeMain} strokeWidth="1.6" />
            <path d="M36 28 L48 36 M48 28 L36 36" stroke={strokeAccent} strokeWidth="1.6" strokeLinecap="round" />
            <ellipse cx="96" cy="32" rx="18" ry="12" fill="none" stroke={strokeMain} strokeWidth="1.6" />
            <line x1="96" y1="22" x2="96" y2="42" stroke={strokeAccent} strokeWidth="1.8" strokeDasharray="2 2" />
            <circle cx="140" cy="32" r="10" fill="none" stroke={strokeMain} strokeWidth="1.5" />
            <circle cx="158" cy="32" r="10" fill="none" stroke={strokeMain} strokeWidth="1.5" />
          </>
        )}
        {templateId === 'chem-orbitals' && (
          <>
            <ellipse cx="64" cy="32" rx="22" ry="9" fill="none" stroke={strokeMain} strokeWidth="1.5" transform="rotate(-25 64 32)" />
            <ellipse cx="64" cy="32" rx="22" ry="9" fill="none" stroke={strokeAccent} strokeWidth="1.5" transform="rotate(25 64 32)" />
            <circle cx="64" cy="32" r="3.5" fill={strokeMain} />
            <line x1="112" y1="32" x2="144" y2="20" stroke={strokeSoft} strokeWidth="1.6" />
            <line x1="112" y1="32" x2="144" y2="44" stroke={strokeSoft} strokeWidth="1.6" />
            <circle cx="112" cy="32" r="5" fill={strokeMain} opacity="0.85" />
            <circle cx="144" cy="20" r="4" fill={strokeAccent} />
            <circle cx="144" cy="44" r="4" fill={strokeAccent} />
          </>
        )}
        {templateId === 'cs-sorting' && (
          <>
            <rect x="20" y="14" width="52" height="7" rx="2" fill={strokeMain} opacity="0.22" />
            <rect x="20" y="26" width="40" height="5" rx="2" fill={strokeSoft} opacity="0.45" />
            <rect x="28" y="36" width="44" height="5" rx="2" fill={strokeAccent} opacity="0.4" />
            <rect x="20" y="46" width="34" height="5" rx="2" fill={strokeSoft} opacity="0.4" />
            <rect x="118" y="10" width="28" height="10" rx="3" fill={strokeMain} opacity="0.2" stroke={strokeMain} strokeWidth="1.2" />
            <line x1="126" y1="20" x2="112" y2="34" stroke={strokeSoft} strokeWidth="1.2" />
            <line x1="138" y1="20" x2="152" y2="34" stroke={strokeSoft} strokeWidth="1.2" />
            <rect x="98" y="34" width="26" height="9" rx="3" fill={strokeAccent} opacity="0.2" stroke={strokeAccent} strokeWidth="1.2" />
            <rect x="140" y="34" width="26" height="9" rx="3" fill={strokeAccent} opacity="0.2" stroke={strokeAccent} strokeWidth="1.2" />
          </>
        )}
        {templateId === 'energy-dashboard' && (
          <>
            <rect x="68" y="36" width="12" height="16" rx="2" fill={strokeMain} opacity="0.4" />
            <rect x="86" y="28" width="12" height="24" rx="2" fill={strokeMain} opacity="0.6" />
            <rect x="104" y="22" width="12" height="30" rx="2" fill={strokeAccent} opacity="0.7" />
            <rect x="122" y="16" width="12" height="36" rx="2" fill={strokeAccent} opacity="0.9" />
            <path d="M68 42 L92 32 L110 24 L144 16" fill="none" stroke={strokeMain} strokeWidth="1.8" />
          </>
        )}
        {templateId === 'humanities-argument' && (
          <>
            <rect x="10" y="22" width="32" height="5" rx="2" fill={strokeMain} opacity="0.45" />
            <rect x="10" y="34" width="26" height="5" rx="2" fill={strokeAccent} opacity="0.45" />
            <rect x="64" y="20" width="88" height="5" rx="2" fill={strokeMain} opacity="0.3" />
            <rect x="64" y="32" width="76" height="4" rx="2" fill={strokeSoft} opacity="0.5" />
            <rect x="64" y="42" width="96" height="4" rx="2" fill={strokeSoft} opacity="0.4" />
          </>
        )}
      </svg>

      {/* Subtle paper-type label */}
      <span
        className={`pointer-events-none absolute bottom-1.5 right-1.5 z-20 rounded-full px-2 py-0.5 text-[11px] font-medium ${
          isDarkPaper
            ? 'bg-slate-900/80 text-slate-200'
            : 'bg-white/90 text-slate-600 border border-slate-200'
        }`}
      >
        {PAPER_LABELS[background]}
      </span>
    </div>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  initialRoomCode = '',
  initialCourseCode = '',
  onOpenStudySpace,
  onCreatedRoom,
  onJoinStudent,
  onOpenLab,
}) => {
  const [activeTab, showTab] = useState<StudioTab>(tabFromUrl);
  const setActiveTab = (tab: StudioTab) => {
    showTab(tab);
    const q = new URLSearchParams(window.location.search);
    if (tab === 'studio') q.delete('tab');
    else q.set('tab', tab);
    window.history.replaceState({}, '', q.size ? `/?${q}` : '/');
  };
  const [showJoinModal, setShowJoinModal] = useState(false);

  // Course direct-link banner state when ?course=CODE is present
  const [linkedCourse, setLinkedCourse] = useState<CourseLink | null>(null);

  // Studio data (templates + actionable context for right rail)
  const [templates, setTemplates] = useState<TemplateMetadata[]>(FALLBACK_TEMPLATES);
  const [recentRooms, setRecentRooms] = useState<RoomSummary[]>([]);
  const [recentRecaps, setRecentRecaps] = useState<SessionRecap[]>([]);
  const [liveCourses, setLiveCourses] = useState<CourseProfile[]>([]);

  // Template gallery filter (streamlined: search + single-row category pills)
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  // Unused legacy form fields replaced by LiveBoardCreationWizard; keep subject/mode defaults for importer/course launches
  const [sessionMode] = useState<SessionMode>('classroom');
  const [subject] = useState(FALLBACK_TEMPLATES[0].subject);
  const [lockedOnCreate] = useState(false);
  const [coDrawOnCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Join State
  const [joinCode, setJoinCode] = useState(initialRoomCode || initialCourseCode);
  const [studentName, setStudentName] = useState(
    () => localStorage.getItem('luminaboard:student-name') || ''
  );
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const joinNameInputRef = useRef<HTMLInputElement | null>(null);

  // Books & Papers Modal
  const [showImporterModal, setShowImporterModal] = useState(false);
  const [studioViewMode, setStudioViewMode] = useState<'gallery' | 'wizard'>('gallery');
  const [wizardPreset, setWizardPreset] = useState<{
    templateId?: TemplateId | '';
    step?: 1 | 2 | 3 | 4;
    mode?: SessionMode;
  }>({});
  const [showTourModal, setShowTourModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState(
    () => localStorage.getItem('luminaboard:welcome-dismissed') === '1'
  );
  const [aiSettings, setAiSettings] = useState<AISettings>(() => loadAISettings());
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [requireAuth, setRequireAuth] = useState(false);
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [verifyDismissed, setVerifyDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('lumina.verifyDismissed') === '1';
    } catch {
      return false;
    }
  });
  const [authVersion, setAuthVersion] = useState(0);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showReadinessModal, setShowReadinessModal] = useState(false);
  const [showMemoryModal, setShowMemoryModal] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const closeMemoryModal = useCallback(() => setShowMemoryModal(false), []);
  const [showSchoolPrivacy, setShowSchoolPrivacy] = useState(false);
  const [showAISettingsModal, setShowAISettingsModal] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && shortcutKey(e) === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    if (!showAccountMenu) return;
    const onDocClick = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setShowAccountMenu(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAccountMenu(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [showAccountMenu]);

  useEffect(() => {
    fetchAuthStatus()
      .then((res) => {
        setAuthUser(res.user);
        setRequireAuth(res.requireAuth);
        setEmailConfigured(res.emailConfigured !== false);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch('/api/templates', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.templates?.length) setTemplates(d.templates);
      })
      .catch(() => {});

    fetch('/api/recaps', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.recaps)) setRecentRecaps(d.recaps);
      })
      .catch(() => {});

    fetch('/api/rooms', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.rooms)) setRecentRooms(d.rooms);
      })
      .catch(() => {});

    fetch('/api/courses', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.courses)) {
          setLiveCourses((d.courses as CourseProfile[]).filter((c) => Boolean(c.activeRoomCode)));
        }
      })
      .catch(() => {});
  }, [authVersion]);

  useEffect(() => {
    if (initialRoomCode && joinNameInputRef.current) {
      joinNameInputRef.current.focus();
    }
  }, [initialRoomCode]);

  useEffect(() => {
    if (!showJoinModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowJoinModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showJoinModal]);

  useEffect(() => {
    if (!initialCourseCode) return;
    fetch(`/api/courses/${encodeURIComponent(initialCourseCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.course) {
          const course = d.course as CourseLink;
          setLinkedCourse(course);
          if (course.activeRoomCode) {
            setJoinCode(course.activeRoomCode);
            setActiveTab('studio');
          } else {
            setActiveTab('courses');
          }
        }
      })
      .catch(() => {});
  }, [initialCourseCode]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(templates.map((t) => t.category)))],
    [templates]
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (categoryFilter !== 'All' && tpl.category !== categoryFilter) return false;
      if (q) {
        const hay = `${tpl.title} ${tpl.subject} ${tpl.description} ${tpl.tags.join(' ')} ${GRADE_LABELS[tpl.gradeLevel]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [templates, categoryFilter, searchQuery]);

  /** A sample classroom: example content is allowed when the AI can't answer, and it is marked as a demo. */
  const handleTryDemo = async () => {
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: tr('Demo lesson: Projectile motion'), subject: 'Physics', demo: true }),
      });
      if (!res.ok) {
        setCreateError(res.status === 401 ? tr('Sign in to try the demo.') : tr('Could not open the demo lesson.'));
        setCreating(false);
        return;
      }
      const data = (await res.json()) as { room: { code: string }; teacherToken: string };
      onCreatedRoom(data.room.code, data.teacherToken);
    } catch {
      setCreateError(tr('Could not reach classroom server.'));
      setCreating(false);
    }
  };

  const handleLaunchCourse = async (course: Pick<CourseProfile, 'id' | 'name' | 'subject' | 'mode'>) => {
    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: tr('{name} — Live Session', { name: course.name }),
          subject: course.subject,
          sessionMode: course.mode,
          courseId: course.id,
          coDrawEnabled: course.mode === 'tutoring',
          locked: course.mode === 'online',
        }),
      });
      if (!res.ok) {
        setCreateError(tr('Could not launch session for “{name}”.', { name: course.name }));
        setCreating(false);
        return;
      }
      const data = (await res.json()) as { room: { code: string }; teacherToken: string };
      onCreatedRoom(data.room.code, data.teacherToken);
    } catch {
      setCreateError(tr('Could not reach classroom server.'));
      setCreating(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    setJoining(true);
    setJoinError(null);
    const displayName = studentName.trim() || tr('Alex Rivera');
    localStorage.setItem('luminaboard:student-name', displayName);

    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(cleaned)}`);
      if (res.ok) {
        setShowJoinModal(false);
        onJoinStudent(cleaned, displayName);
        return;
      }

      // Allow joining via Permanent Course Code
      const courseRes = await fetch(`/api/courses/${encodeURIComponent(cleaned)}`);
      if (courseRes.ok) {
        const cData = (await courseRes.json()) as { course: CourseLink };
        if (cData.course.activeRoomCode) {
          setShowJoinModal(false);
          onJoinStudent(cData.course.activeRoomCode, displayName);
          return;
        }
        setJoinError(
          tr('Course “{name}” has no live board running right now. Ask your teacher to launch a live session.', { name: cData.course.name })
        );
        setJoining(false);
        return;
      }

      // Only when both were looked for: a busy server has not said that the code is wrong.
      setJoinError(notOk(passing(res.status) ? res.status : courseRes.status, tr('Classroom or Course “{code}” not found. Check your 6-character code.', { code: cleaned })));
      setJoining(false);
    } catch {
      setJoinError(tr('Could not reach classroom server.'));
      setJoining(false);
    }
  };

  const launchImportedLesson = async (
    payload:
      | { mode: 'image'; pages: ImportedSlidePayload[] }
      | { mode: 'smart'; result: SmartSourceImportResult }
  ) => {
    setCreating(true);
    setCreateError(null);
    try {
      const lessonTitle =
        payload.mode === 'smart'
          ? payload.result.source.title
          : payload.pages[0]?.title || 'PDF Lesson Board';
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: lessonTitle,
          subject: subject.trim() || 'Reading & Discussion',
          sessionMode,
          locked: lockedOnCreate,
          coDrawEnabled: coDrawOnCreate,
          background: payload.mode === 'smart' ? 'cornell' : 'white',
        }),
      });
      if (!res.ok) {
        setCreateError(tr('Could not create board for imported document.'));
        setCreating(false);
        return;
      }
      const data = (await res.json()) as { room: { code: string }; teacherToken: string };
      sessionStorage.setItem(
        `luminaboard:pending-import:${data.room.code}`,
        JSON.stringify(payload)
      );
      onCreatedRoom(data.room.code, data.teacherToken);
    } catch {
      setCreateError(tr('Could not reach classroom server.'));
      setCreating(false);
    }
  };

  const handlePracticeRoomInStudyLab = async (rm: RoomSummary) => {
    try {
      const res = await fetch('/api/study-spaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: tr('Study Lab: {title}', { title: rm.title }),
          subject: rm.subject,
          studentName: studentName.trim() || 'Student',
          importRoomCode: rm.code,
          studentKey: studentCodeHere(studentName),
          courseId: rm.courseId || undefined,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.studySpace?.id) {
        onOpenStudySpace?.(data.studySpace.id);
      }
    } catch {
      // ignore network issue
    }
  };

  const resumeOwnedOrSavedRoom = (rm: RoomSummary) => {
    const token = getTeacherToken(rm.code) || rm.teacherToken || '';
    if (rm.teacherToken) {
      setTeacherToken(rm.code, rm.teacherToken);
    }
    if (token) {
      onCreatedRoom(rm.code, token);
    } else {
      onJoinStudent(rm.code, studentName.trim() || authUser?.name || tr('Student'));
    }
  };

  const handleLogout = async () => {
    setShowAccountMenu(false);
    try {
      await logoutAccount();
    } catch (err) {
      setCreateError((err as Error).message);
      return;
    }
    setAuthUser(null);
    setAuthVersion((v) => v + 1);
  };

  const archiveBadgeCount = recentRooms.length + recentRecaps.length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Slim h-12 Single-Row Light Academic Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md md:h-12">
        <div className="mx-auto flex h-full max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 md:flex-nowrap md:py-0 lg:gap-3 lg:px-6 whitespace-nowrap">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setActiveTab('studio')}
            className="flex shrink-0 items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-surface">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold tracking-tight text-slate-900 max-sm:sr-only">{tr('LuminaBoard')}</span>
            <span className="hidden rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 2xl:inline-flex">
              {tr('Studio')}
            </span>
          </button>

          <nav
            aria-label={tr('Studio navigation')}
            className="inline-flex min-w-0 overflow-x-auto items-center gap-1 rounded-xl bg-slate-100 p-1 max-md:order-last max-md:w-full max-md:[mask-image:linear-gradient(to_right,transparent,#000_10px,#000_calc(100%-28px),transparent)]"
          >
            {[
              { id: 'studio' as StudioTab, label: tr('Studio'), shortLabel: tr('Studio'), icon: PenTool },
              { id: 'study' as StudioTab, label: tr('Study Lab'), shortLabel: tr('Study Lab'), icon: Target },
              { id: 'books' as StudioTab, label: tr('School books'), shortLabel: tr('Books'), icon: BookOpen },
              { id: 'lab' as StudioTab, label: tr('Laboratory'), shortLabel: tr('Lab'), icon: FlaskConical },
              { id: 'courses' as StudioTab, label: tr('Courses'), shortLabel: tr('Courses'), icon: GraduationCap },
              { id: 'archive' as StudioTab, label: tr('Archive & Recaps'), shortLabel: tr('Archive'), icon: Archive },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  ref={active ? bringIntoView : undefined}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 2xl:px-3 text-xs font-semibold transition whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-surface'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="hidden h-3.5 w-3.5 2xl:block" />
                  {item.label === item.shortLabel ? (
                    <span>{item.label}</span>
                  ) : (
                    <>
                      <span className="hidden 2xl:inline">{item.label}</span>
                      <span className="2xl:hidden">{item.shortLabel}</span>
                    </>
                  )}
                  {item.id === 'courses' && liveCourses.length > 0 && (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-emerald-700"
                      title={tr('{liveCoursesCount} live course session(s)', { liveCoursesCount: liveCourses.length })}
                    />
                  )}
                  {item.id === 'archive' && archiveBadgeCount > 0 && (
                    <span className="hidden xl:inline-flex rounded-full bg-slate-200/80 px-1.5 text-xs font-medium text-slate-700 tabular-nums">
                      {recentRooms.length > 0 ? recentRooms.length : recentRecaps.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Persistent Quick Join + Quick Jump + Guided Tour */}
          <div className="flex shrink-0 items-center gap-1.5">
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              title={tr('Quick Jump Command Palette (Cmd+K)')}
              className="hidden xl:inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <span>{tr('Quick Jump')}</span>
              <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px] font-semibold text-slate-500">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setShowReadinessModal(true)}
              title={tr('System & Ship Readiness (AI Keys, Quotas, WebRTC TURN, DB)')}
              aria-label={tr('System & Ship Readiness')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-indigo-700 transition max-sm:hidden"
            >
              <ShieldCheck className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowTourModal(true)}
              title={tr('Quick Walkthrough & Shortcuts')}
              aria-label={tr('Open Guided Tour')}
              className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-indigo-700 transition"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleTryDemo}
              disabled={creating}
              title={tr('Open a sample lesson with example content to see how LuminaBoard works')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-indigo-700 transition whitespace-nowrap disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              <span className="max-sm:sr-only">{tr('Try a demo')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setJoinError(null);
                setShowJoinModal(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 lg:px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition whitespace-nowrap"
            >
              <Users className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">{tr('Join Class')}</span>
              <span className="lg:hidden">{tr('Join')}</span>
            </button>

            {authUser ? (
              <div ref={accountMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShowAccountMenu((v) => !v)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 transition"
                >
                  <User className="h-3.5 w-3.5" />
                  <span className="max-w-[96px] truncate max-sm:sr-only">{authUser.name}</span>
                </button>
                {showAccountMenu && (
                  <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-float z-40">
                    <div className="border-b border-slate-100 px-2.5 py-2">
                      <div className="truncate text-xs font-bold text-slate-900">{authUser.name}</div>
                      <div className="truncate text-[11px] text-slate-500">
                        {authUser.email} · {authUser.role}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        setShowReadinessModal(true);
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                      <span>{tr('System & Ship Status')}</span>
                    </button>
                    {authUser.role === 'teacher' && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountMenu(false);
                          setShowMemoryModal(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Brain className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{tr('School memory')}</span>
                      </button>
                      )}
                      {authUser.role === 'teacher' && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountMenu(false);
                          setShowLibrary(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <FileText className="h-3.5 w-3.5 text-indigo-600" />
                        <span>{tr('My files')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        setShowAISettingsModal(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Cpu className="h-3.5 w-3.5 text-indigo-600" />
                      <span>{tr('AI Engine Settings')}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="open-school-privacy"
                      onClick={() => {
                        setShowAccountMenu(false);
                        setShowSchoolPrivacy(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                      <span>{authUser.role === 'teacher' ? tr('School & privacy') : tr('Privacy')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-slate-100 px-2.5 py-1.5 text-left text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{tr('Sign Out')}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5 text-indigo-600" />
                <span>{tr('Sign In')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
        {authUser && authUser.role === 'teacher' && authUser.emailVerified === false && !verifyDismissed && (emailConfigured || schoolDomainOf(authUser.email)) && (
          <EmailVerifyNotice
            variant="banner"
            email={authUser.email}
            emailConfigured={emailConfigured}
            onDismiss={() => {
              setVerifyDismissed(true);
              try {
                sessionStorage.setItem('lumina.verifyDismissed', '1');
              } catch {
                /* private mode */
              }
            }}
          />
        )}
        {createError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800"
          >
            <span>{createError}</span>
            <button
              type="button"
              onClick={() => setCreateError(null)}
              aria-label={tr('Dismiss')}
              className="rounded-md p-1 text-rose-700 hover:bg-rose-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {/* Permanent Course Link Portal Banner */}
        {linkedCourse && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 shadow-surface">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                  {tr('Permanent Course Link')}
                </span>
                <span className="rounded-lg border border-emerald-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-emerald-800">
                  {linkedCourse.permanentCode}
                </span>
              </div>
              <div className="mt-0.5 text-sm font-semibold text-slate-900">
                {linkedCourse.name}
              </div>
              <div className="text-xs text-slate-600">
                {linkedCourse.subject} ·{' '}
                {linkedCourse.activeRoomCode
                  ? tr('Active board {activeRoomCode} is live now', { activeRoomCode: linkedCourse.activeRoomCode })
                  : tr('No live board currently active')}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {linkedCourse.activeRoomCode && (
                <button
                  type="button"
                  onClick={() =>
                    onJoinStudent(
                      linkedCourse.activeRoomCode!,
                      studentName.trim() || tr('Student')
                    )
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800 transition"
                >
                  <Video className="h-4 w-4" />
                  <span>{tr('Join Active Session (')}{linkedCourse.activeRoomCode})</span>
                </button>
              )}
              {linkedCourse.mine && (
                <button
                  type="button"
                  onClick={() => void handleLaunchCourse(linkedCourse)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  <PlayCircle className="h-4 w-4 text-indigo-600" />
                  <span>{tr('Launch as Teacher')}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* VIEW 1: CREATION STUDIO + VISUAL TEMPLATE GALLERY + QUICK JOIN */}
        {activeTab === 'studio' && (
          <div className="space-y-4">
            {!welcomeDismissed && (
              <section className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50/80 via-white to-emerald-50/70 p-4 shadow-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      {tr('Start Here')}
                    </span>
                    <h2 className="text-xs font-bold text-slate-900 sm:text-sm">
                      {tr('Choose your role to get started in seconds')}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTourModal(true)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      <HelpCircle className="h-3 w-3" />
                      <span>{tr('Take 30s Walkthrough')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWelcomeDismissed(true);
                        localStorage.setItem('luminaboard:welcome-dismissed', '1');
                      }}
                      aria-label={tr('Dismiss welcome guide')}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">{tr('Teach or Tutor Live')}</div>
                      <p className="text-[11px] text-slate-600">
                        {tr('Stream ink, run AI quizzes & monitor student confusion.')}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-start-board
                      onClick={() => {
                        setWizardPreset({ templateId: '', step: 1, mode: 'classroom' });
                        setStudioViewMode('wizard');
                      }}
                      className="shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                    >
                      {tr('New board')}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">{tr('Join a Live Classroom')}</div>
                      <p className="text-[11px] text-slate-600">
                        {tr('Watch slides, take private notes & tap if lost.')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setJoinError(null);
                        setShowJoinModal(true);
                      }}
                      className="shrink-0 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                    >
                      {tr('Enter Code')}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">{tr('Self-Study Lab')}</div>
                      <p className="text-[11px] text-slate-600">
                        {tr('Import lesson notes, flip flashcards & take AI mock exams.')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('study')}
                      className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-600"
                    >
                      {tr('Open Lab')}
                    </button>
                  </div>
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            {/* Left 8 cols: Tile-First Live Whiteboards + Interactive Guided Wizard */}
            <div className="space-y-4 lg:col-span-8">
              {studioViewMode === 'wizard' ? (
                <LiveBoardCreationWizard
                  templates={templates}
                  initialTemplateId={wizardPreset.templateId}
                  initialStep={wizardPreset.step || 1}
                  initialMode={wizardPreset.mode || 'classroom'}
                  onBack={() => setStudioViewMode('gallery')}
                  onOpenImporter={() => setShowImporterModal(true)}
                  onCreatedRoom={(code, token) => onCreatedRoom(code, token)}
                />
              ) : (
                <>
                  {/* Card 1: Tile-First Saved & Active Whiteboards */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-surface space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h1 className="text-lg font-bold tracking-tight text-slate-900">
                          {tr('Live Whiteboards (')}{recentRooms.length})
                        </h1>
                        <p className="text-xs text-slate-600">
                          {tr('Resume any existing classroom board below or launch a new interactive session step by step.')}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowImporterModal(true)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition whitespace-nowrap"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                          <span>{tr('Import PDF / Paper')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWizardPreset({ templateId: '', step: 1, mode: 'classroom' });
                            setStudioViewMode('wizard');
                          }}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white shadow-surface hover:bg-indigo-700 transition whitespace-nowrap"
                        >
                          <Plus className="h-4 w-4" />
                          <span>{tr('New Live Whiteboard')}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {/* Interactive Hero Create Tile */}
                      <PrismCard tiltMax={5} className="rounded-xl" spotlightColor="rgba(79,70,229,0.2)">
                      <button
                        type="button"
                        onClick={() => {
                          setWizardPreset({ templateId: '', step: 1, mode: 'classroom' });
                          setStudioViewMode('wizard');
                        }}
                        className="group flex h-full min-h-[156px] w-full flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 p-4 text-center transition hover:border-indigo-600 hover:bg-indigo-50/60"
                      >
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-surface transition group-hover:scale-105">
                          <Plus className="h-5 w-5" />
                        </span>
                        <div>
                          <div className="text-xs font-bold text-slate-900">
                            {tr('New Live Whiteboard')}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {tr('Guided step-by-step setup with optional deck & skip controls')}
                          </p>
                        </div>
                      </button>
                      </PrismCard>

                      {/* Existing Live / Recent Room Tiles */}
                      {recentRooms.slice(0, 5).map((rm) => {
                        const token = getTeacherToken(rm.code) || rm.teacherToken;
                        return (
                          <PrismCard key={rm.code} tiltMax={5} className="rounded-xl">
                          <article
                            className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-indigo-300 hover:bg-white/80 shadow-surface"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                  {tr(rm.subject)}
                                </span>
                                <span className="font-mono text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded px-1.5 py-0.5">
                                  {rm.code}
                                </span>
                              </div>
                              <h3 className="mt-2 line-clamp-1 text-xs font-bold text-slate-900">
                                {rm.title}
                              </h3>
                              <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                                <Clock className="h-3 w-3" />
                                <span>{new Date(rm.updatedAt).toLocaleDateString()}</span>
                              </div>
                            </div>

                            <div className="mt-3 flex items-center gap-1.5 border-t border-slate-200 pt-2.5">
                              {token ? (
                                <button
                                  type="button"
                                  onClick={() => resumeOwnedOrSavedRoom(rm)}
                                  className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                                >
                                  <span>{tr('Resume Board')}</span>
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onJoinStudent(rm.code, studentName.trim() || tr('Student'))
                                  }
                                  className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  <span>{tr('Replay')}</span>
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handlePracticeRoomInStudyLab(rm)}
                                title={tr('Practice this lesson in Personal Study Lab')}
                                className="inline-flex h-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                              >
                                <Target className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </article>
                          </PrismCard>
                        );
                      })}
                    </div>
                  </section>

                  {/* Card 2: Curriculum Starter Decks -> Pre-fill Wizard in 1 Click */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-surface space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-baseline gap-2">
                        <h2 className="text-sm font-semibold text-slate-900">
                          {tr('Start from a Curriculum Deck')}
                        </h2>
                        <span className="text-xs font-medium text-slate-500 tabular-nums">
                          {filteredTemplates.length}{' '}{tr('templates')}
                        </span>
                      </div>
                      <div className="relative w-full sm:w-56">
                        <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-500" />
                        <input
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder={tr('Filter decks...')}
                          aria-label={tr('Filter starter decks')}
                          className="h-8 w-full rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-8 text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600/15"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label={tr('Clear deck search')}
                            className="absolute right-0 top-0 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {categories.map((cat) => {
                        const active = categoryFilter === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setCategoryFilter(cat)}
                            className={`h-8 rounded-full px-3 text-xs font-medium transition ${
                              active
                                ? 'bg-slate-900 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {tr(cat)}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredTemplates.map((tpl) => (
                        <PrismCard key={tpl.id} tiltMax={4} className="rounded-xl">
                        <button
                          type="button"
                          onClick={() => {
                            setWizardPreset({
                              templateId: tpl.id,
                              step: 3,
                              mode: 'classroom',
                            });
                            setStudioViewMode('wizard');
                          }}
                          className="group flex h-full w-full flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-white/90 p-3 text-left transition hover:border-indigo-400"
                        >
                          <div className="space-y-2.5">
                            <TemplatePaperPreview
                              background={tpl.defaultBackground}
                              templateId={tpl.id}
                              selected={false}
                            />
                            <div>
                              <div className="flex items-start justify-between gap-1.5">
                                <span className="line-clamp-2 text-xs font-semibold text-slate-900 group-hover:text-indigo-700">
                                  {tpl.title}
                                </span>
                                <Layers className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-indigo-600" />
                              </div>
                              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                                {tpl.description}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                            <span className="truncate">
                              {tr(tpl.category)} · {GRADE_LABELS[tpl.gradeLevel] || tpl.gradeLevel}
                            </span>
                            <span className="text-[11px] font-semibold text-indigo-600">
                              {tr('Use Deck →')}
                            </span>
                          </div>
                        </button>
                        </PrismCard>
                      ))}
                    </div>
                  </section>
                </>
              )}
            </div>

            {/* Right 4 cols: Persistent Student Quick Join + Actionable Recent/Live Context */}
            <aside className="space-y-4 lg:col-span-4">
              {/* Quick Join Card */}
              <form
                onSubmit={handleJoinSubmit}
                className={`rounded-2xl border bg-white p-5 shadow-surface space-y-3.5 ${
                  initialRoomCode
                    ? 'border-emerald-300 ring-2 ring-emerald-700/15'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                    <Users className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900">{tr('Join as Student')}</h2>
                    <p className="text-xs text-slate-600">
                      {tr('Enter a Room Code or Permanent Course Code')}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {tr('Room or Course Code')}
                  </label>
                  <input aria-label={tr('Room or Course Code')}
                    type="text"
                    required
                    maxLength={12}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="K7M9P2"
                    className="h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-center font-mono text-lg font-bold uppercase tracking-[0.22em] text-slate-900 placeholder:text-slate-500 focus:border-emerald-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {tr('Your Name')}
                  </label>
                  <input aria-label={tr('Your Name')}
                    ref={joinNameInputRef}
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder={tr('e.g. Alex Rivera')}
                    className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                  />
                  <StudentIdentity name={studentName} />
                </div>

                {joinError && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
                    {joinError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={joining || !joinCode.trim()}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white shadow-surface hover:bg-emerald-800 transition disabled:opacity-50"
                >
                  <span>{joining ? tr('Joining...') : tr('Join Live Board')}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {/* Actionable Live Courses & Recent Activity Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-surface space-y-3.5">
                {liveCourses.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                        {tr('Live Courses Now')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('courses')}
                        className="h-8 rounded-lg px-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                      >
                        {tr('All courses')}
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {liveCourses.slice(0, 2).map((course) => (
                        <div
                          key={course.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-slate-900">
                              {course.name}
                            </div>
                            <div className="font-mono text-xs text-emerald-800 tabular-nums">
                              {tr('Room')}{' '}{course.activeRoomCode}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onJoinStudent(
                                course.activeRoomCode!,
                                studentName.trim() || tr('Student')
                              )
                            }
                            className="inline-flex h-8 shrink-0 items-center rounded-lg bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            {tr('Join')}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {recentRooms.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {tr('Recent Boards')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('archive')}
                        className="h-8 rounded-lg px-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                      >
                        {tr('View all')}
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {recentRooms.slice(0, 3).map((rm) => {
                        const token = getTeacherToken(rm.code) || rm.teacherToken;
                        return (
                          <div
                            key={rm.code}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-slate-900">
                                {rm.title}
                              </div>
                              <div className="flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                                <span className="font-mono font-semibold text-indigo-700">
                                  {rm.code}
                                </span>
                                <span>·</span>
                                <Clock className="h-3 w-3" />
                                <span>{new Date(rm.updatedAt).toLocaleDateString()}</span>
                              </div>
                            </div>
                            {token ? (
                              <button
                                type="button"
                                onClick={() => resumeOwnedOrSavedRoom(rm)}
                                className="inline-flex h-8 shrink-0 items-center rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                              >
                                {tr('Resume')}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onJoinStudent(rm.code, studentName.trim() || tr('Student'))
                                }
                                className="inline-flex h-8 shrink-0 items-center rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                {tr('Replay')}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {tr('Quick Workflows')}
                    </span>
                    <p className="text-xs leading-relaxed text-slate-600">
                      {tr('Import textbook PDFs or arXiv papers into structured Cornell slides, or create permanent links for recurring courses.')}
                    </p>
                  </div>
                )}

                {/* Actionable Shortcuts */}
                <div className="grid grid-cols-3 gap-1.5 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('study')}
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                  >
                    <Target className="h-3.5 w-3.5" />
                    <span>{tr('Study Lab')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowImporterModal(true)}
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                    <span>{tr('Books/PDF')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('courses')}
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <GraduationCap className="h-3.5 w-3.5 text-indigo-600" />
                    <span>{tr('Courses')}</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
          </div>
        )}

        {/* VIEW 2: STUDENT SELF-STUDY LAB */}
        {activeTab === 'study' && (
          <StudyLabHubView
            key={`study:${authVersion}`}
            onOpenStudySpace={(id) => onOpenStudySpace?.(id)}
          />
        )}

        {(activeTab === 'books' || activeTab === 'lab') && (
          <Suspense fallback={<p role="status" className="py-16 text-center text-sm text-slate-500">{tr('Loading…')}</p>}>
            {activeTab === 'lab' ? (
              <LabTab onOpen={onOpenLab} />
            ) : (
              <BooksTab onCreatedRoom={onCreatedRoom} onOpenStudySpace={(id) => onOpenStudySpace?.(id)} onOpenLab={onOpenLab} />
            )}
          </Suspense>
        )}

        {/* VIEW 3: COURSES & 1-ON-1 TUTORING */}
        {activeTab === 'courses' && (
          <CoursesManagerView
            key={`courses:${authVersion}`}
            onLaunchCourseSession={(course) => void handleLaunchCourse(course)}
            onJoinRoom={(code) => onJoinStudent(code, studentName.trim() || tr('Student'))}
          />
        )}

        {/* VIEW 4: UNIFIED ARCHIVE & PARENT RECAPS */}
        {activeTab === 'archive' && (
          <ArchiveSessionsSection
            key={`archive:${authVersion}`}
            recaps={recentRecaps}
            onResumeTeacher={(code, token) => onCreatedRoom(code, token)}
            onReplayStudent={(code) => onJoinStudent(code, studentName.trim() || tr('Student'))}
            onPracticeInStudyLab={(rm) => void handlePracticeRoomInStudyLab(rm)}
          />
        )}
      </main>

      {/* Persistent Quick Join Modal (Accessible from Header on Every View) */}
      {showJoinModal && (
        <Dialog
          onClose={() => setShowJoinModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm"
          closeOnBackdrop
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-modal space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <h2 id="quick-join-modal-title" className="text-base font-semibold text-slate-900">
                    {tr('Join a Classroom or Tutor Session')}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {tr('Enter a 6-character Room Code or Permanent Course Code')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                aria-label={tr('Close join modal')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleJoinSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {tr('Room or Course Code')}
                </label>
                <input aria-label={tr('Room or Course Code')}
                  type="text"
                  required
                  autoFocus
                  maxLength={12}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="K7M9P2"
                  className="h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-center font-mono text-lg font-bold uppercase tracking-[0.22em] text-slate-900 placeholder:text-slate-500 focus:border-emerald-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {tr('Your Name')}
                </label>
                <input aria-label={tr('Your Name')}
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder={tr('e.g. Alex Rivera')}
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
                <StudentIdentity name={studentName} />
              </div>

              {joinError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
                  {joinError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowJoinModal(false)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {tr('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={joining || !joinCode.trim()}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 transition disabled:opacity-50"
                >
                  <span>{joining ? tr('Joining...') : tr('Join Live Board')}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>
        </Dialog>
      )}

      <BookPaperImportModal
        isOpen={showImporterModal}
        subjectDefault={subject}
        aiSettings={aiSettings}
        onClose={() => setShowImporterModal(false)}
        onImportImageSlides={(pages) => void launchImportedLesson({ mode: 'image', pages })}
        onImportSmartSlides={(result) => void launchImportedLesson({ mode: 'smart', result })}
      />

      <GuidedTourModal
        isOpen={showTourModal}
        context="studio"
        onClose={() => setShowTourModal(false)}
        onRunAction={(actionId) => {
          if (actionId === 'open_importer') setShowImporterModal(true);
          if (actionId === 'open_study_tab') setActiveTab('study');
        }}
      />

      <CommandPaletteModal
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        placeholder={tr('Jump to a tab, recent board, course, or action...')}
        commands={[
          {
            id: 'nav-studio',
            label: tr('Go to Whiteboard Studio'),
            description: tr('Create and launch a new classroom or tutoring session'),
            group: tr('Navigation'),
            icon: <PenTool className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTab('studio'),
          },
          {
            id: 'nav-study',
            label: tr('Open Student Self-Study Lab'),
            description: tr('Import notes, review flashcards, close gaps & take mock exams'),
            group: tr('Navigation'),
            icon: <Target className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTab('study'),
          },
          {
            id: 'nav-books',
            label: tr('Open School Books'),
            description: tr('The books of the General Lykeio, chapter by chapter'),
            group: tr('Navigation'),
            icon: <BookOpen className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTab('books'),
          },
          {
            id: 'nav-lab',
            label: tr('Open Laboratory'),
            description: tr('Experiments in physics, maths, chemistry, biology and computer science'),
            group: tr('Navigation'),
            icon: <FlaskConical className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTab('lab'),
          },
          ...LABS.map((l) => ({
            id: `lab-${l.id}`,
            label: tr('Experiment: {name}', { name: labTitle(l) }),
            description: labAbout(l),
            group: tr('Laboratory'),
            icon: <FlaskConical className="h-3.5 w-3.5" />,
            onSelect: () => onOpenLab(l.id),
          })),
          {
            id: 'nav-courses',
            label: tr('Open Courses & Permanent Links'),
            description: tr('Manage recurring classes and 1-on-1 tutoring spaces'),
            group: tr('Navigation'),
            icon: <GraduationCap className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTab('courses'),
          },
          {
            id: 'nav-archive',
            label: tr('Open Archive & Recaps'),
            description: tr('Replay past boards, quizzes, and parent session recaps'),
            group: tr('Navigation'),
            icon: <Archive className="h-3.5 w-3.5" />,
            onSelect: () => setActiveTab('archive'),
          },
          {
            id: 'act-join',
            label: tr('Join Classroom or Course by Code'),
            description: tr('Open student Join modal'),
            group: tr('Action'),
            icon: <Users className="h-3.5 w-3.5" />,
            onSelect: () => {
              setJoinError(null);
              setShowJoinModal(true);
            },
          },
          {
            id: 'act-import',
            label: tr('Import PDF, Book, or arXiv Paper'),
            description: tr('Generate structured Cornell slides & Reading Check Quiz'),
            group: tr('Action'),
            icon: <BookOpen className="h-3.5 w-3.5" />,
            onSelect: () => setShowImporterModal(true),
          },
          {
            id: 'act-tour',
            label: tr('Open LuminaBoard Walkthrough Guide'),
            description: tr('View quick tips and keyboard shortcuts'),
            group: tr('Help'),
            shortcut: '?',
            icon: <HelpCircle className="h-3.5 w-3.5" />,
            onSelect: () => setShowTourModal(true),
          },
          {
            id: 'act-readiness',
            label: tr('System & Ship Readiness Status'),
            description: tr('Inspect AI keys, daily quota, HTTPS mic & WebRTC TURN status'),
            group: tr('System'),
            icon: <ShieldCheck className="h-3.5 w-3.5" />,
            onSelect: () => setShowReadinessModal(true),
          },
          {
            id: 'act-ai-settings',
            label: tr('Configure AI Engine & Models'),
            description: tr('Set Gemini 3.8 Flash / Claude Haiku 5.5 keys or models'),
            group: tr('System'),
            icon: <Cpu className="h-3.5 w-3.5" />,
            onSelect: () => setShowAISettingsModal(true),
          },
          {
            id: 'act-auth',
            label: authUser ? tr('Signed in as {name} (Sign Out)', { name: authUser.name }) : 'Sign In / Create Account',
            description: authUser
              ? tr('Sign out of your LuminaBoard account')
              : tr('Keep rooms, courses, and Study Labs private across devices'),
            group: tr('Account'),
            icon: <User className="h-3.5 w-3.5" />,
            onSelect: () => {
              if (authUser) {
                void handleLogout();
              } else {
                setShowAuthModal(true);
              }
            },
          },
          ...recentRooms.slice(0, 5).map((rm): CommandItem => {
            const token = getTeacherToken(rm.code) || rm.teacherToken;
            return {
              id: `room-${rm.code}`,
              label: `${token ? tr('Resume') : tr('Replay')}: ${rm.title}`,
              description: tr('{subject} · Room {code}', { subject: rm.subject, code: rm.code }),
              group: tr('Recent Boards'),
              icon: <Clock className="h-3.5 w-3.5" />,
              onSelect: () => resumeOwnedOrSavedRoom(rm),
            };
          }),
        ]}
      />

      <AuthModal
        isOpen={showAuthModal}
        requireAuth={requireAuth}
        onClose={() => setShowAuthModal(false)}
        onSuccess={(user) => {
          setAuthUser(user);
          setAuthVersion((v) => v + 1);
        }}
      />

      <SchoolMemoryModal isOpen={showMemoryModal} onClose={closeMemoryModal} />
      {showLibrary && (
        <React.Suspense fallback={null}>
          <LibraryModal onClose={() => setShowLibrary(false)} />
        </React.Suspense>
      )}
      {authUser && (
        <SchoolPrivacyModal
          isOpen={showSchoolPrivacy}
          onClose={() => setShowSchoolPrivacy(false)}
          user={{ id: authUser.id, email: authUser.email, role: authUser.role }}
          onAccountDeleted={() => {
            setAuthUser(null);
            setAuthVersion((v) => v + 1);
          }}
        />
      )}

      <SystemReadinessModal
        isOpen={showReadinessModal}
        onClose={() => setShowReadinessModal(false)}
        onOpenAISettings={() => setShowAISettingsModal(true)}
      />

      {showAISettingsModal && (
        <AISettingsModal
          settings={aiSettings}
          onSave={(next) => {
            saveAISettings(next);
            setAiSettings(next);
          }}
          onClose={() => setShowAISettingsModal(false)}
        />
      )}
    </div>
  );
};

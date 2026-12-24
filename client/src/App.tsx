import React, { Suspense, useEffect, useState } from 'react';
import { UserRole } from '@shared/types';
import { lazyScreen } from './utils/lazyScreen';
import {
  getOrCreateTabClientId,
  getTeacherToken,
  setTeacherToken,
} from './utils/aiSettingsStorage';
import { t as tr } from './i18n';

// Each screen is its own download: a student joining from a phone doesn't fetch the teacher's tools.
const LandingPage = lazyScreen(() => import('./components/LandingPage').then((m) => ({ default: m.LandingPage })));
const PublicHomeworkPage = lazyScreen(() => import('./components/PublicHomeworkPage').then((m) => ({ default: m.PublicHomeworkPage })));
const PublicRecapPage = lazyScreen(() => import('./components/PublicRecapPage').then((m) => ({ default: m.PublicRecapPage })));
const StudentStudyLabView = lazyScreen(() => import('./components/StudentStudyLabView').then((m) => ({ default: m.StudentStudyLabView })));
const StudentView = lazyScreen(() => import('./components/StudentView').then((m) => ({ default: m.StudentView })));
const ExamPage = lazyScreen(() => import('./components/exam/ExamPage').then((m) => ({ default: m.ExamPage })));
const PilotPage = lazyScreen(() => import('./components/pilot/PilotPage').then((m) => ({ default: m.PilotPage })));
const ReviewPage = lazyScreen(() => import('./components/exam/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const CoveragePage = lazyScreen(() => import('./components/exam/CoveragePage').then((m) => ({ default: m.CoveragePage })));
const TutorPage = lazyScreen(() => import('./components/tutor/TutorPage').then((m) => ({ default: m.TutorPage })));
const ClassExamPage = lazyScreen(() => import('./components/exam/ClassExamPage').then((m) => ({ default: m.ClassExamPage })));
const MarkingPage = lazyScreen(() => import('./components/exam/MarkingDesk').then((m) => ({ default: m.MarkingPage })));
const LabPage = lazyScreen(() => import('./components/lab/LabPage').then((m) => ({ default: m.LabPage })));
const TeacherView = lazyScreen(() => import('./components/TeacherView').then((m) => ({ default: m.TeacherView })));
const VerifyEmailPage = lazyScreen(() => import('./components/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })));

interface RouteState {
  role: UserRole | null;
  roomCode: string;
  courseCode: string;
  studentName: string;
  teacherToken?: string;
  view?: 'recap' | 'homework' | 'study' | 'lab' | 'exam' | 'tutor' | 'coverage' | 'review' | 'pilot' | 'class-exam' | 'marking' | 'verify-email';
  viewId?: string;
  /** The share token in a recap or homework link (`&s=`). */
  shareToken?: string;
}

function readRouteFromUrl(): RouteState {
  const params = new URLSearchParams(window.location.search);
  const roleParam = params.get('role');
  const room = (params.get('room') || '').trim().toUpperCase();
  const courseCode = (params.get('course') || '').trim().toUpperCase();
  const viewParam = params.get('view');
  const viewId = (params.get('id') || '').trim();
  const name = params.get('name') || tr('Student');

  if (window.location.pathname.replace(/\/+$/, '') === '/verify-email') {
    return { role: null, roomCode: '', courseCode: '', studentName: name, view: 'verify-email', viewId: params.get('token') || '' };
  }

  if ((viewParam === 'recap' || viewParam === 'homework' || viewParam === 'study' || viewParam === 'class-exam' || viewParam === 'marking') && viewId) {
    return {
      role: null,
      roomCode: '',
      courseCode: '',
      studentName: name,
      view: viewParam,
      viewId,
      shareToken: (params.get('s') || '').trim() || undefined,
    };
  }

  if (viewParam === 'tutor') return { role: null, roomCode: room, courseCode: '', studentName: name, view: 'tutor' };
  if (viewParam === 'pilot') return { role: null, roomCode: '', courseCode: '', studentName: name, view: 'pilot', shareToken: (params.get('s') || '').trim() || undefined };
  if (viewParam === 'review') return { role: null, roomCode: '', courseCode: '', studentName: name, view: 'review', shareToken: (params.get('s') || '').trim() || undefined };
  if (viewParam === 'coverage') return { role: null, roomCode: '', courseCode: '', studentName: name, view: 'coverage', viewId: viewId || undefined };
  if (viewParam === 'exam') return { role: null, roomCode: '', courseCode: '', studentName: name, view: 'exam', viewId: viewId || undefined };
  if (viewParam === 'lab') {
    return { role: null, roomCode: '', courseCode: '', studentName: name, view: 'lab', viewId: viewId || undefined };
  }

  if (roleParam === 'teacher' && room) {
    return {
      role: 'teacher',
      roomCode: room,
      courseCode,
      studentName: tr('Teacher'),
      teacherToken: getTeacherToken(room),
    };
  }

  if (roleParam === 'student' && room) {
    return {
      role: 'student',
      roomCode: room,
      courseCode,
      studentName: name,
    };
  }

  return {
    role: null,
    roomCode: room,
    courseCode,
    studentName: name,
  };
}

export default function App() {
  return (
    <Suspense
      fallback={
        <div role="status" className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          {tr('Loading…')}
        </div>
      }
    >
      <Screens />
    </Suspense>
  );
}

function Screens() {
  const [clientId] = useState(getOrCreateTabClientId);
  const [route, setRoute] = useState<RouteState>(readRouteFromUrl);

  useEffect(() => {
    const onPop = () => setRoute(readRouteFromUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (next: RouteState, pushQuery: string) => {
    window.history.pushState({}, '', pushQuery);
    setRoute(next);
  };

  const goHome = () => navigate({ role: null, roomCode: '', courseCode: '', studentName: '' }, '/');

  const openLab = (id: string) =>
    navigate({ role: null, roomCode: '', courseCode: '', studentName: '', view: 'lab', viewId: id }, `/?view=lab&id=${encodeURIComponent(id)}`);
  const enterLesson = (roomCode: string, token: string) => {
    setTeacherToken(roomCode, token);
    navigate({ role: 'teacher', roomCode, courseCode: '', studentName: tr('Teacher'), teacherToken: token }, `/?role=teacher&room=${encodeURIComponent(roomCode)}`);
  };

  if (route.view === 'exam') return <ExamPage onBack={() => navigate({ role: null, roomCode: '', courseCode: '', studentName: '' }, '/?tab=books')} />;

  if (route.view === 'tutor') return <TutorPage room={route.roomCode || undefined} onBack={() => navigate({ role: null, roomCode: '', courseCode: '', studentName: '' }, '/?tab=books')} />;

  if (route.view === 'coverage') return <CoveragePage id={route.viewId} onBack={() => navigate({ role: null, roomCode: '', courseCode: '', studentName: '' }, '/?tab=books')} />;
  if (route.view === 'pilot') return <PilotPage link={route.shareToken} onBack={goHome} />;
  if (route.view === 'review') return <ReviewPage link={route.shareToken} onBack={() => navigate({ role: null, roomCode: '', courseCode: '', studentName: '', view: 'coverage' }, '/?view=coverage')} />;
  if (route.view === 'class-exam') return <ClassExamPage id={route.viewId || ''} shareToken={route.shareToken || ''} onBack={goHome} />;
  if (route.view === 'marking') return <MarkingPage id={route.viewId || ''} link={route.shareToken || ''} />;

  if (route.view === 'lab') {
    return (
      <LabPage
        id={route.viewId}
        onOpen={openLab}
        onBack={() => navigate({ role: null, roomCode: '', courseCode: '', studentName: '' }, '/?tab=lab')}
        onCreatedRoom={enterLesson}
      />
    );
  }

  if (route.view === 'verify-email') {
    return <VerifyEmailPage token={route.viewId || ''} onDone={goHome} />;
  }

  if (route.view === 'recap' && route.viewId) {
    return (
      <PublicRecapPage
        recapId={route.viewId}
        shareToken={route.shareToken}
        onBackHome={goHome}
        onOpenHomework={(hwId) =>
          navigate(
            { role: null, roomCode: '', courseCode: '', studentName: '', view: 'homework', viewId: hwId, shareToken: route.shareToken },
            `/?view=homework&id=${encodeURIComponent(hwId)}${route.shareToken ? `&s=${encodeURIComponent(route.shareToken)}` : ''}`
          )
        }
      />
    );
  }

  if (route.view === 'homework' && route.viewId) {
    return <PublicHomeworkPage homeworkId={route.viewId} shareToken={route.shareToken} onBackHome={goHome} />;
  }

  if (route.view === 'study' && route.viewId) {
    return <StudentStudyLabView studySpaceId={route.viewId} onExit={goHome} />;
  }

  if (route.role === 'teacher' && route.roomCode) {
    return (
      <TeacherView
        roomCode={route.roomCode}
        clientId={clientId}
        teacherToken={route.teacherToken || getTeacherToken(route.roomCode) || ''}
        onExit={goHome}
      />
    );
  }

  if (route.role === 'student' && route.roomCode) {
    return (
      <StudentView
        roomCode={route.roomCode}
        clientId={clientId}
        studentName={route.studentName}
        onOpenStudySpace={(studySpaceId) =>
          navigate(
            {
              role: null,
              roomCode: '',
              courseCode: '',
              studentName: '',
              view: 'study',
              viewId: studySpaceId,
            },
            `/?view=study&id=${encodeURIComponent(studySpaceId)}`
          )
        }
        onExit={goHome}
      />
    );
  }

  return (
    <LandingPage
      initialRoomCode={route.roomCode}
      initialCourseCode={route.courseCode}
      onOpenStudySpace={(studySpaceId) => {
        navigate(
          {
            role: null,
            roomCode: '',
            courseCode: '',
            studentName: '',
            view: 'study',
            viewId: studySpaceId,
          },
          `/?view=study&id=${encodeURIComponent(studySpaceId)}`
        );
      }}
      onCreatedRoom={enterLesson}
      onOpenLab={openLab}
      onJoinStudent={(roomCode, studentName) => {
        navigate(
          { role: 'student', roomCode, courseCode: '', studentName },
          `/?role=student&room=${encodeURIComponent(roomCode)}&name=${encodeURIComponent(studentName)}`
        );
      }}
    />
  );
}

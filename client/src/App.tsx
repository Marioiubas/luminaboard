import React, { useEffect, useState } from 'react';
import { UserRole } from '@shared/types';
import { LandingPage } from './components/LandingPage';
import { PublicHomeworkPage } from './components/PublicHomeworkPage';
import { PublicRecapPage } from './components/PublicRecapPage';
import { StudentStudyLabView } from './components/StudentStudyLabView';
import { StudentView } from './components/StudentView';
import { TeacherView } from './components/TeacherView';
import { VerifyEmailPage } from './components/VerifyEmailPage';
import {
  getOrCreateTabClientId,
  getTeacherToken,
  setTeacherToken,
} from './utils/aiSettingsStorage';
import { t as tr } from './i18n';

interface RouteState {
  role: UserRole | null;
  roomCode: string;
  courseCode: string;
  studentName: string;
  teacherToken?: string;
  view?: 'recap' | 'homework' | 'study' | 'verify-email';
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

  if ((viewParam === 'recap' || viewParam === 'homework' || viewParam === 'study') && viewId) {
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
      onCreatedRoom={(roomCode, token) => {
        setTeacherToken(roomCode, token);
        navigate(
          { role: 'teacher', roomCode, courseCode: '', studentName: tr('Teacher'), teacherToken: token },
          `/?role=teacher&room=${encodeURIComponent(roomCode)}`
        );
      }}
      onJoinStudent={(roomCode, studentName) => {
        navigate(
          { role: 'student', roomCode, courseCode: '', studentName },
          `/?role=student&room=${encodeURIComponent(roomCode)}&name=${encodeURIComponent(studentName)}`
        );
      }}
    />
  );
}

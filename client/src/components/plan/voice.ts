import type { LessonPlan } from '@shared/lesson/plan';
import type { ClientWSMessage, VoiceAction } from '@shared/types';
import { t } from '../../i18n';

/** What Lumina does with the lesson plan: `did` for the receipt, or `say` when there is nothing to do. */
export function planByVoice(a: VoiceAction, plan: LessonPlan | null | undefined, send: (m: ClientWSMessage) => void, show: () => void): { did?: string; more?: string; undo?: () => void; say?: string } {
  const run = plan?.run;
  const act = a.planAct ?? 'make';
  if (act === 'make') {
    if (run) return { say: t('The plan is running. Stop it before you make another.') };
    send({ type: 'plan:make', ...(a.topic ? { topic: a.topic } : {}), ...(a.lessonMinutes ? { minutes: a.lessonMinutes } : {}) });
    show();
    return { did: t('Made a lesson plan'), more: t('Only you see it. Change it and start it when you like.'), undo: () => send(plan ? { type: 'plan:set', plan } : { type: 'plan:act', act: 'clear' }) };
  }
  if (!plan) return { say: t('There is no lesson plan yet. Ask for one first.') };
  if (act === 'start') {
    if (run) return { say: t('The plan is already running.') };
    send({ type: 'plan:act', act: 'start', ...(a.lessonMinutes ? { endsAt: Date.now() + a.lessonMinutes * 60_000 } : {}) });
    return { did: t('The lesson started'), more: plan.parts[0].title, undo: () => send({ type: 'plan:act', act: 'stop' }) };
  }
  if (!run) return { say: t('The plan has not started yet.') };
  if (act === 'stop') {
    send({ type: 'plan:act', act: 'stop' });
    return { did: t('Stopped the plan’s clock') };
  }
  if (act === 'next') {
    if (run.at >= plan.parts.length) return { say: t('All the parts are done.') };
    send({ type: 'plan:act', act: 'next' });
    return { did: t('On to the next part'), undo: () => send({ type: 'plan:act', act: 'back' }) };
  }
  if (!Object.keys(run.spent).length) return { say: t('This is the first part.') };
  send({ type: 'plan:act', act: 'back' });
  return { did: t('Back to the part before'), undo: () => send({ type: 'plan:act', act: 'next' }) };
}

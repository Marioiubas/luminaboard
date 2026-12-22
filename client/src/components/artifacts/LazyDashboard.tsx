/** The dashboard with its charts library, fetched when a dashboard is first shown. */
import React, { Suspense } from 'react';
import type { DashboardArtifactView as View } from './DashboardArtifactView';
import { lazyScreen } from '../../utils/lazyScreen';
import { t } from '../../i18n';

const Loaded = lazyScreen(() => import('./DashboardArtifactView').then((m) => ({ default: m.DashboardArtifactView })));

export const DashboardArtifactView: React.FC<React.ComponentProps<typeof View>> = (props) => (
  <Suspense fallback={<div className="flex h-40 items-center justify-center text-xs text-slate-500">{t('Loading…')}</div>}>
    <Loaded {...props} />
  </Suspense>
);

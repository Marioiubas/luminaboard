import React from 'react';
import { reportClientError } from '../utils/errorReporting';
import { t } from '../i18n';

interface State {
  failed: boolean;
}

/** If a screen crashes, show a way back instead of a blank page, and report it. */
export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportClientError('render', error.message, `${error.stack || ''}\n${info.componentStack || ''}`);
  }

  render(): React.ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">{t('Something went wrong on this screen')}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {t('Your classroom and board are saved on the server. Reload to pick up where you left off.')}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            {t('Reload')}
          </button>
        </div>
      </div>
    );
  }
}

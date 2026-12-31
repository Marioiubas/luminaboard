import React from 'react';
import ReactDOM from 'react-dom/client';
import 'katex/dist/katex.min.css';
import App from './App';
import { SavedNotice } from './components/SavedNotice';
import { ServerWaking } from './components/ServerWaking';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { installErrorReporting } from './utils/errorReporting';
import { installLanguageHeader } from './i18n';
import './index.css';

installErrorReporting();
installLanguageHeader();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
      <SavedNotice />
      <ServerWaking />
    </AppErrorBoundary>
  </React.StrictMode>
);

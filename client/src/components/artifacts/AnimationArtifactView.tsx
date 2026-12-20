import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimationArtifact } from '@shared/types';
import { Lock, Maximize2, Minimize2, RotateCcw, Sparkles, Target } from 'lucide-react';
import { t } from '../../i18n';

interface AnimationArtifactViewProps {
  artifact: AnimationArtifact;
  syncMode?: 'follow_teacher' | 'student_sandbox';
  syncedState?: Record<string, number | boolean>;
  canEditSync?: boolean;
  onSyncStateChange?: (next: Record<string, number | boolean>) => void;
  compact?: boolean;
}

function injectSyncBridge(html: string): string {
  const bridge = `<script>
(function(){
  var applyingRemote = false;
  function readSliders(){
    var out = {};
    var inputs = document.querySelectorAll('input[type="range"]');
    inputs.forEach(function(el, i){
      out[el.id || ('r_' + i)] = Number(el.value);
    });
    return out;
  }
  document.addEventListener('input', function(ev){
    if (applyingRemote) return;
    if (ev.target && ev.target.tagName === 'INPUT') {
      try { window.parent.postMessage({ type: 'lumina:sim_state', state: readSliders() }, '*'); } catch(e){}
    }
  });
  window.addEventListener('message', function(ev){
    if (!ev.data || ev.data.type !== 'lumina:apply_state' || !ev.data.state) return;
    applyingRemote = true;
    try {
      var inputs = document.querySelectorAll('input[type="range"]');
      inputs.forEach(function(el, i){
        var key = el.id || ('r_' + i);
        if (key in ev.data.state && Number(el.value) !== Number(ev.data.state[key])) {
          el.value = String(ev.data.state[key]);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    } finally {
      setTimeout(function(){ applyingRemote = false; }, 20);
    }
  });
})();
</script>`;
  if (html.includes('</body>')) {
    return html.replace('</body>', `${bridge}</body>`);
  }
  return `${html}\n${bridge}`;
}

export const AnimationArtifactView: React.FC<AnimationArtifactViewProps> = ({
  artifact,
  syncMode = 'follow_teacher',
  syncedState,
  canEditSync = true,
  onSyncStateChange,
  compact = false,
}) => {
  const [reloadKey, setReloadKey] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const bridgedHtml = useMemo(() => injectSyncBridge(artifact.htmlCode), [artifact.htmlCode]);

  // Listen to slider changes emitted from our sandboxed simulation iframe
  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      if (ev.data?.type === 'lumina:sim_state' && ev.data?.state) {
        if (canEditSync && syncMode === 'follow_teacher') {
          onSyncStateChange?.(ev.data.state as Record<string, number | boolean>);
        }
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [canEditSync, syncMode, onSyncStateChange]);

  // Push remote teacher slider state into student iframe when Follow Teacher is active
  useEffect(() => {
    if (!canEditSync && syncMode === 'follow_teacher' && syncedState) {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'lumina:apply_state', state: syncedState },
        '*'
      );
    }
  }, [canEditSync, syncMode, syncedState]);

  const isLockedToTeacher = !canEditSync && syncMode === 'follow_teacher';

  return (
    <div className={compact ? 'space-y-2 h-full flex flex-col' : 'space-y-4'}>
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-600 max-w-2xl">{artifact.description}</p>
          <div className="flex items-center gap-2">
            {isLockedToTeacher && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-1 text-[11px] font-bold text-indigo-800">
                <Lock className="w-3 h-3" />{' '}{t('Synced to Teacher')}
              </span>
            )}
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t('Reset Simulation')}
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              {expanded ? t('Compact') : t('Tall View')}
            </button>
          </div>
        </div>
      )}

      <div
        className={`rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 shadow-lg transition-all ${
          compact ? 'flex-1 min-h-[240px]' : expanded ? 'h-[560px]' : 'h-[430px]'
        }`}
      >
        <iframe
          ref={iframeRef}
          key={reloadKey}
          title={artifact.title}
          srcDoc={bridgedHtml}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          className="w-full h-full border-0"
        />
      </div>

      {!compact && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {artifact.learningGoals.length > 0 && (
            <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                <Target className="w-4 h-4 text-indigo-600" />
                {t('What to Observe')}
              </div>
              <ul className="space-y-1 text-xs text-indigo-900/90 list-disc pl-4">
                {artifact.learningGoals.map((goal, i) => (
                  <li key={i}>{goal}</li>
                ))}
              </ul>
            </div>
          )}

          {artifact.interactionHints.length > 0 && (
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-100 p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                {t('Try Interacting')}
              </div>
              <ul className="space-y-1 text-xs text-emerald-900/90 list-disc pl-4">
                {artifact.interactionHints.map((hint, i) => (
                  <li key={i}>{hint}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, QrCode, Wifi, X } from 'lucide-react';
import { t } from '../i18n';
import { Dialog } from './Dialog';

interface JoinRoomModalProps {
  roomCode: string;
  roomTitle: string;
  onClose: () => void;
}

export const JoinRoomModal: React.FC<JoinRoomModalProps> = ({ roomCode, roomTitle, onClose }) => {
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [useLan, setUseLan] = useState(true);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/server-info')
      .then((r) => r.json())
      .then((data: { primaryLanIp: string | null }) => {
        if (data.primaryLanIp) setLanIp(data.primaryLanIp);
      })
      .catch(() => {});
  }, []);

  const joinUrl = useMemo(() => {
    const { protocol, port, hostname } = window.location;
    const targetHost =
      useLan && lanIp && (hostname === 'localhost' || hostname === '127.0.0.1') ? lanIp : hostname;
    const portSuffix = port ? `:${port}` : '';
    return `${protocol}//${targetHost}${portSuffix}/?role=student&room=${encodeURIComponent(roomCode)}`;
  }, [roomCode, lanIp, useLan]);

  const localStudentTabUrl = `${window.location.origin}/?role=student&room=${encodeURIComponent(roomCode)}`;

  useEffect(() => {
    QRCode.toDataURL(joinUrl, { width: 220, margin: 1 })
      .then((url) => setQrUrl(url))
      .catch(() => {});
  }, [joinUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <Dialog onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{t('Invite Students to Class')}</h3>
              <p className="text-xs text-slate-500">{roomTitle}</p>
            </div>
          </div>
          <button aria-label={t('Close')}
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center space-y-5">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400">
              {t('Classroom Join Code')}
            </div>
            <div className="mt-1 font-mono text-5xl font-extrabold tracking-[0.22em] text-indigo-700 select-all">
              {roomCode}
            </div>
          </div>

          {qrUrl && (
            <div className="rounded-2xl border-2 border-indigo-100 bg-white p-3 shadow-sm">
              <img src={qrUrl} alt={t('QR code for room {roomCode}', { roomCode })} className="w-48 h-48" />
            </div>
          )}

          {lanIp && (
            <div className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
              <Wifi className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t('Classroom Wi-Fi IP:')}{' '}{lanIp}</span>
              <button
                type="button"
                onClick={() => setUseLan((v) => !v)}
                className="ml-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-indigo-700 shadow-sm"
              >
                {useLan ? t('Use localhost') : t('Use LAN IP')}
              </button>
            </div>
          )}

          <div className="w-full flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <input
              type="text"
              readOnly
              value={joinUrl}
              className="flex-1 bg-transparent text-xs font-mono text-slate-700 outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? t('Copied') : t('Copy')}
            </button>
          </div>

          <a
            href={localStudentTabUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-md hover:bg-indigo-700 transition-all"
          >
            <ExternalLink className="w-4 h-4" />
            {t('Open Student View in New Tab (Live Demo)')}
          </a>
        </div>
      </div>
    </Dialog>
  );
};

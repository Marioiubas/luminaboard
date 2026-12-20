import React, { useEffect, useRef, useState } from 'react';
import { ClientWSMessage, RoomState, UserRole } from '@shared/types';
import { Mic, MicOff, PhoneOff, Radio, ShieldCheck, Volume2 } from 'lucide-react';
import { fetchRtcConfig } from '../utils/authApi';
import { t as tr, tx } from '../i18n';

interface AudioConsentBannerProps {
  visible: boolean;
  onDismiss: () => void;
}

export const AudioConsentBanner: React.FC<AudioConsentBannerProps> = ({
  visible,
  onDismiss,
}) => {
  if (!visible) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
      <div className="flex items-center gap-2 min-w-0">
        <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700" />
        <span className="leading-snug">
          {tx('{aiClassroomListener} Spoken highlights and student questions are transcribed and summarized into your Study Pack notes.', { aiClassroomListener: <strong className="font-semibold text-amber-950">{tr('AI Classroom Listener Active:')}</strong> })}
        </span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="h-8 shrink-0 rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 shadow-surface transition hover:bg-amber-100"
      >
        {tr('Got it')}
      </button>
    </div>
  );
};

interface AudioRoomBarProps {
  room: RoomState;
  clientId: string;
  role: UserRole;
  lastRtcSignal: {
    fromClientId: string;
    fromName: string;
    data: unknown;
    ts: number;
  } | null;
  send: (msg: ClientWSMessage) => void;
}

export const AudioRoomBar: React.FC<AudioRoomBarProps> = ({
  room,
  clientId,
  lastRtcSignal,
  send,
}) => {
  const [joined, setJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [micWarning, setMicWarning] = useState<string | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Array<{ peerId: string; stream: MediaStream }>>([]);

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Record<string, RTCPeerConnection>>({});
  const iceServersRef = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);

  useEffect(() => {
    fetchRtcConfig()
      .then((cfg) => {
        if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
          iceServersRef.current = cfg.iceServers;
        }
      })
      .catch(() => {});
  }, []);

  const teardownPeer = (peerId: string) => {
    const pc = peersRef.current[peerId];
    if (pc) {
      pc.close();
      delete peersRef.current[peerId];
    }
    setRemoteStreams((prev) => prev.filter((s) => s.peerId !== peerId));
  };

  const leaveVoice = () => {
    send({ type: 'rtc:leave' });
    setJoined(false);
    Object.keys(peersRef.current).forEach(teardownPeer);
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
  };

  useEffect(() => {
    return () => {
      Object.keys(peersRef.current).forEach(teardownPeer);
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const ensurePeer = (peerId: string, initiator: boolean) => {
    if (peersRef.current[peerId]) return peersRef.current[peerId];
    const pc = new RTCPeerConnection({
      iceServers: iceServersRef.current,
    });
    peersRef.current[peerId] = pc;

    localStreamRef.current?.getTracks().forEach((track) => {
      pc.addTrack(track, localStreamRef.current!);
    });

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        send({
          type: 'rtc:signal',
          targetClientId: peerId,
          data: { candidate: ev.candidate },
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0];
      if (!stream) return;
      setRemoteStreams((prev) => {
        const filtered = prev.filter((p) => p.peerId !== peerId);
        return [...filtered, { peerId, stream }];
      });
    };

    if (initiator) {
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => {
          send({ type: 'rtc:signal', targetClientId: peerId, data: { sdp: offer } });
        })
        .catch(() => {});
    }

    return pc;
  };

  // Connect to newly joined participants deterministically (higher clientId initiates)
  useEffect(() => {
    if (!joined) return;
    const activeIds = new Set(room.audioParticipants.map((p) => p.clientId));
    for (const existingId of Object.keys(peersRef.current)) {
      if (!activeIds.has(existingId)) {
        teardownPeer(existingId);
      }
    }
    for (const p of room.audioParticipants) {
      if (p.clientId === clientId) continue;
      if (!peersRef.current[p.clientId] && clientId > p.clientId) {
        ensurePeer(p.clientId, true);
      }
    }
  }, [joined, room.audioParticipants, clientId]);

  useEffect(() => {
    if (!joined || !lastRtcSignal) return;
    const { fromClientId, data } = lastRtcSignal;
    if (!data || typeof data !== 'object') return;
    const payload = data as {
      sdp?: RTCSessionDescriptionInit;
      candidate?: RTCIceCandidateInit;
    };
    const pc = ensurePeer(fromClientId, false);
    if (payload.sdp) {
      pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
        .then(async () => {
          if (payload.sdp?.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            send({ type: 'rtc:signal', targetClientId: fromClientId, data: { sdp: answer } });
          }
        })
        .catch(() => {});
    } else if (payload.candidate) {
      pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
    }
  }, [lastRtcSignal, joined]);

  const joinVoice = async () => {
    setMicWarning(null);
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setMicWarning(
        tr('Microphone access requires HTTPS on remote hosts — joined audio room in listen-only mode.')
      );
      setJoined(true);
      setMuted(true);
      send({ type: 'rtc:join' });
      send({ type: 'rtc:mute', muted: true });
      return;
    }
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        localStreamRef.current = stream;
      } else {
        setMicWarning('Listen-only mode (no mic API available).');
      }
    } catch {
      setMicWarning(tr('Mic permission unavailable — joined audio room in listen-only mode.'));
    }
    setJoined(true);
    setMuted(false);
    send({ type: 'rtc:join' });
  };

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    send({ type: 'rtc:mute', muted: nextMuted });
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-1.5 text-xs text-slate-700 shadow-surface">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
          <Radio className="h-3.5 w-3.5" />
          <span>{tr('Live Voice')}</span>
        </span>
        {room.audioParticipants.length === 0 ? (
          <span className="text-xs font-medium text-slate-500">{tr('No one in voice yet')}</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {room.audioParticipants.map((p) => (
              <span
                key={p.clientId}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
              >
                <Volume2
                  className={`h-3.5 w-3.5 ${p.muted ? 'text-slate-400' : 'text-emerald-700'}`}
                />
                <span>{p.name}</span>
                {p.muted && <MicOff className="h-3 w-3 text-rose-600" />}
              </span>
            ))}
          </div>
        )}
        {micWarning && (
          <span className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
            {micWarning}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {!joined ? (
          <button
            type="button"
            onClick={() => void joinVoice()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white shadow-surface transition hover:bg-emerald-800"
          >
            <Mic className="h-3.5 w-3.5" />
            <span>{tr('Join Voice')}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={toggleMute}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                muted
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              {muted ? (
                <MicOff className="h-3.5 w-3.5 text-amber-700" />
              ) : (
                <Mic className="h-3.5 w-3.5 text-emerald-700" />
              )}
              <span>{muted ? tr('Unmute') : tr('Mute')}</span>
            </button>
            <button
              type="button"
              onClick={leaveVoice}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              <span>{tr('Leave')}</span>
            </button>
          </>
        )}
      </div>

      {remoteStreams.map((rs) => (
        <RemoteAudioPlayer key={rs.peerId} stream={rs.stream} />
      ))}
    </div>
  );
};

const RemoteAudioPlayer: React.FC<{ stream: MediaStream }> = ({ stream }) => {
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
    }
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline className="hidden" />;
};

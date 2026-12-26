'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/client/api';

export interface CallRoomProps {
  mode: 'host' | 'guest';
  kind: 'call' | 'video';
  roomId?: string;
  token?: string;
  onEnded?: (info?: { durationSec?: number; costInr?: number }) => void;
}

/**
 * Single WebRTC component for both browser calls (camera off) and video.
 * Signalling is polled via call_rooms endpoints.
 * Without TURN credentials configured, uses direct local connection and labels it honestly.
 */
export function CallRoom({ mode, kind, roomId, token, onEnded }: CallRoomProps) {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'ended' | 'error'>('idle');
  const [error, setError] = useState('');
  const [relayNote, setRelayNote] = useState('Local direct connection (no TURN relay configured).');
  const [seconds, setSeconds] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const appliedIceCount = useRef(0);
  const pollRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      if (timerRef.current) window.clearInterval(timerRef.current);
      pcRef.current?.close();
    };
  }, []);

  async function sendSignal(payload: Record<string, unknown>) {
    if (mode === 'host' && roomId) {
      return apiFetch<{ ok: boolean; durationSec?: number; costInr?: number }>(`/api/app/rooms/${roomId}`, {
        method: 'POST',
        body: payload,
      });
    }
    if (mode === 'guest' && token) {
      const res = await fetch(`/api/public/join/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return res.json();
    }
    return null;
  }

  async function pollSignal() {
    if (mode === 'host' && roomId) {
      return apiFetch<{
        offer?: RTCSessionDescriptionInit;
        answer?: RTCSessionDescriptionInit;
        guestIce?: RTCIceCandidateInit[];
        endedAt?: string | null;
      }>(`/api/app/rooms/${roomId}`);
    }
    if (mode === 'guest' && token) {
      const res = await fetch(`/api/public/join/${token}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Call link is invalid or expired.');
      return res.json();
    }
    return null;
  }

  async function start() {
    setStatus('connecting');
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: kind === 'video',
      });
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      pc.ontrack = (ev) => {
        if (remoteVideoRef.current && ev.streams[0]) {
          remoteVideoRef.current.srcObject = ev.streams[0];
        }
      };
      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void sendSignal({ ice: ev.candidate.toJSON() });
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setStatus('connected');
          if (!timerRef.current) {
            timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
          }
        }
      };

      if (mode === 'host') {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendSignal({ offer });
      }

      pollRef.current = window.setInterval(async () => {
        try {
          const data = await pollSignal();
          if (!data) return;
          if (data.relayOnly) setRelayNote('Relay-only TURN connection active.');
          if (data.endedAt) {
            await hangup(false);
            return;
          }
          if (mode === 'guest' && data.offer && !pc.currentRemoteDescription) {
            await pc.setRemoteDescription(data.offer);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendSignal({ answer });
          }
          if (mode === 'host' && data.answer && !pc.currentRemoteDescription) {
            await pc.setRemoteDescription(data.answer);
          }
          const iceList: RTCIceCandidateInit[] = (mode === 'host' ? data.guestIce : data.hostIce) ?? [];
          while (appliedIceCount.current < iceList.length) {
            const c = iceList[appliedIceCount.current++];
            if (c) await pc.addIceCandidate(c).catch(() => undefined);
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Signalling error.');
        }
      }, 1000);
    } catch (err) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Could not access microphone/camera.');
    }
  }

  async function hangup(notify = true) {
    if (pollRef.current) window.clearInterval(pollRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    pcRef.current?.getSenders().forEach((s) => s.track?.stop());
    pcRef.current?.close();
    pcRef.current = null;
    setStatus('ended');
    if (notify) {
      const res = await sendSignal({ action: 'end' });
      onEnded?.(res ?? undefined);
    } else {
      onEnded?.();
    }
  }

  return (
    <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-4 space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[var(--ink)]">
          {kind === 'video' ? 'Browser video call' : 'Browser audio call'} · {status}
        </span>
        <span className="font-mono-tabular text-[var(--muted)]">{seconds}s</span>
      </div>

      <p className="text-xs text-[var(--muted)]">{relayNote}</p>

      <div className={kind === 'video' ? 'grid grid-cols-2 gap-2' : 'hidden'}>
        <video ref={localVideoRef} autoPlay muted playsInline className="w-full rounded-[4px] bg-[var(--bg)]" />
        <video ref={remoteVideoRef} autoPlay playsInline className="w-full rounded-[4px] bg-[var(--bg)]" />
      </div>

      {kind === 'call' && (
        <>
          <video ref={localVideoRef} autoPlay muted playsInline className="hidden" />
          <video ref={remoteVideoRef} autoPlay playsInline className="hidden" />
        </>
      )}

      {error && <p className="text-xs text-[var(--blocked)]">{error}</p>}

      <div className="flex gap-2">
        {status === 'idle' || status === 'error' ? (
          <button
            type="button"
            onClick={start}
            className="h-10 px-4 rounded-[6px] bg-[var(--action)] text-white text-sm font-medium"
          >
            {mode === 'host' ? 'Start call' : 'Join call'}
          </button>
        ) : status !== 'ended' ? (
          <button
            type="button"
            onClick={() => hangup(true)}
            className="h-10 px-4 rounded-[6px] bg-[var(--blocked)] text-white text-sm font-medium"
          >
            End call
          </button>
        ) : (
          <span className="text-xs text-[var(--muted)]">Call ended.</span>
        )}
      </div>
    </div>
  );
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/client/api';

export interface CallRoomProps {
  mode: 'host' | 'guest';
  kind: 'call' | 'video';
  roomId?: string;
  token?: string;
  /** Host only: ring as soon as the panel opens. */
  autoStart?: boolean;
  onEnded?: () => void;
}
type Poll = { offer?: RTCSessionDescriptionInit | null; answer?: RTCSessionDescriptionInit | null; ice: RTCIceCandidateInit[]; ended: boolean; iceServers: RTCIceServer[]; relayOnly: boolean };
type Status = 'idle' | 'waiting' | 'connected' | 'ended' | 'error';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** One component for browser calls and video. A call is the same thing with the camera off. */
export function CallRoom({ mode, kind, roomId, token, autoStart, onEnded }: CallRoomProps) {
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [relay, setRelay] = useState<boolean | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const pc = useRef<RTCPeerConnection | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const remoteAudio = useRef<HTMLAudioElement>(null);
  const live = useRef(false);
  const started = useRef(false);

  const request = useCallback(async <T,>(body?: object): Promise<T> => {
    if (mode === 'host') return apiFetch<T>(`/api/app/rooms/${roomId}`, body ? { method: 'POST', body } : {});
    const res = await fetch(`/api/public/join/${token}`, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), cache: 'no-store' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message);
    return data as T;
  }, [mode, roomId, token]);

  const close = useCallback((next: Status) => {
    live.current = false;
    stream.current?.getTracks().forEach((t) => t.stop());
    pc.current?.close();
    pc.current = null;
    setStatus(next);
    if (next === 'ended') onEnded?.();
  }, [onEnded]);

  useEffect(() => () => { live.current = false; stream.current?.getTracks().forEach((t) => t.stop()); pc.current?.close(); }, []);
  useEffect(() => {
    if (status !== 'connected') return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [status]);

  const start = useCallback(async () => {
    if (started.current) return;
    started.current = true;
    setError('');
    setStatus('waiting');
    try {
      const first = await request<Poll>();
      if (first.ended) return close('ended');
      setRelay(first.relayOnly);
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' });
      if (localVideo.current) localVideo.current.srcObject = stream.current;
      const conn = new RTCPeerConnection({ iceServers: first.iceServers, iceTransportPolicy: first.relayOnly ? 'relay' : 'all' });
      pc.current = conn;
      live.current = true;
      stream.current.getTracks().forEach((t) => conn.addTrack(t, stream.current!));
      conn.ontrack = (e) => {
        const target = kind === 'video' ? remoteVideo.current : remoteAudio.current;
        if (target) { target.srcObject = e.streams[0]; void target.play().catch(() => undefined); }
      };
      conn.onconnectionstatechange = () => {
        if (conn.connectionState === 'connected') setStatus('connected');
        if (conn.connectionState === 'failed') { setError('The connection dropped. Start a new call.'); void request({ action: 'end' }).catch(() => undefined); close('error'); }
      };
      // Signals go out one at a time, so an address never arrives before the offer or answer it belongs to.
      let queue: Promise<unknown> = Promise.resolve();
      const post = (body: object) => (queue = queue.then(() => request(body)));
      conn.onicecandidate = (e) => { if (e.candidate) void post({ ice: e.candidate.toJSON() }).catch(() => undefined); };

      if (mode === 'host') {
        const offer = await conn.createOffer();
        const sent = post({ offer: { type: offer.type, sdp: offer.sdp } });
        await conn.setLocalDescription(offer);
        await sent;
      }
      let applied = 0;
      while (live.current) {
        const p = await request<Poll>();
        if (!live.current) return;
        if (p.ended) return close('ended');
        const remote = mode === 'host' ? p.answer : p.offer;
        if (remote && !conn.remoteDescription) {
          await conn.setRemoteDescription(remote);
          if (mode === 'guest') {
            const answer = await conn.createAnswer();
            const sent = post({ answer: { type: answer.type, sdp: answer.sdp } });
            await conn.setLocalDescription(answer);
            await sent;
          }
        }
        if (conn.remoteDescription) for (; applied < p.ice.length; applied++) await conn.addIceCandidate(p.ice[applied]).catch(() => undefined);
        await new Promise((r) => setTimeout(r, conn.connectionState === 'connected' ? 2000 : 700));
      }
    } catch (e) {
      started.current = false;
      const denied = e instanceof DOMException;
      setError(denied ? `Allow the ${kind === 'video' ? 'camera and microphone' : 'microphone'} in your browser, then try again.` : e instanceof Error ? e.message : 'The call could not start.');
      close('error');
    }
  }, [close, kind, mode, request]);

  useEffect(() => { if (autoStart) void start(); }, [autoStart, start]);

  async function hangUp() {
    await request({ action: 'end' }).catch(() => undefined);
    close('ended');
  }
  function toggleMute() {
    stream.current?.getAudioTracks().forEach((t) => { t.enabled = muted; });
    setMuted(!muted);
  }

  const text = { idle: 'Ready', waiting: mode === 'host' ? 'Waiting for the student to tap the link' : 'Connecting', connected: 'Connected', ended: 'Call ended', error: 'Call failed' }[status];
  const button = 'h-10 px-4 rounded-[6px] text-sm font-medium transition-[background-color,transform] duration-150 active:scale-[0.97]';
  return (
    <section aria-label={kind === 'video' ? 'Video call' : 'Browser call'} className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-4 space-y-3">
      <div className="flex items-center justify-between text-sm">
        <span role="status" className="font-medium">{text}</span>
        <span className="font-mono-tabular text-[var(--muted)]">{clock(seconds)}</span>
      </div>
      {kind === 'video' ? (
        <div className="relative aspect-video bg-[var(--ink)] rounded-[4px] overflow-hidden">
          <video ref={remoteVideo} autoPlay playsInline className="w-full h-full object-cover" />
          <video ref={localVideo} autoPlay muted playsInline className="absolute bottom-2 right-2 w-1/4 rounded-[4px] border border-white/40" />
        </div>
      ) : <audio ref={remoteAudio} autoPlay />}
      {error && <p role="alert" className="text-sm text-[var(--blocked)]">{error}</p>}
      <div className="flex gap-2">
        {(status === 'idle' || status === 'error') && <button type="button" onClick={() => void start()} className={`${button} bg-[var(--action)] text-white`}>{mode === 'host' ? 'Start call' : 'Join call'}</button>}
        {(status === 'waiting' || status === 'connected') && <>
          <button type="button" onClick={() => void hangUp()} className={`${button} bg-[var(--blocked)] text-white`}>End call</button>
          {status === 'connected' && <button type="button" onClick={toggleMute} aria-pressed={muted} className={`${button} border border-[var(--line)]`}>{muted ? 'Unmute' : 'Mute'}</button>}
        </>}
      </div>
      {relay !== null && <p className="text-xs text-[var(--muted)]">{relay ? 'Private relay: neither side can see the other’s address.' : 'Direct connection: no relay is set up on this server.'}</p>}
    </section>
  );
}

// src/components/Booking/JobCall.js
//
// In-app voice call between the customer and the mechanic on a job, so neither
// needs the other's phone number. Audio goes peer to peer (WebRTC); the server
// only passes the connection messages (socket events call:*).

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Phone, PhoneOff, Mic, MicOff, MessageCircle, X } from 'lucide-react';
import api from '../../services/apiService';
import { emit, getSocket, joinServiceRoom } from '../../services/realtime';
import { translate, useT } from '../../i18n';
import './JobCall.scss';

const RING_TIMEOUT_MS = 45_000;
const CONNECT_TIMEOUT_MS = 20_000; // strict mobile networks can leave a call connecting forever
const NO_CONNECTION = 'The call couldn’t connect on this network.';
let iceCache = null;
const iceServers = async () => {
  if (iceCache) return iceCache;
  try { iceCache = (await api.get('/calls/config')).data.iceServers; } catch { iceCache = [{ urls: 'stun:stun.l.google.com:19302' }]; }
  return iceCache;
};

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const JobCall = ({ serviceId, otherName = 'them', className = '', iconOnly = false, onChat }) => {
  // idle | calling | ringing | connecting | in-call | ended
  const [state, setState] = useState('idle');
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false); // didn't get through: offer to try again or chat
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const pc = useRef(null);
  const local = useRef(null);
  const audio = useRef(null);
  const pendingOffer = useRef(null);
  const pendingIce = useRef([]);
  const ringTimer = useRef(null);
  const connectTimer = useRef(null);
  const closeTimer = useRef(null);
  const tick = useRef(null);
  const stateRef = useRef('idle');
  stateRef.current = state;

  const cleanup = useCallback((finalNote = '', didFail = false) => {
    clearTimeout(ringTimer.current);
    clearTimeout(connectTimer.current);
    clearInterval(tick.current);
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    if (pc.current) { pc.current.onicecandidate = null; pc.current.ontrack = null; pc.current.close(); }
    pc.current = null;
    pendingOffer.current = null;
    pendingIce.current = [];
    setMuted(false);
    setNote(finalNote);
    setFailed(didFail);
    setState(finalNote ? 'ended' : 'idle');
    clearTimeout(closeTimer.current);
    if (finalNote && !didFail) closeTimer.current = setTimeout(() => setState((s) => (s === 'ended' ? 'idle' : s)), 2500);
  }, []);

  const hangUp = useCallback((reason = 'hangup', finalNote = 'Call ended', didFail = false) => {
    if (stateRef.current !== 'idle' && stateRef.current !== 'ended') emit('call:end', { serviceId, reason });
    cleanup(finalNote, didFail);
  }, [serviceId, cleanup]);

  const waitForConnection = useCallback(() => {
    clearTimeout(connectTimer.current);
    connectTimer.current = setTimeout(() => hangUp('failed', NO_CONNECTION, true), CONNECT_TIMEOUT_MS);
  }, [hangUp]);

  const setupPeer = async () => {
    const peer = new RTCPeerConnection({ iceServers: await iceServers() });
    peer.onicecandidate = (e) => e.candidate && emit('call:ice', { serviceId, candidate: e.candidate.toJSON() });
    peer.ontrack = (e) => { if (audio.current) audio.current.srcObject = e.streams[0] || new MediaStream([e.track]); };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') clearTimeout(connectTimer.current);
      if (peer.connectionState === 'connected' && stateRef.current !== 'in-call') {
        setState('in-call');
        setSeconds(0);
        tick.current = setInterval(() => setSeconds((n) => n + 1), 1000);
      }
      if (peer.connectionState === 'failed') hangUp('failed', NO_CONNECTION, true);
    };
    local.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    local.current.getTracks().forEach((t) => peer.addTrack(t, local.current));
    pc.current = peer;
    return peer;
  };

  const call = async () => {
    clearTimeout(closeTimer.current);
    setNote('');
    setState('calling');
    try {
      emit('join-service-room', String(serviceId));
      const peer = await setupPeer();
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      emit('call:offer', { serviceId, sdp: peer.localDescription.toJSON() });
      ringTimer.current = setTimeout(() => hangUp('timeout', translate('{name} didn’t answer', { name: otherName }), true), RING_TIMEOUT_MS);
    } catch (e) {
      cleanup(e?.name === 'NotAllowedError' ? 'Allow the microphone to make calls.' : 'Couldn’t start the call.');
    }
  };

  const answer = async () => {
    const offer = pendingOffer.current;
    if (!offer) return;
    clearTimeout(ringTimer.current);
    setState('connecting');
    waitForConnection();
    try {
      const peer = await setupPeer();
      await peer.setRemoteDescription(offer);
      for (const c of pendingIce.current) await peer.addIceCandidate(c).catch(() => {});
      pendingIce.current = [];
      const ans = await peer.createAnswer();
      await peer.setLocalDescription(ans);
      emit('call:answer', { serviceId, sdp: peer.localDescription.toJSON() });
    } catch (e) {
      hangUp('failed', e?.name === 'NotAllowedError' ? 'Allow the microphone to answer calls.' : 'Couldn’t answer the call.');
    }
  };

  const toggleMute = () => {
    const track = local.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMuted(!track.enabled);
  };

  // Signalling from the other side.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const leave = joinServiceRoom(serviceId);
    const mine = (d) => d && String(d.serviceId) === String(serviceId);
    const onIncoming = (d) => {
      if (!mine(d)) return;
      if (stateRef.current !== 'idle' && stateRef.current !== 'ended') { emit('call:end', { serviceId, reason: 'busy' }); return; }
      clearTimeout(closeTimer.current);
      pendingOffer.current = d.sdp;
      pendingIce.current = [];
      setNote('');
      setState('ringing');
      ringTimer.current = setTimeout(() => cleanup('Missed call'), RING_TIMEOUT_MS);
    };
    const onAnswered = async (d) => {
      if (!mine(d) || !pc.current) return;
      clearTimeout(ringTimer.current);
      setState('connecting');
      waitForConnection();
      await pc.current.setRemoteDescription(d.sdp).catch(() => hangUp('failed', NO_CONNECTION, true));
    };
    const onIce = async (d) => {
      if (!mine(d) || !d.candidate) return;
      if (pc.current?.remoteDescription) await pc.current.addIceCandidate(d.candidate).catch(() => {});
      else pendingIce.current.push(d.candidate);
    };
    const onEnded = (d) => {
      if (!mine(d)) return;
      const msg = { declined: translate('{name} declined', { name: otherName }), busy: translate('{name} is on another call', { name: otherName }), timeout: 'Missed call', failed: 'The call dropped' }[d.reason] || 'Call ended';
      cleanup(msg, d.reason === 'failed' || d.reason === 'busy');
    };
    socket.on('call:incoming', onIncoming);
    socket.on('call:answered', onAnswered);
    socket.on('call:ice', onIce);
    socket.on('call:ended', onEnded);
    return () => {
      socket.off('call:incoming', onIncoming);
      socket.off('call:answered', onAnswered);
      socket.off('call:ice', onIce);
      socket.off('call:ended', onEnded);
      leave();
    };
  }, [serviceId, otherName, cleanup, hangUp, waitForConnection]);

  // Hang up if the page closes mid-call.
  useEffect(() => () => { if (stateRef.current !== 'idle') { emit('call:end', { serviceId, reason: 'hangup' }); } cleanup(); }, [serviceId, cleanup]);

  const t = useT();
  const supported = typeof window !== 'undefined' && !!(window.RTCPeerConnection && navigator.mediaDevices?.getUserMedia);
  if (!supported) return null;

  const overlay = state !== 'idle' && (
    <div className="job-call" role="dialog" aria-live="assertive" aria-label={t('Call with {name}', { name: otherName })}>
      <div className="job-call__card">
        <span className={`job-call__avatar ${state === 'calling' || state === 'ringing' ? 'is-ringing' : ''}`}><Phone size={28} /></span>
        <strong>{otherName}</strong>
        <span className="job-call__status">
          {state === 'calling' && t('Calling…')}
          {state === 'ringing' && t('Incoming call')}
          {state === 'connecting' && t('Connecting…')}
          {state === 'in-call' && fmt(seconds)}
          {state === 'ended' && t(note)}
        </span>
        {state === 'ended' && failed && (
          <div className="job-call__fallback">
            {onChat && <button type="button" className="is-main" onClick={() => { cleanup(); onChat(); }}><MessageCircle size={18} /> {t('Send a message')}</button>}
            <button type="button" onClick={call}><Phone size={18} /> {t('Call again')}</button>
            <button type="button" onClick={() => cleanup()}><X size={18} /> {t('Close')}</button>
          </div>
        )}
        {state !== 'ended' && (
          <div className="job-call__actions">
            {state === 'ringing' ? (
              <>
                <button type="button" className="job-call__btn is-red" onClick={() => hangUp('declined', 'Declined')} aria-label={t('Decline')}><PhoneOff size={24} /></button>
                <button type="button" className="job-call__btn is-green" onClick={answer} aria-label={t('Answer')}><Phone size={24} /></button>
              </>
            ) : (
              <>
                <button type="button" className={`job-call__btn ${muted ? 'is-on' : ''}`} onClick={toggleMute} disabled={state !== 'in-call'} aria-label={muted ? t('Unmute') : t('Mute')} aria-pressed={muted}>
                  {muted ? <MicOff size={22} /> : <Mic size={22} />}
                </button>
                <button type="button" className="job-call__btn is-red" onClick={() => hangUp()} aria-label={t('Hang up')}><PhoneOff size={24} /></button>
              </>
            )}
          </div>
        )}
      </div>
      <audio ref={audio} autoPlay playsInline />
    </div>
  );

  return (
    <>
      <button type="button" className={className || 'job-call__start'} onClick={call} disabled={state !== 'idle'} aria-label={t('Call {name} in the app', { name: otherName })}>
        <Phone size={18} />{iconOnly ? null : <span>{t('Call')}</span>}
      </button>
      {overlay && createPortal(overlay, document.body)}
    </>
  );
};

export default JobCall;

// src/components/Booking/JobChat.js
// Live chat between the customer and the mechanic on one job (Socket.io).
// The server keeps the messages, so nothing is lost while the other person's app is closed.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Send, X, Mic, Square, Trash2, Loader2 } from 'lucide-react';
import { bookingService } from '../../services/bookingService';
import { customerService } from '../../services/customerService';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { emit, useRealtime } from '../../services/realtime';
import { useT } from '../../i18n';
import './JobChat.scss';

const QUICK = {
  customer: ["I'm next to the car", 'How long will you be?', 'Please call me'],
  mechanic: ["I'm on my way", "I've arrived", 'Can you share a landmark?'],
};

// Ready to type on a computer; on a phone it would push the keyboard up over the messages.
const HAS_KEYBOARD = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;

const MAX_SECONDS = 120;
const canRecord = () => typeof window !== 'undefined' && !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

// Tap to record, tap again to send. Uses whatever audio format the browser records.
const useVoiceRecorder = (onDone) => {
  const [state, setState] = useState('idle'); // idle | recording | sending
  const [seconds, setSeconds] = useState(0);
  const rec = useRef(null);
  const timer = useRef(null);
  const cancelled = useRef(false);

  const stopTracks = () => rec.current?.stream?.getTracks().forEach((t) => t.stop());
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) => window.MediaRecorder.isTypeSupported?.(t));
      const mr = new window.MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks = [];
      const startedAt = Date.now();
      cancelled.current = false;
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = async () => {
        clearInterval(timer.current);
        stopTracks();
        const duration = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        if (cancelled.current || !chunks.length) { setState('idle'); return; }
        setState('sending');
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        const ext = /mp4/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
        try { await onDone(new File([blob], `voice.${ext}`, { type: blob.type }), Math.min(duration, MAX_SECONDS)); } finally { setState('idle'); }
      };
      rec.current = mr;
      mr.start();
      setSeconds(0);
      setState('recording');
      timer.current = setInterval(() => setSeconds((n) => {
        if (n + 1 >= MAX_SECONDS) mr.state === 'recording' && mr.stop();
        return n + 1;
      }), 1000);
    } catch (e) {
      setState('idle');
      throw new Error('Allow the microphone to send voice messages.');
    }
  };
  const stop = () => rec.current?.state === 'recording' && rec.current.stop();
  const cancel = () => { cancelled.current = true; stop(); };
  useEffect(() => () => { clearInterval(timer.current); stopTracks(); }, []);
  return { state, seconds, start, stop, cancel };
};

const JobChat = ({ serviceId, selfId, role, otherName, open, onClose, onUnread }) => {
  const t = useT();
  const [messages, setMessages] = useState([]);
  const readKey = `mechaspare-chat-read-${serviceId}`;
  const [text, setText] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const listRef = useRef(null);
  const voice = useVoiceRecorder(async (file, duration) => {
    try {
      const { url } = await customerService.upload('voice-note', file);
      emit('chat-message', { serviceId, voice: { url, duration } });
    } catch (e) {
      setVoiceError(e.message || 'Could not send the voice message');
    }
  });

  const isMine = useCallback((m) => String(m.senderId) === String(selfId), [selfId]);
  const load = useCallback(async () => {
    const list = await bookingService.messages(serviceId).catch(() => null);
    if (list) setMessages((now) => [...list, ...now.filter((m) => !list.some((x) => x._id === m._id))].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)));
  }, [serviceId]);
  useEffect(() => { load(); }, [load]);
  useRealtime('connect', load); // whatever came while the connection was down

  // What this person has already looked at, kept on this device.
  const last = messages[messages.length - 1]?.timestamp;
  useEffect(() => {
    if (open && last) localStorage.setItem(readKey, new Date(last).toISOString());
    const read = new Date(localStorage.getItem(readKey) || 0);
    if (onUnread) onUnread(open ? 0 : messages.filter((m) => !isMine(m) && new Date(m.timestamp) > read).length);
  }, [open, last, messages, isMine, readKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; }, [open, messages]);

  useRealtime('new-message', (m) => {
    if (!m || String(m.serviceId) !== String(serviceId)) return;
    setMessages((list) => (list.some((x) => x._id === m._id) ? list : [...list, m]));
  });

  const send = (body) => {
    const message = (body ?? text).trim();
    if (!message) return;
    emit('chat-message', { serviceId, message });
    setText('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          className="job-chat"
          role="dialog"
          aria-label={t('Chat with {name}', { name: otherName })}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.2 }}
        >
          <header className="job-chat__head">
            <strong>{otherName}</strong>
            <button type="button" onClick={onClose} aria-label={t('Close chat')}><X size={18} /></button>
          </header>
          <div className="job-chat__list" ref={listRef}>
            {messages.length === 0 && <p className="job-chat__empty">{t('Messages you send here go straight to {name}.', { name: otherName })}</p>}
            {messages.map((m) => {
              const mine = isMine(m);
              return (
                <div key={m._id} className={`job-chat__msg ${mine ? 'is-mine' : ''}`}>
                  {m.voice ? (
                    <audio className="job-chat__voice" controls preload="none" src={resolveAssetUrl(m.voice.url)} aria-label={t('Voice message, {n} seconds', { n: m.voice.duration })} />
                  ) : <span>{m.message}</span>}
                  <time>{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                </div>
              );
            })}
          </div>
          <div className="job-chat__quick">
            {(QUICK[role] || []).map((q) => <button type="button" key={q} onClick={() => send(t(q))}>{t(q)}</button>)}
          </div>
          {voiceError && <p className="job-chat__error" role="alert">{t(voiceError)}</p>}
          {voice.state === 'recording' ? (
            <div className="job-chat__recording" role="status">
              <button type="button" onClick={voice.cancel} aria-label={t('Delete recording')}><Trash2 size={18} /></button>
              <span className="job-chat__rec-dot" />
              <span>{`${Math.floor(voice.seconds / 60)}:${String(voice.seconds % 60).padStart(2, '0')}`}</span>
              <button type="button" className="job-chat__rec-send" onClick={voice.stop} aria-label={t('Stop and send')}><Square size={16} /> {t('Send')}</button>
            </div>
          ) : (
            <form className="job-chat__form" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Write a message')} aria-label={t('Message')} maxLength={500} autoFocus={HAS_KEYBOARD} />
              {!text.trim() && canRecord() ? (
                <button type="button" aria-label={t('Record a voice message')} disabled={voice.state === 'sending'} onClick={() => { setVoiceError(''); voice.start().catch((e) => setVoiceError(e.message)); }}>
                  {voice.state === 'sending' ? <Loader2 className="spin" size={18} /> : <Mic size={18} />}
                </button>
              ) : (
                <button type="submit" aria-label={t('Send')} disabled={!text.trim()}><Send size={18} /></button>
              )}
            </form>
          )}
        </motion.section>
      )}
    </AnimatePresence>
  );
};

export default JobChat;

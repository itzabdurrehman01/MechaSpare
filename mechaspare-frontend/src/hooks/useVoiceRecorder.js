// src/hooks/useVoiceRecorder.js
// Tap to record, tap again to finish. Uses whatever audio format the browser records.
import { useEffect, useRef, useState } from 'react';

const MAX_SECONDS = 120;
export const canRecord = () => typeof window !== 'undefined' && !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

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

export default useVoiceRecorder;

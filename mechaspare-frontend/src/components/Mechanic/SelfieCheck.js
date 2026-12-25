// src/components/Mechanic/SelfieCheck.js
// A photo of the mechanic taken now, doing something we pick at that moment.
// Our team compares it with their CNIC.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Camera, CircleX, Clock3, Loader2, ScanFace } from 'lucide-react';
import { docsService } from '../../services/docsService';
import { shrink } from '../Booking/PhotoPicker';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';
import './SelfieCheck.scss';

const dayOf = (d) => new Date(d).toLocaleDateString('en-PK', { weekday: 'long', day: 'numeric', month: 'long' });

/** One line above the requests when a selfie is due, with the way to take it. */
export const SelfieNotice = ({ className = '' }) => {
  const t = useT();
  const [state, setState] = useState(null);
  useEffect(() => { docsService.selfie().then(setState).catch(() => {}); }, []);
  const soon = state?.dueAt && new Date(state.dueAt) - Date.now() < 2 * 86400_000 && state.status !== 'pending';
  if (!state?.blocked && !soon) return null;
  return <div className={className} role="status">{state.blocked ? t(state.blocked) : t('Your next selfie check is due by {day}.', { day: dayOf(state.dueAt) })} <Link to="/mechanic/profile#selfie">{t('Take my selfie')}</Link></div>;
};

const SelfieCheck = ({ onChange }) => {
  const t = useT();
  const { showToast } = useToast();
  const [state, setState] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const video = useRef(null);
  const stream = useRef(null);
  const file = useRef(null);

  const update = useCallback((s) => { setState(s); onChange?.(s); }, [onChange]);
  useEffect(() => { docsService.selfie().then(update).catch(() => update({ status: 'none' })); }, [update]);
  const stop = () => { stream.current?.getTracks().forEach((x) => x.stop()); stream.current = null; setCamera(false); };
  useEffect(() => () => stream.current?.getTracks().forEach((x) => x.stop()), []);
  useEffect(() => { if (camera && video.current) { video.current.srcObject = stream.current; video.current.play?.().catch(() => {}); } }, [camera]);

  const start = async () => {
    setBusy(true);
    try {
      const { prompt: text } = await docsService.selfiePrompt();
      setPrompt(text);
      try {
        stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } } });
        setCamera(true);
      } catch { setCamera(false); } // no camera here: the phone's own camera app is used
    } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  const send = async (photo) => {
    if (!photo) return;
    setBusy(true);
    try {
      update(await docsService.sendSelfie(await shrink(photo)));
      stop();
      setPrompt('');
      showToast('Selfie sent. Our team will compare it with your CNIC.', 'success');
    } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  const snap = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const canvas = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight });
    canvas.getContext('2d').drawImage(v, 0, 0);
    canvas.toBlob((blob) => blob && send(new File([blob], 'selfie.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.88);
  };

  if (!state) return <p>{t('Loading…')}</p>;
  const [Icon, title, text] = {
    none: [ScanFace, 'Take a selfie', 'We compare it with your CNIC, so customers know who is coming.'],
    pending: [Clock3, 'We’re checking your selfie', 'You don’t need to do anything.'],
    approved: [BadgeCheck, 'Your selfie matches', ''],
    rejected: [CircleX, 'Take your selfie again', ''],
  }[state.status];
  return (
    <section className={`selfie is-${state.status}`} id="selfie">
      <div className="selfie__state">
        <Icon size={26} aria-hidden="true" />
        <div>
          <strong>{t(title)}</strong>
          {text && <span>{t(text)}</span>}
          {state.note && <span>{state.note}</span>}
          {state.blocked ? <span>{t(state.blocked)}</span> : state.dueAt && state.status !== 'pending' && <span>{t('Next selfie check by {day}.', { day: dayOf(state.dueAt) })}</span>}
        </div>
      </div>
      {prompt ? (
        <div className="selfie__take">
          <p role="status"><strong>{t(prompt)}</strong> {t('Look at the camera, in good light, without a cap or sunglasses.')}</p>
          {camera && <video ref={video} muted playsInline aria-label={t('Camera')} />}
          <div className="selfie__buttons">
            {camera
              ? <button type="button" className="selfie__main" onClick={snap} disabled={busy}>{busy ? <Loader2 className="spin" size={18} /> : <Camera size={18} aria-hidden="true" />} {t('Take the photo')}</button>
              : <button type="button" className="selfie__main" onClick={() => file.current?.click()} disabled={busy}>{busy ? <Loader2 className="spin" size={18} /> : <Camera size={18} aria-hidden="true" />} {t('Open the camera')}</button>}
            <button type="button" onClick={() => { stop(); setPrompt(''); }} disabled={busy}>{t('Close')}</button>
          </div>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" capture="user" hidden aria-label={t('Selfie')} onChange={(e) => { send(e.target.files[0]); e.target.value = ''; }} />
        </div>
      ) : state.status !== 'pending' && (
        <button type="button" className={state.status === 'approved' && !state.blocked ? '' : 'selfie__main'} onClick={start} disabled={busy}>{busy ? <Loader2 className="spin" size={18} /> : <Camera size={18} aria-hidden="true" />} {t(state.status === 'approved' ? 'Take a new selfie' : 'Take my selfie')}</button>
      )}
    </section>
  );
};

export default SelfieCheck;

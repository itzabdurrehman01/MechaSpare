// src/components/Admin/SelfieReview.js — compare a mechanic's selfie with their CNIC.
import React, { useCallback, useEffect, useState } from 'react';
import { docsService } from '../../services/docsService';
import { useToast } from '../../contexts/ToastContext';
import { useAdminStore } from '../../stores/adminStore';
import { ReasonForm, day } from './AdminBits';

const Photo = ({ photoKey, label }) => {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!photoKey) return undefined;
    let url = ''; let live = true;
    docsService.photo(photoKey).then((u) => { url = u; if (live) setSrc(u); else URL.revokeObjectURL(u); }).catch(() => {});
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [photoKey]);
  return <figure>{src ? <img src={src} alt={label} /> : <span className="adm-selfie__blank">{photoKey ? 'Loading…' : 'Not uploaded'}</span>}<figcaption>{label}</figcaption></figure>;
};

/** s = { _id, key, prompt, status, note, takenAt } */
export const SelfieCompare = ({ mechanicId, s, cnic, before, onDone }) => {
  const { showToast } = useToast();
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const review = async (status, note) => {
    setBusy(true);
    try { onDone(await docsService.reviewSelfie(mechanicId, s._id, status, note)); setRejecting(false); } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="adm-selfie">
      <div className="adm-selfie__photos"><Photo photoKey={s.key} label="Selfie" /><Photo photoKey={cnic} label="CNIC" />{before && <Photo photoKey={before} label="Selfie before" />}</div>
      <p className="adm-note">Taken {day(s.takenAt)}. We asked them to: {s.prompt.charAt(0).toLowerCase() + s.prompt.slice(1)}.{s.status === 'approved' ? ' You approved it.' : s.status === 'rejected' ? ` You rejected it${s.note ? `: ${s.note}` : ''}.` : ' Check that they did it, and that it’s the same face.'}</p>
      {rejecting ? <ReasonForm label="What’s wrong with it? The mechanic will see this." initial="Your face isn’t clear. Please take it again in better light." confirm="Reject selfie" busy={busy} onConfirm={(note) => review('rejected', note)} onCancel={() => setRejecting(false)} /> : (
        <div className="adm-actions">
          {s.status !== 'approved' && <button type="button" className="adm-btn adm-btn--main" disabled={busy} onClick={() => review('approved')}>Same person</button>}
          {s.status !== 'rejected' && <button type="button" className="adm-btn" disabled={busy} onClick={() => setRejecting(true)}>Reject selfie</button>}
        </div>
      )}
    </div>
  );
};

/** Selfie checks from mechanics who already work. */
export const SelfieQueue = () => {
  const [list, setList] = useState([]);
  const refresh = useAdminStore((s) => s.refresh);
  const load = useCallback(() => docsService.selfies().then(setList).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  return list.map((s) => (
    <section key={s._id} className="adm-alert">
      <h2>Is this {s.name}?</h2>
      <SelfieCompare mechanicId={s.mechanic} s={{ ...s, status: 'pending' }} cnic={s.cnic} before={s.before} onDone={() => { load(); refresh(); }} />
    </section>
  ));
};

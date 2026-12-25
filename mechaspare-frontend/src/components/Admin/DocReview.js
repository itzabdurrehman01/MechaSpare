// src/components/Admin/DocReview.js
// Admin: view a mechanic's ID documents and approve or reject each one.
import React, { useEffect, useState } from 'react';
import { BadgeCheck, Check, CircleX, Clock3, Eye, FileQuestion, X } from 'lucide-react';
import { docsService, DOC_LABELS } from '../../services/docsService';
import { useToast } from '../../contexts/ToastContext';
import { ReasonForm } from './AdminBits';
import { SelfieCompare } from './SelfieReview';

const STATE = {
  approved: [BadgeCheck, 'Approved'],
  rejected: [CircleX, 'Rejected'],
  missing: [FileQuestion, 'Not uploaded'],
};

const DocReview = ({ mechanicId }) => {
  const { showToast } = useToast();
  const [docs, setDocs] = useState(null);
  const [selfie, setSelfie] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { docsService.selfieOf(mechanicId).then(setSelfie).catch(() => {}); }, [mechanicId]);
  useEffect(() => { docsService.forMechanic(mechanicId).then((d) => setDocs(d.documents)).catch(() => setDocs(false)); }, [mechanicId]);

  const review = async (d, status, note) => {
    setBusy(true);
    try {
      const r = await docsService.review(mechanicId, d._id, status, note);
      setDocs(r.documents);
      setRejecting(null);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (docs === null) return <p className="adm-note">Loading documents…</p>;
  if (docs === false) return <p className="adm-note">Couldn’t load the documents. Refresh the page to try again.</p>;
  return (
    <>
    {selfie ? <SelfieCompare mechanicId={mechanicId} s={selfie} cnic={docs.find((d) => d.type === 'cnic_front')?.key} onDone={setSelfie} /> : <p className="adm-note">No selfie yet.</p>}
    <ul className="adm-docs">
      {docs.map((d) => {
        const [Icon, text] = !d.key ? STATE.missing : STATE[d.status] || [Clock3, 'To check'];
        const name = DOC_LABELS[d.type];
        return (
          <li key={d.type} className={`adm-doc is-${d.key ? d.status : 'missing'}`}>
            <Icon size={18} aria-hidden="true" />
            <div><strong>{name}</strong><span>{text}{d.status === 'rejected' && d.note ? `: ${d.note}` : ''}</span></div>
            {d.key && (
              <div className="adm-doc__do">
                <button type="button" onClick={() => docsService.open(d.key).catch((e) => showToast(e.message, 'error'))} aria-label={`View ${name}`} title="View"><Eye size={17} /></button>
                {d.status !== 'approved' && <button type="button" className="is-yes" disabled={busy} onClick={() => review(d, 'approved')} aria-label={`Approve ${name}`} title="Approve"><Check size={17} /></button>}
                {d.status !== 'rejected' && <button type="button" className="is-no" disabled={busy} onClick={() => setRejecting(d.type)} aria-label={`Reject ${name}`} title="Reject"><X size={17} /></button>}
              </div>
            )}
            {rejecting === d.type && (
              <ReasonForm label="What’s wrong with it? The mechanic will see this." initial="Photo is blurry. Please upload a clearer copy." confirm="Reject document" busy={busy} onConfirm={(note) => review(d, 'rejected', note)} onCancel={() => setRejecting(null)} />
            )}
          </li>
        );
      })}
    </ul>
    </>
  );
};

export default DocReview;

// src/components/Admin/DocReview.js
// Admin: view a mechanic's ID documents and approve or reject each one.
import React, { useEffect, useState } from 'react';
import { Eye, Check, X } from 'lucide-react';
import { docsService, DOC_LABELS } from '../../services/docsService';
import { useToast } from '../../contexts/ToastContext';
import '../Mechanic/IdDocuments.scss';

const SHORT = { cnic_front: 'CNIC front', cnic_back: 'CNIC back', license: 'Licence', workshop: 'Workshop' };

const DocReview = ({ mechanicId }) => {
  const { showToast } = useToast();
  const [docs, setDocs] = useState(null);
  useEffect(() => { docsService.forMechanic(mechanicId).then((d) => setDocs(d.documents)).catch(() => setDocs([])); }, [mechanicId]);

  const review = async (d, status) => {
    let note;
    if (status === 'rejected') {
      note = window.prompt(`Why is the ${DOC_LABELS[d.type]} not OK? The mechanic will see this.`, 'Photo is blurry. Please upload a clearer copy.');
      if (note === null) return;
    }
    try {
      const r = await docsService.review(mechanicId, d._id, status, note);
      setDocs(r.documents);
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  if (docs === null) return <span className="cell-secondary">…</span>;
  return (
    <div className="doc-review">
      {docs.map((d) => (
        <span key={d.type} className={`doc-review__item is-${d.status}`} title={`${DOC_LABELS[d.type]}: ${d.status}${d.note ? ` (${d.note})` : ''}`}>
          {SHORT[d.type]}{d.status === 'approved' ? ' ✓' : d.status === 'rejected' ? ' ✗' : ''}
          {d.key && <button type="button" onClick={() => docsService.open(d.key).catch((e) => showToast(e.message, 'error'))} aria-label={`View ${DOC_LABELS[d.type]}`}><Eye size={13} /></button>}
          {d.key && d.status !== 'approved' && <button type="button" onClick={() => review(d, 'approved')} aria-label={`Approve ${DOC_LABELS[d.type]}`}><Check size={13} /></button>}
          {d.key && d.status !== 'rejected' && <button type="button" onClick={() => review(d, 'rejected')} aria-label={`Reject ${DOC_LABELS[d.type]}`}><X size={13} /></button>}
        </span>
      ))}
    </div>
  );
};

export default DocReview;

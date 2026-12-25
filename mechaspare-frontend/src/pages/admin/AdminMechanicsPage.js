// src/pages/admin/AdminMechanicsPage.js — check new mechanics and approve them.
import React, { useCallback, useEffect, useState } from 'react';
import { Check, Mail, MessageCircle, Phone, Star, Trash2, UserCheck, X } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdminStore } from '../../stores/adminStore';
import { useToast } from '../../contexts/ToastContext';
import api from '../../services/apiService';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { SelfieQueue } from '../../components/Admin/SelfieReview';
import DocReview from '../../components/Admin/DocReview';
import PricePlate from '../../components/Cards/PricePlate';
import { Empty, Failed, Pager, ReasonForm, Skeleton, Tabs, day } from '../../components/Admin/AdminBits';

const TABS = [['pending', 'Waiting'], ['unfinished', 'Not finished'], ['approved', 'Approved'], ['rejected', 'Rejected']];
const NONE = {
  pending: ['No one is waiting', 'Applications appear here once someone has sent their details and documents. They only become a mechanic when you approve them.'],
  unfinished: ['No unfinished applications', 'People who started applying but haven’t sent it yet are listed here.'],
  approved: ['No approved mechanics yet', 'Mechanics you approve are listed here.'],
  rejected: ['No rejected mechanics', 'Mechanics you turn down are listed here.'],
};

const MISSING = { details: 'Their details', cnic_front: 'Photo of the CNIC front', cnic_back: 'Photo of the CNIC back', license: 'Photo of the licence', work_demo: 'Work demo', selfie: 'Selfie' };
// 0301…, 301… and +92301… all become 92301…, the form WhatsApp links need.
const whatsappLink = (phone, text) => `https://wa.me/92${phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(text)}`;

const UnfinishedCard = ({ a }) => {
  const message = `Assalam o Alaikum ${a.name}, your MechaSpare application isn’t finished yet. Please sign in, complete it and press Send application: ${window.location.origin}/become-a-mechanic`;
  return (
    <li className="adm-card adm-mech">
      <header>
        <span className="adm-face" aria-hidden="true">{a.name.charAt(0)}</span>
        <div><h3>{a.name}</h3><p>Started {day(a.startedAt)}</p></div>
      </header>
      <div className="adm-contact">
        {a.phone && <a href={`tel:${a.phone}`}><Phone size={15} /> {a.phone}</a>}
        {a.email && <a href={`mailto:${a.email}`}><Mail size={15} /> {a.email}</a>}
      </div>
      <dl className="adm-facts">
        <div><dt>Missing</dt><dd>{a.missing.length ? a.missing.map((x) => <span key={x} className="adm-mech__missing">{MISSING[x]}</span>) : 'Nothing. They only need to press Send application.'}</dd></div>
      </dl>
      {a.phone && <div className="adm-actions"><a className="adm-btn" href={whatsappLink(a.phone, message)} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} /> Remind on WhatsApp</a></div>}
    </li>
  );
};

const MechanicCard = ({ m, status, onDecided }) => {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [showDocs, setShowDocs] = useState(status === 'pending');
  const [work, setWork] = useState(m.portfolio || []);
  const name = m.user?.name || 'Unknown';

  const removePhoto = async (p) => {
    if (!window.confirm(`Remove this photo from ${name}’s profile? It can’t be brought back.`)) return;
    try {
      await api.delete(`/admin/mechanics/${m._id}/portfolio/${p._id}`);
      setWork((list) => list.filter((x) => x._id !== p._id));
      showToast('Photo removed', 'success');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const decide = async (next, reason) => {
    setBusy(true);
    try {
      await adminService.verifyMechanic(m._id, next, reason);
      showToast(`${name} ${next === 'rejected' && status === 'approved' ? 'removed' : next}`, next === 'approved' ? 'success' : 'info');
      onDecided(m._id);
    } catch (e) {
      showToast(e.message, 'error');
      setBusy(false);
    }
  };

  return (
    <li className="adm-card adm-mech">
      <header>
        <span className="adm-face" aria-hidden="true">{name.charAt(0)}</span>
        <div>
          <h3>{name}</h3>
          <p>{m.experience} {m.experience === 1 ? 'year' : 'years'} of experience, {status === 'pending' ? 'applied' : 'joined'} {day(m.submittedAt || m.createdAt)}</p>
        </div>
        <div className="adm-mech__price"><span>From</span><PricePlate value={m.minPrice} size="sm" /></div>
      </header>
      <div className="adm-contact">
        {m.user?.phone && <a href={`tel:${m.user.phone}`}><Phone size={15} /> {m.user.phone}</a>}
        {m.user?.email && <a href={`mailto:${m.user.email}`}><Mail size={15} /> {m.user.email}</a>}
        {status === 'approved' && <span><Star size={15} /> {m.rating?.count ? `${Number(m.rating.average).toFixed(1)} (${m.rating.count})` : 'No ratings yet'}</span>}
      </div>
      <dl className="adm-facts">
        <div><dt>CNIC</dt><dd>{m.cnicNumber ? m.cnicNumber.replace(/^(\d{5})(\d{7})(\d)$/, '$1-$2-$3') : 'Not given'}</dd></div>
        <div><dt>Licence</dt><dd>{m.licenseNumber || 'Not given'}</dd></div>
        <div><dt>Works on</dt><dd>{m.specialties?.length ? m.specialties.join(', ') : 'Not given'}</dd></div>
        {m.workSummary && <div><dt>Their work</dt><dd>{m.workSummary}</dd></div>}
        {status === 'approved' && <div><dt>Jobs done</dt><dd>{m.completedJobs || 0}</dd></div>}
        {status === 'rejected' && m.rejectionReason && <div><dt>Reason</dt><dd>{m.rejectionReason}</dd></div>}
      </dl>
      {work.length > 0 && (
        <div className="adm-photos">
          <span>Past work, seen by customers</span>
          <div>{work.map((p) => (
            <figure key={p._id}>
              <a href={resolveAssetUrl(p.url)} target="_blank" rel="noreferrer"><img src={resolveAssetUrl(p.url)} alt={p.caption || 'Past work'} loading="lazy" /></a>
              <button type="button" onClick={() => removePhoto(p)} aria-label={`Remove ${p.caption || 'photo'}`}><Trash2 size={14} /></button>
            </figure>
          ))}</div>
        </div>
      )}
      {showDocs ? <DocReview mechanicId={m._id} /> : <button type="button" className="adm-link" onClick={() => setShowDocs(true)}>See documents</button>}
      {rejecting ? (
        <ReasonForm label={status === 'approved' ? `Why are you removing ${name}? They will see this, and can’t take jobs any more.` : `Why are you rejecting ${name}? They will see this.`} confirm={status === 'approved' ? 'Remove mechanic' : 'Reject mechanic'} busy={busy} onConfirm={(r) => decide('rejected', r)} onCancel={() => setRejecting(false)} />
      ) : status === 'approved' ? (
        <div className="adm-actions"><button type="button" className="adm-btn" disabled={busy} onClick={() => setRejecting(true)}><X size={17} /> Remove</button></div>
      ) : (
        <div className="adm-actions">
          <button type="button" className="adm-btn adm-btn--main" disabled={busy} onClick={() => decide('approved')}><Check size={17} /> Approve</button>
          {status === 'pending' && <button type="button" className="adm-btn" disabled={busy} onClick={() => setRejecting(true)}><X size={17} /> Reject</button>}
        </div>
      )}
    </li>
  );
};

const AdminMechanicsPage = () => {
  const refreshCounts = useAdminStore((s) => s.refresh);
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const [loaded, setData] = useState(null);
  const [error, setError] = useState('');
  // Right after a tab is pressed, the old tab's people are still loaded, and they have a different shape.
  const data = loaded?.status === status ? loaded : null;

  const load = useCallback(() => {
    let live = true;
    setData(null);
    setError('');
    const list = status === 'unfinished'
      ? adminService.getUnfinishedApplications().then((mechanics) => ({ mechanics, pagination: { pages: 1 } }))
      : adminService.getMechanics({ status, page, limit: 12 });
    list.then((d) => live && setData({ ...d, status })).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [status, page]);
  useEffect(() => load(), [load]);

  const decided = (id) => {
    setData((d) => ({ ...d, mechanics: d.mechanics.filter((x) => x._id !== id) }));
    refreshCounts();
  };

  return (
    <>
      <SelfieQueue />
      <div className="adm-bar"><Tabs label="Mechanics" value={status} onChange={(s) => { setStatus(s); setPage(1); }} options={TABS} /></div>
      {error ? <Failed message={error} onRetry={load} /> : !data ? <Skeleton /> : data.mechanics.length === 0 ? <Empty icon={UserCheck} title={NONE[status][0]}>{NONE[status][1]}</Empty> : (
        <ul className="adm-grid">{data.mechanics.map((m) => (status === 'unfinished' ? <UnfinishedCard key={m._id} a={m} /> : <MechanicCard key={m._id} m={m} status={status} onDecided={decided} />))}</ul>
      )}
      {data && <Pager page={page} pages={data.pagination.pages} onPage={setPage} />}
    </>
  );
};

export default AdminMechanicsPage;

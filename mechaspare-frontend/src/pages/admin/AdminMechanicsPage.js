// src/pages/admin/AdminMechanicsPage.js — check new mechanics and approve them.
import React, { useCallback, useEffect, useState } from 'react';
import { Check, Mail, Phone, Star, UserCheck, X } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdminStore } from '../../stores/adminStore';
import { useToast } from '../../contexts/ToastContext';
import DocReview from '../../components/Admin/DocReview';
import PricePlate from '../../components/Cards/PricePlate';
import { Empty, Failed, Pager, ReasonForm, Skeleton, Tabs, day } from '../../components/Admin/AdminBits';

const TABS = [['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected']];
const NONE = {
  pending: ['No one is waiting', 'Applications appear here once someone has sent their details and documents. They only become a mechanic when you approve them.'],
  approved: ['No approved mechanics yet', 'Mechanics you approve are listed here.'],
  rejected: ['No rejected mechanics', 'Mechanics you turn down are listed here.'],
};

const MechanicCard = ({ m, status, onDecided }) => {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [showDocs, setShowDocs] = useState(status === 'pending');
  const name = m.user?.name || 'Unknown';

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
        {status === 'approved' && <div><dt>Jobs done</dt><dd>{m.completedJobs || 0}</dd></div>}
        {status === 'rejected' && m.rejectionReason && <div><dt>Reason</dt><dd>{m.rejectionReason}</dd></div>}
      </dl>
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
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    let live = true;
    setData(null);
    setError('');
    adminService.getMechanics({ status, page, limit: 12 }).then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [status, page]);
  useEffect(() => load(), [load]);

  const decided = (id) => {
    setData((d) => ({ ...d, mechanics: d.mechanics.filter((x) => x._id !== id) }));
    refreshCounts();
  };

  return (
    <>
      <div className="adm-bar"><Tabs label="Mechanics" value={status} onChange={(s) => { setStatus(s); setPage(1); }} options={TABS} /></div>
      {error ? <Failed message={error} onRetry={load} /> : !data ? <Skeleton /> : data.mechanics.length === 0 ? <Empty icon={UserCheck} title={NONE[status][0]}>{NONE[status][1]}</Empty> : (
        <ul className="adm-grid">{data.mechanics.map((m) => <MechanicCard key={m._id} m={m} status={status} onDecided={decided} />)}</ul>
      )}
      {data && <Pager page={page} pages={data.pagination.pages} onPage={setPage} />}
    </>
  );
};

export default AdminMechanicsPage;

// src/pages/mechanic/MechanicOnboardingPage.js
import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Clock, CheckCircle2, XCircle } from 'lucide-react';
import { useMechanicStore } from '../../stores/mechanicStore';
import IdDocuments from '../../components/Mechanic/IdDocuments';
import './MechanicOnboardingPage.scss';

const STEPS = ['Create your account', 'Add licence and specialties', 'Upload CNIC and licence', 'Approval by our team', 'Go online and take jobs'];

const MechanicOnboardingPage = () => {
  const { profile, load } = useMechanicStore();
  useEffect(() => { load(); }, [load]);
  const status = profile?.verificationStatus || 'pending';
  const docsUp = ['cnic_front', 'cnic_back', 'license'].every((t) => (profile?.idDocuments || []).some((d) => d.type === t));
  const profileDone = profile?.licenseNumber && !profile.licenseNumber.startsWith('PENDING-');
  const done = status === 'approved' ? 5 : profileDone && docsUp ? 3 : profileDone ? 2 : 1;

  return (
    <div className="onboard">
      <div className="onboard__card">
        {status === 'approved' ? <CheckCircle2 size={48} className="onboard__icon is-ok" />
          : status === 'rejected' ? <XCircle size={48} className="onboard__icon is-bad" />
          : <Clock size={48} className="onboard__icon" />}
        <h2>{status === 'approved' ? 'You’re approved' : status === 'rejected' ? 'Your profile wasn’t approved' : 'Your profile is being checked'}</h2>
        <p>
          {status === 'approved' && 'Go online and nearby requests will start arriving.'}
          {status === 'rejected' && 'Check your licence number and details in your profile, or message support to find out why.'}
          {status === 'pending' && 'Our team checks every mechanic before they can send offers. Fill in your licence and specialties, and upload your CNIC and licence below.'}
        </p>
        <ol className="onboard__steps">
          {STEPS.map((s, i) => <li key={s} className={i < done ? 'is-done' : i === done ? 'is-now' : ''}><span>{i + 1}</span>{s}</li>)}
        </ol>
        <Link to={status === 'approved' ? '/mechanic/jobs' : '/mechanic/profile'} className="req__accept onboard__cta">
          {status === 'approved' ? 'See requests near you' : 'Complete your profile'}
        </Link>
        {status !== 'approved' && <IdDocuments />}
      </div>
    </div>
  );
};

export default MechanicOnboardingPage;

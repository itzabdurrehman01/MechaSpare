// src/pages/mechanic/MechanicDashboardPage.js — the mechanic's overview

import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Wallet, Wrench, Star, CheckCircle2, Radar, ChevronRight, MapPin, Navigation, AlertTriangle, ThumbsUp, Percent } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { mechanicService } from '../../services/mechanicService';
import { bookingService, pkr } from '../../services/bookingService';
import useNearbyJobs from '../../hooks/useNearbyJobs';
import { useRealtime } from '../../services/realtime';
import { useMechanicStore } from '../../stores/mechanicStore';
import { useT } from '../../i18n';
import { issueText } from '../../i18n/issue';
import { useToast } from '../../contexts/ToastContext';
import { SelfieNotice } from '../../components/Mechanic/SelfieCheck';
import CountUp from '../../components/Motion/CountUp';
import PricePlate from '../../components/Cards/PricePlate';
import './MechanicJobsPage.scss';
import './MechanicDashboardPage.scss';
import NotificationsCard from '../../components/UI/NotificationsCard';
import PhoneVerify from '../../components/Auth/PhoneVerify';

const STATUS_TEXT = { accepted: 'Booked, not started', assigned: 'Waiting for you to accept', on_the_way: 'Driving to customer', arrived: 'At the customer', in_progress: 'Working' };

const MechanicDashboardPage = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const t = useT();
  const navigate = useNavigate();
  const { profile, online, setOnline, load } = useMechanicStore();
  const [stats, setStats] = useState(null);
  const [activeJob, setActiveJob] = useState(null);
  const [booked, setBooked] = useState([]);
  const { jobs, loading } = useNearbyJobs(online);
  const nearby = jobs.slice(0, 3);
  const loadBooked = useCallback(() => mechanicService.getMechanicJobs('assigned').then((d) => setBooked(d.jobs || [])).catch(() => {}), []);

  useEffect(() => {
    load();
    mechanicService.getEarnings().then(setStats).catch(() => setStats({}));
    bookingService.activeJob().then(setActiveJob).catch(() => {});
    loadBooked();
  }, [load, loadBooked]);

  useRealtime('new-service-request', loadBooked);

  const accept = async (jobId) => {
    try {
      await mechanicService.acceptJob(jobId);
      showToast('Job accepted. Head to the customer when ready.', 'success');
      navigate(`/mechanic/job/${jobId}`);
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const goOnline = async () => {
    try { await setOnline(true); } catch (e) { showToast(e.message, 'error'); }
  };

  const verification = profile?.verificationStatus;
  const firstName = user?.name?.split(' ')[0] || 'there';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="mdash">
      <div className="mdash__hello">
        <div>
          <h2>{t(greeting)}{t(',')} {firstName}</h2>
          <p>{online ? t('You’re online. Requests near you arrive in real time.') : t('You’re offline. Go online to get requests.')}</p>
        </div>
        {!online && <button type="button" className="req__accept mdash__go" onClick={goOnline}>{t('Go online')}</button>}
      </div>

      <PhoneVerify compact title={t('Confirm your number to send offers')} reason={t('Customers need to reach you. We’ll text a code to')} />

      <NotificationsCard
        variant="prompt"
        title={t('Get alerts for new requests nearby')}
        text={t('Hear about jobs even when MechaSpare is closed.')}
        dismissKey="notify-mechanic-jobs"
      />

      {verification && verification !== 'approved' && (
        <div className={`mdash__notice mdash__notice--${verification}`} role="status">
          <AlertTriangle size={18} />
          {verification === 'pending'
            ? t('Your profile is waiting for admin approval. You’ll be able to send offers once it’s approved.')
            : t('Your profile wasn’t approved. Update your details in Profile or contact support.')}
        </div>
      )}

      {verification === 'approved' && <SelfieNotice className="mdash__notice mdash__notice--pending" />}

      <div className="stat-tiles">
        <div className="stat-card"><span className="icon-wrapper"><Wallet /></span><div><h4>{t('Earned today')}</h4><p><CountUp value={stats?.todayEarnings || 0} format={(n) => pkr(n)} /></p></div></div>
        <div className="stat-card"><span className="icon-wrapper"><Wrench /></span><div><h4>{t('Jobs today')}</h4><p><CountUp value={stats?.todayJobs || 0} /></p></div></div>
        <div className="stat-card"><span className="icon-wrapper"><Star /></span><div><h4>{t('Rating')}</h4><p>{stats?.rating?.count >= 5 ? stats.rating.average.toFixed(1) : t('New')}</p></div></div>
        <div className="stat-card"><span className="icon-wrapper"><CheckCircle2 /></span><div><h4>{t('Jobs done')}</h4><p><CountUp value={stats?.completedJobs ?? 0} /></p></div></div>
        {stats?.stats?.acceptance != null && <div className="stat-card"><span className="icon-wrapper"><ThumbsUp /></span><div><h4>{t('Requests you answered')}</h4><p>{stats.stats.acceptance}%</p></div></div>}
        {stats?.stats?.completion != null && <div className="stat-card"><span className="icon-wrapper"><Percent /></span><div><h4>{t('Jobs you finished')}</h4><p>{stats.stats.completion}%</p></div></div>}
      </div>

      <div className="mdash__grid">
        <section className="widget">
          <div className="section-header">
            <h3>{t('Requests near you')}</h3>
            <Link to="/mechanic/jobs">{t('See all')}</Link>
          </div>
          {!online ? (
            <p className="no-data">{t('Go online to see requests.')}</p>
          ) : loading && !nearby.length ? (
            <p className="no-data">{t('Looking…')}</p>
          ) : nearby.length === 0 ? (
            <p className="no-data">{t('No open requests within 25 km right now.')}</p>
          ) : (
            <ul className="mdash__reqs">
              {nearby.map((j) => (
                <li key={j._id}>
                  <Link to="/mechanic/jobs">
                    <span className="mdash__req-icon"><Radar size={18} /></span>
                    <div>
                      <strong>{issueText(t, j.issue)}</strong>
                      <span><Navigation size={13} /> {t('{km} km', { km: j.distance })}{t(',')} {j.vehicle}</span>
                    </div>
                    <PricePlate value={j.customerOffer} size="sm" />
                    <ChevronRight size={18} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="mdash__side">
          <section className="widget">
            <h3>{t('Current job')}</h3>
            {activeJob ? (
              <Link to={`/mechanic/job/${activeJob._id}`} className="mdash__active">
                <strong>{issueText(t, activeJob.issue)}</strong>
                <span><MapPin size={13} /> {activeJob.location?.address || t('Pinned location')}</span>
                <span className="status-badge status-in_progress">{t(STATUS_TEXT[activeJob.status] || activeJob.status)}</span>
                <em>{t('Open job')} <ChevronRight size={16} /></em>
              </Link>
            ) : (
              <p className="no-data">{t('No job in progress.')}</p>
            )}
          </section>

          {booked.length > 0 && (
            <section className="widget">
              <h3>{t('Booked for you')}</h3>
              <ul className="mdash__booked">
                {booked.map((j) => (
                  <li key={j._id}>
                    <div><strong>{issueText(t, j.issue)}</strong><span>{j.customer?.name}, {pkr(j.pricing?.finalPrice ?? j.pricing?.customerOffer)}</span></div>
                    <button type="button" className="req__accept" onClick={() => accept(j._id)}>{t('Accept')}</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

export default MechanicDashboardPage;

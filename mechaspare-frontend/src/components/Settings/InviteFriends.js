// src/components/Settings/InviteFriends.js
import React, { useEffect, useState } from 'react';
import { Gift, Copy, Share2 } from 'lucide-react';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';

const InviteFriends = () => {
  const t = useT();
  const { showToast } = useToast();
  const [info, setInfo] = useState(null);
  useEffect(() => { api.get('/users/referral').then((r) => setInfo(r.data)).catch(() => setInfo(false)); }, []);
  if (info === null) return <p className="settings__lead">{t('Loading…')}</p>;
  if (info === false) return <p className="settings__lead">{t('Couldn’t load your invite link. Try again later.')}</p>;
  const link = `${window.location.origin}${info.path}`;
  const reward = `PKR ${Number(info.reward || 0).toLocaleString('en-US')}`;
  const share = async () => {
    const text = `Get a mechanic to your car in minutes with MechaSpare. Sign up with my link and we both get ${reward} credit: ${link}`;
    if (navigator.share) await navigator.share({ title: 'MechaSpare', text, url: link }).catch(() => {});
    else { await navigator.clipboard.writeText(text); showToast('Invite copied. Paste it into WhatsApp or anywhere.', 'success'); }
  };
  return (
    <div>
      <h2>{t('Invite friends')}</h2>
      <p className="settings__lead">{t('When a friend signs up with your link and finishes their first booking or order, you both get {reward} MechaSpare credit for spare parts.', { reward })}</p>
      <div className="invite">
        <div className="invite__credit"><Gift size={22} /><div><span>{t('Your credit')}</span><strong>{t('PKR {x}', { x: Number(info.credit).toLocaleString('en-US') })}</strong></div></div>
        <div className="invite__code"><span>{t('Your code')}</span><strong>{info.code}</strong></div>
        <div className="invite__actions">
          <button type="button" onClick={share}><Share2 size={16} />{' '}{t('Share invite')}</button>
          <button type="button" onClick={() => navigator.clipboard.writeText(link).then(() => showToast('Link copied', 'success'))}><Copy size={16} />{' '}{t('Copy link')}</button>
        </div>
        <p className="invite__stats">{t('{invited} signed up with your link, {rewarded} finished their first booking.', { invited: info.invited, rewarded: info.rewarded })}</p>
      </div>
    </div>
  );
};

export default InviteFriends;

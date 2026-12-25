// src/components/Settings/ProfilePhoto.js — the photo the other person on a job sees.
import React, { useRef, useState } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import api from '../../services/apiService';
import { customerService } from '../../services/customerService';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { shrink } from '../Booking/PhotoPicker';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';
import '../../pages/SettingsPage.scss';

const ProfilePhoto = () => {
  const t = useT();
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const save = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const { url } = await customerService.upload('avatar', await shrink(file));
      const { data } = await api.post('/users/upload-avatar', { avatarUrl: url });
      updateUser({ avatar: data.avatar });
      showToast('Photo saved', 'success');
    } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="profile-photo">
      <span className="profile-photo__face">{user?.avatar ? <img src={resolveAssetUrl(user.avatar)} alt={t('Your photo')} /> : (user?.name || '?').charAt(0)}</span>
      <button type="button" onClick={() => input.current?.click()} disabled={busy}>{busy ? <Loader2 className="spin" size={17} /> : <Camera size={17} aria-hidden="true" />} {user?.avatar ? t('Change photo') : t('Add a photo')}</button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label={t('Your photo')} onChange={(e) => { save(e.target.files[0]); e.target.value = ''; }} />
    </div>
  );
};

export default ProfilePhoto;

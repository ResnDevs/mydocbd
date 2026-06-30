import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LangToggle } from '@/components/LangToggle';
import { Icon } from '@/components/Icon';
import { PatientTwoFactorSheet } from '@/components/PatientTwoFactorSheet';
import { Sheet } from '@/components/Sheet';
import { useToast } from '@/context/ToastContext';
import { useMobileShell } from '@/context/MobileShellContext';
import {
  fetchPatientAvatarBlob,
  uploadPatientAvatar,
  usePatient,
  type PatientNotificationPrefs,
} from '@/context/PatientContext';
import { patientFetch } from '@/lib/api';

const BD_DISTRICTS = [
  'Dhaka', 'Chattogram', 'Sylhet', 'Rajshahi', 'Khulna', 'Barishal', 'Rangpur', 'Mymensingh',
  'Gazipur', 'Narayanganj', 'Cumilla', 'Bogura', 'Jessore', 'Cox\'s Bazar', 'Sylhet',
] as const;

export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const { openSheet } = useMobileShell();
  const { profile, familyMembers, notificationPrefs, loading, refresh, updateNotificationPrefs, addFamilyMember, removeFamilyMember } = usePatient();
  const [avatarSrc, setAvatarSrc] = useState<string | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [familyOpen, setFamilyOpen] = useState(false);
  const [familyName, setFamilyName] = useState('');
  const [familyRelation, setFamilyRelation] = useState('');
  const [familyAge, setFamilyAge] = useState('');
  const [familyPhone, setFamilyPhone] = useState('');
  const [familyEmergency, setFamilyEmergency] = useState(false);
  const [savingFamily, setSavingFamily] = useState(false);
  const [prefs, setPrefs] = useState<PatientNotificationPrefs>({
    smsAppointments: true,
    smsPrescriptions: true,
    smsReminders: true,
    emailAlerts: false,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [bloodOpen, setBloodOpen] = useState(false);
  const [isBloodDonor, setIsBloodDonor] = useState(false);
  const [district, setDistrict] = useState('');
  const [area, setArea] = useState('');
  const [donationCount, setDonationCount] = useState(0);
  const [lastDonationAt, setLastDonationAt] = useState('');
  const [savingBlood, setSavingBlood] = useState(false);
  const [recordingDonation, setRecordingDonation] = useState(false);
  const isBn = i18n.language === 'bn';
  const patientName = profile ? (isBn && profile.nameBn ? profile.nameBn : profile.name) : '…';

  useEffect(() => {
    if (notificationPrefs) setPrefs(notificationPrefs);
  }, [notificationPrefs]);

  useEffect(() => {
    let revoked: string | null = null;
    if (!profile?.avatarUrl) {
      setAvatarSrc(null);
      return;
    }
    void fetchPatientAvatarBlob(profile.avatarUrl).then((url) => {
      if (url) {
        revoked = url;
        setAvatarSrc(url);
      }
    });
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [profile?.avatarUrl]);

  useEffect(() => {
    if (profile) {
      setIsBloodDonor(!!profile.isBloodDonor);
      setDistrict(profile.district ?? '');
      setArea(profile.area ?? '');
      setDonationCount(profile.donationCount ?? 0);
      setLastDonationAt(profile.lastDonationAt?.slice(0, 10) ?? '');
    }
  }, [profile]);

  const rows = [
    {
      icon: 'profile',
      label: t('profile.personalDetails'),
      sub: profile ? `${profile.age}y · ${profile.sex} · ${profile.blood}` : '—',
      action: () => showToast(t('profile.detailsSaved', { defaultValue: 'Details managed by your clinic' })),
    },
    {
      icon: 'family',
      label: t('profile.familyProfiles'),
      sub: familyMembers.length
        ? t('profile.familyCountLive', { count: familyMembers.length, defaultValue: '{{count}} members' })
        : t('profile.familyEmpty', { defaultValue: 'Add dependents you manage' }),
      action: () => setFamilyOpen(true),
    },
    {
      icon: 'bell',
      label: 'Blood donor',
      sub: isBloodDonor
        ? `${profile?.blood ?? ''} · ${district || 'Set location'}`
        : 'Join emergency donor directory',
      action: () => setBloodOpen(true),
    },
    {
      icon: 'chat',
      label: t('messages.clinicTitle', { defaultValue: 'Message your clinic' }),
      sub: t('messages.clinicSub', { defaultValue: 'Follow-up questions between visits' }),
      action: () => openSheet('messages'),
    },
    {
      icon: 'bell',
      label: t('profile.notifications'),
      sub: t('profile.notificationsSub'),
      action: () => setPrefsOpen(true),
    },
    {
      icon: 'globe',
      label: t('profile.language'),
      sub: t('profile.languageSub'),
      action: () => showToast(t('profile.languageHint', { defaultValue: 'Use the language toggle above' })),
    },
    {
      icon: 'shield',
      label: t('profile.security'),
      sub: t('profile.securitySub'),
      action: () => setSecurityOpen(true),
    },
  ];

  const saveBloodDonor = async () => {
    if (isBloodDonor && (!district.trim() || !area.trim())) {
      showToast('District and area required for donors');
      return;
    }
    setSavingBlood(true);
    try {
      await patientFetch('/me/blood-donor', {
        method: 'PATCH',
        body: JSON.stringify({
          isBloodDonor,
          district: district.trim() || null,
          area: area.trim() || null,
          lastDonationAt: lastDonationAt ? new Date(lastDonationAt).toISOString() : null,
        }),
      });
      showToast('Blood donor info saved');
      refresh();
      setBloodOpen(false);
    } catch {
      showToast('Could not save blood donor info');
    } finally {
      setSavingBlood(false);
    }
  };

  const recordDonation = async () => {
    setRecordingDonation(true);
    try {
      const res = await patientFetch<{ lastDonationAt: string; donationCount: number }>('/patient/blood-donation', {
        method: 'POST',
      });
      setLastDonationAt(res.lastDonationAt.slice(0, 10));
      setDonationCount(res.donationCount);
      showToast('Donation recorded');
      refresh();
    } catch {
      showToast('Could not record donation');
    } finally {
      setRecordingDonation(false);
    }
  };

  const savePrefs = async () => {
    setSavingPrefs(true);
    try {
      await updateNotificationPrefs(prefs);
      showToast(t('profile.prefsSaved', { defaultValue: 'Notification preferences saved' }));
      setPrefsOpen(false);
    } catch {
      showToast(t('profile.prefsError', { defaultValue: 'Could not save preferences' }));
    } finally {
      setSavingPrefs(false);
    }
  };

  if (loading) {
    return <p style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted)' }}>Loading profile…</p>;
  }

  return (
    <>
      <div className="apphead hero" style={{ paddingBottom: 26 }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ flex: 1 }} />
          <LangToggle dark />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <button
            type="button"
            className="pav bn"
            style={{ width: 74, height: 74, fontSize: 30, border: 'none', padding: 0, cursor: 'pointer', overflow: 'hidden' }}
            onClick={() => fileRef.current?.click()}
          >
            {avatarSrc ? (
              <img src={avatarSrc} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              profile?.init ?? '?'
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              void uploadPatientAvatar(f)
                .then(() => {
                  showToast(t('profile.photoUpdated', { defaultValue: 'Profile photo updated' }));
                  refresh();
                })
                .catch(() => showToast(t('profile.photoError', { defaultValue: 'Upload failed' })));
            }}
          />
          <div style={{ textAlign: 'center' }}>
            <div className={`nm${isBn ? ' bn' : ''}`} style={{ fontSize: 19 }}>
              {patientName}
            </div>
            <div className="hi">
              {profile?.id} · {profile?.phone}
            </div>
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 6 }} onClick={() => fileRef.current?.click()}>
              {t('profile.changePhoto', { defaultValue: 'Change photo' })}
            </button>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, padding: 16 }}>
        <StatCard value={profile?.blood ?? '—'} label={t('profile.blood')} isBn={isBn} />
        <StatCard value={profile?.conditions?.length ? String(profile.conditions.length) : '—'} label={t('profile.bp')} isBn={isBn} />
        <StatCard value={profile?.allergies?.length ? String(profile.allergies.length) : '0'} label={t('profile.allergy')} isBn={isBn} />
      </div>

      <div className="mcard" style={{ padding: 0 }}>
        {rows.map((r) => (
          <button key={r.label} type="button" className="menu-row" onClick={r.action}>
            <div className="menu-ic">
              <Icon name={r.icon} size={20} />
            </div>
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div className={`menu-label${isBn ? ' bn' : ''}`}>{r.label}</div>
              <div className={`menu-sub${isBn ? ' bn' : ''}`}>{r.sub}</div>
            </div>
            <Icon name="chev" size={18} />
          </button>
        ))}
      </div>

      <Sheet open={familyOpen} onClose={() => setFamilyOpen(false)} title={t('profile.familyProfiles')} titleBn={isBn}>
        <div className="sheet-body">
          {familyMembers.length === 0 ? (
            <p className="muted" style={{ marginBottom: 12 }}>{t('profile.familyHint', { defaultValue: 'Add family members you book appointments for.' })}</p>
          ) : (
            familyMembers.map((m) => (
              <div key={m.id} className="mcard" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ flex: 1 }}>
                  <div className="med-name">{m.name}</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {m.relation}{m.age != null ? ` · ${m.age}y` : ''}{m.phone ? ` · ${m.phone}` : ''}{m.isEmergency ? ' · Emergency' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void removeFamilyMember(m.id).then(() => showToast(t('profile.familyRemoved', { defaultValue: 'Removed' }))).catch(() => showToast(t('profile.familyError', { defaultValue: 'Could not remove' })))}
                >
                  {t('profile.remove', { defaultValue: 'Remove' })}
                </button>
              </div>
            ))
          )}
          <input className="input" placeholder={t('profile.familyName', { defaultValue: 'Name' })} value={familyName} onChange={(e) => setFamilyName(e.target.value)} style={{ marginBottom: 8 }} />
          <input className="input" placeholder={t('profile.familyRelation', { defaultValue: 'Relation (e.g. child, parent)' })} value={familyRelation} onChange={(e) => setFamilyRelation(e.target.value)} style={{ marginBottom: 8 }} />
          <input className="input" type="number" placeholder={t('profile.familyAge', { defaultValue: 'Age (optional)' })} value={familyAge} onChange={(e) => setFamilyAge(e.target.value)} style={{ marginBottom: 8 }} />
          <input className="input" placeholder={t('profile.familyPhone', { defaultValue: 'Phone (optional)' })} value={familyPhone} onChange={(e) => setFamilyPhone(e.target.value)} style={{ marginBottom: 8 }} />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: 14 }}>
            <input type="checkbox" checked={familyEmergency} onChange={(e) => setFamilyEmergency(e.target.checked)} />
            {t('profile.familyEmergency', { defaultValue: 'Emergency contact' })}
          </label>
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            disabled={!familyName.trim() || !familyRelation.trim() || savingFamily}
            onClick={() => void (async () => {
              setSavingFamily(true);
              try {
                await addFamilyMember({
                  name: familyName.trim(),
                  relation: familyRelation.trim(),
                  age: familyAge ? Number(familyAge) : undefined,
                  phone: familyPhone.trim() || undefined,
                  isEmergency: familyEmergency || undefined,
                });
                setFamilyName('');
                setFamilyRelation('');
                setFamilyAge('');
                setFamilyPhone('');
                setFamilyEmergency(false);
                showToast(t('profile.familyAdded', { defaultValue: 'Family member added' }));
              } catch {
                showToast(t('profile.familyError', { defaultValue: 'Could not save' }));
              } finally {
                setSavingFamily(false);
              }
            })()}
          >
            {savingFamily ? 'Saving…' : t('profile.addFamily', { defaultValue: 'Add member' })}
          </button>
        </div>
      </Sheet>

      <Sheet open={bloodOpen} onClose={() => setBloodOpen(false)} title="Blood donor" titleBn={isBn}>
        <div className="sheet-body">
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 14 }}>
            <input type="checkbox" checked={isBloodDonor} onChange={(e) => setIsBloodDonor(e.target.checked)} style={{ marginTop: 3 }} />
            <span>Register as blood donor in emergency directory</span>
          </label>
          {isBloodDonor && (
            <>
              <p className="muted" style={{ fontSize: 13, marginBottom: 10 }}>Blood group: {profile?.blood}</p>
              <select className="input" value={district} onChange={(e) => setDistrict(e.target.value)} style={{ marginBottom: 8 }}>
                <option value="">Select district…</option>
                {BD_DISTRICTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <input className="input" placeholder="Area / locality" value={area} onChange={(e) => setArea(e.target.value)} style={{ marginBottom: 8 }} />
              <input className="input" type="date" value={lastDonationAt} onChange={(e) => setLastDonationAt(e.target.value)} style={{ marginBottom: 8 }} />
              <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>Total donations: {donationCount}</p>
            </>
          )}
          <button type="button" className="btn btn-primary" style={{ width: '100%', marginBottom: 8 }} disabled={savingBlood} onClick={() => void saveBloodDonor()}>
            {savingBlood ? 'Saving…' : 'Save'}
          </button>
          {isBloodDonor && (
            <button type="button" className="btn btn-soft" style={{ width: '100%' }} disabled={recordingDonation} onClick={() => void recordDonation()}>
              {recordingDonation ? 'Recording…' : 'Record donation today'}
            </button>
          )}
        </div>
      </Sheet>

      <Sheet open={prefsOpen} onClose={() => setPrefsOpen(false)} title={t('profile.notifications')} titleBn={isBn}>
        <div className="sheet-body">
          {(
            [
              ['smsAppointments', 'Appointment SMS'],
              ['smsPrescriptions', 'Prescription alerts'],
              ['smsReminders', 'Medicine reminders'],
              ['emailAlerts', 'Email notifications'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14 }}>
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
              />
              <span>{label}</span>
            </label>
          ))}
          <button type="button" className="btn btn-primary" style={{ width: '100%' }} disabled={savingPrefs} onClick={() => void savePrefs()}>
            {savingPrefs ? 'Saving…' : t('profile.savePrefs', { defaultValue: 'Save preferences' })}
          </button>
        </div>
      </Sheet>
      <PatientTwoFactorSheet open={securityOpen} onClose={() => setSecurityOpen(false)} />
      <div style={{ height: 8 }} />
    </>
  );
}

function StatCard({ value, label, isBn }: { value: string; label: string; isBn: boolean }) {
  return (
    <div className="mcard" style={{ padding: '14px 10px', textAlign: 'center' }}>
      <div style={{ fontWeight: 700, fontSize: 17 }}>{value}</div>
      <div className={isBn ? 'bn' : ''} style={{ fontSize: 11.5, color: 'var(--color-muted)', marginTop: 2 }}>
        {label}
      </div>
    </div>
  );
}

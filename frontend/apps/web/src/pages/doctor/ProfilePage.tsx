import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { BloodDonorSection, type BloodDonorFields } from '../../components/BloodDonorSection';
import { usePortalT } from '../../context/PortalI18nContext';
import { useDoctorProfile } from '../../hooks/clinical';
import { apiFetch, getApiToken } from '../../lib/api';

type DoctorReviewSummary = {
  average: number;
  count: number;
  items: Array<{ id: string; rating: number; comment: string | null; patientName: string; createdAt: string }>;
};

function Stars({ value }: { value: number }) {
  const full = Math.round(value);
  return (
    <span aria-label={`${value} out of 5`} style={{ color: '#E8A93C', letterSpacing: 1 }}>
      {'★'.repeat(full)}
      <span style={{ color: 'var(--color-border)' }}>{'★'.repeat(5 - full)}</span>
    </span>
  );
}

export default function ProfilePage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const sigRef = useRef<HTMLInputElement>(null);
  const { data, isLoading, error, refetch, update } = useDoctorProfile();
  const { data: reviews } = useQuery<DoctorReviewSummary>({
    queryKey: ['doctor-reviews'],
    queryFn: () => apiFetch<DoctorReviewSummary>('/doctor/reviews'),
  });
  const [name, setName] = useState('');
  const [spec, setSpec] = useState('');
  const [bmdc, setBmdc] = useState('');
  const [fee, setFee] = useState('');
  const [hours, setHours] = useState('Mon–Fri 9:00–17:00');
  const [bloodDonor, setBloodDonor] = useState<BloodDonorFields>({});
  const [recordingDonation, setRecordingDonation] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState<string | null>(null);
  const [signatureSrc, setSignatureSrc] = useState<string | null>(null);

  useEffect(() => {
    if (data) {
      setName(data.name);
      setSpec(data.spec);
      setBmdc(data.bmdc ?? '');
      setFee(data.consultationFeeBdt != null ? String(data.consultationFeeBdt) : '');
      const h = data.consultationHours;
      if (h && typeof h === 'object') {
        setHours(Object.entries(h).map(([k, v]) => `${k}: ${v}`).join(', ') || 'Mon–Fri 9:00–17:00');
      }
      setBloodDonor({
        blood: data.blood ?? null,
        district: data.district ?? null,
        area: data.area ?? null,
        isBloodDonor: data.isBloodDonor ?? false,
        lastDonationAt: data.lastDonationAt ?? null,
        donationCount: data.donationCount ?? 0,
      });
    }
  }, [data]);

  useEffect(() => {
    let revoked: string | null = null;
    if (!data?.avatarUrl) {
      setAvatarSrc(null);
      return;
    }
    const token = getApiToken();
    void fetch(data.avatarUrl, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (blob) {
          revoked = URL.createObjectURL(blob);
          setAvatarSrc(revoked);
        }
      })
      .catch(() => setAvatarSrc(null));
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [data?.avatarUrl]);

  useEffect(() => {
    let revoked: string | null = null;
    const url = (data as { signatureUrl?: string | null })?.signatureUrl;
    if (!url) {
      setSignatureSrc(null);
      return;
    }
    const token = getApiToken();
    void fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (blob) {
          revoked = URL.createObjectURL(blob);
          setSignatureSrc(revoked);
        }
      })
      .catch(() => setSignatureSrc(null));
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [data]);

  const uploadAvatar = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const token = getApiToken();
      const res = await fetch('/api/v1/doctor/profile/avatar', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: { message?: string } }).error?.message ?? 'Upload failed');
      }
      return res.json() as Promise<{ avatarUrl: string }>;
    },
    onSuccess: () => {
      showToast('Profile photo updated');
      void qc.invalidateQueries({ queryKey: ['doctor-profile'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Upload failed'),
  });

  const uploadSignature = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const token = getApiToken();
      const res = await fetch('/api/v1/doctor/profile/signature', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: { message?: string } }).error?.message ?? 'Upload failed');
      }
      return res.json() as Promise<{ signatureUrl: string }>;
    },
    onSuccess: () => {
      showToast('Signature updated');
      void qc.invalidateQueries({ queryKey: ['doctor-profile'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Upload failed'),
  });

  const save = async () => {
    try {
      const consultationHours = { schedule: hours };
      await update.mutateAsync({
        name,
        spec,
        bmdc: bmdc.trim(),
        consultationFeeBdt: fee ? Number(fee) : undefined,
        consultationHours,
        blood: bloodDonor.blood ?? undefined,
        district: bloodDonor.district ?? undefined,
        area: bloodDonor.area ?? undefined,
        isBloodDonor: bloodDonor.isBloodDonor,
        lastDonationAt: bloodDonor.lastDonationAt ?? undefined,
      });
      showToast('Profile saved');
    } catch {
      showToast('Could not save profile');
    }
  };

  const saveBloodDonor = async () => {
    try {
      await update.mutateAsync({
        name,
        spec,
        bmdc: bmdc.trim(),
        blood: bloodDonor.blood ?? undefined,
        district: bloodDonor.district ?? undefined,
        area: bloodDonor.area ?? undefined,
        isBloodDonor: bloodDonor.isBloodDonor,
        lastDonationAt: bloodDonor.lastDonationAt ?? undefined,
      });
      showToast('Blood donor info saved');
    } catch {
      showToast('Could not save blood donor info');
    }
  };

  const recordDonation = async () => {
    setRecordingDonation(true);
    try {
      const res = await apiFetch<{ lastDonationAt: string; donationCount: number }>('/doctor/blood-donation', {
        method: 'POST',
      });
      setBloodDonor((prev) => ({
        ...prev,
        lastDonationAt: res.lastDonationAt,
        donationCount: res.donationCount,
      }));
      showToast('Donation recorded');
      void qc.invalidateQueries({ queryKey: ['doctor-profile'] });
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not record donation');
    } finally {
      setRecordingDonation(false);
    }
  };

  return (
    <DoctorPortal activePage="profile" title="Profile">
      <PageHeader
        title={data?.name ?? 'Profile'}
        subtitle={data ? `${data.spec}${data.bmdc ? ` · BMDC ${data.bmdc}` : ''} · ${data.chambers}` : 'Professional details'}
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <div className="grid-2">
            <Card>
              <div className="card-h"><h3>{t('profile.professionalDetails', 'Professional details')}</h3></div>
              <div style={{ padding: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
                  {avatarSrc ? (
                    <img src={avatarSrc} alt="" style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <div className="avatar-init" style={{ width: 72, height: 72, fontSize: 28 }}>{data.init}</div>
                  )}
                  <div>
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadAvatar.mutate(f);
                      e.target.value = '';
                    }} />
                    <button type="button" className="btn btn-ghost btn-sm" disabled={uploadAvatar.isPending} onClick={() => fileRef.current?.click()}>
                      {uploadAvatar.isPending ? t('common.uploading', 'Uploading…') : t('common.changePhoto', 'Change photo')}
                    </button>
                  </div>
                </div>
                <div className="auth-field">
                  <label>{t('common.fullName', 'Full name')}</label>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="auth-field">
                  <label>{t('common.specialty', 'Specialty')}</label>
                  <input className="input" value={spec} onChange={(e) => setSpec(e.target.value)} />
                </div>
                <div className="auth-field">
                  <label>{t('common.bmdcRegistration', 'BMDC registration')} (required)</label>
                  <input className="input" value={bmdc} onChange={(e) => setBmdc(e.target.value)} required />
                </div>
                <div className="auth-field">
                  <label>Chamber</label>
                  <input className="input" value={data.chambers} readOnly />
                </div>
                <div className="auth-field">
                  <label>Consultation fee (BDT)</label>
                  <input className="input" type="number" min={0} value={fee} onChange={(e) => setFee(e.target.value)} placeholder="500" />
                </div>
                <div className="auth-field">
                  <label>Consultation hours</label>
                  <input className="input" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="Mon–Fri 9:00–17:00" />
                </div>
                {data.email && (
                  <div className="auth-field">
                    <label>Email</label>
                    <input className="input" value={data.email} readOnly />
                  </div>
                )}
                <button type="button" className="btn btn-primary" disabled={update.isPending} onClick={() => void save()}>
                  {t('common.saveChanges', 'Save changes')}
                </button>
              </div>
            </Card>
            <Card>
              <div className="card-h"><h3>Blood donor</h3></div>
              <div style={{ padding: 20 }}>
                <BloodDonorSection
                  value={bloodDonor}
                  onChange={setBloodDonor}
                  onSave={saveBloodDonor}
                  onRecordDonation={recordDonation}
                  saving={update.isPending}
                  recording={recordingDonation}
                />
              </div>
            </Card>
            <Card>
              <div className="card-h"><h3>{t('profile.signatureStamp', 'Signature & stamp')}</h3></div>
              <div style={{ padding: 20 }}>
                <p style={{ fontSize: 13.5, color: 'var(--color-muted)' }}>{t('profile.signatureHint', 'Used on issued prescriptions and PDF exports.')}</p>
                <div style={{ marginTop: 16, padding: 24, border: '1px dashed var(--color-border)', borderRadius: 12, textAlign: 'center' }}>
                  {signatureSrc ? (
                    <img src={signatureSrc} alt="Signature" style={{ maxHeight: 80, maxWidth: '100%', objectFit: 'contain' }} />
                  ) : (
                    <>
                      <div style={{ fontFamily: 'Georgia, serif', fontSize: 28 }}>{name || data.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                        {spec || data.spec}
                        {bmdc || data.bmdc ? ` · BMDC ${bmdc || data.bmdc}` : ''}
                      </div>
                    </>
                  )}
                </div>
                <input ref={sigRef} type="file" accept="image/*" hidden onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadSignature.mutate(f);
                  e.target.value = '';
                }} />
                <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} disabled={uploadSignature.isPending} onClick={() => sigRef.current?.click()}>
                  {uploadSignature.isPending ? t('common.uploading', 'Uploading…') : t('profile.uploadSignature', 'Upload signature image')}
                </button>
              </div>
            </Card>
            <Card>
              <div className="card-h"><h3>{t('profile.patientRatings', 'Patient ratings')}</h3></div>
              <div style={{ padding: 20 }}>
                {!reviews || reviews.count === 0 ? (
                  <p style={{ fontSize: 13.5, color: 'var(--color-muted)' }}>
                    {t('profile.noRatings', 'No patient ratings yet. Ratings appear after completed visits.')}
                  </p>
                ) : (
                  <>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                      <span style={{ fontSize: 30, fontWeight: 700 }}>{reviews.average.toFixed(1)}</span>
                      <Stars value={reviews.average} />
                      <span style={{ fontSize: 13, color: 'var(--color-muted)' }}>
                        {reviews.count} {reviews.count === 1 ? t('profile.review', 'review') : t('profile.reviews', 'reviews')}
                      </span>
                    </div>
                    <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {reviews.items.slice(0, 5).map((r) => (
                        <div key={r.id} style={{ borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <strong style={{ fontSize: 13.5 }}>{r.patientName}</strong>
                            <Stars value={r.rating} />
                          </div>
                          {r.comment && <p style={{ fontSize: 13.5, color: 'var(--color-muted)', margin: '4px 0 0' }}>{r.comment}</p>}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </Card>
          </div>
        )}
      </PageState>
    </DoctorPortal>
  );
}

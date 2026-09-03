import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LangToggle } from '@/components/LangToggle';
import { Icon } from '@/components/Icon';
import { RescheduleSheet } from '@/components/RescheduleSheet';
import { useMobileShell } from '@/context/MobileShellContext';
import { useToast } from '@/context/ToastContext';
import { usePatient, type PatientAppointment } from '@/context/PatientContext';
import { patientFetch } from '@/lib/api';

export function AppointmentsPage() {
  const { t, i18n } = useTranslation();
  const { openBook } = useMobileShell();
  const { showToast } = useToast();
  const { appointments, doctors, loading, cancelAppointment, rescheduleAppointment } = usePatient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<PatientAppointment | null>(null);
  const isBn = i18n.language === 'bn';
  const upcoming = appointments.filter((a) => a.status !== 'cancelled');

  const formatSlot = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <>
      <div className="apphead">
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div style={{ flex: 1 }} />
          <LangToggle />
        </div>
      </div>
      <div className="pagetitle">
        <h1 className={isBn ? 'bn' : ''}>{t('appointments.title')}</h1>
        <p className={isBn ? 'bn' : ''}>{t('appointments.subtitle')}</p>
      </div>

      <div className="section-h">
        <h3 className={isBn ? 'bn' : ''}>{t('appointments.upcoming')}</h3>
      </div>
      {loading ? (
        <p style={{ padding: 16, color: 'var(--color-muted)' }}>Loading…</p>
      ) : upcoming.length === 0 ? (
        <p style={{ padding: 16, color: 'var(--color-muted)' }}>No upcoming appointments</p>
      ) : (
        upcoming.map((appt) => (
          <div key={appt.id} className="mcard" style={{ borderLeft: '4px solid var(--color-success)', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="med-pic" style={{ background: 'var(--tint-success)', color: '#15803D' }}>
                <Icon name="appt" size={22} />
              </div>
              <div style={{ flex: 1 }}>
                <div className="med-name">{appt.chamber}</div>
                <div className="med-when">{formatSlot(appt.slotAt)}</div>
                {appt.forFamilyName && (
                  <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                    For {appt.forFamilyName}
                    {appt.forFamilyRelation ? ` (${appt.forFamilyRelation})` : ''}
                  </div>
                )}
                {appt.type === 'video' && (
                  <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                    Video visit · {appt.teleconsultProvider === 'daily' ? 'Daily.co' : 'Jitsi'}
                  </div>
                )}
              </div>
              <span className="badge b-success">
                <i className="d" />
                {t('appointments.confirmed')}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
              {appt.type === 'video' && appt.joinUrl && (
                <a
                  href={appt.joinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`btn btn-primary btn-sm${isBn ? ' bn' : ''}`}
                >
                  {t('appointments.joinVideo', { defaultValue: 'Join video visit' })}
                </a>
              )}
              <button
                type="button"
                className={`btn btn-soft btn-sm${isBn ? ' bn' : ''}`}
                disabled={busyId === appt.id}
                onClick={() => setRescheduleTarget(appt)}
              >
                {t('home.reschedule')}
              </button>
              <button
                type="button"
                className={`btn btn-ghost btn-sm${isBn ? ' bn' : ''}`}
                disabled={busyId === appt.id}
                onClick={() => void (async () => {
                  if (!window.confirm(t('appointments.cancelConfirm', { defaultValue: 'Cancel this appointment?' }))) return;
                  setBusyId(appt.id);
                  try {
                    await cancelAppointment(appt.id);
                    showToast(t('appointments.cancelled', { defaultValue: 'Appointment cancelled' }));
                  } catch {
                    showToast(t('appointments.cancelError', { defaultValue: 'Could not cancel' }));
                  } finally {
                    setBusyId(null);
                  }
                })()}
              >
                {t('appointments.cancel', { defaultValue: 'Cancel' })}
              </button>
            </div>
          </div>
        ))
      )}

      <div className="section-h">
        <h3 className={isBn ? 'bn' : ''}>{t('appointments.bookDoctor')}</h3>
      </div>
      {doctors.length === 0 ? (
        <p style={{ padding: 16, color: 'var(--color-muted)' }}>No doctors available for booking</p>
      ) : (
        doctors.map((d) => (
          <div key={d.id} className="mcard" style={{ padding: 0 }}>
            <div className="doc-card">
              <div className="dav avatar-init" style={{ background: 'linear-gradient(135deg,#8CB9F3,#252B60)' }}>
                {d.init}
              </div>
              <div style={{ flex: 1 }}>
                <div className="dn">{d.name}</div>
                <div className={`ds${isBn ? ' bn' : ''}`}>{d.spec}</div>
                <div className="dmeta">
                  <span>
                    <Icon name="loc" size={13} /> {d.chamber}
                  </span>
                  <span>{d.fee}</span>
                </div>
              </div>
              <button type="button" className={`btn btn-primary btn-sm${isBn ? ' bn' : ''}`} onClick={() => openBook(d)}>
                {t('appointments.book')}
              </button>
            </div>
          </div>
        ))
      )}
      <PreVisitIntake />

      <RateDoctors />

      <RescheduleSheet
        open={!!rescheduleTarget}
        onClose={() => setRescheduleTarget(null)}
        chamberName={rescheduleTarget?.chamber}
        currentSlot={rescheduleTarget?.slotAt}
        submitting={busyId === rescheduleTarget?.id}
        onConfirm={async (preferredSlot, reason) => {
          if (!rescheduleTarget) return;
          setBusyId(rescheduleTarget.id);
          try {
            await rescheduleAppointment(rescheduleTarget.id, preferredSlot, reason);
            showToast(t('home.rescheduleRequested', { defaultValue: 'Reschedule request sent' }));
          } catch {
            showToast(t('appointments.rescheduleError', { defaultValue: 'Could not request reschedule' }));
          } finally {
            setBusyId(null);
            setRescheduleTarget(null);
          }
        }}
      />

      <div style={{ height: 8 }} />
    </>
  );
}

type ReviewableDoctor = {
  doctorId: string;
  doctorName: string;
  spec: string;
  lastVisitAt: string | null;
  myRating: number | null;
  myComment: string | null;
};

export function RateDoctors() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const isBn = i18n.language === 'bn';
  const [docs, setDocs] = useState<ReviewableDoctor[]>([]);
  const [draft, setDraft] = useState<Record<string, { rating: number; comment: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => {
    void patientFetch<ReviewableDoctor[]>('/me/reviewable-doctors')
      .then(setDocs)
      .catch(() => setDocs([]));
  };
  useEffect(load, []);

  if (docs.length === 0) return null;

  const submit = async (d: ReviewableDoctor) => {
    const cur = draft[d.doctorId] ?? { rating: d.myRating ?? 0, comment: d.myComment ?? '' };
    if (!cur.rating) {
      showToast(t('reviews.pickStars', { defaultValue: 'Tap a star to rate' }));
      return;
    }
    setBusy(d.doctorId);
    try {
      await patientFetch('/reviews', {
        method: 'POST',
        body: JSON.stringify({ doctorId: d.doctorId, rating: cur.rating, comment: cur.comment || undefined }),
      });
      showToast(t('reviews.thanks', { defaultValue: 'Thanks for your feedback!' }));
      load();
    } catch {
      showToast(t('reviews.failed', { defaultValue: 'Could not submit rating' }));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="section-h">
        <h3 className={isBn ? 'bn' : ''}>{t('reviews.rateYourDoctors', { defaultValue: 'Rate your doctors' })}</h3>
      </div>
      {docs.map((d) => {
        const cur = draft[d.doctorId] ?? { rating: d.myRating ?? 0, comment: d.myComment ?? '' };
        return (
          <div key={d.doctorId} className="mcard" style={{ padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <div className="dn">{d.doctorName}</div>
                <div className={`ds${isBn ? ' bn' : ''}`}>{d.spec}</div>
              </div>
              {d.myRating != null && (
                <span style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                  {t('reviews.yourRating', { defaultValue: 'Your rating' })}: {d.myRating}/5
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 4, marginTop: 10 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n} star`}
                  onClick={() => setDraft((p) => ({ ...p, [d.doctorId]: { ...cur, rating: n } }))}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: 26,
                    lineHeight: 1,
                    color: n <= cur.rating ? '#E8A93C' : 'var(--color-border)',
                  }}
                >
                  ★
                </button>
              ))}
            </div>
            <input
              className="input"
              style={{ marginTop: 10 }}
              placeholder={t('reviews.commentPlaceholder', { defaultValue: 'Add a comment (optional)' })}
              value={cur.comment}
              onChange={(e) => setDraft((p) => ({ ...p, [d.doctorId]: { ...cur, comment: e.target.value } }))}
            />
            <button
              type="button"
              className={`btn btn-primary btn-sm${isBn ? ' bn' : ''}`}
              style={{ marginTop: 10 }}
              disabled={busy === d.doctorId}
              onClick={() => void submit(d)}
            >
              {busy === d.doctorId
                ? t('common.saving', { defaultValue: 'Saving…' })
                : d.myRating != null
                  ? t('reviews.update', { defaultValue: 'Update rating' })
                  : t('reviews.submit', { defaultValue: 'Submit rating' })}
            </button>
          </div>
        );
      })}
    </>
  );
}

export function PreVisitIntake() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const isBn = i18n.language === 'bn';
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    chiefComplaint: '',
    symptoms: '',
    durationDays: '',
    severity: '',
    currentMeds: '',
    allergies: '',
  });

  const submit = async () => {
    if (!form.chiefComplaint.trim()) {
      showToast(t('intake.needComplaint', { defaultValue: 'Add your main concern first' }));
      return;
    }
    setBusy(true);
    try {
      await patientFetch('/me/intake', {
        method: 'POST',
        body: JSON.stringify({
          chiefComplaint: form.chiefComplaint.trim(),
          symptoms: form.symptoms.trim() || undefined,
          durationDays: form.durationDays ? Number(form.durationDays) : undefined,
          severity: form.severity ? Number(form.severity) : undefined,
          currentMeds: form.currentMeds.trim() || undefined,
          allergies: form.allergies.trim() || undefined,
        }),
      });
      showToast(t('intake.sent', { defaultValue: 'Sent to your doctor' }));
      setForm({ chiefComplaint: '', symptoms: '', durationDays: '', severity: '', currentMeds: '', allergies: '' });
      setOpen(false);
    } catch {
      showToast(t('intake.failed', { defaultValue: 'Could not send' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="section-h">
        <h3 className={isBn ? 'bn' : ''}>{t('intake.title', { defaultValue: 'Pre-visit intake' })}</h3>
      </div>
      <div className="mcard" style={{ padding: 14 }}>
        {!open ? (
          <>
            <p style={{ fontSize: 13.5, color: 'var(--color-muted)', margin: '0 0 10px' }}>
              {t('intake.blurb', { defaultValue: 'Tell your doctor what is going on before your visit — saves time in the chamber.' })}
            </p>
            <button type="button" className={`btn btn-soft btn-sm${isBn ? ' bn' : ''}`} onClick={() => setOpen(true)}>
              {t('intake.start', { defaultValue: 'Fill intake form' })}
            </button>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              className="input"
              placeholder={t('intake.complaintPh', { defaultValue: 'Main concern (e.g. chest tightness)' })}
              value={form.chiefComplaint}
              onChange={(e) => setForm({ ...form, chiefComplaint: e.target.value })}
            />
            <textarea
              className="input"
              rows={2}
              placeholder={t('intake.symptomsPh', { defaultValue: 'Symptoms / details (optional)' })}
              value={form.symptoms}
              onChange={(e) => setForm({ ...form, symptoms: e.target.value })}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <input
                className="input"
                type="number"
                min={0}
                placeholder={t('intake.durationPh', { defaultValue: 'Days' })}
                value={form.durationDays}
                onChange={(e) => setForm({ ...form, durationDays: e.target.value })}
              />
              <select
                className="input"
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: e.target.value })}
              >
                <option value="">{t('intake.severityPh', { defaultValue: 'Severity' })}</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n}>{n}/10</option>
                ))}
              </select>
            </div>
            <input
              className="input"
              placeholder={t('intake.medsPh', { defaultValue: 'Current medicines (optional)' })}
              value={form.currentMeds}
              onChange={(e) => setForm({ ...form, currentMeds: e.target.value })}
            />
            <input
              className="input"
              placeholder={t('intake.allergiesPh', { defaultValue: 'Allergies (optional)' })}
              value={form.allergies}
              onChange={(e) => setForm({ ...form, allergies: e.target.value })}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className={`btn btn-ghost btn-sm${isBn ? ' bn' : ''}`} onClick={() => setOpen(false)}>
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button type="button" className={`btn btn-primary btn-sm${isBn ? ' bn' : ''}`} disabled={busy} onClick={() => void submit()}>
                {busy ? t('common.saving', { defaultValue: 'Saving…' }) : t('intake.send', { defaultValue: 'Send to doctor' })}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

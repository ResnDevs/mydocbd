import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { INITIAL_DIAGNOSIS_OPTIONS } from '@connected-care/types';
import { StatusBar } from './StatusBar';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { alerts as mockAlerts } from '@/data/patientData';
import { useToast } from '@/context/ToastContext';
import { useMobileShell } from '@/context/MobileShellContext';
import { uploadPatientReport, usePatient } from '@/context/PatientContext';
import { ChatPage } from '@/pages/ChatPage';
import { DrugSearchSheet } from '@/components/DrugSearchSheet';
import { HealthSheet } from '@/components/HealthSheet';
import { BookingCalendar } from '@/components/BookingCalendar';

export type MobileTab = 'home' | 'medicines' | 'history' | 'appointments' | 'profile' | 'careplan';

interface PhoneShellProps {
  tab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
  children: ReactNode;
  darkStatus?: boolean;
  embedded?: boolean;
}

export function PhoneShell({ tab, onTabChange, children, darkStatus = false, embedded = false }: PhoneShellProps) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const desktopPath = location.pathname.startsWith('/patient') ? '/patient/desktop' : '/desktop';
  const { showToast } = useToast();
  const { sheet, bookDoctor, openSheet, closeSheet } = useMobileShell();
  const { profile, alerts: liveAlerts, messages, sendMessage, requestAppointment, bookTime, refresh, familyMembers } = usePatient();
  const [messageText, setMessageText] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const displayAlerts = liveAlerts.length > 0
    ? liveAlerts
    : mockAlerts.map((a) => ({
        id: a.id,
        ic: a.ic,
        title: t(a.titleKey),
        detail: t(a.detailKey),
        time: a.time,
        color: a.color as [string, string],
      }));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [bookDiagnosis, setBookDiagnosis] = useState('');
  const [bookDiagnosisOther, setBookDiagnosisOther] = useState('');
  const [bookReason, setBookReason] = useState('');
  const [bookSubmitting, setBookSubmitting] = useState(false);
  const [calSlot, setCalSlot] = useState<{ startsAt: string; endsAt: string; booked: boolean } | null>(null);
  const [bookForFamilyId, setBookForFamilyId] = useState('');
  const isBn = i18n.language === 'bn';
  const bookForMember = familyMembers.find((m) => m.id === bookForFamilyId);
  const familyPayload = bookForMember
    ? { forFamilyName: bookForMember.name, forFamilyRelation: bookForMember.relation }
    : {};

  const navItems: { id: MobileTab | 'fab'; icon?: string; label?: string }[] = [
    { id: 'home', icon: 'home', label: t('nav.home') },
    { id: 'careplan', icon: 'plan', label: t('nav.carePlan') },
    { id: 'fab' },
    { id: 'medicines', icon: 'pill', label: t('nav.medicines') },
    { id: 'profile', icon: 'profile', label: t('nav.profile') },
  ];

  const quickActions = [
    {
      icon: 'appt',
      bg: 'var(--tint-blue)',
      fg: '#2563A8',
      label: t('quickActions.bookAppointment'),
      action: () => {
        closeSheet();
        onTabChange('appointments');
      },
    },
    {
      icon: 'scan',
      bg: 'var(--tint-pink)',
      fg: '#8a3556',
      label: t('quickActions.scanUpload'),
      action: () => openSheet('scan'),
    },
    {
      icon: 'ai',
      bg: 'var(--tint-mint)',
      fg: '#3F7A68',
      label: t('quickActions.askAssistant'),
      action: () => openSheet('chat'),
    },
    {
      icon: 'upload',
      bg: 'var(--tint-yellow)',
      fg: '#8A7515',
      label: t('quickActions.uploadReport'),
      action: () => openSheet('scan'),
    },
    {
      icon: 'drug',
      bg: 'var(--tint-primary)',
      fg: 'var(--color-primary)',
      label: t('quickActions.searchMedicine'),
      action: () => openSheet('drugs'),
    },
    {
      icon: 'pill',
      bg: 'var(--tint-mint)',
      fg: '#3F7A68',
      label: t('quickActions.healthTools', { defaultValue: 'Health tools' }),
      action: () => openSheet('health'),
    },
  ];

  const resolvedDiagnosis =
    bookDiagnosis === 'Other' ? bookDiagnosisOther.trim() : bookDiagnosis;

  return (
    <div className={embedded ? 'stage stage-embedded' : 'stage'}>
      {!embedded && (
      <div className="stage-intro">
        <span className="badge b-mint">
          <i className="d" />
          {t('stage.badge')}
        </span>
        <h2>{t('stage.title')}</h2>
        <p>{t('stage.description')}</p>
        <div className="hint">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15 3h4a2 2 0 0 1 2 2v4M9 21H5a2 2 0 0 1-2-2v-4M21 15v4a2 2 0 0 1-2 2h-4M3 9V5a2 2 0 0 1 2-2h4" />
          </svg>
          {t('stage.hintTabs')}
        </div>
        <div className="hint">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M5 12h14M12 5v14" />
          </svg>
          {t('stage.hintFab')}
        </div>
        <Link className="btn btn-soft btn-sm" to={desktopPath} style={{ marginTop: 18, display: 'inline-block' }}>
          🖥 {t('stage.desktopLink')}
        </Link>
      </div>
      )}

      <div className={embedded ? 'phone phone-embedded' : 'phone'}>
        <div className="screen">
          <div className="notch" />
          <StatusBar dark={darkStatus} />
          <div className="body">{children}</div>

          <nav className="bottomnav">
            {navItems.map((item) =>
              item.id === 'fab' ? (
                <div key="fab" className="navfab">
                  <button type="button" onClick={() => openSheet('actions')} aria-label="Quick actions">
                    <Icon name="plus" />
                  </button>
                </div>
              ) : (
                <button
                  key={item.id}
                  type="button"
                  className={`navbtn${tab === item.id ? ' on' : ''}`}
                  onClick={() => onTabChange(item.id as MobileTab)}
                >
                  <Icon name={item.icon!} />
                  <span className={isBn ? 'bn' : ''}>{item.label}</span>
                </button>
              ),
            )}
          </nav>

          <Sheet open={sheet === 'actions'} onClose={closeSheet} title={t('quickActions.title')} titleBn={isBn}>
            <div className="sheet-body">
              {quickActions.map((a) => (
                <div key={a.label} className="prow" onClick={a.action} role="button" tabIndex={0}>
                  <div className="pic" style={{ background: a.bg, color: a.fg }}>
                    <Icon name={a.icon} size={19} />
                  </div>
                  <div className={`pl${isBn ? ' bn' : ''}`}>{a.label}</div>
                  <span className="chev">
                    <Icon name="chev" size={18} />
                  </span>
                </div>
              ))}
            </div>
          </Sheet>

          <Sheet open={sheet === 'chat'} onClose={closeSheet} title={t('chat.title')} titleBn={isBn}>
            <ChatPage variant="sheet" />
          </Sheet>

          <Sheet open={sheet === 'scan'} onClose={closeSheet} title={t('scan.title')} titleBn={isBn}>
            <div className="sheet-body">
              <div className="scanbox">
                <div className="ic">
                  <Icon name="camera" size={30} />
                </div>
                <h4 className={isBn ? 'bn' : ''}>{t('scan.takePhoto')}</h4>
                <p className={isBn ? 'bn' : ''}>{t('scan.takePhotoHint')}</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file || !profile) return;
                  setUploading(true);
                  try {
                    await uploadPatientReport(profile.id, file, 'report');
                    refresh();
                    closeSheet();
                    showToast(t('scan.uploadSuccess') || 'Report uploaded');
                  } catch {
                    showToast('Upload failed — sign in as a patient');
                  } finally {
                    setUploading(false);
                    e.target.value = '';
                  }
                }}
              />
              <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                <button
                  type="button"
                  className={`btn btn-primary${isBn ? ' bn' : ''}`}
                  style={{ flex: 1 }}
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Icon name="camera" size={17} /> {t('scan.camera')}
                </button>
                <button
                  type="button"
                  className={`btn btn-ghost${isBn ? ' bn' : ''}`}
                  style={{ flex: 1 }}
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Icon name="upload" size={17} /> {t('scan.upload')}
                </button>
              </div>
              <div className={`info-banner${isBn ? ' bn' : ''}`}>
                <Icon name="info" size={17} />
                {t('scan.info')}
              </div>
            </div>
          </Sheet>

          <Sheet open={sheet === 'book'} onClose={closeSheet} title={t('book.title')} titleBn={isBn}>
            <div className="sheet-body">
              {bookDoctor && (
              <div className="doc-card" style={{ padding: '0 0 14px' }}>
                <div
                  className="dav avatar-init"
                  style={{ background: 'linear-gradient(135deg,#8CB9F3,#252B60)' }}
                >
                  {bookDoctor.init}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="dn">{bookDoctor.name}</div>
                  <div className={`ds${isBn ? ' bn' : ''}`}>
                    {bookDoctor.spec} · {bookDoctor.fee}
                  </div>
                </div>
              </div>
              )}
              <div className={`pl${isBn ? ' bn' : ''}`} style={{ marginBottom: 8 }}>
                {t('book.selectTime', { defaultValue: 'Pick an available time' })}
              </div>
              <div style={{ marginBottom: 16 }}>
                {bookDoctor && (
                  <BookingCalendar
                    doctorId={bookDoctor.id}
                    chamberId={bookDoctor.chamberId}
                    selected={calSlot}
                    onSelect={setCalSlot}
                  />
                )}
              </div>
              <div className="field" style={{ marginBottom: 12 }}>
                <label className={isBn ? 'bn' : ''}>Booking for</label>
                <select className="input" value={bookForFamilyId} onChange={(e) => setBookForFamilyId(e.target.value)}>
                  <option value="">Myself</option>
                  {familyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.relation})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 12 }}>
                <label className={isBn ? 'bn' : ''}>Initial diagnosis *</label>
                <select className="input" value={bookDiagnosis} onChange={(e) => setBookDiagnosis(e.target.value)}>
                  <option value="">Select complaint…</option>
                  {INITIAL_DIAGNOSIS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
                {bookDiagnosis === 'Other' && (
                  <input
                    className="input"
                    style={{ marginTop: 8 }}
                    placeholder="Describe symptoms…"
                    value={bookDiagnosisOther}
                    onChange={(e) => setBookDiagnosisOther(e.target.value)}
                  />
                )}
              </div>
              <div className="field" style={{ marginBottom: 16 }}>
                <label className={isBn ? 'bn' : ''}>{t('book.reason')}</label>
                <textarea
                  className="input"
                  rows={2}
                  placeholder={t('book.reasonPlaceholder')}
                  value={bookReason}
                  onChange={(e) => setBookReason(e.target.value)}
                />
              </div>
              <button
                type="button"
                className={`btn btn-primary btn-lg${isBn ? ' bn' : ''}`}
                style={{ width: '100%' }}
                disabled={!bookDoctor || !resolvedDiagnosis || bookSubmitting}
                onClick={async () => {
                  if (!bookDoctor || !resolvedDiagnosis) return;
                  setBookSubmitting(true);
                  try {
                    if (calSlot && bookDoctor.chamberId) {
                      // Picked a real availability slot → instant confirmed booking.
                      await bookTime({
                        doctorId: bookDoctor.id,
                        chamberId: bookDoctor.chamberId,
                        startsAt: calSlot.startsAt,
                        reason: bookReason || undefined,
                        initialDiagnosis: resolvedDiagnosis,
                        ...familyPayload,
                      });
                      closeSheet();
                      setBookDiagnosis('');
                      setBookDiagnosisOther('');
                      setBookReason('');
                      setBookForFamilyId('');
                      setCalSlot(null);
                      showToast(t('book.confirmed', { defaultValue: 'Appointment confirmed' }));
                    } else {
                      // No schedule / no slot chosen → request or waitlist.
                      const slot = new Date();
                      slot.setDate(slot.getDate() + 1);
                      slot.setHours(10, 0, 0, 0);
                      await requestAppointment({
                        doctorId: bookDoctor.id,
                        chamberId: bookDoctor.chamberId,
                        reason: bookReason || undefined,
                        initialDiagnosis: resolvedDiagnosis,
                        preferredSlot: slot.toISOString(),
                        source: 'waitlist',
                        ...familyPayload,
                      });
                      closeSheet();
                      setBookDiagnosis('');
                      setBookDiagnosisOther('');
                      setBookReason('');
                      setBookForFamilyId('');
                      setCalSlot(null);
                      showToast(t('appointments.waitlistJoined', { defaultValue: 'Joined waitlist — we will notify you if a slot opens' }));
                    }
                  } catch (e) {
                    showToast(
                      e instanceof Error && /no longer available|just booked/i.test(e.message)
                        ? t('book.slotTaken', { defaultValue: 'That slot was just taken — pick another' })
                        : t('book.failed', { defaultValue: 'Could not book — sign in as a patient' }),
                    );
                  } finally {
                    setBookSubmitting(false);
                  }
                }}
              >
                {calSlot
                  ? t('book.confirm', { defaultValue: 'Confirm booking' })
                  : t('book.waitlist', { defaultValue: 'Join waitlist' })}
              </button>
            </div>
          </Sheet>

          <Sheet open={sheet === 'messages'} onClose={closeSheet} title={t('messages.clinicTitle', { defaultValue: 'Message your clinic' })} titleBn={isBn}>
            <div className="sheet-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 360, overflowY: 'auto' }}>
              {messages.length === 0 ? (
                <p className="muted" style={{ textAlign: 'center', padding: 16 }}>
                  {t('messages.empty', { defaultValue: 'Ask a follow-up question — your doctor will reply here.' })}
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: m.mine ? 'flex-end' : 'flex-start',
                      maxWidth: '85%',
                      padding: '10px 14px',
                      borderRadius: 12,
                      background: m.mine ? 'var(--color-primary)' : 'var(--color-bg-soft)',
                      color: m.mine ? '#fff' : 'inherit',
                      fontSize: 13.5,
                    }}
                  >
                    <div style={{ fontSize: 11, opacity: 0.8, marginBottom: 4 }}>{m.senderName}</div>
                    {m.body}
                  </div>
                ))
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <input
                className="input"
                value={messageText}
                placeholder={t('messages.placeholder', { defaultValue: 'Type your message…' })}
                onChange={(e) => setMessageText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && messageText.trim() && !sendingMessage) {
                    void (async () => {
                      setSendingMessage(true);
                      try {
                        await sendMessage(messageText.trim());
                        setMessageText('');
                      } catch {
                        showToast(t('messages.sendError', { defaultValue: 'Could not send message' }));
                      } finally {
                        setSendingMessage(false);
                      }
                    })();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!messageText.trim() || sendingMessage}
                onClick={() => void (async () => {
                  setSendingMessage(true);
                  try {
                    await sendMessage(messageText.trim());
                    setMessageText('');
                  } catch {
                    showToast(t('messages.sendError', { defaultValue: 'Could not send message' }));
                  } finally {
                    setSendingMessage(false);
                  }
                })()}
              >
                {t('messages.send', { defaultValue: 'Send' })}
              </button>
            </div>
          </Sheet>

          <DrugSearchSheet open={sheet === 'drugs'} onClose={closeSheet} />
          <HealthSheet open={sheet === 'health'} onClose={closeSheet} />

          <Sheet open={sheet === 'alerts'} onClose={closeSheet} title={t('alerts.title')} titleBn={isBn}>
            <div className="sheet-body" style={{ paddingLeft: 0, paddingRight: 0 }}>
              {displayAlerts.length === 0 ? (
                <p className="muted" style={{ padding: 20, textAlign: 'center' }}>{t('alerts.empty', { defaultValue: 'No new alerts' })}</p>
              ) : (
                displayAlerts.map((a) => (
                  <div key={a.id} className="alert-row">
                    <div className="alert-ic" style={{ background: a.color[0], color: a.color[1] }}>
                      <Icon name={a.ic} size={18} />
                    </div>
                    <div className="alert-txt">
                      <div className={`alert-t${isBn ? ' bn' : ''}`}>{a.title}</div>
                      <div className={`alert-d${isBn ? ' bn' : ''}`}>{a.detail}</div>
                    </div>
                    <span className="alert-time">{a.time}</span>
                  </div>
                ))
              )}
            </div>
          </Sheet>
        </div>
      </div>
    </div>
  );
}

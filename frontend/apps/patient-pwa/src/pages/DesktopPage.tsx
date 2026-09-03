import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { patientHelpPath, patientScreenPath } from '@/lib/patient-routes';
import { useTranslation } from 'react-i18next';
import {
  medicines as mockMedicines,
  historyItems as mockHistory,
  doctors as mockDoctors,
  patient as mockPatient,
  type HistoryCategory,
  type MedicineTime,
} from '@/data/patientData';
import { DesktopLangToggle } from '@/components/LangToggle';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { ChatPage } from './ChatPage';
import { MedicalHistoryPage, type MedicalHistoryTab } from './MedicalHistoryPage';
import { RateDoctors, PreVisitIntake } from './AppointmentsPage';
import { DrugSearchSheet } from '@/components/DrugSearchSheet';
import { HealthSheet } from '@/components/HealthSheet';
import { BookingCalendar } from '@/components/BookingCalendar';
import { RescheduleSheet } from '@/components/RescheduleSheet';
import { useMedicines } from '@/context/MedicineContext';
import { useToast } from '@/context/ToastContext';
import { clearPatientSession, isPatientSession, patientFetch } from '@/lib/api';
import {
  fetchPatientAvatarBlob,
  useOptionalPatient,
  type BookableDoctor,
  type HistoryItem,
  type PatientAlert,
  type PatientNotificationPrefs,
} from '@/context/PatientContext';

type DesktopScreen = 'home' | 'medicines' | 'history' | 'appointments' | 'profile';
export type { DesktopScreen };
type Filter = 'all' | HistoryCategory;

const nav: { id: DesktopScreen; icon: string; labelKey: string }[] = [
  { id: 'home', icon: 'home', labelKey: 'desktop.titles.home' },
  { id: 'medicines', icon: 'pill', labelKey: 'desktop.titles.medicines' },
  { id: 'history', icon: 'history', labelKey: 'desktop.titles.history' },
  { id: 'appointments', icon: 'appt', labelKey: 'desktop.titles.appointments' },
  { id: 'profile', icon: 'profile', labelKey: 'desktop.titles.profile' },
];

const historyFilters: { id: Filter; key: string }[] = [
  { id: 'all', key: 'history.filterAll' },
  { id: 'rx', key: 'history.filterPrescriptions' },
  { id: 'report', key: 'history.filterReports' },
  { id: 'appt', key: 'history.filterVisits' },
  { id: 'scan', key: 'desktop.filterScanned' },
];

export function DesktopPage({ inPortal = false, screen: screenProp }: { inPortal?: boolean; screen?: DesktopScreen }) {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { medicines: apiMeds, taken, toggleTaken, takenCount } = useMedicines();
  const patientCtx = useOptionalPatient();
  const { showToast } = useToast();
  const [localScreen, setLocalScreen] = useState<DesktopScreen>('home');
  const screen = screenProp ?? localScreen;
  const [histFilter, setHistFilter] = useState<Filter>('all');
  const [chatOpen, setChatOpen] = useState(false);
  const [bookSubmitting, setBookSubmitting] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [drugsOpen, setDrugsOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [latestVital, setLatestVital] = useState<{ bp: string | null; glucose: number | null; recordedAt: string } | null>(null);
  const [reminderSummary, setReminderSummary] = useState<{ total: number; takenToday: number } | null>(null);
  useEffect(() => {
    void patientFetch<Array<{ bp: string | null; glucose: number | null; recordedAt: string }>>('/me/vitals')
      .then((v) => setLatestVital(v[0] ?? null))
      .catch(() => setLatestVital(null));
    void patientFetch<Array<{ active: boolean; times: string[]; takenTodaySlots: string[] }>>('/me/reminders')
      .then((rs) => {
        const active = rs.filter((r) => r.active);
        setReminderSummary({
          total: active.reduce((n, r) => n + r.times.length, 0),
          takenToday: active.reduce((n, r) => n + r.takenTodaySlots.length, 0),
        });
      })
      .catch(() => setReminderSummary(null));
  }, []);
  const bpHigh = (() => {
    if (!latestVital?.bp) return false;
    const [s, d] = latestVital.bp.split('/').map(Number);
    return s >= 140 || d >= 90;
  })();
  const glucoseHigh = latestVital?.glucose != null && latestVital.glucose >= 7.0;
  const [apptBusy, setApptBusy] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState<string | null>(null);
  const [notifPrefs, setNotifPrefs] = useState<PatientNotificationPrefs>({
    smsAppointments: true,
    smsPrescriptions: true,
    smsReminders: true,
    emailAlerts: false,
  });
  const [savingNotifPrefs, setSavingNotifPrefs] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState<MedicalHistoryTab>('prescriptions');
  const [shareCode, setShareCode] = useState<string | null>(null);
  const [bookDoc, setBookDoc] = useState<BookableDoctor | null>(null);
  const [calSlot, setCalSlot] = useState<{ startsAt: string; endsAt: string; booked: boolean } | null>(null);
  const [bookDx, setBookDx] = useState('');
  const [bookForFamilyId, setBookForFamilyId] = useState('');
  const isBn = i18n.language === 'bn';
  const bookForMember = (patientCtx?.familyMembers ?? []).find((m) => m.id === bookForFamilyId);
  const familyPayload = bookForMember
    ? { forFamilyName: bookForMember.name, forFamilyRelation: bookForMember.relation }
    : {};

  const goScreen = (id: DesktopScreen) => {
    setNavOpen(false);
    if (inPortal) return;
    if (screenProp !== undefined) {
      navigate(patientScreenPath(id));
      return;
    }
    setLocalScreen(id);
  };

  const goHistory = (tab: MedicalHistoryTab) => {
    setHistoryTab(tab);
    goScreen('history');
  };

  useEffect(() => {
    setNavOpen(false);
  }, [screen]);

  const liveProfile = patientCtx?.profile;
  const useLive = !!liveProfile && (inPortal || isPatientSession());

  const liveReports = patientCtx?.reports ?? [];
  const livePrescriptions = patientCtx?.prescriptions ?? [];
  const liveProblems = patientCtx?.problems ?? [];
  const liveAlerts: PatientAlert[] = patientCtx?.alerts ?? [];
  const clinicMessages = patientCtx?.messages ?? [];
  const queueStatus = patientCtx?.queueStatus;
  const sendClinicMessage = patientCtx?.sendMessage;
  const cancelAppt = patientCtx?.cancelAppointment;
  const rescheduleAppt = patientCtx?.rescheduleAppointment;
  const updateNotificationPrefs = patientCtx?.updateNotificationPrefs;

  useEffect(() => {
    if (patientCtx?.notificationPrefs) setNotifPrefs(patientCtx.notificationPrefs);
  }, [patientCtx?.notificationPrefs]);

  useEffect(() => {
    let revoked: string | null = null;
    if (!liveProfile?.avatarUrl) {
      setAvatarSrc(null);
      return;
    }
    void fetchPatientAvatarBlob(liveProfile.avatarUrl).then((url) => {
      if (url) {
        revoked = url;
        setAvatarSrc(url);
      }
    });
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [liveProfile?.avatarUrl]);
  const patient = useLive && liveProfile
    ? {
        id: liveProfile.id,
        name: liveProfile.name,
        nameBn: liveProfile.nameBn ?? liveProfile.name,
        init: liveProfile.init,
        age: liveProfile.age,
        sex: liveProfile.sex,
        blood: liveProfile.blood,
        phone: liveProfile.phone,
      }
    : mockPatient;
  const patientName = isBn ? patient.nameBn : patient.name;

  const displayMeds = (useLive ? apiMeds : apiMeds.length > 0 ? apiMeds : mockMedicines).map((m) => ({
    id: m.id,
    name: m.name,
    gen: ('generic' in m ? m.generic : (m as (typeof mockMedicines)[0]).gen) ?? m.name,
    genBn: ('generic' in m ? m.generic : (m as (typeof mockMedicines)[0]).genBn) ?? m.name,
    time: (['morning', 'noon', 'night'].includes(('timeOfDay' in m ? m.timeOfDay : (m as (typeof mockMedicines)[0]).time) as string)
      ? ('timeOfDay' in m ? m.timeOfDay : (m as (typeof mockMedicines)[0]).time)
      : 'morning') as MedicineTime,
    whenKey: 'when' in m ? m.when : (m as (typeof mockMedicines)[0]).whenKey,
    color: ('color' in m ? m.color : ['var(--tint-blue)', '#2563A8']) as [string, string],
  }));

  const historyItems: Array<HistoryItem | (typeof mockHistory)[0]> = useLive
    ? (patientCtx?.history ?? [])
    : patientCtx?.history?.length
      ? patientCtx.history
      : mockHistory;
  const filteredHistory = historyItems.filter((h) => {
    const cat = 'cat' in h ? h.cat : (h as HistoryItem).cat;
    return histFilter === 'all' || cat === histFilter;
  });

  const upcomingAppt = useLive ? patientCtx?.appointments?.find((a) => a.status !== 'cancelled') : null;
  const bookableDoctors: BookableDoctor[] = useLive
    ? (patientCtx?.doctors ?? [])
    : patientCtx?.doctors?.length
      ? patientCtx.doctors
      : mockDoctors.map((d) => ({
    id: d.id,
    name: d.name,
    init: d.init,
    spec: d.specKey,
    chamber: d.chamber,
    fee: d.fee,
  }));

  const confirmBooking = async () => {
    if (!bookDoc || !patientCtx) {
      showToast(t('book.failed', { defaultValue: 'Could not book — sign in as a patient' }));
      return;
    }
    setBookSubmitting(true);
    try {
      if (calSlot && bookDoc.chamberId) {
        await patientCtx.bookTime({
          doctorId: bookDoc.id,
          chamberId: bookDoc.chamberId,
          startsAt: calSlot.startsAt,
          initialDiagnosis: bookDx || undefined,
          ...familyPayload,
        });
        showToast(t('book.confirmed', { defaultValue: 'Appointment confirmed' }));
      } else {
        // No slot chosen / no schedule → fall back to a request the clinic approves.
        const slot = new Date();
        slot.setDate(slot.getDate() + 1);
        slot.setHours(10, 0, 0, 0);
        await patientCtx.requestAppointment({
          doctorId: bookDoc.id,
          chamberId: bookDoc.chamberId,
          preferredSlot: slot.toISOString(),
          initialDiagnosis: bookDx || undefined,
          reason: 'Desktop waitlist',
          source: 'waitlist',
          ...familyPayload,
        });
        showToast(t('appointments.waitlistJoined', { defaultValue: 'Joined waitlist — we will notify you if a slot opens' }));
      }
      setBookDoc(null);
      setBookDx('');
      setBookForFamilyId('');
      setCalSlot(null);
    } catch (e) {
      showToast(
        e instanceof Error && /no longer available|just booked/i.test(e.message)
          ? t('book.slotTaken', { defaultValue: 'That slot was just taken — pick another' })
          : t('book.failed', { defaultValue: 'Could not book — sign in as a patient' }),
      );
    } finally {
      setBookSubmitting(false);
    }
  };

  return (
    <div className={`pd${inPortal ? ' pd-in-portal' : ''}${navOpen ? ' pd-nav-open' : ''}`}>
      {!inPortal && (
      <>
      <div className="pd-overlay" onClick={() => setNavOpen(false)} role="presentation" aria-hidden={!navOpen} />
      <aside className={`pd-side${navOpen ? ' open' : ''}`}>
        <div className="pd-brand">
          <div className="pd-logo">C</div>
          <div>
            <div className="pd-bname">{t('desktop.brand')}</div>
            <div className="pd-bsub">{t('desktop.subtitle')}</div>
          </div>
        </div>
        <nav className="pd-nav">
          {nav.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`pd-link${screen === n.id ? ' on' : ''}`}
              onClick={() => goScreen(n.id)}
            >
              <Icon name={n.icon} />
              <span className={isBn ? 'bn' : ''}>{t(n.labelKey)}</span>
            </button>
          ))}
        </nav>
        <div className="pd-foot">
          <button type="button" className="pd-doc" onClick={() => goScreen('profile')}>
            {avatarSrc ? (
              <img src={avatarSrc} alt="" className="pd-av" style={{ borderRadius: '50%', objectFit: 'cover' }} />
            ) : (
              <div className="pd-av avatar-init bn">{patient.init}</div>
            )}
            <div style={{ minWidth: 0 }}>
              <div className="pd-dn" style={isBn ? { fontFamily: 'var(--font-bn)' } : undefined}>
                {patientName}
              </div>
              <div className="pd-dr">{patient.id}</div>
            </div>
          </button>
        </div>
      </aside>
      </>
      )}

      <div className="pd-main">
        {!inPortal && (
        <header className="pd-top">
          <button type="button" className="pd-menu-btn pd-iconbtn" onClick={() => setNavOpen(true)} aria-label={t('desktop.menu', { defaultValue: 'Menu' })}>
            <Icon name="menu" />
          </button>
          <h2 style={isBn ? { fontFamily: 'var(--font-bn)' } : undefined}>{t(`desktop.titles.${screen}`)}</h2>
          <span className="sp" />
          <div className="tools" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <DesktopLangToggle />
            <button
              type="button"
              className="pd-iconbtn"
              onClick={() => setAlertsOpen(true)}
              aria-label="Notifications"
            >
              {liveAlerts.length > 0 && <span className="dot" />}
              <Icon name="bell" />
            </button>
          </div>
        </header>
        )}
        <main className="pd-content">
          {screen === 'home' && (
            <>
              {queueStatus?.inQueue && (
                <div
                  role="status"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '14px 18px',
                    marginBottom: 16,
                    borderRadius: 14,
                    background: queueStatus.status === 'with_doctor' ? 'var(--tint-green, #E8F2EE)' : 'var(--tint-primary, #E7F0FD)',
                    color: queueStatus.status === 'with_doctor' ? '#2F6B57' : '#1F4F86',
                  }}
                >
                  <Icon name="appt" size={22} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700 }}>
                      {queueStatus.status === 'with_doctor'
                        ? t('queue.withDoctor', { defaultValue: 'You are with the doctor now' })
                        : t('queue.inLine', { defaultValue: 'You are in the waiting room' })}
                    </div>
                    <div style={{ fontSize: 13.5, opacity: 0.85 }}>
                      {queueStatus.token ? `${t('queue.token', { defaultValue: 'Token' })} ${queueStatus.token} · ` : ''}
                      {queueStatus.etaLabel} · {queueStatus.chamber}
                    </div>
                  </div>
                  {queueStatus.status !== 'with_doctor' && queueStatus.ahead != null && (
                    <div style={{ textAlign: 'center', minWidth: 56 }}>
                      <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>{queueStatus.ahead}</div>
                      <div style={{ fontSize: 11, opacity: 0.8 }}>{t('queue.ahead', { defaultValue: 'ahead' })}</div>
                    </div>
                  )}
                </div>
              )}
              <div className="pd-hero">
                {avatarSrc ? (
                  <img src={avatarSrc} alt="" className="pav bn" style={{ objectFit: 'cover' }} />
                ) : (
                  <div className="pav bn">{patient.init}</div>
                )}
                <div>
                  <div className="hi bn">{t('greeting.morning')}</div>
                  <div className="nm bn">{patientName}</div>
                  <div className="meta">
                    {patient.age}y · {patient.sex} · {t('profile.blood')} {patient.blood} · {patient.id}
                  </div>
                </div>
                <div className="right">
                  <div className="hi" style={{ color: '#A9AEC9', fontSize: 12 }}>
                    {t('desktop.nextAppointment')}
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 3 }}>
                    {upcomingAppt
                      ? `${new Date(upcomingAppt.slotAt).toLocaleDateString('en-GB')} · ${new Date(upcomingAppt.slotAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
                      : t('desktop.noUpcoming')}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#A9AEC9', marginTop: 2 }}>
                    {upcomingAppt ? upcomingAppt.chamber : '—'}
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className={`btn btn-soft${isBn ? ' bn' : ''}`} onClick={() => setDrugsOpen(true)}>
                  {t('quickActions.searchMedicine')}
                </button>
                <button type="button" className={`btn btn-ghost${isBn ? ' bn' : ''}`} onClick={() => setChatOpen(true)}>
                  {t('home.askAi')}
                </button>
                <button type="button" className={`btn btn-soft${isBn ? ' bn' : ''}`} onClick={() => setHealthOpen(true)}>
                  {t('quickActions.healthTools', { defaultValue: 'Health tools' })}
                </button>
              </div>

              {(latestVital || reminderSummary) && (
                <div
                  style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', padding: '14px 18px', marginBottom: 16, borderRadius: 14, border: '1px solid var(--color-border)' }}
                >
                  <strong style={{ fontSize: 14 }}>{t('desktop.healthSnapshot', { defaultValue: 'Health snapshot' })}</strong>
                  {latestVital?.bp && (
                    <span style={{ fontSize: 13.5, color: bpHigh ? '#c0392b' : 'inherit', fontWeight: bpHigh ? 700 : 500 }}>
                      BP {latestVital.bp}{bpHigh ? ' ⚠' : ''}
                    </span>
                  )}
                  {latestVital?.glucose != null && (
                    <span style={{ fontSize: 13.5, color: glucoseHigh ? '#c0392b' : 'inherit', fontWeight: glucoseHigh ? 700 : 500 }}>
                      Glucose {latestVital.glucose}{glucoseHigh ? ' ⚠' : ''}
                    </span>
                  )}
                  {reminderSummary && reminderSummary.total > 0 && (
                    <span style={{ fontSize: 13.5 }}>
                      💊 {reminderSummary.takenToday}/{reminderSummary.total} {t('desktop.dosesToday', { defaultValue: 'doses today' })}
                    </span>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setHealthOpen(true)}>
                    {t('desktop.openHealth', { defaultValue: 'Open' })}
                  </button>
                </div>
              )}

              <div className="pd-grid3">
                <QStat icon="pill" bg="var(--tint-blue)" fg="#2563A8" value={String(displayMeds.length)} label={t('desktop.activeMedicines')} isBn={isBn} />
                <QStat icon="report" bg="var(--tint-yellow)" fg="#8A7515" value={String(useLive ? liveReports.length : historyItems.filter((h) => ('cat' in h ? h.cat : '') === 'report').length)} label={t('desktop.reportsOnFile')} isBn={isBn} />
                <QStat icon="followup" bg="var(--tint-orange)" fg="#C2410C" value={String(patientCtx?.appointments?.length ?? 0)} label={t('desktop.upcomingFollowup')} isBn={isBn} />
              </div>

              <div className={`section-title${isBn ? ' bn' : ''}`} style={{ marginTop: 8 }}>{t('medicalHistory.homeSection')}</div>
              <div className="pd-grid2" style={{ marginBottom: 16 }}>
                {(
                  [
                    { tab: 'prescriptions' as const, icon: 'rx', bg: 'var(--tint-primary)', fg: 'var(--color-primary)', label: t('medicalHistory.cards.prescriptions'), meta: livePrescriptions.length ? `${livePrescriptions.length} ${t('medicalHistory.cards.onFile')}` : t('medicalHistory.cards.none') },
                    { tab: 'problems' as const, icon: 'followup', bg: 'var(--tint-orange)', fg: '#C2410C', label: t('medicalHistory.cards.problems'), meta: liveProblems.length ? `${liveProblems.filter((p) => p.active).length} ${t('medicalHistory.active')}` : t('medicalHistory.cards.none') },
                    { tab: 'reports' as const, icon: 'report', bg: 'var(--tint-yellow)', fg: '#8A7515', label: t('medicalHistory.cards.reports'), meta: liveReports.length ? `${liveReports.length} ${t('medicalHistory.cards.onFile')}` : t('medicalHistory.cards.none') },
                    { tab: 'careplan' as const, icon: 'pill', bg: 'var(--tint-mint)', fg: '#3F7A68', label: t('medicalHistory.cards.carePlan'), meta: t('medicalHistory.cards.carePlanMeta') },
                  ] as const
                ).map((card) => (
                  <button
                    key={card.tab}
                    type="button"
                    className="pcard"
                    style={{ textAlign: 'left', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}
                    onClick={() => goHistory(card.tab)}
                  >
                    <div className="pcard-b" style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 16 }}>
                      <div className="ic" style={{ width: 42, height: 42, borderRadius: 12, background: card.bg, color: card.fg, display: 'grid', placeItems: 'center' }}>
                        <Icon name={card.icon} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }} className={isBn ? 'bn' : ''}>{card.label}</div>
                        <div className={`muted${isBn ? ' bn' : ''}`} style={{ fontSize: 12.5, marginTop: 2 }}>{card.meta}</div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="pd-grid2">
                <section className="pcard">
                  <div className="pcard-h">
                    <h3 className={isBn ? 'bn' : ''}>{t('home.todaysMedicines')}</h3>
                    <a role="button" tabIndex={0} onClick={() => goScreen('medicines')} className={isBn ? 'bn' : ''}>
                      {t('home.seeAll')}
                    </a>
                  </div>
                  <div className="pcard-b">
                    {displayMeds.map((m) => (
                      <DesktopMedRow key={m.id} med={m} taken={taken[m.id]} onToggle={() => toggleTaken(m.id)} isBn={isBn} t={t} />
                    ))}
                  </div>
                </section>
                <section className="pcard">
                  <div className="pcard-h">
                    <h3 className={isBn ? 'bn' : ''}>{t('desktop.recentActivity')}</h3>
                    <a role="button" tabIndex={0} onClick={() => goScreen('history')} className={isBn ? 'bn' : ''}>
                      {t('desktop.all')}
                    </a>
                  </div>
                  <div className="pcard-b" style={{ paddingTop: 14 }}>
                    <div className="ptl">
                      {historyItems.slice(0, 3).map((h) =>
                        'color' in h ? (
                          <DesktopTimeline key={h.id} item={h} isBn={isBn} t={t} />
                        ) : (
                          <DesktopTimelineLive key={h.id} item={h as HistoryItem} />
                        ),
                      )}
                    </div>
                  </div>
                </section>
              </div>
            </>
          )}

          {screen === 'medicines' && (
            <>
              <div className={`section-sub${isBn ? ' bn' : ''}`}>
                {t('desktop.dosesTaken', { done: takenCount, total: displayMeds.length })}
              </div>
              {(['morning', 'noon', 'night'] as const).map((time) => {
                const list = displayMeds.filter((m) => m.time === time);
                if (!list.length) return null;
                const labelKey =
                  time === 'morning' ? 'medicines.morning' : time === 'noon' ? 'medicines.noon' : 'medicines.night';
                return (
                  <section key={time} className="pcard" style={{ marginBottom: 16 }}>
                    <div className="pcard-h">
                      <div
                        className="ic"
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 8,
                          display: 'grid',
                          placeItems: 'center',
                          background: 'var(--tint-primary)',
                          color: 'var(--color-primary)',
                        }}
                      >
                        <Icon name="pill" size={16} />
                      </div>
                      <h3 className={isBn ? 'bn' : ''}>{t(labelKey)}</h3>
                    </div>
                    <div className="pcard-b">
                      {list.map((m) => (
                        <DesktopMedRow key={m.id} med={m} taken={taken[m.id]} onToggle={() => toggleTaken(m.id)} isBn={isBn} t={t} />
                      ))}
                    </div>
                  </section>
                );
              })}
            </>
          )}

          {screen === 'history' && (
            inPortal || useLive ? (
              <MedicalHistoryPage initialTab={historyTab} variant="desktop" />
            ) : (
              <>
                <div className="pfilter">
                  {historyFilters.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`chip${histFilter === f.id ? ' active' : ''}${isBn ? ' bn' : ''}`}
                      onClick={() => setHistFilter(f.id)}
                    >
                      {t(f.key)}
                    </button>
                  ))}
                </div>
                <section className="pcard">
                  <div className="pcard-b" style={{ padding: 18 }}>
                    {filteredHistory.length ? (
                      <div className="ptl">
                        {filteredHistory.map((h) =>
                          'color' in h ? (
                            <DesktopTimeline key={h.id} item={h} isBn={isBn} t={t} />
                          ) : (
                            <DesktopTimelineLive key={h.id} item={h as HistoryItem} />
                          ),
                        )}
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--color-muted)' }}>
                        <div className={isBn ? 'bn' : ''} style={{ fontWeight: 600, marginBottom: 4 }}>
                          {t('desktop.nothingTitle')}
                        </div>
                        <div className={isBn ? 'bn' : ''}>{t('desktop.nothingMessage')}</div>
                      </div>
                    )}
                  </div>
                </section>
              </>
            )
          )}

          {screen === 'appointments' && (
            <>
              <section className="pcard" style={{ marginBottom: 18 }}>
                <div className="pcard-h">
                  <h3 className={isBn ? 'bn' : ''}>{t('appointments.upcoming')}</h3>
                </div>
                <div className="pcard-b" style={{ padding: 18 }}>
                  {upcomingAppt ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div className="pdoc" style={{ border: 'none', padding: 0, flex: 1 }}>
                        <div className="av" style={{ background: 'linear-gradient(135deg,#8CB9F3,#252B60)' }}>
                          {patient.init}
                        </div>
                        <div>
                          <div className="nm">{upcomingAppt.chamber}</div>
                          <div className={`sp${isBn ? ' bn' : ''}`}>{upcomingAppt.status}</div>
                          <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <span className="badge b-blue">
                              <i className="d" />
                              {new Date(upcomingAppt.slotAt).toLocaleDateString('en-GB')}
                            </span>
                            <span className="badge b-mint">
                              <i className="d" />
                              {new Date(upcomingAppt.slotAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {upcomingAppt.type === 'video' && upcomingAppt.joinUrl && (
                          <a
                            href={upcomingAppt.joinUrl}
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
                          disabled={apptBusy || !rescheduleAppt}
                          onClick={() => setRescheduleOpen(true)}
                        >
                          {t('home.reschedule')}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-ghost btn-sm${isBn ? ' bn' : ''}`}
                          disabled={apptBusy || !cancelAppt}
                          onClick={() => void (async () => {
                            if (!cancelAppt || !upcomingAppt) return;
                            if (!window.confirm(t('appointments.cancelConfirm', { defaultValue: 'Cancel this appointment?' }))) return;
                            setApptBusy(true);
                            try {
                              await cancelAppt(upcomingAppt.id);
                              showToast(t('appointments.cancelled', { defaultValue: 'Appointment cancelled' }));
                            } catch {
                              showToast(t('appointments.cancelError', { defaultValue: 'Could not cancel' }));
                            } finally {
                              setApptBusy(false);
                            }
                          })()}
                        >
                          {t('appointments.cancel', { defaultValue: 'Cancel' })}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="muted">{t('desktop.noUpcoming')}</p>
                  )}
                </div>
              </section>

              <div className={`section-title${isBn ? ' bn' : ''}`}>{t('desktop.bookNew')}</div>
              <div className={`section-sub${isBn ? ' bn' : ''}`}>{t('desktop.bookNewSub')}</div>
              <section className="pcard">
                <div className="pcard-b" style={{ padding: '6px 18px' }}>
                  {bookableDoctors.map((d) => (
                    <div key={d.id} className="pdoc">
                      <div className="av" style={{ background: 'linear-gradient(135deg,#8CB9F3,#252B60)' }}>
                        {d.init}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div className="nm">{d.name}</div>
                        <div className={`sp${isBn ? ' bn' : ''}`}>
                          {d.spec} · {d.chamber}
                        </div>
                        <div className="sp">{d.fee}</div>
                      </div>
                      <button
                        type="button"
                        className={`btn btn-primary btn-sm${isBn ? ' bn' : ''}`}
                        disabled={bookSubmitting}
                        onClick={() => setBookDoc(d)}
                      >
                        {t('appointments.book')}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
              <PreVisitIntake />
              <RateDoctors />
            </>
          )}

          {screen === 'profile' && (
            <div className="pd-grid2">
              <section className="pcard">
                <div className="pcard-h">
                  <h3 className={isBn ? 'bn' : ''}>{t('profile.personalDetails')}</h3>
                </div>
                <div className="pcard-b" style={{ padding: '8px 18px 14px' }}>
                  {[
                    [t('desktop.fullName'), patientName],
                    [t('desktop.patientId'), patient.id],
                    [t('desktop.ageSex'), `${patient.age}y · ${patient.sex}`],
                    [t('desktop.bloodGroup'), patient.blood],
                    [t('desktop.phone'), patient.phone],
                    [t('desktop.conditions'), liveProfile?.conditions?.join(', ') || t('desktop.conditionsValue')],
                    [t('desktop.allergies'), liveProfile?.allergies?.join(', ') || t('desktop.penicillin')],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '11px 0',
                        borderBottom: '1px solid var(--color-border)',
                        fontSize: 13.5,
                      }}
                    >
                      <span className={`muted${isBn ? ' bn' : ''}`}>{label}</span>
                      <span
                        style={{ fontWeight: 600, color: 'var(--color-heading)' }}
                        className={isBn && /[\u0980-\u09FF]/.test(String(value)) ? 'bn' : ''}
                      >
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
              {useLive && (
                <section className="pcard" style={{ marginBottom: 16 }}>
                  <div className="pcard-h">
                    <h3 className={isBn ? 'bn' : ''}>{t('profile.shareRecords', 'Share my records')}</h3>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => {
                        void patientFetch<{ shareCode: string }>('/me/record-shares', { method: 'POST', body: JSON.stringify({ daysValid: 7 }) })
                          .then((res) => {
                            setShareCode(res.shareCode);
                            showToast(t('profile.shareCreated', 'Share code created (7 days)'));
                          })
                          .catch(() => showToast('Could not create share code'));
                      }}
                    >
                      {t('profile.newShareCode', 'New code')}
                    </button>
                  </div>
                  <div className="pcard-b" style={{ padding: 14 }}>
                    <p className="muted" style={{ fontSize: 13, margin: '0 0 10px' }}>
                      {t('profile.shareHint', 'Give this code to another clinic to import your history.')}
                    </p>
                    {shareCode && (
                      <code style={{ fontSize: 18, fontWeight: 700, letterSpacing: 1 }}>{shareCode}</code>
                    )}
                  </div>
                </section>
              )}
              <section className="pcard">
                <div className="pcard-h">
                  <h3 className={isBn ? 'bn' : ''}>{t('desktop.settings')}</h3>
                </div>
                <div className="pcard-b" style={{ padding: '14px 18px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
                    <span style={{ fontSize: 13.5 }} className={isBn ? 'bn' : ''}>
                      {t('profile.language')}
                    </span>
                    <DesktopLangToggle />
                  </div>
                  {useLive && updateNotificationPrefs && (
                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--color-border)' }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 10 }} className={isBn ? 'bn' : ''}>
                        {t('profile.notifications')}
                      </div>
                      {(
                        [
                          ['smsAppointments', t('profile.notifAppt', { defaultValue: 'Appointment SMS' })],
                          ['smsPrescriptions', t('profile.notifRx', { defaultValue: 'Prescription alerts' })],
                          ['smsReminders', t('profile.notifMed', { defaultValue: 'Medicine reminders' })],
                          ['emailAlerts', t('profile.notifEmail', { defaultValue: 'Email notifications' })],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, fontSize: 13 }}>
                          <input
                            type="checkbox"
                            checked={notifPrefs[key]}
                            onChange={(e) => setNotifPrefs({ ...notifPrefs, [key]: e.target.checked })}
                          />
                          <span className={isBn ? 'bn' : ''}>{label}</span>
                        </label>
                      ))}
                      <button
                        type="button"
                        className={`btn btn-soft btn-sm${isBn ? ' bn' : ''}`}
                        style={{ width: '100%', marginTop: 4 }}
                        disabled={savingNotifPrefs}
                        onClick={() => void (async () => {
                          setSavingNotifPrefs(true);
                          try {
                            await updateNotificationPrefs(notifPrefs);
                            showToast(t('profile.prefsSaved', { defaultValue: 'Notification preferences saved' }));
                          } catch {
                            showToast(t('profile.prefsError', { defaultValue: 'Could not save preferences' }));
                          } finally {
                            setSavingNotifPrefs(false);
                          }
                        })()}
                      >
                        {savingNotifPrefs ? 'Saving…' : t('profile.savePrefs', { defaultValue: 'Save preferences' })}
                      </button>
                    </div>
                  )}
                  {useLive && sendClinicMessage && (
                    <button
                      type="button"
                      className={`btn btn-soft${isBn ? ' bn' : ''}`}
                      style={{ width: '100%', marginTop: 12 }}
                      onClick={() => setMessagesOpen(true)}
                    >
                      {t('messages.clinicTitle', { defaultValue: 'Message your clinic' })}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn btn-soft${isBn ? ' bn' : ''}`}
                    style={{ width: '100%', marginTop: 12 }}
                    onClick={() => navigate(patientHelpPath())}
                  >
                    {t('help.title', { defaultValue: 'Help & FAQ' })}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-ghost${isBn ? ' bn' : ''}`}
                    style={{ width: '100%', marginTop: 8 }}
                    onClick={() => {
                      clearPatientSession();
                      navigate('/login', { replace: true });
                    }}
                  >
                    {t('desktop.logOut')}
                  </button>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {!inPortal && (
        <nav className="pd-bottomnav" aria-label={t('desktop.mainNav', { defaultValue: 'Main navigation' })}>
          {nav.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`pd-bnav${screen === n.id ? ' on' : ''}`}
              onClick={() => goScreen(n.id)}
            >
              <Icon name={n.icon} size={20} />
              <span className={isBn ? 'bn' : ''}>{t(n.labelKey)}</span>
            </button>
          ))}
        </nav>
      )}

      <DrugSearchSheet open={drugsOpen} onClose={() => setDrugsOpen(false)} viewport={!inPortal} />
      <HealthSheet open={healthOpen} onClose={() => setHealthOpen(false)} viewport={!inPortal} />

      <Sheet
        open={!!bookDoc}
        onClose={() => setBookDoc(null)}
        title={bookDoc ? `${t('appointments.book', { defaultValue: 'Book' })} · ${bookDoc.name}` : ''}
        titleBn={isBn}
        viewport={!inPortal}
      >
        <div className="sheet-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>
            {t('book.pickSlot', { defaultValue: 'Pick an available time' })}
          </div>
          {bookDoc && (
            <BookingCalendar
              doctorId={bookDoc.id}
              chamberId={bookDoc.chamberId}
              selected={calSlot}
              onSelect={setCalSlot}
            />
          )}
          <select className="input" value={bookForFamilyId} onChange={(e) => setBookForFamilyId(e.target.value)}>
            <option value="">Booking for: Myself</option>
            {(patientCtx?.familyMembers ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.relation})
              </option>
            ))}
          </select>
          <input
            className="input"
            placeholder={t('book.reasonPlaceholder', { defaultValue: 'Reason / symptoms (optional)' })}
            value={bookDx}
            onChange={(e) => setBookDx(e.target.value)}
          />
          <button
            type="button"
            className={`btn btn-primary btn-lg${isBn ? ' bn' : ''}`}
            style={{ width: '100%' }}
            disabled={bookSubmitting}
            onClick={() => void confirmBooking()}
          >
            {bookSubmitting
              ? t('common.saving', { defaultValue: 'Saving…' })
                : calSlot
                ? t('book.confirm', { defaultValue: 'Confirm booking' })
                : t('book.waitlist', { defaultValue: 'Join waitlist' })}
          </button>
        </div>
      </Sheet>

      <RescheduleSheet
        open={rescheduleOpen}
        onClose={() => setRescheduleOpen(false)}
        viewport={!inPortal}
        chamberName={upcomingAppt?.chamber}
        currentSlot={upcomingAppt?.slotAt}
        submitting={apptBusy}
        onConfirm={async (preferredSlot, reason) => {
          if (!rescheduleAppt || !upcomingAppt) return;
          setApptBusy(true);
          try {
            await rescheduleAppt(upcomingAppt.id, preferredSlot, reason);
            showToast(t('home.rescheduleRequested', { defaultValue: 'Reschedule request sent' }));
          } catch {
            showToast(t('appointments.rescheduleError', { defaultValue: 'Could not request reschedule' }));
          } finally {
            setApptBusy(false);
          }
        }}
      />

      <Sheet open={messagesOpen} onClose={() => setMessagesOpen(false)} title={t('messages.clinicTitle', { defaultValue: 'Message your clinic' })} titleBn={isBn} viewport={!inPortal}>
        <div className="sheet-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 360, overflowY: 'auto' }}>
          {clinicMessages.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', padding: 16 }}>{t('messages.empty', { defaultValue: 'Ask a follow-up question — your doctor will reply here.' })}</p>
          ) : (
            clinicMessages.map((m) => (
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
        {sendClinicMessage && (
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <input className="input" value={messageText} placeholder={t('messages.placeholder', { defaultValue: 'Type your message…' })} onChange={(e) => setMessageText(e.target.value)} />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!messageText.trim() || sendingMessage}
              onClick={() => void (async () => {
                setSendingMessage(true);
                try {
                  await sendClinicMessage(messageText.trim());
                  setMessageText('');
                  showToast(t('messages.sent', { defaultValue: 'Message sent' }));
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
        )}
      </Sheet>

      <Sheet open={alertsOpen} onClose={() => setAlertsOpen(false)} title={t('alerts.title')} titleBn={isBn} viewport={!inPortal}>
        <div className="sheet-body" style={{ paddingLeft: 0, paddingRight: 0 }}>
          {liveAlerts.length === 0 ? (
            <p className="muted" style={{ padding: 20, textAlign: 'center' }}>{t('alerts.empty', { defaultValue: 'No new alerts' })}</p>
          ) : (
            liveAlerts.map((a) => (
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

      <button
        type="button"
        className="pd-fab"
        id="pchatFab"
        onClick={() => setChatOpen(true)}
      >
        <Icon name="ai" size={19} />
        <span className={isBn ? 'bn' : ''}>{t('desktop.askAi')}</span>
      </button>

      <div className={`pchat-bg${chatOpen ? ' show' : ''}`} onClick={() => setChatOpen(false)} role="presentation" />
      <aside className={`pchat${chatOpen ? ' show' : ''}`} role="dialog" aria-label="AI assistant">
        <div className="pchat-h">
          <div className="pic">
            <Icon name="ai" size={19} />
          </div>
          <div>
            <h3 className={isBn ? 'bn' : ''}>{t('desktop.healthAssistant')}</h3>
            <div className={`s${isBn ? ' bn' : ''}`}>{t('desktop.assistantSub')}</div>
          </div>
          <button type="button" className="pchat-x" onClick={() => setChatOpen(false)} aria-label="Close">
            <Icon name="x" size={17} />
          </button>
        </div>
        <ChatPage variant="desktop" key={i18n.language} />
      </aside>
    </div>
  );
}

function QStat({
  icon,
  bg,
  fg,
  value,
  label,
  isBn,
}: {
  icon: string;
  bg: string;
  fg: string;
  value: string;
  label: string;
  isBn: boolean;
}) {
  return (
    <div className="pcard qstat">
      <div className="ic" style={{ background: bg, color: fg }}>
        <Icon name={icon} />
      </div>
      <div className="v">{value}</div>
      <div className={`l${isBn ? ' bn' : ''}`}>{label}</div>
    </div>
  );
}

function DesktopMedRow({
  med,
  taken,
  onToggle,
  isBn,
  t,
}: {
  med: { id: string; name: string; gen: string; whenKey: string; color: [string, string] };
  taken?: boolean;
  onToggle: () => void;
  isBn: boolean;
  t: (key: string) => string;
}) {
  return (
    <div className="pmed">
      <div className="pic" style={{ background: med.color[0], color: med.color[1] }}>
        <Icon name="pill" />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="nm">
          {med.name}{' '}
          <span style={{ fontWeight: 500, color: 'var(--color-muted)', fontSize: 12.5 }}>
            {med.gen.split(' ').slice(-1)}
          </span>
        </div>
        <div className={`wh${isBn ? ' bn' : ''}`}>{med.whenKey.includes('.') ? t(med.whenKey) : med.whenKey}</div>
      </div>
      <button
        type="button"
        className={`ptake${taken ? ' taken' : ''}`}
        onClick={onToggle}
        aria-label="Mark taken"
      >
        <Icon name="check" />
      </button>
    </div>
  );
}

function DesktopTimelineLive({ item }: { item: HistoryItem }) {
  const icon = item.cat === 'rx' ? 'rx' : item.cat === 'report' ? 'report' : 'appt';
  return (
    <div className="ptl-item">
      <div className="ptl-rail">
        <div className="ptl-dot" style={{ background: 'var(--tint-blue)', color: '#2563A8' }}>
          <Icon name={icon} size={16} />
        </div>
      </div>
      <div className="ptl-card">
        <div className="ptl-top">
          <span className="ptl-type">{item.cat}</span>
          <span className="ptl-date">{item.date}</span>
        </div>
        <div className="ptl-title">{item.summary}</div>
      </div>
    </div>
  );
}

function DesktopTimeline({
  item,
  isBn,
  t,
}: {
  item: (typeof mockHistory)[0];
  isBn: boolean;
  t: (key: string) => string;
}) {
  return (
    <div className="ptl-item">
      <div className="ptl-rail">
        <div className="ptl-dot" style={{ background: item.color[0], color: item.color[1] }}>
          <Icon name={item.icon} size={16} />
        </div>
      </div>
      <div className="ptl-card">
        <div className="ptl-top">
          <span className={`ptl-type${isBn ? ' bn' : ''}`}>{t(item.typeKey)}</span>
          <span className="ptl-date">{item.date}</span>
        </div>
        <div className="ptl-title">{t(item.titleKey)}</div>
        <div className={`ptl-desc${isBn ? ' bn' : ''}`}>{t(item.descKey)}</div>
      </div>
    </div>
  );
}

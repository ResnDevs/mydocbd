import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, MapPin, Stethoscope } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { BLOOD_GROUPS } from '../../lib/constants';
import { INITIAL_DIAGNOSIS_OPTIONS } from '@connected-care/types';
import { usePageMeta } from '../../hooks/usePageMeta';

interface ChamberInfo {
  chamberName: string;
  city: string;
  doctorName: string | null;
  organizationName: string;
}

interface CheckInResult {
  token: string;
  ahead: number;
}

const EMPTY = { name: '', phone: '', age: '', sex: 'M', blood: '', complaint: '' };

/**
 * Public self-check-in, reached by scanning the QR on the chamber door.
 *
 * No login: requiring an account here would defeat the purpose, since the whole
 * point is that a doctor with no assistant needs nobody at the desk. The page
 * therefore asks only for what a receptionist would ask, and the server never
 * tells it whether the person is already a patient — see routes/checkin.ts for
 * why that matters.
 */
export default function SelfCheckInPage() {
  const { token = '' } = useParams();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);

  const { data: chamber, isLoading, isError } = useQuery({
    queryKey: ['public-checkin', token],
    queryFn: () => apiFetch<ChamberInfo>(`/public/checkin/${token}`),
    enabled: !!token,
    retry: false,
  });

  usePageMeta({
    title: chamber ? `Check in · ${chamber.chamberName}` : 'Check in',
    description: 'Take your serial for today’s chamber queue.',
  });

  const checkIn = useMutation({
    mutationFn: () =>
      apiFetch<CheckInResult>(`/public/checkin/${token}`, {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim(),
          age: Number(form.age),
          sex: form.sex,
          blood: form.blood || undefined,
          complaint: form.complaint || undefined,
        }),
      }),
    onError: (e) => setError(e instanceof Error ? e.message : 'Could not check you in. Please ask at the desk.'),
  });

  const submit = () => {
    setError(null);
    if (form.name.trim().length < 2) return setError('Please enter your full name.');
    if (form.phone.trim().length < 6) return setError('Please enter your mobile number.');
    const age = Number(form.age);
    if (!form.age || Number.isNaN(age) || age < 0 || age > 130) return setError('Please enter a valid age.');
    checkIn.mutate();
  };

  if (isLoading) {
    return (
      <main className="checkin-shell">
        <div className="checkin-card">
          <p className="muted">Loading…</p>
        </div>
      </main>
    );
  }

  if (isError || !chamber) {
    return (
      <main className="checkin-shell">
        <div className="checkin-card">
          <h1>Check-in unavailable</h1>
          <p className="muted">
            This code is not active. Please ask at the chamber for help, or scan the current code on the door.
          </p>
        </div>
      </main>
    );
  }

  const result = checkIn.data;

  if (result) {
    return (
      <main className="checkin-shell">
        <div className="checkin-card checkin-done">
          <div className="checkin-tick" aria-hidden>
            <CheckCircle2 size={40} />
          </div>
          <p className="checkin-serial-label">Your serial</p>
          <p className="checkin-serial">{result.token}</p>
          <p className="checkin-ahead">
            {result.ahead === 0
              ? 'You are next to be called.'
              : `${result.ahead} ${result.ahead === 1 ? 'person is' : 'people are'} ahead of you.`}
          </p>
          <p className="muted checkin-note">
            Please keep this screen or note your serial. Wait to be called by {chamber.doctorName ?? 'the doctor'}.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="checkin-shell">
      <div className="checkin-card">
        <header className="checkin-head">
          <h1>{chamber.chamberName}</h1>
          <p className="checkin-sub">
            {chamber.doctorName && (
              <span>
                <Stethoscope size={13} aria-hidden /> {chamber.doctorName}
              </span>
            )}
            <span>
              <MapPin size={13} aria-hidden /> {chamber.city}
            </span>
          </p>
        </header>

        <p className="checkin-lede">Fill this in to take your serial. It takes about 30 seconds.</p>

        <div className="cc-stack g3">
          <div className="cc-field">
            <label htmlFor="ci-name">
              Full name <span className="req" aria-hidden>*</span>
            </label>
            <input
              id="ci-name"
              className="input"
              value={form.name}
              autoComplete="name"
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div className="cc-field">
            <label htmlFor="ci-phone">
              Mobile number <span className="req" aria-hidden>*</span>
            </label>
            <input
              id="ci-phone"
              className="input"
              inputMode="tel"
              autoComplete="tel"
              placeholder="01XXXXXXXXX"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>

          <div className="cc-grid cols-2 g3">
            <div className="cc-field">
              <label htmlFor="ci-age">
                Age <span className="req" aria-hidden>*</span>
              </label>
              <input
                id="ci-age"
                className="input"
                type="number"
                inputMode="numeric"
                min={0}
                max={130}
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
              />
            </div>
            <div className="cc-field">
              <label htmlFor="ci-sex">Sex</label>
              <select
                id="ci-sex"
                className="input"
                value={form.sex}
                onChange={(e) => setForm({ ...form, sex: e.target.value })}
              >
                <option value="M">Male</option>
                <option value="F">Female</option>
              </select>
            </div>
          </div>

          <div className="cc-grid cols-2 g3">
            <div className="cc-field">
              <label htmlFor="ci-blood">Blood group</label>
              <select
                id="ci-blood"
                className="input"
                value={form.blood}
                onChange={(e) => setForm({ ...form, blood: e.target.value })}
              >
                <option value="">Not sure</option>
                {BLOOD_GROUPS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div className="cc-field">
              <label htmlFor="ci-complaint">Why are you here?</label>
              <select
                id="ci-complaint"
                className="input"
                value={form.complaint}
                onChange={(e) => setForm({ ...form, complaint: e.target.value })}
              >
                <option value="">Select…</option>
                {INITIAL_DIAGNOSIS_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <p className="cc-err" role="alert">
              {error}
            </p>
          )}

          <button
            type="button"
            className="btn btn-primary btn-lg btn-block"
            onClick={submit}
            disabled={checkIn.isPending}
          >
            {checkIn.isPending ? 'Taking your serial…' : 'Take my serial'}
          </button>

          <p className="muted checkin-privacy">
            Your details go only to this chamber, to add you to today’s queue.
          </p>
        </div>
      </div>
    </main>
  );
}

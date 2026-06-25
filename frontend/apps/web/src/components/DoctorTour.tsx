import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const STORAGE_KEY = 'cc_doctor_tour_done';

const steps = [
  { title: 'Queue', body: 'Check in walk-ins, call the next patient, and complete visits from the live queue.' },
  { title: 'Patients', body: 'Open any patient to view history, record vitals, and issue prescriptions.' },
  { title: 'Appointments', body: 'Approve pending booking requests and join video visits when scheduled.' },
  { title: 'Prescriptions', body: 'Draft → issue → print A4 Rx. Patients receive an SMS link to view their prescription.' },
];

export function DoctorTour() {
  const [open, setOpen] = useState(() => !localStorage.getItem(STORAGE_KEY));
  const [step, setStep] = useState(0);

  const finish = () => {
    localStorage.setItem(STORAGE_KEY, '1');
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const current = steps[step];

  return (
    <div
      className="portal-tour-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doctor-tour-title"
      onClick={finish}
    >
      <div className="portal-tour-card" onClick={(e) => e.stopPropagation()}>
        <div className="portal-tour-badge">
          Step {step + 1} of {steps.length}
        </div>
        <h2 id="doctor-tour-title">{current.title}</h2>
        <p>{current.body}</p>
        <div className="portal-tour-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={finish}>
            Skip tour
          </button>
          {step < steps.length - 1 ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setStep((s) => s + 1)}>
              Next
            </button>
          ) : (
            <Link to="/app/queue" className="btn btn-primary btn-sm" onClick={finish}>
              Go to queue
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

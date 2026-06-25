import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';

const features = [
  {
    bg: 'var(--tint-blue)',
    color: '#2563A8',
    title: 'Unified medical history',
    desc: 'Every prescription, report and visit on one timeline — readable three ways. Walk into any consultation already knowing the full story.',
  },
  {
    bg: 'var(--tint-primary)',
    color: 'var(--color-primary)',
    title: 'Prescriptions in seconds',
    desc: "Search real Bangladeshi brands, set dosing in taps, and print a clean BMDC-style Rx — or send it straight to the patient's phone.",
  },
  {
    bg: 'var(--tint-yellow)',
    color: '#8A7515',
    title: 'Live, shared queue',
    desc: "Reception checks patients in; the doctor's screen updates instantly. Shorter waits, calmer waiting rooms, no shouting tokens.",
  },
  {
    bg: 'var(--tint-pink)',
    color: '#8a3556',
    title: 'A patient app in Bangla',
    desc: 'Patients carry their medicines, reports and appointments in their pocket — bilingual, with reminders that keep them on track.',
  },
];

/** Public marketing site — matches design-reference/website.html */
export default function WebsitePage() {
  return (
    <div className="lp">
      <header className="lpnav">
        <div className="lpnav-in">
          <div className="logo">C</div>
          <span className="brand">Connected Care</span>
          <nav className="lpnav-links">
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#roles">For your clinic</a>
          </nav>
          <div className="lpnav-cta">
            <Link className="lpbtn lpbtn-ghost" to="/blood/knock-us" style={{ color: 'var(--color-danger)', fontWeight: 600 }}>
              Need blood? Knock us
            </Link>
            <Link className="lpbtn lpbtn-ghost" to="/login">
              Log in
            </Link>
            <Link className="lpbtn lpbtn-primary" to="/onboarding">
              Get started
            </Link>
          </div>
        </div>
      </header>

      <section className="hero">
        <div className="wrap">
          <span className="pill">
            <span className="newtag">New</span>
            Trusted by 400+ clinics in Bangladesh
          </span>
          <h1>
            <span className="l1">One patient record,</span>
            <br />
            <span className="serif">connected across every role of care</span>
          </h1>
          <p className="sub">
            Connected Care links doctors, assistants and patients around a single medical record — live
            queues, complete history, and a Bangla patient app. No more lost prescriptions or duplicate
            files.
          </p>
          <div className="hero-cta">
            <Link className="lpbtn lpbtn-primary lpbtn-lg" to="/onboarding">
              Get started <ArrowRight size={17} />
            </Link>
            <Link className="lpbtn lpbtn-danger lpbtn-lg" to="/blood/knock-us">
              Need blood? Knock us
            </Link>
            <Link className="lpbtn lpbtn-ghost lpbtn-lg" to="/demo">
              Book a demo
            </Link>
          </div>
          <div className="hero-trust">
            <span>✓ No card required</span>
            <span>
              ✓ Set up in <b>a day</b>
            </span>
            <span>
              ✓ <b>BMDC-aligned</b> prescriptions
            </span>
          </div>
        </div>
      </section>

      <section className="logos">
        <div className="wrap">
          <div className="lbl">Trusted by chambers &amp; diagnostic centers across Bangladesh</div>
          <div className="logos-row">
            {['Popular', 'Ibn Sina', 'Labaid', 'Square', 'Medinova'].map((name) => (
              <div key={name} className="logo-chip">
                {name}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="stats">
        <div className="wrap">
          <div className="stats-grid">
            <div className="stat">
              <div className="n">3,184</div>
              <div className="l">Patients seen / month</div>
            </div>
            <div className="stat">
              <div className="n">
                ~14<span style={{ fontSize: 22 }}>min</span>
              </div>
              <div className="l">Avg. wait, down 40%</div>
            </div>
            <div className="stat">
              <div className="n">78%</div>
              <div className="l">Follow-up completion</div>
            </div>
            <div className="stat">
              <div className="n">1,920</div>
              <div className="l">Patient app installs</div>
            </div>
          </div>
        </div>
      </section>

      <section className="section-pad bg-soft" id="features">
        <div className="wrap">
          <div className="shead">
            <span className="pill primary">
              <i />
              Why Connected Care
            </span>
            <h2 style={{ marginTop: 14 }}>Everything about a patient, in one place</h2>
            <p>
              From the first walk-in to every follow-up, prescriptions, lab reports and visits stay
              linked to one record your whole care team can see — so nothing falls through the cracks.
            </p>
          </div>
          <div className="feat-grid">
            {features.map((f) => (
              <div key={f.title} className="feat">
                <div className="ic" style={{ background: f.bg, color: f.color }}>
                  <Check size={24} strokeWidth={1.9} />
                </div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-pad" id="how">
        <div className="wrap">
          <div className="shead">
            <span className="pill blue">
              <i />
              From sign-up to follow-up
            </span>
            <h2 style={{ marginTop: 14 }}>How Connected Care works</h2>
            <p>Bring your chamber online in a day. Five steps from setup to a fully connected practice.</p>
          </div>
          <div className="steps-wrap">
            <div className="steps">
              {[
                ['Sign up', 'Create your clinic and verify with OTP — no card, no installs.'],
                ['Set up your clinic', 'Add doctors, chambers and reception staff with the right roles.'],
                ['Run your day', 'Register patients, manage the live queue, prescribe in seconds.'],
                ['Patients stay connected', 'Records, reminders and reports land in the patient app automatically.'],
                ['Track results', 'See volume, revenue and follow-ups roll up in the admin console.'],
              ].map(([title, desc], i) => (
                <div key={title} className="step">
                  <span className="num">{i + 1}</span>
                  <h4>{title}</h4>
                  <p>{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section-pad bg-soft" id="roles">
        <div className="wrap">
          <div className="shead">
            <span className="pill">
              <i />
              One platform, four roles
            </span>
            <h2 style={{ marginTop: 14 }}>Made for everyone in the clinic</h2>
            <p>
              Each role gets a focused workspace — all reading and writing to the same connected
              record.
            </p>
          </div>
          <div style={{ display: 'grid', gap: 24, maxWidth: 640, margin: '0 auto' }}>
            <Link className="lpbtn lpbtn-ghost" to="/login?role=doctor" style={{ justifyContent: 'space-between' }}>
              Doctor portal <ArrowRight size={17} />
            </Link>
            <Link className="lpbtn lpbtn-ghost" to="/login?next=%2Fdesk&role=assistant&org=popular-diagnostics" style={{ justifyContent: 'space-between' }}>
              Assistant portal <ArrowRight size={17} />
            </Link>
            <Link className="lpbtn lpbtn-ghost" to="/patient/desktop" style={{ justifyContent: 'space-between' }}>
              Patient portal <ArrowRight size={17} />
            </Link>
            <Link className="lpbtn lpbtn-ghost" to="/login?role=admin" style={{ justifyContent: 'space-between' }}>
              Admin console <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </section>

      <section style={{ padding: '20px 0 80px' }}>
        <div className="wrap">
          <div className="cta">
            <h2>Bring your clinic online in a day</h2>
            <p>
              Set up your chamber, invite your team, and start prescribing — your patients get the
              app automatically.
            </p>
            <div className="hero-cta">
              <Link className="lpbtn lpbtn-cta lpbtn-lg" to="/onboarding">
                Start free trial
              </Link>
              <Link className="lpbtn lpbtn-light lpbtn-lg" to="/demo">
                Take the guided tour
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="foot">
        <div className="wrap">
          <div className="foot-grid">
            <div>
              <div className="brand-row">
                <div className="logo">C</div>
                <span className="bn">Connected Care</span>
              </div>
              <p className="blurb">
                The connected healthcare platform for clinics in Bangladesh — one patient record, every
                role, in sync.
              </p>
            </div>
            <div>
              <h5>Product</h5>
              <ul>
                <li>
                  <a href="#features">Features</a>
                </li>
                <li>
                  <a href="#how">How it works</a>
                </li>
                <li>
                  <Link to="/login?role=doctor">Doctor portal</Link>
                </li>
                <li>
                  <Link to="/patient/desktop">Patient portal</Link>
                </li>
              </ul>
            </div>
            <div>
              <h5>Get started</h5>
              <ul>
                <li>
                  <Link to="/onboarding">Sign up</Link>
                </li>
                <li>
                  <Link to="/login">Log in</Link>
                </li>
                <li>
                  <Link to="/">All portals</Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="foot-bot">
            <span>
              © 2026 Connected Care · Dhaka, Bangladesh ·{' '}
              <span className="bn" style={{ fontFamily: 'var(--font-bn)' }}>
                সংযুক্ত স্বাস্থ্যসেবা
              </span>
            </span>
            <span>Demo with sample data — Dhaka &amp; Chittagong chambers</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { portalEntries, portalHref } from '../../data/portals';

// The seed accounts exist in production with the same password, so their
// credentials are shown only in development -- as LoginPage already did. This
// footer printed them on /portals in the production build.
const isDev = import.meta.env.DEV;

/** Portal hub — matches design-reference/index.html */
export default function LandingPage() {
  return (
    <div className="portal-hub">
      <header className="portal-hub-top">
        <div className="logo">C</div>
        <div>
          <div className="brand">MyDocBD</div>
          <div className="brand-sub">Healthcare platform · Bangladesh</div>
        </div>
        <div className="portal-hub-actions">
          <Link className="btn btn-ghost btn-sm portal-hub-btn-demo" to="/demo">
            ▸ Guided demo
          </Link>
          <Link className="btn btn-ghost btn-sm portal-hub-btn" to="/site">
            Public site
          </Link>
          <Link className="btn btn-sm portal-hub-btn portal-hub-btn-blood" to="/blood/knock-us">
            Need blood?
          </Link>
          <Link className="btn btn-ghost btn-sm portal-hub-btn" to="/login">
            Log in
          </Link>
        </div>
      </header>

      <main className="portal-hub-hero">
        <span className="badge b-mint">
          <i className="d" />
          Production-ready prototype
        </span>
        <h1>
          One record, <span className="accent">connected</span>
          <br />
          across every role of care
        </h1>
        <p className="portal-hub-lede">
          Doctors prescribe, assistants manage the front desk, and patients carry their full history
          in their pocket — all in sync. Choose a portal to explore.
        </p>

        <div className="portal-hub-blood-cta">
          <Link className="btn btn-primary btn-lg btn-blood-emergency" to="/blood/knock-us">
            Need blood? Knock us
          </Link>
          <Link className="btn btn-ghost" to="/blood/search">
            Emergency donor search
          </Link>
          <Link className="btn btn-ghost btn-sm" to="/blood">
            Blood support overview
          </Link>
        </div>

        <div className="portal-cards">
          {portalEntries.map((p) => {
            const Icon = p.Icon;
            return (
              <Link key={p.role} to={portalHref(p.role)} className="portal-card">
                <div className="portal-card-icon" style={{ background: p.iconBg, color: p.iconColor }}>
                  <Icon size={27} strokeWidth={1.9} />
                </div>
                <h3>{p.title}</h3>
                <p className="portal-card-desc">{p.desc}</p>
                <ul className="portal-card-feats">
                  {p.feats.map((f) => (
                    <li key={f}>
                      <Check size={15} strokeWidth={2.4} />
                      {f}
                    </li>
                  ))}
                </ul>
                <span className="portal-card-go">
                  {p.cta} <ArrowRight size={16} strokeWidth={2} />
                </span>
              </Link>
            );
          })}
        </div>
      </main>

      <footer className="portal-hub-foot">
        {isDev && (
          <div style={{ marginBottom: 8 }}>
            <strong>Testing:</strong> Doctor/Admin <code>01711042309</code> · Patient <code>01710000005</code> · Assistant <code>01816552091</code> · password <code>demo1234</code> · OTP <code>123456</code>
          </div>
        )}
        MyDocBD · sample data uses Dhaka chambers &amp; Bangladeshi medicine brands ·{' '}
        <span className="bn">সংযুক্ত স্বাস্থ্যসেবা</span>
      </footer>
    </div>
  );
}

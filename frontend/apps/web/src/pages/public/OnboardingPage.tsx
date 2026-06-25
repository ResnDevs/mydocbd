import { Link, Navigate } from 'react-router-dom';

/** Patient onboarding — redirects to the live registration flow */
export default function OnboardingPage() {
  return <Navigate to="/register?role=patient" replace />;
}

export function OnboardingLanding() {
  return (
    <div className="auth-stage">
      <aside className="auth-aside">
        <Link className="auth-brand" to="/">
          <div className="logo">C</div>
          <div><div className="bn-name">Connected Care</div></div>
        </Link>
        <div className="auth-aside-body">
          <h2>Your health record, <span className="accent">in your pocket</span></h2>
          <p>Create your patient account with OTP verification and full profile setup.</p>
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-card">
          <h1>Welcome to Connected Care</h1>
          <p className="lede">Track medicines, appointments and your full medical history — in English or বাংলা.</p>
          <Link className="btn btn-primary btn-lg" to="/register?role=patient" style={{ width: '100%', display: 'block', textAlign: 'center' }}>
            Create patient account
          </Link>
          <Link className="btn btn-ghost" to="/login" style={{ width: '100%', display: 'block', textAlign: 'center', marginTop: 12 }}>
            Already have an account? Sign in
          </Link>
        </div>
      </main>
    </div>
  );
}

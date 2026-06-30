import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useOptionalPortalT } from '../context/PortalI18nContext';
import { ApiError } from '../lib/api';
import { clearSession } from '../lib/session';
import { isAndroidApp, loginUrl } from '../lib/android-app';

interface Props {
  loading?: boolean;
  error?: Error | null;
  empty?: boolean;
  emptyTitle?: string;
  emptyMessage?: string;
  onRetry?: () => void;
  children: ReactNode;
}

export function PageState({
  loading,
  error,
  empty,
  emptyTitle,
  emptyMessage,
  onRetry,
  children,
}: Props) {
  const tOpt = useOptionalPortalT();
  const t = (key: string, fallback: string) => tOpt?.(key, fallback) ?? fallback;
  const resolvedEmptyTitle = emptyTitle ?? t('common.noResults', 'Nothing here yet');

  if (loading) {
    return (
      <div className="page-state" role="status">
        <div className="page-state-spinner" aria-hidden />
        <p>{t('common.loading', 'Loading…')}</p>
      </div>
    );
  }

  if (error) {
    // 401/403 here almost always means a stale or wrong-role session (e.g. token
    // outlived a reseed/role change). Offer a clean re-login so the user isn't stuck.
    const authProblem = error instanceof ApiError && (error.status === 401 || error.status === 403);
    return (
      <div className="page-state page-state-error" role="alert">
        <h3>{authProblem ? t('common.sessionProblem', 'Session problem') : 'Something went wrong'}</h3>
        <p>
          {authProblem
            ? t('common.sessionProblemHint', 'Your session is no longer valid. Please log in again.')
            : error.message}
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          {authProblem && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                clearSession();
                window.location.assign(isAndroidApp() ? loginUrl({ session: 'expired' }) : '/login?session=expired');
              }}
            >
              {t('common.logInAgain', 'Log in again')}
            </button>
          )}
          {onRetry && (
            <button type="button" className={`btn btn-sm ${authProblem ? 'btn-ghost' : 'btn-primary'}`} onClick={onRetry}>
              {t('common.tryAgain', 'Try again')}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (empty) {
    return (
      <div className="page-state">
        <h3>{resolvedEmptyTitle}</h3>
        {emptyMessage && <p className="text-muted">{emptyMessage}</p>}
      </div>
    );
  }

  return <>{children}</>;
}

export function AuthRequiredBanner({ role, next }: { role: string; next?: string }) {
  const home =
    role === 'assistant'
      ? '/desk'
      : role === 'doctor'
        ? '/app/dashboard'
        : role === 'admin'
          ? '/admin'
          : '/patient/desktop';
  const params = new URLSearchParams({ role, next: next ?? home });
  if (role === 'assistant') params.set('org', 'popular-diagnostics');
  return (
    <div className="banner banner-warn" style={{ marginBottom: 16 }}>
      Sign in as <strong>{role}</strong> to use live clinic data.{' '}
      <Link to={`/login?${params.toString()}`}>Sign in</Link>
    </div>
  );
}

import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { AdminPortal } from './AdminPortal';
import { BackendPortal } from './BackendPortal';

type Props = {
  activePage: string;
  title: string;
  children: ReactNode;
};

/** Wraps blood admin pages for either /admin/blood/* or /backend/blood/* routes. */
export function BloodPortalShell({ activePage, title, children }: Props) {
  const isBackend = useLocation().pathname.startsWith('/backend/blood');

  if (isBackend) {
    return (
      <BackendPortal activePage={activePage} title={title}>
        {children}
      </BackendPortal>
    );
  }

  return (
    <AdminPortal activePage={activePage} title={title}>
      {children}
    </AdminPortal>
  );
}

import type { ReactNode } from 'react';
import { AdminPortal } from './AdminPortal';
import { AssistantPortal } from './AssistantPortal';
import { BackendPortal } from './BackendPortal';
import { DoctorPortal } from './DoctorPortal';
import { LabPortal } from './LabPortal';
import { OrgPortal } from './OrgPortal';
import { getSession } from '../lib/session';

/**
 * Wraps a hospital screen in whichever portal the signed-in person belongs to.
 *
 * The bed board is the same board whoever is looking at it — a doctor on rounds,
 * the desk admitting, a technologist finding a bed — so the page is written once
 * and only the chrome around it changes. Copying the page per portal would mean
 * six places to fix the next time a column is added.
 */
export function HospitalFrame({
  activePage,
  title,
  children,
}: {
  activePage: string;
  title: string;
  children: ReactNode;
}) {
  const role = getSession()?.user?.role;
  const props = { activePage, title };

  switch (role) {
    case 'doctor':
      return <DoctorPortal {...props}>{children}</DoctorPortal>;
    case 'assistant':
      return <AssistantPortal {...props}>{children}</AssistantPortal>;
    case 'admin':
      return <AdminPortal {...props}>{children}</AdminPortal>;
    case 'lab_tech':
      return <LabPortal {...props}>{children}</LabPortal>;
    case 'backend_admin':
      return <BackendPortal {...props}>{children}</BackendPortal>;
    default:
      return <OrgPortal {...props}>{children}</OrgPortal>;
  }
}

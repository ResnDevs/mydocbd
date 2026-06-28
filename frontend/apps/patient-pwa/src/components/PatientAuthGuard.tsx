import { Navigate, useLocation } from 'react-router-dom';
import { isPatientSession } from '@/lib/api';

export function PatientAuthGuard({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  if (!isPatientSession()) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <>{children}</>;
}

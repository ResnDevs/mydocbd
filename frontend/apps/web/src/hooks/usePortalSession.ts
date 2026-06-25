import { useNavigate } from 'react-router-dom';
import { apiLogout } from '../lib/api';
import { getSession } from '../lib/session';

export function usePortalSession() {
  const navigate = useNavigate();
  const session = getSession();
  const user = session?.user;

  const logout = async () => {
    await apiLogout();
    navigate('/login?logout=1');
  };

  const initials =
    user?.name
      ?.split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() ?? 'CC';

  return {
    user,
    logout,
    portalUser: user
      ? { userName: user.name, userRole: user.role, userInit: initials }
      : undefined,
  };
}

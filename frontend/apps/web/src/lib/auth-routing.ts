export type PortalRoleKey = 'doctor' | 'assistant' | 'patient' | 'admin' | 'backend' | 'org' | 'lab';

/** Map a portal path to the role required to enter it. */
export function portalRoleForPath(path: string): PortalRoleKey | null {
  if (path.startsWith('/app')) return 'doctor';
  if (path.startsWith('/desk')) return 'assistant';
  if (path.startsWith('/patient')) return 'patient';
  if (path.startsWith('/backend')) return 'backend';
  if (path.startsWith('/org')) return 'org';
  if (path.startsWith('/admin')) return 'admin';
  if (path.startsWith('/lab')) return 'lab';
  return null;
}

/** Whether a signed-in role may open the given path. Patient portal is public (demo without login). */
export function roleCanAccessPath(role: string, path: string): boolean {
  if (path.startsWith('/patient')) return true;
  const required = portalRoleForPath(path);
  if (!required) return true;
  // Backend console = owner only. Admin console = platform staff (owner may also enter).
  if (required === 'backend') return role === 'backend_admin';
  if (required === 'admin') return role === 'admin' || role === 'backend_admin';
  if (required === 'org') return role === 'org_owner';
  // The bench is lab_tech; an admin may look in without being one.
  if (required === 'lab') return role === 'lab_tech' || role === 'admin';
  return role === required;
}

/** Prefer `next` only when the logged-in role is allowed to open that portal. */
export function resolvePostLoginPath(home: string, role: string, next: string | null): string {
  if (!next || !roleCanAccessPath(role, next)) return home;
  return next;
}

export function accountRoleForPortal(portal: PortalRoleKey): string {
  if (portal === 'backend') return 'backend_admin';
  if (portal === 'org') return 'org_owner';
  if (portal === 'lab') return 'lab_tech';
  return portal;
}

/** Pre-select an account that matches the portal the user clicked from the hub. */
export function pickAccountForNext(
  accounts: Array<{ userId: string; role: string }>,
  next: string | null,
  preferredRole?: string | null,
): string | undefined {
  if (preferredRole) {
    const byRole = accounts.find((a) => a.role === preferredRole);
    if (byRole) return byRole.userId;
  }
  if (!next) return undefined;
  const portal = portalRoleForPath(next);
  if (!portal) return undefined;
  const role = accountRoleForPortal(portal);
  return accounts.find((a) => a.role === role)?.userId;
}

export function portalLabel(portal: PortalRoleKey): string {
  switch (portal) {
    case 'doctor':
      return 'Doctor portal';
    case 'assistant':
      return 'Assistant portal';
    case 'patient':
      return 'Patient portal';
    case 'admin':
      return 'Admin console';
    case 'backend':
      return 'Backend console';
    case 'org':
      return 'Organization portal';
    default:
      return 'portal';
  }
}

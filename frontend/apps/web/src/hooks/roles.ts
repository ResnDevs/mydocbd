import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';

/**
 * Role administration. The API is the authority on every rule here: the screen
 * hides platform permissions and labels presets read-only, but a refused grant
 * comes back as a 403 with the reason, and that reason is what the user sees.
 */

export type CataloguePermission = {
  key: string;
  resource: string;
  action: string;
  domain: string;
  label: string;
  sensitive: boolean;
};

export type RoleSummary = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  baseRole: string | null;
  preset: boolean;
  active: boolean;
  permissions: number;
  holders: number;
  editable: boolean;
};

export type RoleDetail = Omit<RoleSummary, 'permissions' | 'holders'> & {
  permissions: Array<{ key: string; label: string; domain: string }>;
};

export type Grant = {
  id: string;
  role: { id: string; name: string; slug: string | null };
  department: { id: string; name: string } | null;
  ward: { id: string; name: string } | null;
  reason: string | null;
  expiresAt: string | null;
  expired: boolean;
  createdAt: string;
};

export type UserGrants = { user: { id: string; name: string; role: string }; grants: Grant[] };

export type UserPermissions = {
  user: { id: string; name: string; role: string };
  permissions: string[];
  scoped: Record<string, Array<{ departmentId: string | null; wardId: string | null }>>;
};

const ROLES = ['admin-roles'] as const;

export function usePermissionCatalogue() {
  return useQuery({
    queryKey: ['admin-permissions'],
    queryFn: () => apiFetch<CataloguePermission[]>('/admin/permissions'),
    staleTime: 10 * 60_000,
  });
}

export function useRoles() {
  return useQuery({ queryKey: ROLES, queryFn: () => apiFetch<RoleSummary[]>('/admin/roles') });
}

export function useRole(id: string | null) {
  return useQuery({
    queryKey: ['admin-role', id],
    queryFn: () => apiFetch<RoleDetail>(`/admin/roles/${id}`),
    enabled: Boolean(id),
  });
}

function useRoleMutation<TVars, TResult = unknown>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ROLES });
      void qc.invalidateQueries({ queryKey: ['admin-role'] });
      void qc.invalidateQueries({ queryKey: ['admin-user-grants'] });
      void qc.invalidateQueries({ queryKey: ['admin-user-permissions'] });
    },
  });
}

export function useCreateRole() {
  return useRoleMutation((body: { name: string; description?: string; permissions: string[] }) =>
    apiFetch<{ id: string; name: string }>('/admin/roles', { method: 'POST', body: JSON.stringify(body) }),
  );
}

export function usePatchRole() {
  return useRoleMutation(
    (vars: { id: string; body: { name?: string; description?: string; permissions?: string[]; active?: boolean } }) =>
      apiFetch(`/admin/roles/${vars.id}`, { method: 'PATCH', body: JSON.stringify(vars.body) }),
  );
}

export function useDeleteRole() {
  return useRoleMutation((id: string) => apiFetch(`/admin/roles/${id}`, { method: 'DELETE' }));
}

export function useUserGrants(userId: string | null) {
  return useQuery({
    queryKey: ['admin-user-grants', userId],
    queryFn: () => apiFetch<UserGrants>(`/admin/users/${userId}/roles`),
    enabled: Boolean(userId),
  });
}

export function useUserPermissions(userId: string | null) {
  return useQuery({
    queryKey: ['admin-user-permissions', userId],
    queryFn: () => apiFetch<UserPermissions>(`/admin/users/${userId}/permissions`),
    enabled: Boolean(userId),
  });
}

export function useGrantRole() {
  return useRoleMutation(
    (vars: { userId: string; roleId: string; reason?: string; expiresAt?: string }) =>
      apiFetch(`/admin/users/${vars.userId}/roles`, {
        method: 'POST',
        body: JSON.stringify({
          roleId: vars.roleId,
          ...(vars.reason ? { reason: vars.reason } : {}),
          ...(vars.expiresAt ? { expiresAt: vars.expiresAt } : {}),
        }),
      }),
  );
}

export function useRevokeGrant() {
  return useRoleMutation((vars: { userId: string; grantId: string }) =>
    apiFetch(`/admin/users/${vars.userId}/roles/${vars.grantId}`, { method: 'DELETE' }),
  );
}

/**
 * What the signed-in user may do, for deciding which controls to offer. Only a
 * convenience: the API decides, and a control shown in error still gets a 403.
 */
export function useMyPermissions() {
  const q = useQuery({
    queryKey: ['my-permissions'],
    queryFn: () => apiFetch<{ role: string; permissions: string[] }>('/me/permissions'),
    staleTime: 5 * 60_000,
  });
  return { can: (key: string) => Boolean(q.data?.permissions.includes(key)), isLoading: q.isLoading };
}

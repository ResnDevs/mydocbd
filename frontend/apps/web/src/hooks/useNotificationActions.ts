import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';

/** Mark notifications read from the bell. Invalidates the shared ['notifications']
 *  key prefix so every portal's notification query (admin/doctor/…) refreshes. */
export function useNotificationActions() {
  const qc = useQueryClient();
  // Portals key their notification query differently (['notifications', role] and
  // ['backend-notifications']); match all of them.
  const invalidate = () =>
    qc.invalidateQueries({
      predicate: (q) => {
        const k = q.queryKey[0];
        return k === 'notifications' || k === 'backend-notifications';
      },
    });

  const markRead = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: invalidate,
  });
  const markAllRead = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST' }),
    onSuccess: invalidate,
  });

  return {
    markRead: (id: string) => markRead.mutate(id),
    markAllRead: () => markAllRead.mutate(),
  };
}

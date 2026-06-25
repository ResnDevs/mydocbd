import { useQuery } from '@tanstack/react-query';
import type { Notification } from '@connected-care/types';
import { apiFetch } from '../lib/api';

export function useAdminNotifications() {
  return useQuery({
    queryKey: ['notifications', 'admin'],
    queryFn: () => apiFetch<Notification[]>('/notifications'),
    refetchInterval: 30_000,
  });
}

import { useQuery } from '@tanstack/react-query';
import type { Notification } from '@connected-care/types';
import { apiFetch } from '../lib/api';

export function useAssistantNotifications() {
  return useQuery({
    queryKey: ['notifications', 'assistant'],
    queryFn: () => apiFetch<Notification[]>('/notifications'),
    refetchInterval: 30_000,
  });
}

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import type { AssistantContext, PermissionKey } from '@connected-care/types';
import { useAssistantContext, useAssistantLinks, useSessionUser } from '../hooks/clinical';

interface AssistantSessionValue {
  assistantId: string;
  context: AssistantContext | null;
  links: Array<{
    doctor: { id: string; name: string; init: string; spec: string; grad: string };
    chambers: Array<{ id: string; name: string; city: string }>;
    link: { perms: string[]; status: string };
  }>;
  perms: PermissionKey[];
  isLoading: boolean;
  setDoctor: (doctorId: string) => Promise<void>;
  setChamber: (chamberId: string) => Promise<void>;
  hasPerm: (perm: PermissionKey) => boolean;
  activeDoctorName: string;
  activeChamberName: string;
}

const AssistantSessionContext = createContext<AssistantSessionValue | null>(null);

export function AssistantSessionProvider({ children }: { children: ReactNode }) {
  const user = useSessionUser();
  const { data: apiContext, isLoading: ctxLoading, update } = useAssistantContext();
  const { data: links = [], isLoading: linksLoading } = useAssistantLinks();

  const context: AssistantContext | null = apiContext
    ? { assistantId: apiContext.assistantId, doctorId: apiContext.doctorId, chamberId: apiContext.chamberId }
    : null;

  const perms = (apiContext?.permissions ?? []) as PermissionKey[];

  const persist = useCallback(
    async (next: { doctorId: string; chamberId: string }) => {
      await update.mutateAsync(next);
    },
    [update],
  );

  const setDoctor = useCallback(
    async (doctorId: string) => {
      if (!context) return;
      const link = links.find((l) => l.doctor.id === doctorId);
      const chamberId = link?.chambers[0]?.id ?? context.chamberId;
      await persist({ doctorId, chamberId });
    },
    [context, links, persist],
  );

  const setChamber = useCallback(
    async (chamberId: string) => {
      if (!context) return;
      await persist({ ...context, chamberId });
    },
    [context, persist],
  );

  const activeLink = useMemo(
    () => links.find((l) => l.doctor.id === context?.doctorId),
    [links, context?.doctorId],
  );

  const value: AssistantSessionValue = {
    assistantId: apiContext?.assistantId ?? user?.id ?? '',
    context,
    links,
    perms,
    isLoading: ctxLoading || linksLoading,
    setDoctor,
    setChamber,
    hasPerm: (perm) => perms.includes(perm),
    activeDoctorName: activeLink?.doctor.name ?? 'Your doctor',
    activeChamberName:
      activeLink?.chambers.find((c) => c.id === context?.chamberId)?.name ?? 'Chamber',
  };

  return (
    <AssistantSessionContext.Provider value={value}>{children}</AssistantSessionContext.Provider>
  );
}

export function useAssistantSession() {
  const ctx = useContext(AssistantSessionContext);
  if (!ctx) throw new Error('useAssistantSession must be used within AssistantSessionProvider');
  return ctx;
}

export function useAssistantSessionOptional() {
  return useContext(AssistantSessionContext);
}

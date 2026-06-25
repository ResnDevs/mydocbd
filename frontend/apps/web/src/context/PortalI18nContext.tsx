import { createContext, useContext, type ReactNode } from 'react';
import { usePortalI18n, type PortalLocale } from '../hooks/usePortalI18n';

type PortalI18nValue = ReturnType<typeof usePortalI18n>;

const PortalI18nContext = createContext<PortalI18nValue | null>(null);

export function PortalI18nProvider({
  value,
  children,
}: {
  value: PortalI18nValue;
  children: ReactNode;
}) {
  return <PortalI18nContext.Provider value={value}>{children}</PortalI18nContext.Provider>;
}

export function usePortalT() {
  const ctx = useContext(PortalI18nContext);
  return (key: string, fallback: string) => ctx?.t(key, fallback) ?? fallback;
}

/** Returns null when outside a portal i18n provider. */
export function useOptionalPortalT() {
  return useContext(PortalI18nContext)?.t ?? null;
}

export function usePortalLocale(): PortalLocale {
  return useContext(PortalI18nContext)?.locale ?? 'en';
}

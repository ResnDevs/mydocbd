import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import type { NavItem, PortalRole } from '@connected-care/types';
import { apiFetch } from '../lib/api';

export type PortalLocale = 'en' | 'bn';
const STORAGE_KEY = 'cc_portal_lang';

function readLocale(): PortalLocale {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

const i18nRoles = new Set<PortalRole>(['doctor', 'assistant', 'admin', 'backend']);

export function usePortalI18n(role: PortalRole) {
  const [locale, setLocaleState] = useState<PortalLocale>(readLocale);

  const setLocale = useCallback((next: PortalLocale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const { data: labels = {} } = useQuery({
    queryKey: ['portal-i18n', role, locale],
    queryFn: async () => {
      const fetches = [
        apiFetch<{ entries: Record<string, string> }>(`/content?locale=${locale}&namespace=nav.${role}`),
        apiFetch<{ entries: Record<string, string> }>(`/content?locale=${locale}&namespace=portal.${role}`),
        apiFetch<{ entries: Record<string, string> }>(`/content?locale=${locale}&namespace=portal.${role}.page`),
        apiFetch<{ entries: Record<string, string> }>(`/content?locale=${locale}&namespace=portal.common`),
      ];
      const [nav, portal, pages, common] = await Promise.all(fetches);
      return { ...common.entries, ...nav.entries, ...portal.entries, ...pages.entries };
    },
    enabled: locale === 'bn' && i18nRoles.has(role),
    staleTime: 5 * 60_000,
  });

  const t = useCallback(
    (key: string, fallback: string) => {
      if (locale === 'en') return fallback;
      if (key.startsWith('portal.')) return labels[key] ?? fallback;
      if (key.startsWith('common.')) return labels[`portal.common.${key.slice(7)}`] ?? fallback;
      return labels[`portal.${role}.page.${key}`] ?? fallback;
    },
    [labels, locale, role],
  );

  const localizedNav = useCallback(
    (nav: NavItem[]) => {
      if (locale === 'en' || !i18nRoles.has(role)) return nav;
      return nav.map((item) => {
        if (item.sec || !item.id) return item;
        const key = `nav.${role}.${item.id}.label`;
        return { ...item, label: labels[key] ?? item.label };
      });
    },
    [labels, locale, role],
  );

  const portalLabelOverride = useMemo(() => {
    if (locale === 'en') return undefined;
    return labels[`portal.${role}.portalLabel`];
  }, [labels, locale, role]);

  const breadcrumbPrefixOverride = useMemo(() => {
    if (locale === 'en') return undefined;
    return labels[`portal.${role}.breadcrumbPrefix`];
  }, [labels, locale, role]);

  return {
    locale,
    setLocale,
    localizedNav,
    portalLabelOverride,
    breadcrumbPrefixOverride,
    showLangToggle: i18nRoles.has(role),
    t,
  };
}

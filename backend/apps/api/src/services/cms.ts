import { prisma } from '@connected-care/db';
import { defaultThemeTokens, mergeTheme } from '@connected-care/backend-shared';

export async function resolveContent(
  locale: string,
  orgId?: string,
  namespace?: string,
  keys?: string[],
): Promise<Record<string, string>> {
  const platform = await prisma.contentEntry.findMany({
    where: {
      organizationId: null,
      locale,
      ...(namespace ? { key: { startsWith: `${namespace}.` } } : {}),
      ...(keys?.length ? { key: { in: keys } } : {}),
    },
  });

  const orgEntries = orgId
    ? await prisma.contentEntry.findMany({
        where: {
          organizationId: orgId,
          locale,
          ...(namespace ? { key: { startsWith: `${namespace}.` } } : {}),
          ...(keys?.length ? { key: { in: keys } } : {}),
        },
      })
    : [];

  const merged: Record<string, string> = {};
  for (const e of platform) merged[e.key] = e.value;
  for (const e of orgEntries) merged[e.key] = e.value;
  return merged;
}

export async function resolveTheme(orgId?: string) {
  if (!orgId) return defaultThemeTokens;
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org) return defaultThemeTokens;
  return mergeTheme((org.themeTokens as Record<string, unknown>) ?? {});
}

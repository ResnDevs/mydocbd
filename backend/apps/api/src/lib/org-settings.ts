import { prisma, type Prisma } from '@connected-care/db';
import { z } from 'zod';

/**
 * Organization.settings is one JSON blob holding two kinds of thing: what an
 * administrator edits on the settings page, and what the server keeps for
 * itself -- the integrations' credentials, doctors' signature and avatar upload
 * keys, device push tokens, patients' preferences, and until 2026-10-30 every
 * staff member's TOTP secret (`twoFactor`, now the UserTwoFactor table).
 *
 * GET /admin/settings and GET /admin/organization returned all of it, so a
 * clinic administrator could read every colleague's authenticator secret, and
 * platform staff the platform's merchant password and storage keys unmasked.
 * PUT /admin/settings then replaced the whole blob with whatever came back,
 * which let an administrator remove a colleague's 2FA or point a doctor's
 * signature at an image of their choosing.
 *
 * Only these keys cross the API. Everything else is written by the route that
 * owns it.
 */
export const EDITABLE_SETTINGS = ['org', 'queue', 'compliance', 'billing', 'critical'] as const;

/**
 * The clinic's billing policy. Both limits are off until a clinic sets them,
 * so a clinic that never opens the settings page bills as it always has.
 *   creditApprovalAboveBdt  a credit note for more than this waits for someone
 *                           other than whoever asked for it
 *   discountLimitPercent    a discount above this share of the bill needs
 *                           discount:approve from whoever gives it
 */
export const billingPolicySchema = z
  .object({
    creditApprovalAboveBdt: z.number().int().min(0).max(100_000_000).nullable().optional(),
    discountLimitPercent: z.number().int().min(0).max(100).nullable().optional(),
  })
  .strict();
export type BillingPolicy = { creditApprovalAboveBdt: number | null; discountLimitPercent: number | null };

/** The policy as stored, read defensively: anything malformed counts as unset. */
export function billingPolicy(settings: unknown): BillingPolicy {
  const parsed = billingPolicySchema.safeParse(((settings ?? {}) as Record<string, unknown>).billing ?? {});
  return {
    creditApprovalAboveBdt: parsed.success ? (parsed.data.creditApprovalAboveBdt ?? null) : null,
    discountLimitPercent: parsed.success ? (parsed.data.discountLimitPercent ?? null) : null,
  };
}

/**
 * Critical care. smsCallout: a high NEWS2 escalation is also sent by SMS to
 * each person told, ward and bed only. Off until a clinic turns it on: it
 * sends text messages, which cost money and reach a phone outside the app.
 */
export const criticalPolicySchema = z.object({ smsCallout: z.boolean().optional() }).strict();
export function smsCalloutOn(settings: unknown): boolean {
  const parsed = criticalPolicySchema.safeParse(((settings ?? {}) as Record<string, unknown>).critical ?? {});
  return parsed.success && parsed.data.smsCallout === true;
}

const editable = new Set<string>(EDITABLE_SETTINGS);

export function editableSettings(settings: unknown): Record<string, unknown> {
  const all = (settings ?? {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(all).filter(([key]) => editable.has(key)));
}

/** The stored blob with the editable keys replaced; every other key kept. */
export function mergeEditableSettings(current: unknown, incoming: Record<string, unknown>): Record<string, unknown> {
  const refused = Object.keys(incoming).filter((key) => !editable.has(key));
  if (refused.length) {
    throw Object.assign(new Error(`Not editable here: ${refused.join(', ')}`), { statusCode: 400 });
  }
  // The other keys are free-form page settings; this one is enforced by the
  // billing routes, so it is checked on the way in rather than trusted later.
  if (incoming.billing !== undefined) {
    const checked = billingPolicySchema.safeParse(incoming.billing);
    if (!checked.success) throw Object.assign(new Error('Billing policy: whole taka for the credit threshold, 0 to 100 for the discount limit'), { statusCode: 400 });
  }
  if (incoming.critical !== undefined && !criticalPolicySchema.safeParse(incoming.critical).success) {
    throw Object.assign(new Error('Critical care: smsCallout is true or false'), { statusCode: 400 });
  }
  return { ...((current ?? {}) as Record<string, unknown>), ...incoming };
}

/**
 * Changes Organization.settings under a row lock, and is the only way to write
 * it. Eighteen writers each read the value, changed one key and wrote the whole
 * of it back, so writers that met kept only the change that landed last: ten
 * patients saving their preferences together kept one, and a doctor's
 * signature, a logo, a push token or a settings-page save could vanish without
 * an error. `change` edits the copy it is given; throw from it to refuse.
 */
export async function changeOrgSettings(
  orgId: string,
  change: (settings: Record<string, unknown>) => void | Promise<void>,
): Promise<Record<string, unknown>> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Organization" WHERE "id" = ${orgId} FOR UPDATE`;
    const org = await tx.organization.findUnique({ where: { id: orgId }, select: { settings: true } });
    const settings = { ...((org?.settings ?? {}) as Record<string, unknown>) };
    await change(settings);
    await tx.organization.update({ where: { id: orgId }, data: { settings: settings as Prisma.InputJsonValue } });
    return settings;
  });
}

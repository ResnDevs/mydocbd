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
export const EDITABLE_SETTINGS = ['org', 'queue', 'compliance'] as const;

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
  return { ...((current ?? {}) as Record<string, unknown>), ...incoming };
}

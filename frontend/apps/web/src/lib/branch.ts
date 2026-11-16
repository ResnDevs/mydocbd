/**
 * The branch picked in the switcher, sent as `x-branch-id` on every API call so
 * that every list and report on the server narrows to it without each page
 * having to know. Empty means every branch the person works at.
 *
 * Kept per browser and cleared at sign-out, so the next person at a shared
 * desk does not inherit it. The server checks it on every request: a branch
 * the person does not work at is refused, not trusted.
 */
const KEY = 'cc_branch';

export function getPickedBranch(): string | null {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

export function setPickedBranch(id: string | null) {
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage unavailable: the switcher simply does not persist.
  }
}

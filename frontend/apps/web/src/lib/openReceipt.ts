import { getApiToken } from './api';

/** Open an authenticated HTML receipt in a new tab (print / save as PDF). */
export async function openHtmlReceipt(path: string) {
  const token = getApiToken();
  const res = await fetch(`/api/v1${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Could not load receipt');
  const html = await res.text();
  const w = window.open('', '_blank', 'width=720,height=900');
  if (!w) throw new Error('Pop-up blocked — allow pop-ups for receipts');
  w.document.write(html);
  w.document.close();
}

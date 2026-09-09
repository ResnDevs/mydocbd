import { LocalQr } from './LocalQr';

/**
 * QR that encodes a prescription verify URL, on printed Rx and public verify
 * pages.
 *
 * This used to build an <img> against api.qrserver.com with the URL in the
 * query string. That share token opens a document carrying the patient's name,
 * age, phone and allergies, so every prescription QR handed the token to a
 * third party's request logs — a privacy problem on its own, and a cross-border
 * transfer question under Bangladesh's PDPA 2026. It now encodes locally, which
 * also means it still works when the chamber's connection does not.
 *
 * The signature is unchanged so call sites did not have to move.
 */
export function VerifyQr({
  url,
  size = 88,
  label = 'Scan to verify',
}: {
  url: string;
  size?: number;
  label?: string;
}) {
  if (!url) return null;
  return <LocalQr url={url} size={size} label={label} className="verify-qr" />;
}

export function rxVerifyUrl(shareTokenOrUrl: string | null | undefined): string | null {
  if (!shareTokenOrUrl) return null;
  if (/^https?:\/\//i.test(shareTokenOrUrl)) return shareTokenOrUrl;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/rx/${shareTokenOrUrl}`;
}

/** QR that encodes a verify URL — used on printed Rx and public verify pages. */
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
  const src = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=1&ecc=M&data=${encodeURIComponent(url)}`;
  return (
    <div className="verify-qr" style={{ textAlign: 'center' }}>
      <img src={src} alt={label} width={size} height={size} style={{ display: 'block', margin: '0 auto' }} />
      <div className="muted" style={{ fontSize: 10, marginTop: 4, maxWidth: size + 24, lineHeight: 1.3 }}>
        {label}
      </div>
    </div>
  );
}

export function rxVerifyUrl(shareTokenOrUrl: string | null | undefined): string | null {
  if (!shareTokenOrUrl) return null;
  if (/^https?:\/\//i.test(shareTokenOrUrl)) return shareTokenOrUrl;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/rx/${shareTokenOrUrl}`;
}

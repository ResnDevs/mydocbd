import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export interface LocalQrProps {
  /** The URL to encode. Never leaves the browser. */
  url: string;
  size?: number;
  label?: string;
  className?: string;
}

/**
 * QR code rendered in the browser.
 *
 * The pre-existing VerifyQr builds an <img> pointing at api.qrserver.com with
 * the payload in the query string, which hands the encoded value to a third
 * party. That is unacceptable for anything token-shaped: a chamber's
 * self-check-in token authorises public writes to a live queue, and a
 * prescription share token opens a document carrying a patient's name, age,
 * phone and allergies. Either one lands in someone else's request logs.
 *
 * This encodes locally, so the value never leaves the device, and the page
 * keeps working with no network at all — which matters for a chamber on a
 * patchy connection.
 */
export function LocalQr({ url, size = 180, label, className }: LocalQrProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!url) {
      setDataUrl(null);
      return;
    }
    QRCode.toDataURL(url, { width: size, margin: 1, errorCorrectionLevel: 'M' })
      .then((d) => {
        if (!cancelled) {
          setDataUrl(d);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [url, size]);

  if (!url) return null;
  if (failed) {
    return (
      <p className="cc-err" role="alert">
        Could not render the QR code. Share the link instead.
      </p>
    );
  }

  return (
    <div className={['local-qr', className].filter(Boolean).join(' ')}>
      {dataUrl ? (
        <img src={dataUrl} alt={label ?? 'QR code'} width={size} height={size} />
      ) : (
        <div className="local-qr-skel skel" style={{ width: size, height: size }} aria-hidden />
      )}
      {label && <div className="local-qr-label">{label}</div>}
    </div>
  );
}

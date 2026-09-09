import { useQrDataUrl } from '../hooks/useQrDataUrl';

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
 * Every QR in the app renders through this. The payloads are tokens: a
 * chamber's self-check-in token authorises public writes to a live queue, and a
 * prescription share token opens a document carrying a patient's name, age,
 * phone and allergies. Encoding via a hosted QR service — as VerifyQr did until
 * this replaced it — puts those tokens in a third party's request logs.
 *
 * Encoding locally keeps the value on the device, and the page keeps working
 * with no network at all, which matters for a chamber on a patchy connection.
 */
export function LocalQr({ url, size = 180, label, className }: LocalQrProps) {
  const { dataUrl, state } = useQrDataUrl(url, size);

  if (!url) return null;
  if (state === 'failed') {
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

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export type QrState = 'none' | 'pending' | 'ready' | 'failed';

/**
 * Encode a URL to a QR data URI in the browser.
 *
 * Everything that renders a QR in this app goes through here, because the
 * payloads are tokens: a prescription share token opens a document carrying the
 * patient's name, age, phone and allergies, and a chamber check-in token
 * authorises writes to a live queue. Building an <img src="https://…qrserver…">
 * puts that token in a third party's request logs, which is both a privacy
 * problem and, under Bangladesh's PDPA 2026, a cross-border transfer question.
 *
 * The `state` is exported because the printed prescription must not go to paper
 * before the code exists — see printPrescription().
 */
export function useQrDataUrl(url: string | null | undefined, size = 180) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [state, setState] = useState<QrState>(url ? 'pending' : 'none');

  useEffect(() => {
    let cancelled = false;
    if (!url) {
      setDataUrl(null);
      setState('none');
      return;
    }
    setState('pending');
    QRCode.toDataURL(url, { width: size, margin: 1, errorCorrectionLevel: 'M' })
      .then((d) => {
        if (cancelled) return;
        setDataUrl(d);
        setState('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setDataUrl(null);
        setState('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [url, size]);

  return { dataUrl, state };
}

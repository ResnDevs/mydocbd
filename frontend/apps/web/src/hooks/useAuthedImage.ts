import { useEffect, useState } from 'react';
import { getApiToken } from '../lib/api';

/** Load an auth-only image (e.g. /avatars/*) as an object URL.
 *  A plain <img> can't send the Bearer token, so fetch the blob with auth and
 *  hand back a blob: URL that any <img src> can render. */
export function useAuthedImage(url?: string | null): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!url) {
      setSrc(null);
      return;
    }
    let objectUrl: string | null = null;
    const token = getApiToken();
    void fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (blob) {
          objectUrl = URL.createObjectURL(blob);
          setSrc(objectUrl);
        }
      })
      .catch(() => setSrc(null));
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);
  return src;
}

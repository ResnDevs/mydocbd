import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * DICOMweb, client side: QIDO-RS to list a study's series and instances,
 * WADO-RS to fetch an instance rendered as JPEG. The API calls the clinic's
 * PACS on the viewer's behalf, so the PACS credentials never reach a browser.
 *
 * The PACS address is typed in by a clinic administrator and then fetched by
 * the platform's server. Unchecked, that is a way to make the platform request
 * its own internal addresses (cloud metadata, the database, other services).
 * In production the address must be https and must not resolve to a private,
 * loopback, link-local or otherwise reserved address; it is checked when saved
 * and again before every request, since a name can be re-pointed after saving.
 */

export interface PacsTarget {
  baseUrl: string;
  username: string | null;
  password: string | null;
}

const err = (statusCode: number, message: string) => Object.assign(new Error(message), { statusCode });

/** True for addresses the platform must never be made to call. */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith('::ffff:')) return isPrivateAddress(v6.slice(7));
  return v6 === '::' || v6 === '::1' || v6.startsWith('fc') || v6.startsWith('fd') || v6.startsWith('fe8') || v6.startsWith('fe9') || v6.startsWith('fea') || v6.startsWith('feb') || v6.startsWith('ff');
}

export async function assertSafePacsUrl(raw: string, production = process.env.NODE_ENV === 'production') {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw err(400, 'Not a URL');
  }
  if (url.username || url.password) throw err(400, 'Put the PACS credentials in their own fields, not in the address');
  if (!production) {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw err(400, 'The PACS address is http or https');
    return;
  }
  if (url.protocol !== 'https:') throw err(400, 'The PACS address must be https');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0) throw err(400, 'The PACS address does not resolve');
  if (addresses.some(isPrivateAddress)) throw err(400, 'The PACS address resolves to a private or reserved network');
}

/** A DICOM UID: digits and dots, at most 64. Anything else would be a path. */
export const isUid = (v: string) => /^[0-9]+(\.[0-9]+)*$/.test(v) && v.length <= 64;

async function get(target: PacsTarget, path: string, accept: string, maxBytes: number) {
  await assertSafePacsUrl(target.baseUrl);
  const headers: Record<string, string> = { accept };
  if (target.username) headers.authorization = `Basic ${Buffer.from(`${target.username}:${target.password ?? ''}`).toString('base64')}`;
  let res: Response;
  try {
    // No redirects: a PACS that answers with one could point the platform anywhere.
    res = await fetch(`${target.baseUrl}${path}`, { headers, redirect: 'manual', signal: AbortSignal.timeout(15_000) });
  } catch {
    throw err(502, 'The PACS did not answer');
  }
  if (res.status === 204 || res.status === 404) return null;
  if (!res.ok) throw err(502, `The PACS answered ${res.status}`);
  const length = Number(res.headers.get('content-length') ?? 0);
  if (length > maxBytes) throw err(502, 'The PACS sent more than the viewer accepts');
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > maxBytes) throw err(502, 'The PACS sent more than the viewer accepts');
  return { body, type: res.headers.get('content-type') ?? '' };
}

type DicomJson = Array<Record<string, { Value?: unknown[] }>>;
const tag = (row: Record<string, { Value?: unknown[] }>, t: string) => row[t]?.Value?.[0];

/** QIDO-RS: a study's series, each with its instances in order. */
export async function seriesOf(target: PacsTarget, studyUid: string) {
  if (!isUid(studyUid)) throw err(400, 'Not a study UID');
  const res = await get(target, `/studies/${studyUid}/series`, 'application/dicom+json', 5_000_000);
  if (!res) return [];
  const series = JSON.parse(res.body.toString('utf8')) as DicomJson;
  const out = [];
  for (const s of series) {
    const uid = String(tag(s, '0020000E') ?? '');
    if (!isUid(uid)) continue;
    const inst = await get(target, `/studies/${studyUid}/series/${uid}/instances`, 'application/dicom+json', 5_000_000);
    const instances = inst ? (JSON.parse(inst.body.toString('utf8')) as DicomJson) : [];
    out.push({
      seriesInstanceUid: uid,
      modality: (tag(s, '00080060') as string | undefined) ?? null,
      description: (tag(s, '0008103E') as string | undefined) ?? null,
      number: (tag(s, '00200011') as number | undefined) ?? null,
      instances: instances
        .map((i) => ({ sopInstanceUid: String(tag(i, '00080018') ?? ''), number: (tag(i, '00200013') as number | undefined) ?? null }))
        .filter((i) => isUid(i.sopInstanceUid))
        .sort((a, b) => (a.number ?? 0) - (b.number ?? 0)),
    });
  }
  return out.sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
}

/** WADO-RS rendered: one instance as a JPEG the browser can show. */
export async function renderedInstance(target: PacsTarget, studyUid: string, seriesUid: string, instanceUid: string) {
  if (![studyUid, seriesUid, instanceUid].every(isUid)) throw err(400, 'Not a DICOM UID');
  const res = await get(target, `/studies/${studyUid}/series/${seriesUid}/instances/${instanceUid}/rendered`, 'image/jpeg', 20_000_000);
  if (!res) throw err(404, 'Image not found on the PACS');
  // Only an image goes back to the browser, whatever else the PACS sends.
  if (!/^image\/(jpeg|png)/.test(res.type)) throw err(502, 'The PACS did not send an image');
  return res;
}

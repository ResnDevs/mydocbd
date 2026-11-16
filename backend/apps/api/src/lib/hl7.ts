/**
 * HL7 v2 result messages (ORU^R01), as an analyser or middleware sends them.
 *
 * Pure: text in, results out, no database. An on-site bridge receives the
 * message over MLLP and posts it here, because a serverless deployment holds no
 * socket open. The parser reads what a result needs and nothing else:
 *
 *   MSH  delimiters, message type, control id (for the ACK)
 *   OBR  OBR-3 filler order number -- the specimen accession
 *   SPM  SPM-2 specimen id, which some senders use for the accession instead
 *   OBX  OBX-3 test code, OBX-5 value, OBX-6 units, OBX-8 flags, OBX-11 status
 *
 * Delimiters come from the message itself (MSH-1, MSH-2), never assumed.
 */

export interface Hl7Result {
  /** The specimen accession the result belongs to. */
  accession: string;
  /** The analyser's test code (OBX-3.1), matched against LabTest.code. */
  code: string;
  /** OBX-3.2, for the report when the code is unknown. */
  name: string | null;
  value: string;
  unit: string | null;
  /** OBX-8, as sent: H, L, HH, LL, A, N ... The server flags from its own ranges. */
  flag: string | null;
  /** OBX-11: F final, C corrected, P preliminary, X could not be obtained, D deleted ... */
  status: string;
}

export interface Hl7Message {
  type: string;
  controlId: string;
  results: Hl7Result[];
}

export class Hl7Error extends Error {}

interface Delims {
  field: string;
  component: string;
  repeat: string;
  escape: string;
  sub: string;
}

/** HL7 escape sequences back to the characters they stand for. */
function unescape(text: string, d: Delims): string {
  if (!text.includes(d.escape)) return text;
  const e = d.escape.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`${e}([FSTRE])${e}`, 'g'), (_, c: string) =>
    ({ F: d.field, S: d.component, T: d.sub, R: d.repeat, E: d.escape })[c] ?? '',
  );
}

export function parseHl7(raw: string): Hl7Message {
  // MLLP framing (VT ... FS CR) may survive the bridge; segments end in CR,
  // and some senders use LF or CRLF.
  const text = raw.replace(/^\x0b/, '').replace(/\x1c\r?$/, '').trim();
  const segments = text.split(/\r\n|\r|\n/).filter((s) => s.length > 0);
  const msh = segments[0];
  if (!msh || !msh.startsWith('MSH') || msh.length < 8) throw new Hl7Error('Not an HL7 message: it does not start with MSH');
  const field = msh[3];
  const enc = msh.slice(4).split(field)[0];
  if (enc.length < 4) throw new Hl7Error('MSH-2 does not carry the four encoding characters');
  const d: Delims = { field, component: enc[0], repeat: enc[1], escape: enc[2], sub: enc[3] };

  // MSH-1 is the field separator itself, so MSH's fields are off by one.
  const mshFields = msh.split(field);
  const mshAt = (n: number) => mshFields[n - 1] ?? '';
  const type = mshAt(9).split(d.component).slice(0, 2).join('^');
  const controlId = mshAt(10);
  if (!/^ORU\^R01$|^OUL\^R2[12]$/.test(type)) throw new Hl7Error(`Message type ${type || '(none)'} is not a result message (ORU^R01)`);

  const results: Hl7Result[] = [];
  let accession = '';
  for (const seg of segments.slice(1)) {
    const f = seg.split(field);
    const at = (n: number) => f[n] ?? '';
    const comp = (v: string, n: number) => unescape(v.split(d.repeat)[0].split(d.component)[n - 1] ?? '', d).trim();
    switch (f[0]) {
      case 'OBR':
        // Filler order number first; the placer's when the filler sent none.
        accession = comp(at(3), 1) || comp(at(2), 1);
        break;
      case 'SPM':
        accession = comp(at(2), 1) || accession;
        break;
      case 'OBX': {
        const code = comp(at(3), 1);
        if (!code) throw new Hl7Error(`OBX-${at(1) || '?'} has no test code`);
        if (!accession) throw new Hl7Error(`OBX for ${code} comes before any OBR naming its specimen`);
        results.push({
          accession,
          code,
          name: comp(at(3), 2) || null,
          // A value may repeat (several readings); the first is the result.
          value: unescape(at(5).split(d.repeat)[0], d).trim(),
          unit: comp(at(6), 1) || null,
          flag: comp(at(8), 1) || null,
          status: comp(at(11), 1) || 'F',
        });
        break;
      }
    }
  }
  return { type, controlId, results };
}

/** The acknowledgement the bridge hands back to the analyser. */
export function hl7Ack(controlId: string, code: 'AA' | 'AE' | 'AR', text = ''): string {
  const now = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return [`MSH|^~\\&|MYDOCBD|LIS|||${now}||ACK^R01|ACK${controlId}|P|2.5.1`, `MSA|${code}|${controlId}${text ? `|${text.replace(/[|^~\\&\r\n]/g, ' ')}` : ''}`].join('\r');
}

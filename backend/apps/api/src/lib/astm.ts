/**
 * ASTM E1394 / CLSI LIS2-A2 result messages, as most bench analysers send them.
 *
 * Pure, like lib/hl7.ts. The bridge may post the records as they came off the
 * wire -- in frames, `<STX> FN text <ETX|ETB> C1 C2 <CR><LF>` -- or already
 * joined; both are accepted. A frame whose checksum does not add up is refused:
 * a corrupted digit in a potassium is worse than no potassium.
 *
 *   H  delimiters (H-2: field, repeat, component, escape)
 *   O  O-3 specimen id -- the accession
 *   R  R-3 universal test id (its 4th component is the analyser's code),
 *      R-4 value, R-5 units, R-7 abnormal flag, R-9 status
 *   L  end of message
 */

export interface AstmResult {
  accession: string;
  code: string;
  name: string | null;
  value: string;
  unit: string | null;
  flag: string | null;
  /** R-9: F final, C correction, P preliminary, X cannot be done ... */
  status: string;
}

export class AstmError extends Error {}

const STX = '\x02';
const ETX = '\x03';

/** Strip LIS2-A2 framing, checking each frame's checksum. Unframed text passes through. */
export function deframe(raw: string): string {
  if (!raw.includes(STX)) return raw;
  let out = '';
  const frame = /\x02([0-7])([^\x02]*?)([\x03\x17])([0-9A-Fa-f]{2})\r?\n?/g;
  let m: RegExpExecArray | null;
  while ((m = frame.exec(raw))) {
    const [, fn, text, end, sum] = m;
    // The checksum is the low byte of the sum of every character from the
    // frame number to the ETX or ETB, inclusive.
    let total = 0;
    for (const ch of fn + text + end) total = (total + ch.charCodeAt(0)) & 0xff;
    if (total !== parseInt(sum, 16)) throw new AstmError(`Frame ${fn} fails its checksum`);
    // An ETB frame is a record split across frames; the text joins without a break.
    out += text;
    if (end === ETX && !text.endsWith('\r')) out += '\r';
  }
  if (out === '') throw new AstmError('Framed message holds no complete frame');
  return out;
}

export function parseAstm(raw: string): { results: AstmResult[] } {
  const text = deframe(raw.replace(/^[\x05\x04]+|[\x05\x04]+$/g, ''));
  // Some bridges strip the framing but leave each record's frame number in front of it.
  const records = text.split(/\r\n|\r|\n/).map((r) => r.replace(/^[0-7](?=[A-Z]\|)/, '')).filter(Boolean);
  const h = records[0];
  if (!h || h[0] !== 'H' || h.length < 5) throw new AstmError('Not an ASTM message: it does not start with an H record');
  const field = h[1];
  const repeat = h[2];
  const component = h[3];
  const escape = h[4];

  const unescape = (v: string) =>
    v.replace(new RegExp(`\\${escape}([FSRE])\\${escape}`, 'g'), (_, c: string) => ({ F: field, S: component, R: repeat, E: escape })[c] ?? '');
  const comp = (v: string | undefined, n: number) => unescape((v ?? '').split(repeat)[0].split(component)[n - 1] ?? '').trim();

  const results: AstmResult[] = [];
  let accession = '';
  for (const rec of records.slice(1)) {
    const f = rec.split(field);
    // f[0] is the record type; ASTM numbers fields from 1 at the type.
    switch (f[0]) {
      case 'O':
        accession = comp(f[2], 1) || comp(f[3], 1);
        break;
      case 'R': {
        // Universal test id: ^^^CODE^NAME by the standard; some send CODE alone.
        const id = f[2] ?? '';
        const parts = id.split(component);
        const code = unescape((parts[3] ?? parts[0] ?? '').trim());
        if (!code) throw new AstmError(`R record ${f[1] ?? '?'} has no test code`);
        if (!accession) throw new AstmError(`Result ${code} comes before any O record naming its specimen`);
        results.push({
          accession,
          code,
          name: unescape((parts[4] ?? '').trim()) || null,
          value: comp(f[3], 1),
          unit: comp(f[4], 1) || null,
          flag: comp(f[6], 1) || null,
          status: comp(f[8], 1) || 'F',
        });
        break;
      }
      case 'L':
        return { results };
    }
  }
  return { results };
}

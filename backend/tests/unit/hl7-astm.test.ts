import { describe, expect, it } from 'vitest';
import { hl7Ack, Hl7Error, parseHl7 } from '../../apps/api/src/lib/hl7.js';
import { AstmError, deframe, parseAstm } from '../../apps/api/src/lib/astm.js';

/**
 * The analyser message parsers, on messages laid out as the standards publish
 * them: an HL7 v2.5.1 ORU^R01 from a haematology analyser, and a CLSI LIS2-A2
 * (ASTM E1394) upload from a chemistry analyser, framed and unframed.
 */

const ORU = [
  'MSH|^~\\&|XN-1000|HAEM|MYDOCBD|LIS|20261116101500||ORU^R01^ORU_R01|MSG00042|P|2.5.1',
  'PID|1||P-00012345^^^LAB||Rahman^Abdur||19800101|M',
  'OBR|1|ORD778|ACC-0001^XN|CBC^Complete blood count|||20261116094000',
  'OBX|1|NM|HGB^Haemoglobin^LN||13.2|g/dL^g/dL|13.0-17.0|N|||F',
  'OBX|2|NM|WBC^White cells||11.8|10*9/L|4.0-11.0|H|||F',
  'OBX|3|ST|COMMENT^Note||Lipaemic \\T\\ haemolysed \\F\\ repeat||||||P',
].join('\r');

describe('HL7 v2 ORU^R01', () => {
  it('reads each result with its accession, code, value, unit, flag and status', () => {
    const m = parseHl7(ORU);
    expect(m.type).toBe('ORU^R01');
    expect(m.controlId).toBe('MSG00042');
    expect(m.results).toEqual([
      { accession: 'ACC-0001', code: 'HGB', name: 'Haemoglobin', value: '13.2', unit: 'g/dL', flag: 'N', status: 'F' },
      { accession: 'ACC-0001', code: 'WBC', name: 'White cells', value: '11.8', unit: '10*9/L', flag: 'H', status: 'F' },
      { accession: 'ACC-0001', code: 'COMMENT', name: 'Note', value: 'Lipaemic & haemolysed | repeat', unit: null, flag: null, status: 'P' },
    ]);
  });

  it('takes delimiters from MSH, not from habit', () => {
    const odd = ORU.replace(/\|/g, '#').replace('#^~\\&#', '#^~\\&#');
    expect(parseHl7(odd).results[0]).toMatchObject({ code: 'HGB', value: '13.2' });
  });

  it('accepts LF line ends and MLLP framing', () => {
    expect(parseHl7(`\x0b${ORU.replace(/\r/g, '\n')}\x1c\r`).results).toHaveLength(3);
  });

  it('uses SPM-2 when the sender puts the accession there', () => {
    const m = parseHl7(['MSH|^~\\&|A|B|C|D|20261116||ORU^R01|9|P|2.5.1', 'OBR|1|||GLU', 'SPM|1|ACC-9^^||SER', 'OBX|1|NM|GLU^Glucose||5.4|mmol/L'].join('\r'));
    expect(m.results[0]).toMatchObject({ accession: 'ACC-9', code: 'GLU', status: 'F' });
  });

  it('refuses what is not a result message, a result without a specimen, and a result without a code', () => {
    expect(() => parseHl7('PID|1')).toThrow(Hl7Error);
    expect(() => parseHl7('MSH|^~\\&|A|B|C|D|1||ADT^A01|1|P|2.5')).toThrow(/not a result message/);
    expect(() => parseHl7('MSH|^~\\&|A|B|C|D|1||ORU^R01|1|P|2.5\rOBX|1|NM|HGB||13')).toThrow(/before any OBR/);
    expect(() => parseHl7('MSH|^~\\&|A|B|C|D|1||ORU^R01|1|P|2.5\rOBR|1||A1\rOBX|1|NM|||13')).toThrow(/no test code/);
  });

  it('acknowledges by control id', () => {
    const ack = hl7Ack('MSG00042', 'AA');
    expect(ack.split('\r')[1]).toBe('MSA|AA|MSG00042');
    expect(hl7Ack('X', 'AE', 'bad|text').split('\r')[1]).toBe('MSA|AE|X|bad text');
  });
});

/** A LIS2-A2 frame: STX, frame number, text, ETX or ETB, checksum, CR LF. */
const frame = (n: number, text: string, last = true) => {
  const end = last ? '\x03' : '\x17';
  let sum = 0;
  for (const ch of `${n}${text}${end}`) sum = (sum + ch.charCodeAt(0)) & 0xff;
  return `\x02${n}${text}${end}${sum.toString(16).toUpperCase().padStart(2, '0')}\r\n`;
};

const RECORDS = [
  'H|\\^&|||AU480^1.0|||||||P|LIS2-A2|20261116101500',
  'P|1||P-00012345||Rahman^Abdur',
  'O|1|ACC-0002||^^^GLU\\^^^CREA|R|20261116094000',
  'R|1|^^^GLU^Glucose|5.4|mmol/L|3.9-6.1|N||F||||20261116100000',
  'R|2|^^^CREA^Creatinine|142|umol/L|62-106|H||F',
  'R|3|^^^K|7.9&E&|mmol/L||HH||C',
  'L|1|N',
];

describe('ASTM E1394 / LIS2-A2', () => {
  it('reads results from unframed records', () => {
    const { results } = parseAstm(RECORDS.join('\r'));
    expect(results).toEqual([
      { accession: 'ACC-0002', code: 'GLU', name: 'Glucose', value: '5.4', unit: 'mmol/L', flag: 'N', status: 'F' },
      { accession: 'ACC-0002', code: 'CREA', name: 'Creatinine', value: '142', unit: 'umol/L', flag: 'H', status: 'F' },
      { accession: 'ACC-0002', code: 'K', name: null, value: '7.9&', unit: 'mmol/L', flag: 'HH', status: 'C' },
    ]);
  });

  it('reads the same results from frames, one record per frame', () => {
    const framed = '\x05' + RECORDS.map((r, i) => frame((i + 1) % 8, `${r}\r`)).join('') + '\x04';
    expect(parseAstm(framed).results).toEqual(parseAstm(RECORDS.join('\r')).results);
  });

  it('joins a record split across an intermediate (ETB) frame', () => {
    const long = RECORDS[3];
    const framed = frame(1, `${RECORDS[0]}\r`) + frame(2, `${RECORDS[2]}\r`) + frame(3, long.slice(0, 20), false) + frame(4, `${long.slice(20)}\r`) + frame(5, 'L|1|N\r');
    expect(parseAstm(framed).results).toEqual([{ accession: 'ACC-0002', code: 'GLU', name: 'Glucose', value: '5.4', unit: 'mmol/L', flag: 'N', status: 'F' }]);
  });

  it('checks the checksum against a value worked by hand', () => {
    // 1H|\^&|||ANALYSER^1.0|||||||P|LIS2-A2|20261116101500<CR><ETX> sums to 0xC5.
    const text = 'H|\\^&|||ANALYSER^1.0|||||||P|LIS2-A2|20261116101500\r';
    expect(frame(1, text)).toBe(`\x021${text}\x03C5\r\n`);
    expect(deframe(`\x021${text}\x03C5\r\n`)).toBe(text);
  });

  it('refuses a frame whose checksum does not add up', () => {
    const good = frame(1, `${RECORDS[3]}\r`);
    const corrupted = good.replace('5.4', '8.4');
    expect(() => deframe(corrupted)).toThrow(AstmError);
  });

  it('refuses what is not ASTM, and a result without a specimen', () => {
    expect(() => parseAstm('MSH|^~\\&|')).toThrow(/does not start with an H record/);
    expect(() => parseAstm(['H|\\^&|', 'R|1|^^^GLU|5|mmol/L'].join('\r'))).toThrow(/before any O record/);
  });
});

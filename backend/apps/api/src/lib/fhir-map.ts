/**
 * Our records as FHIR R4 resources. Pure mapping, no database: routes/fhir.ts
 * reads (and scopes) the rows and hands them here.
 *
 * Codes: vital signs carry LOINC, the codes the FHIR vital-signs profile
 * requires. Lab results carry the clinic's own test code under a system named
 * for the clinic, and the analyte as text: the catalogue has no LOINC mapping,
 * and inventing one would be worse than saying so.
 */

const SYS = 'https://mydocbd.resndevs.com/fhir';
const LOINC = 'http://loinc.org';
const UCUM = 'http://unitsofmeasure.org';
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : undefined);
const ref = (type: string, id: string) => ({ reference: `${type}/${id}` });
/** Drop undefined so the JSON carries no empty keys. */
const clean = <T extends Record<string, unknown>>(o: T) => JSON.parse(JSON.stringify(o)) as T;

export const operationOutcome = (code: string, diagnostics: string) => ({
  resourceType: 'OperationOutcome',
  issue: [{ severity: 'error', code, diagnostics }],
});

export const searchset = (base: string, resources: Array<Record<string, unknown>>) => ({
  resourceType: 'Bundle',
  type: 'searchset',
  total: resources.length,
  entry: resources.map((r) => ({ fullUrl: `${base}/${r.resourceType}/${r.id}`, resource: r, search: { mode: 'match' } })),
});

export function patient(p: { id: string; name: string; nameBn: string | null; sex: string; age: number; phone: string; district: string | null; area: string | null }) {
  const gender = p.sex === 'M' ? 'male' : p.sex === 'F' ? 'female' : p.sex ? 'other' : 'unknown';
  return clean({
    resourceType: 'Patient',
    id: p.id,
    identifier: [{ system: `${SYS}/patient-id`, value: p.id }],
    name: [{ text: p.name }, ...(p.nameBn ? [{ text: p.nameBn, extension: [{ url: 'http://hl7.org/fhir/StructureDefinition/language', valueCode: 'bn' }] }] : [])],
    gender,
    telecom: p.phone ? [{ system: 'phone', value: p.phone, use: 'mobile' }] : undefined,
    address: p.district || p.area ? [{ district: p.district ?? undefined, line: p.area ? [p.area] : undefined, country: 'BD' }] : undefined,
    // Only an age is recorded, never a date of birth; a birth date would be invented.
    extension: [{ url: `${SYS}/StructureDefinition/age-in-years`, valueInteger: p.age }],
  });
}

const APPT_STATUS: Record<string, string> = { pending: 'planned', confirmed: 'planned', completed: 'finished', cancelled: 'cancelled', declined: 'cancelled', no_show: 'cancelled' };

export function appointmentEncounter(a: { id: string; patientId: string; slotAt: Date; status: string; type: string; initialDiagnosis: string | null }) {
  return clean({
    resourceType: 'Encounter',
    id: `appt-${a.id}`,
    status: APPT_STATUS[a.status] ?? 'unknown',
    class: a.type === 'video'
      ? { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'VR', display: 'virtual' }
      : { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB', display: 'ambulatory' },
    subject: ref('Patient', a.patientId),
    period: { start: iso(a.slotAt) },
    reasonCode: a.initialDiagnosis ? [{ text: a.initialDiagnosis }] : undefined,
  });
}

export function admissionEncounter(a: { id: string; patientId: string; status: string; admittedAt: Date; dischargedAt: Date | null; reason: string | null; diagnosis: string | null; ward: { name: string } }) {
  return clean({
    resourceType: 'Encounter',
    id: `adm-${a.id}`,
    status: a.status === 'admitted' ? 'in-progress' : 'finished',
    class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'IMP', display: 'inpatient encounter' },
    subject: ref('Patient', a.patientId),
    period: { start: iso(a.admittedAt), end: iso(a.dischargedAt) },
    reasonCode: a.reason || a.diagnosis ? [{ text: a.diagnosis ?? a.reason }] : undefined,
    location: [{ location: { display: a.ward.name } }],
  });
}

const vitalCategory = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }];
const labCategory = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory' }] }];
const qty = (value: number, unit: string, code: string) => ({ value, unit, system: UCUM, code });

function vital(id: string, patientId: string, at: Date, loinc: string, display: string, value: Record<string, unknown>) {
  return { resourceType: 'Observation', id, status: 'final', category: vitalCategory, code: { coding: [{ system: LOINC, code: loinc, display }], text: display }, subject: ref('Patient', patientId), effectiveDateTime: iso(at), ...value };
}

function bloodPressure(id: string, patientId: string, at: Date, systolic: number, diastolic: number | null) {
  return {
    resourceType: 'Observation',
    id,
    status: 'final',
    category: vitalCategory,
    code: { coding: [{ system: LOINC, code: '85354-9', display: 'Blood pressure panel' }], text: 'Blood pressure' },
    subject: ref('Patient', patientId),
    effectiveDateTime: iso(at),
    component: [
      { code: { coding: [{ system: LOINC, code: '8480-6', display: 'Systolic blood pressure' }] }, valueQuantity: qty(systolic, 'mmHg', 'mm[Hg]') },
      ...(diastolic !== null ? [{ code: { coding: [{ system: LOINC, code: '8462-4', display: 'Diastolic blood pressure' }] }, valueQuantity: qty(diastolic, 'mmHg', 'mm[Hg]') }] : []),
    ],
  };
}

/** A patient-portal or desk reading: blood pressure as "120/80", the rest as numbers. */
export function vitalReadingObservations(v: { id: string; patientId: string; recordedAt: Date; bp: string | null; pulse: number | null; weight: number | null; glucose: number | null; temp: number | null }) {
  const out: Array<Record<string, unknown>> = [];
  const bp = v.bp ? /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(v.bp.trim()) : null;
  if (bp) out.push(bloodPressure(`vr-${v.id}-bp`, v.patientId, v.recordedAt, Number(bp[1]), Number(bp[2])));
  if (v.pulse !== null) out.push(vital(`vr-${v.id}-hr`, v.patientId, v.recordedAt, '8867-4', 'Heart rate', { valueQuantity: qty(v.pulse, 'beats/minute', '/min') }));
  if (v.weight !== null) out.push(vital(`vr-${v.id}-wt`, v.patientId, v.recordedAt, '29463-7', 'Body weight', { valueQuantity: qty(v.weight, 'kg', 'kg') }));
  if (v.temp !== null) out.push(vital(`vr-${v.id}-temp`, v.patientId, v.recordedAt, '8310-5', 'Body temperature', { valueQuantity: qty(v.temp, v.temp > 50 ? '[degF]' : 'Cel', v.temp > 50 ? '[degF]' : 'Cel') }));
  if (v.glucose !== null) out.push({ resourceType: 'Observation', id: `vr-${v.id}-glu`, status: 'final', category: labCategory, code: { coding: [{ system: LOINC, code: '2339-0', display: 'Glucose [Mass/volume] in Blood' }], text: 'Blood glucose' }, subject: ref('Patient', v.patientId), effectiveDateTime: iso(v.recordedAt), valueQuantity: qty(v.glucose, 'mmol/L', 'mmol/L') });
  return out;
}

/** A ward observation set (NEWS2 inputs). */
export function wardObservations(o: { id: string; patientId: string; recordedAt: Date; respiratoryRate: number; spo2: number; systolicBp: number; heartRate: number; temperature: number }) {
  return [
    vital(`ob-${o.id}-rr`, o.patientId, o.recordedAt, '9279-1', 'Respiratory rate', { valueQuantity: qty(o.respiratoryRate, 'breaths/minute', '/min') }),
    vital(`ob-${o.id}-spo2`, o.patientId, o.recordedAt, '59408-5', 'Oxygen saturation by pulse oximetry', { valueQuantity: qty(o.spo2, '%', '%') }),
    bloodPressure(`ob-${o.id}-bp`, o.patientId, o.recordedAt, o.systolicBp, null),
    vital(`ob-${o.id}-hr`, o.patientId, o.recordedAt, '8867-4', 'Heart rate', { valueQuantity: qty(o.heartRate, 'beats/minute', '/min') }),
    vital(`ob-${o.id}-temp`, o.patientId, o.recordedAt, '8310-5', 'Body temperature', { valueQuantity: qty(o.temperature, 'Cel', 'Cel') }),
  ];
}

const INTERPRETATION: Record<string, string> = { low: 'L', high: 'H', critical_low: 'LL', critical_high: 'HH' };

export function labObservation(
  r: { id: string; analyte: string; value: string; numeric: number | null; unit: string | null; refLow: number | null; refHigh: number | null; refText: string | null; abnormal: string | null; verifiedAt: Date | null; version: number; test: { code: string } | null },
  patientId: string,
  clinicSystem: string,
) {
  const interp = r.abnormal ? INTERPRETATION[r.abnormal] ?? 'A' : 'N';
  return clean({
    resourceType: 'Observation',
    id: `lab-${r.id}`,
    // A result past its first version was corrected by amendment.
    status: r.version > 1 ? 'corrected' : 'final',
    category: labCategory,
    code: { ...(r.test && { coding: [{ system: clinicSystem, code: r.test.code, display: r.analyte }] }), text: r.analyte },
    subject: ref('Patient', patientId),
    issued: iso(r.verifiedAt),
    ...(r.numeric !== null ? { valueQuantity: { value: r.numeric, ...(r.unit && { unit: r.unit }) } } : { valueString: r.value }),
    interpretation: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation', code: interp }] }],
    referenceRange: r.refLow !== null || r.refHigh !== null || r.refText
      ? [{ low: r.refLow !== null ? { value: r.refLow, ...(r.unit && { unit: r.unit }) } : undefined, high: r.refHigh !== null ? { value: r.refHigh, ...(r.unit && { unit: r.unit }) } : undefined, text: r.refText ?? undefined }]
      : undefined,
  });
}

export function labReport(o: { id: string; patientId: string; createdAt: Date; verifiedAt: Date | null; deliveredAt: Date | null; resultNote: string | null; reportVersion: number; resultIds: string[] }) {
  return clean({
    resourceType: 'DiagnosticReport',
    id: `lab-${o.id}`,
    status: o.reportVersion > 1 ? 'corrected' : 'final',
    category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0074', code: 'LAB', display: 'Laboratory' }] }],
    code: { text: 'Laboratory report' },
    subject: ref('Patient', o.patientId),
    effectiveDateTime: iso(o.createdAt),
    issued: iso(o.deliveredAt ?? o.verifiedAt),
    result: o.resultIds.map((id) => ref('Observation', `lab-${id}`)),
    conclusion: o.resultNote ?? undefined,
  });
}

export function imagingReport(o: { id: string; patientId: string; modality: string; studyName: string; performedAt: Date | null; signedAt: Date | null; findings: string | null; impression: string | null; studyInstanceUid: string | null }) {
  return clean({
    resourceType: 'DiagnosticReport',
    id: `img-${o.id}`,
    status: 'final',
    category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0074', code: 'RAD', display: 'Radiology' }] }],
    code: { text: o.studyName },
    subject: ref('Patient', o.patientId),
    effectiveDateTime: iso(o.performedAt),
    issued: iso(o.signedAt),
    conclusion: [o.findings, o.impression && `Impression: ${o.impression}`].filter(Boolean).join('\n\n') || undefined,
    ...(o.studyInstanceUid && { identifier: [{ system: 'urn:dicom:uid', value: `urn:oid:${o.studyInstanceUid}` }] }),
  });
}

export function medicationRequests(rx: { id: string; patientId: string; issuedAt: Date | null; dx: string | null; lines: Array<{ id: string; name: string; generic: string | null; dose: string; timing: string; duration: string }> }) {
  return rx.lines.map((l) =>
    clean({
      resourceType: 'MedicationRequest',
      id: `rx-${l.id}`,
      status: 'active',
      intent: 'order',
      medicationCodeableConcept: { text: l.generic ? `${l.name} (${l.generic})` : l.name },
      subject: ref('Patient', rx.patientId),
      authoredOn: iso(rx.issuedAt),
      groupIdentifier: { system: `${SYS}/prescription`, value: rx.id },
      reasonCode: rx.dx ? [{ text: rx.dx }] : undefined,
      // Bangladeshi prescriptions write dose and timing as "1+0+1": kept as written.
      dosageInstruction: [{ text: [l.dose, l.timing, l.duration].filter(Boolean).join(' · ') }],
    }),
  );
}

export function capabilityStatement(base: string) {
  const read = (type: string, params: string[]) => ({
    type,
    // Patient is read by id as well; the others are searched by patient.
    interaction: type === 'Patient' ? [{ code: 'read' }, { code: 'search-type' }] : [{ code: 'search-type' }],
    searchParam: params.map((name) => ({ name, type: name === 'patient' ? 'reference' : 'string' })),
  });
  return {
    resourceType: 'CapabilityStatement',
    status: 'active',
    date: '2026-11-16',
    kind: 'instance',
    fhirVersion: '4.0.1',
    format: ['application/fhir+json'],
    implementation: { description: 'MyDocBD read-only FHIR R4', url: base },
    rest: [
      {
        mode: 'server',
        security: { description: 'Bearer token of an account holding interop:read; every result is limited to that account’s clinic.' },
        resource: [
          read('Patient', ['identifier', 'name', 'telecom']),
          read('Encounter', ['patient']),
          read('Observation', ['patient', 'category']),
          read('DiagnosticReport', ['patient']),
          read('MedicationRequest', ['patient']),
        ],
      },
    ],
  };
}

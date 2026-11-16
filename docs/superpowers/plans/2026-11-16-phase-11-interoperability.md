# Phase 11 — Interoperability: analyser results, FHIR read, DICOMweb

> Step plan for Phase 11 of `2026-11-12-complete-what-is-left.md` (owner decisions Q2–Q4). Written after reading `routes/lab.ts` (result entry, `rowsFor`, the order lock, verification), the `LabOrder`, `LabOrderItem`, `LabResult`, `Specimen`, `LabTest`, `ImagingOrder`, `Observation` and `VitalReading` models, `routes/integrations.ts`, `services/integrations.ts` and `lib/org-settings.ts`.

## What reading the code settled

- **The accession number is `Specimen.accession`**, unique across the platform. An analyser reports by it (HL7 OBR-3 or SPM-2; ASTM O-3), so it identifies the order — and its clinic — without any id from the bridge.
- **Results are matched to tests by `LabTest.code`** in the order's clinic. The analyser's test code (OBX-3, ASTM R-3) goes through the same reference-range and abnormal-flag logic as hand entry: `rowsFor` in `lab.ts`, which this phase moves to `lib/lab-results.ts` so both paths share it.
- Hand entry replaces every unverified result of an order. **An analyser reports only what it measured**, so ingest replaces only the rows for the same test and keeps the others, under the same order lock, and is refused once the order is verified. A person still verifies.
- `routes/integrations.ts` is the *platform's* integrations. Analysers and the PACS are a clinic's own, so they live in a new `routes/interop.ts` under `integration:administer`, scoped to the caller's clinic.
- Integration credentials are stored in plaintext today (`docs/COMPLETION-PLAN.md`, "settings blob"). The PACS password follows that, in a table of its own rather than the settings blob, never returned and masked on read. The debt stays recorded.

## Decisions

| | decision |
|---|---|
| Device key | `AnalyserDevice` (clinic, name, `keyHash` = SHA-256 of a 32-byte random key, `keyPrefix` for recognition, `active`, `lastSeenAt`). The key is shown once on creation. Sent as `Authorization: Device <key>`. A revoked or unknown key is 401. |
| Ingest | `POST /integrations/analyser/results`, body `text/plain` (HL7 v2 or ASTM, detected by the first segment), at most 256 KB. Each result needs an accession that belongs to the device's clinic, a specimen not rejected, and an order not verified; anything else is reported per result, not silently dropped. The response says what was stored and what was refused, and why. |
| Who entered it | `LabResult.enteredById = "device:<id>"`; every ingest is audit-logged with the device's name. |
| FHIR | `/fhir/r4` (`interop:read`, new key; held by no identity preset — a clinic grants it to the account an outside system uses, through a new preset "Interoperability client"). `metadata`; Patient read and search (`identifier`, `name`, `phone`); `Encounter`, `Observation`, `DiagnosticReport`, `MedicationRequest` searched by `patient`. Only released lab reports and signed imaging reports appear, and only issued prescriptions. Results are `Bundle` (searchset). Errors are `OperationOutcome`. Every query is scoped to the caller's clinic; prescriptions through the patient. |
| DICOMweb | `PacsConnection` per clinic: base URL, optional basic-auth user and password. `ImagingOrder.studyInstanceUid`. `GET /imaging/orders/:id/dicom/series` (QIDO-RS) and `GET /imaging/orders/:id/dicom/rendered/:series/:instance` (WADO-RS rendered, JPEG) proxy through the API with the clinic's credentials, so the browser never holds them. In production the URL must be `https` and must not resolve to a private, loopback or link-local address (no SSRF into the platform's network). |
| Not built | The on-site MLLP/serial bridge; modality worklist (a DIMSE service, not HTTP); FHIR writes. |
| Verified against | HL7 and ASTM: messages written to the published structure of ORU^R01 v2.5.1 and LIS2-A2 (CLSI), including framed ASTM with checksums. DICOMweb: a stub server in the test speaking QIDO-RS and WADO-RS. **Not** against a real Orthanc: pulling its image needs the owner's go-ahead. |

## Schema — migration `20261123000000_interop`

`AnalyserDevice`; `PacsConnection`; `ImagingOrder.studyInstanceUid`.

## Tasks

1. `lib/hl7.ts`, `lib/astm.ts` with `tests/unit/hl7.test.ts`, `tests/unit/astm.test.ts`.
2. `lib/lab-results.ts` from `lab.ts`'s `rowsFor`; lab tests still pass.
3. Migration; `routes/interop.ts` (devices: list, create, revoke; PACS: get masked, put); the ingest route; `tests/db/analyser-ingest.test.ts`.
4. `interop:read` in the catalogue and the "Interoperability client" preset; `lib/fhir-map.ts`; `routes/fhir.ts`; `tests/db/fhir.test.ts`.
5. `services/dicomweb.ts` with the address guard; the two imaging proxy routes and `studyInstanceUid` on the imaging order; `tests/db/dicomweb.test.ts` with a stub server.
6. Cross-tenant cases for every new identifier (device id, accession in a message, FHIR ids, imaging order ids); integrity rule for a result entered by a device of another clinic.
7. Web: Analysers and PACS cards on the administrator's integrations; the imaging order page lists series and shows rendered images.
8. Mutation pass, verification, documents (`docs/integrations.md` included), commit.

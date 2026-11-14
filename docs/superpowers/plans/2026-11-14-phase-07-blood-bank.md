# Phase 7 — Blood bank: group rules for every component, component preparation, cold chain, haemovigilance

> Step plan for Phase 7 of `2026-11-12-complete-what-is-left.md`. Written after reading `routes/blood-bank.ts` (the unit lifecycle, its conditional claims, the crossmatch and release rules, the transfusion and its incident), `tests/unit/blood-compatibility.test.ts`, the blood permissions and presets, `plugins/permissions.ts` (how a user's permissions resolve) and the `Notification` model.

## What reading the code settled

- `groupsCompatible` answers yes or no for red cells and plasma and **true for everything else**: a platelet or cryoprecipitate unit of any group passes the crossmatch today. Whole blood follows the red-cell chart only, though it carries the donor's plasma.
- A unit's status is a conditional claim everywhere it moves; a new status (`processed`) and a hold on release fit that pattern. The status CHECK lists six values and must gain one.
- Nothing records where a unit is stored or at what temperature.
- Phase 6 made every reaction an incident with its transfusion; the haemovigilance report reads those.
- Notifications are rows in `Notification` per user. Who holds a permission is the identity preset (`legacy_<role>`) plus unexpired grants of active roles; no helper answers "who in this clinic holds X", so one is written.

## Decisions

| | decision |
|---|---|
| Group rules | `lib/blood-compatibility.ts`, `compatibility(component, unitGroup, patient)` → `compatible`, `acceptable_with_note` (with the note) or `incompatible`, or nothing without a recorded group. **Red cells** as now. **Whole blood**: ABO-identical is compatible; red-cell-compatible but not identical is acceptable with a note (it carries donor plasma). **Plasma** as now. **Platelets**: ABO-identical compatible; not identical but plasma-compatible, acceptable with a note; otherwise incompatible. Rh-positive platelets to an Rh-negative patient, acceptable with a note, which names anti-D for a woman of child-bearing age (female, 12 to 50). **Cryoprecipitate**: as plasma. A crossmatch recorded as compatible against a note must say it accepts the note (`acceptNote`), and the note is kept on the crossmatch. ⚠️ Written from the published tables; still subject to the specialist review already listed as blocked. |
| Components | `POST /blood/units/:id/split` (`blood:administer`): a whole-blood unit in quarantine or available, unexpired, never split before, into at most one each of red cells, platelets, plasma, cryoprecipitate, with their own unit numbers and volumes adding up to no more than the whole. Children take the parent's group, donor, collection time and screening, its status (quarantine or available), and the shelf life of their component from collection — refused if already past it. The parent becomes `processed`, in the same transaction, by claim. |
| Cold chain | Fridges (`BloodFridge`) of three kinds with fixed ranges: red cells 2–6 °C, platelets 20–24 °C, plasma −25 °C or colder. A unit is stored in a fridge of its component's kind (`POST /blood/units/:id/store`). A reading (officer or bench technician) out of range puts a **hold** on every unit in that fridge not yet issued, and notifies everyone in the clinic holding `blood:administer`, in one transaction. A held unit is neither crossmatched nor released until the officer decides: keep (the hold closes) or discard (the unit is discarded with the reason). Fridges list their last reading and whether one is overdue (none in 12 hours). |
| Haemovigilance | `GET /blood/haemovigilance?from&to` (`blood:administer` or `incident:review`): transfusions in the period, reactions by type and by component, the rate per hundred transfusions, and one row per reaction (incident number, date, reaction, component, group, review status, harm) — no patient names. `format=csv` for the same rows. |

## Schema — migration `20261119000000_blood_components_cold_chain`

`BloodUnit.parentUnitId`, `BloodUnit.fridgeId`, status `processed`; `BloodCrossmatch.groupNote`; `BloodFridge`, `BloodFridgeReading`, `BloodColdChainHold` (unique per unit and reading). CHECKs: fridge kind, a reading's temperature within −90..60, a hold decided whole or not at all, `processed` only for whole blood.

## Tasks

1. `lib/blood-compatibility.ts` with its unit tests first; the crossmatch uses it.
2. Migration; split; store, fridges, readings, holds, the decision; `lib/permission-holders.ts`.
3. Haemovigilance report.
4. Integrity rules: `component-matches-its-parent`, `held-unit-not-issued`, `unit-stored-in-a-fridge-of-its-kind`.
5. Web: Blood bank page — the note to accept on a crossmatch, split, store, a Storage tab (fridges, readings, holds), a Haemovigilance tab.
6. Isolation cases, mutation pass, verification, documents, commit.

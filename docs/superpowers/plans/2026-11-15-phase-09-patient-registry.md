# Phase 9 — Patient registry: fuzzy duplicate matching

> Step plan for Phase 9 of `2026-11-12-complete-what-is-left.md`. Written after reading `routes/patient-merge.ts` (the duplicate list and the merge), every writer of `Patient` (four creates: `routes/patients.ts`, `routes/checkin.ts`, `services/register.ts`, `services/record-share.ts`; two that may change a name: `routes/patients.ts`, `routes/me.ts`), `components/DuplicatePatientsCard.tsx` and the desk's register page.

## What reading the code settled

- Duplicates are found only when the **name is identical** but for case and spacing. "Md. Abdur Rahman" and "Mohammad Abdur Rahaman" at one phone number are two patients to it; so are "Salahuddin" and "Salah Uddin", and a name entered in Bangla beside the same name in English.
- Nothing warns at the desk: the register page says to search first and creates whatever is typed.
- The key has to be computed in application code (a Bangla transliteration table cannot live in a database expression without an extension), so a stored key can go stale if any writer forgets it. **The key is stored with the name it was computed from**, so a missing or stale one is found in SQL and refreshed where it is used, whoever wrote the row.

## Decisions

| | decision |
|---|---|
| The key | `lib/name-key.ts`, `nameKey(name)`: Bangla letters to Latin; titles dropped (Mr, Mrs, Dr and the like); Mohammad in all its spellings and abbreviations (Md, Mohd, মোঃ) folded to one token, as are Mosammat/Mst; then a consonant skeleton per token — digraphs folded (kh, gh, th, dh, bh, sh, ph, ch), z as j, v as b, q as k, doubled letters once, vowels and h, w, y dropped — joined without spaces, so "Salah Uddin" is "Salahuddin". A name that starts with a vowel keeps a mark for it. It is a blunt instrument on purpose: it proposes pairs to a person, it never merges. |
| A candidate pair | The exact name with the same phone, or the exact name with the same sex and an age within a year (as now); **or the same key with the same sex and either the same phone or an age within a year**. A similar name on a shared phone with a different sex is a family, not a duplicate (Rahim and Rahima). Exact matches first, then newest. |
| Stored | `Patient.nameKey` and `Patient.nameKeyFor` (the name it was computed from), indexed with the clinic. Set by every writer; `refreshNameKeys` fills any row whose key is missing or was computed from another name, before the duplicate list or a registration check reads the keys. No separate back-fill script: the first use does it, in batches. |
| At the desk | `GET /patients/similar?name&phone&sex&age` (`patient:create`): the likely matches for what is about to be registered, each with its reason. The register page shows them before creating, with "Open" on each and "Register anyway". `POST /patients` is unchanged for other clients and also returns `possibleDuplicates`. |

## Schema — migration `20261121000000_patient_name_key`

`Patient.nameKey`, `Patient.nameKeyFor`, index on (clinic, key).

## Tasks

1. `lib/name-key.ts` with `tests/unit/name-key.test.ts` first: a table of real spelling pairs that must match and pairs that must not.
2. Migration; the key on every writer; `refreshNameKeys`.
3. The duplicate list on the key, with reasons; `GET /patients/similar`; `possibleDuplicates` on create.
4. Integrity rule: `patient-name-key-current`.
5. Web: the register page's warning; the duplicates card shows the new reasons.
6. Isolation cases, mutation pass, verification, documents, commit.

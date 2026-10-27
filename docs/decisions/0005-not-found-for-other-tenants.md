# 0005 — Another tenant's record answers 404, not 403

**Context.** A request naming a record in another organisation can be refused
with 403 ("you may not") or 404 ("there is nothing here").

**Decision.** 404. `assertChamberInOrg`, `assertDoctorInOrg` and the inline
`findFirst({ id, organizationId })` lookups all answer as if the record did not
exist.

**Why.** Another clinic's ids are not the caller's business. A 403 confirms the
id exists somewhere, which turns an id guess into an oracle.

**Exception.** `assertOwnPatientOrStaff` answers 403 to a patient naming another
patient in their own clinic, matching the one route that already did that by
hand: within a clinic the record's existence is not secret, the caller is
simply not its subject.

**Consequences.** Tests accept a set of statuses rather than one value, and
exclude 400 where the data should have been reached.

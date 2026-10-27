# 0004 — Tenant isolation is proved by a two-organisation harness

**Context.** Five authorization suites — 168 parity mappings, 663 per-role
probes — passed while a clinic administrator could read other clinics'
patients. All of them run inside one organisation. They prove who may act, and
nothing about whose records the handler acts on.

**Decision.** `backend/tests/db/cross-tenant.test.ts` builds two organisations
with identically shaped data, puts a marker string in every field of the far
one, signs in as the near one, and attacks the far one's records by id — in the
path, the query, the body, nested pairs, creates naming a foreign parent,
exports and aggregates. Assertions run on the whole response body, so a leak
through a nested include fails too. Aggregates also assert exact counts, because
a number leaks without carrying a marker.

**Rules that came with it.** Every security test is proved against the defect it
guards: remove the fix, watch it fail, restore it. Each case runs as a role that
actually holds the route's permission, because two cases passed on a 403 from
the wrong guard while the hole stayed open. A case that reaches only schema
validation proves nothing, so status assertions exclude 400 where the data
should be reached.

**Consequences.** Four defect classes were found and fixed through it. 81 of 232
in-scope endpoints are proved; the rest are read as scoped by a static
classifier, and `docs/tenant-isolation-audit.md` says so rather than calling
them verified.

**Commits.** `bd87e5e`, `5d8635e`, `fab5541`, `c61d437`, and the coverage
commits around them.

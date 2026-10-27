# 0010 — `role:administer` staffs the facility; it cannot escalate

**Context.** `role:administer` — held by every clinic administrator and owner
through the organisation bundle — let its holder create roles from any key in
the catalogue and grant any preset. The System Owner preset carries
`platform:administer` and the whole catalogue. So one request,
`POST /admin/users/<self>/roles { roleId: <System Owner> }`, turned a clinic
administrator into platform staff: the platform console, the database export,
password resets, and every other clinic's patients. The demo administrator's
credentials are published in the repository's README.

**Decision.** Two rules, enforced in `backend/apps/api/src/routes/roles.ts`
(`assertDelegable`), plus one at the point of use:

1. **Nothing under `platform:` is conferred** — in a role created, a role
   edited, or a grant — by anyone without platform authority.
2. **Nobody raises their own authority.** Granting a role to yourself, or
   editing a role you already hold, may confer only what you already hold
   *unscoped*. (A ward-confined key held by you is not yours to hand out
   facility-wide, even to yourself.)
3. **At use**, `effectivePermissions` honours `platform:*` only for the
   `backend_admin` identity, which a tenant cannot assign. This makes any grant
   accepted before rules 1–2 existed inert.

**Rejected.** "Only grant what you hold" was implemented first and tested. It
would have blocked 49 of 83 job presets for a clinic administrator and 68 for an
owner — ward nurse, receptionist, phlebotomist, accountant — because staffing a
facility means assigning roles whose permissions the administrator does not
personally hold, and several modules' permissions are held by no identity
preset at all. It closed the hole by making the role system unusable.

**Accepted risk.** Two administrators can grant each other what neither holds.
That is collusion rather than escalation by one person, and every grant is
written to the audit trail with its grantor (`role.grant`), but nothing here
prevents it. A second-approver rule for sensitive grants would.

**Commit.** The one that adds this file; see
`backend/tests/db/privilege-escalation.test.ts`, whose four layers are each
mutation-proven independently.

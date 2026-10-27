# 0003 — Platform authority is `platform:administer`, never a role name

**Context.** The platform operator is an organisation too, and some routes must
reach across tenants for them. `isPlatformAdminUser` decided who, by testing
`role === 'backend_admin' || role === 'admin'`, on the written premise that
`admin` was "elevated platform staff".

**Decision.** Platform authority is the `platform:administer` permission
**and** the `backend_admin` identity. `isPlatformAdminUser` asks for the
permission; `effectivePermissions` only lets the platform identity hold it.

> **Correction, 2026-10-28.** The first version of this record said the
> permission was "nothing an organisation can grant itself". The code did not
> enforce that: any clinic administrator could grant the System Owner preset,
> which carries it. Moving `isPlatformAdminUser` from the role name to the
> permission (`bd87e5e`) was right, but it meant a *grant* could now confer
> platform status, extending the hole to the patient routes. The identity
> requirement and the delegation rules in [0010](0010-delegation-cannot-escalate.md)
> close it.

**Why.** `admin` is the *clinic* administrator. Its preset carries the
organisation bundle and deliberately not `platform:administer`, and every other
route scopes it to its own organisation. Treating it as platform staff let a
clinic administrator read and rename patients in other clinics, download their
report files, void their prescriptions and read platform-wide counts.

**Consequences.** A role name is never evidence of platform authority. The
`System Owner` job preset must withhold the same clinical acts as
`backend_admin`, which a shared `PLATFORM_SUPERUSER` list now guarantees; before
that it spread the whole catalogue and handed them back. Three tests assert that
platform staff still reach across tenants, so narrowing this further fails.

**Commits.** `bd87e5e`, `7c0b618`.

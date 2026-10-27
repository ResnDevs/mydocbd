# 0003 — Platform authority is `platform:administer`, never a role name

**Context.** The platform operator is an organisation too, and some routes must
reach across tenants for them. `isPlatformAdminUser` decided who, by testing
`role === 'backend_admin' || role === 'admin'`, on the written premise that
`admin` was "elevated platform staff".

**Decision.** Platform authority is the `platform:administer` permission, held
by the `backend_admin` identity and nothing an organisation can grant itself.
`isPlatformAdminUser` asks for it.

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

# 0009 — Check scripts plus vitest, split by whether a database is needed; no CI

**Context.** There was no test runner. Verification was a set of standalone
`backend/scripts/check-*.ts` scripts that boot real dependencies and exit
non-zero on failure.

**Decision.** Keep the check scripts — they are the bulk of the authorization
coverage and have caught real defects — and add vitest
(`backend/vitest.config.ts`) for what they structurally cannot see: pure
functions, invariants over the permission data, what a handler *records* after
the guard said yes, and whose records it acts on. `npm test` runs everything
that needs no database; `npm run test:db` is a separate opt-in, because those
tests create and delete organisations wherever `DATABASE_URL` points.

**No CI.** GitHub Actions minutes are limited on this account, so every commit
carries `[skip ci]` and nothing runs automatically. A commit that breaks a suite
is accepted. This is the largest remaining process risk, and lifting it is the
account owner's decision.

**Also.** Only `backend/apps/api` has a tsconfig. `backend/scripts`,
`backend/packages/db/src` and `backend/tests` are run by `tsx` or vitest, which
strip types without checking them, so `docs/testing.md` carries an explicit
typecheck command for them.

**Commits.** `5673198` (runner), `7c0b618` onward.

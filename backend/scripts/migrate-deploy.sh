#!/usr/bin/env bash
#
# Applies pending migrations during the Vercel build, so a release either
# migrates and deploys or fails and leaves the previous version serving.
#
# Choosing the connection is the whole job here. Prisma needs a session-mode
# connection reachable over IPv4 from the build container, and neither URL we
# are handed is guaranteed to be one:
#
#   - Supabase's direct host (db.<ref>.supabase.co) is IPv6-only unless the
#     IPv4 add-on is enabled, and the build container is IPv4-only.
#   - The pooler's transaction mode (port 6543) has no advisory locks and
#     recycles prepared statements, so migrations cannot run over it.
#
# The pooler serves session mode on port 5432 of the same host, with the same
# credentials, so a transaction-mode URL yields a usable one by changing only
# the port. We assemble the candidates, probe each, and use the first that
# answers.
set -euo pipefail

SCHEMA="packages/db/prisma/schema.prisma"

# Host and port only - these land in a build log.
redact() {
  node -e 'try{const u=new URL(process.argv[1]);console.log(`${u.hostname}:${u.port||5432}`)}catch{console.log("(unparseable)")}' "$1"
}

port_of() {
  node -e 'try{console.log(new URL(process.argv[1]).port)}catch{console.log("")}' "$1"
}

# Same host and credentials, session-mode port. Only meaningful for the
# Supabase pooler, so anything else is left alone.
as_session_mode() {
  node -e '
    try {
      const u = new URL(process.argv[1]);
      if (!u.hostname.endsWith(".pooler.supabase.com") || u.port !== "6543") process.exit(1);
      u.port = "5432";
      process.stdout.write(u.toString());
    } catch { process.exit(1) }
  ' "$1"
}

# pgbouncer=true tells Prisma Client to skip prepared statements and
# connection_limit is tuned for the serverless runtime; neither belongs on a
# one-shot migration connection.
for_migrating() {
  node -e 'const u=new URL(process.argv[1]);u.searchParams.delete("pgbouncer");u.searchParams.delete("connection_limit");process.stdout.write(u.toString())' "$1"
}

# Candidates as "label<TAB>url" lines, in preference order.
candidates=""
consider() {
  case "$candidates" in
    *"	$2"$'\n'*) return 0 ;;   # already queued
  esac
  candidates="$candidates$1	$2
"
}

for name in DIRECT_URL DATABASE_URL; do
  eval "url=\${$name:-}"
  [ -n "$url" ] || continue

  if derived="$(as_session_mode "$url")"; then
    echo "migrate: $name is a transaction-mode pooler; using its session-mode port instead"
    consider "$name (session mode)" "$derived"
  elif [ "$(port_of "$url")" = "6543" ]; then
    echo "migrate: skipping $name ($(redact "$url")) - transaction-mode pooler cannot run migrations"
  else
    consider "$name" "$url"
  fi
done

migrate_url=""
while IFS="	" read -r label url; do
  [ -n "${url:-}" ] || continue
  target="$(redact "$url")"
  candidate="$(for_migrating "$url")"
  echo "migrate: probing $label ($target)"
  if echo 'SELECT 1;' | DATABASE_URL="$candidate" npx prisma db execute --schema "$SCHEMA" --stdin >/dev/null 2>&1; then
    echo "migrate: using $label ($target)"
    migrate_url="$candidate"
    break
  fi
  echo "migrate: $label ($target) did not answer"
done <<< "$candidates"

if [ -z "$migrate_url" ]; then
  cat >&2 <<'MSG'
migrate: no usable database connection, so nothing was deployed.

Prisma needs a session-mode connection reachable over IPv4 from the build.
Point DIRECT_URL at the Supabase pooler in session mode:

  postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres

Note port 5432 (not 6543) and user postgres.<ref> (not postgres).
MSG
  exit 1
fi

# A database built outside Prisma Migrate has no history, so migrate deploy
# would try to CREATE TABLE over live tables. Reconstruct the history first,
# marking as applied only those migrations whose objects are all present.
set +e
plan="$(DATABASE_URL="$migrate_url" node scripts/db-state.mjs 2>&1)"
state=$?
set -e
echo "$plan"

if [ "$state" = "4" ]; then
  echo "migrate: refusing to guess at the migration history; nothing deployed" >&2
  exit 1
fi

if [ "$state" = "3" ]; then
  echo "migrate: reconstructing migration history"
  echo "$plan" | sed -n 's/^db-state: BASELINE //p' | while read -r name; do
    [ -n "$name" ] || continue
    echo "migrate:   marking $name as already applied"
    DATABASE_URL="$migrate_url" npx prisma migrate resolve --applied "$name" --schema "$SCHEMA"
  done
elif [ "$state" != "0" ]; then
  echo "migrate: could not read database state" >&2
  exit 1
fi

DATABASE_URL="$migrate_url" npx prisma migrate deploy --schema "$SCHEMA"

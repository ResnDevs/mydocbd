#!/usr/bin/env bash
# Proves the one rule hospital management rests on: a bed holds at most one
# patient, and becomes reusable once that patient is discharged.
#
# This is a database-level check on purpose. The guarantee is a partial unique
# index, not application code, because two receptionists admitting at the same
# moment both pass any "is this bed free?" read. Run it after any migration that
# touches Admission.
#
#   DATABASE_URL=postgresql://user@host:5432/db ./scripts/check-hospital-invariant.sh
set -euo pipefail

DB="${DATABASE_URL:?set DATABASE_URL}"
fail() { echo "FAIL: $1" >&2; exit 1; }

out=$(psql "$DB" -v ON_ERROR_STOP=0 -q -t -A <<'SQL' 2>&1
BEGIN;
INSERT INTO "Organization"(id,slug,name,"updatedAt") VALUES ('_inv_o','_inv','Invariant check','now()');
INSERT INTO "Ward"(id,"organizationId",name,"updatedAt") VALUES ('_inv_w','_inv_o','W','now()');
INSERT INTO "Bed"(id,"organizationId","wardId",label,"updatedAt") VALUES ('_inv_b','_inv_o','_inv_w','1','now()');
INSERT INTO "Patient"(id,"organizationId",name,init,age,sex,blood,phone,"updatedAt")
  VALUES ('_inv_p1','_inv_o','A','A',30,'M','O+','1','now()'),
         ('_inv_p2','_inv_o','B','B',40,'F','A+','2','now()');

INSERT INTO "Admission"(id,"organizationId","patientId","bedId","wardId","updatedAt")
  VALUES ('_inv_a1','_inv_o','_inv_p1','_inv_b','_inv_w','now()');

SAVEPOINT s;
INSERT INTO "Admission"(id,"organizationId","patientId","bedId","wardId","updatedAt")
  VALUES ('_inv_a2','_inv_o','_inv_p2','_inv_b','_inv_w','now()');
SELECT 'DOUBLE_BOOKED';
ROLLBACK TO SAVEPOINT s;

UPDATE "Admission" SET status='discharged', "dischargedAt"=now() WHERE id='_inv_a1';
INSERT INTO "Admission"(id,"organizationId","patientId","bedId","wardId","updatedAt")
  VALUES ('_inv_a3','_inv_o','_inv_p2','_inv_b','_inv_w','now()');
SELECT 'REUSE_OK';
ROLLBACK;
SQL
)

echo "$out" | grep -q 'DOUBLE_BOOKED' && fail "a second patient was admitted to an occupied bed"
echo "$out" | grep -q 'Admission_one_open_per_bed' || fail "the partial unique index did not fire"
echo "$out" | grep -q 'REUSE_OK' || fail "the bed was not reusable after discharge"

echo "PASS: a bed holds one patient, and is reusable after discharge."

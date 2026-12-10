#!/usr/bin/env bash
# Applies all migrations to a throwaway local Postgres database and runs the RLS tests.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${DB:-bd_test}
psql -qc "drop database if exists $DB" -c "create database $DB"
args=(-q -v ON_ERROR_STOP=1 -d "$DB" -f tests/supabase_stub.sql)
for f in migrations/*.sql; do args+=(-f "$f"); done
args+=(-f tests/rls_test.sql -f tests/batches_test.sql -f tests/bookings_test.sql -f tests/tickets_test.sql -f tests/client_relations_test.sql -f tests/import_test.sql)
psql "${args[@]}"

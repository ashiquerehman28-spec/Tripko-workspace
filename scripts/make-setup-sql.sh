#!/usr/bin/env bash
# Joins every migration into supabase/setup.sql: one file to paste into the
# Supabase SQL Editor on a new, empty project. Run after adding a migration.
set -euo pipefail
cd "$(dirname "$0")/.."
{
  echo "-- Tripko workspace: full database setup for a NEW, EMPTY Supabase project."
  echo "-- Paste all of it into SQL Editor → New query → Run. Run it only once."
  echo "-- Generated from supabase/migrations by scripts/make-setup-sql.sh; do not edit."
  echo
  for f in supabase/migrations/*.sql; do
    echo "-- ===== $(basename "$f") ====="
    cat "$f"
    echo
  done
  echo "select 'Setup complete: ' || count(*) || ' tables' as result from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE';"
} > supabase/setup.sql
echo "wrote supabase/setup.sql ($(wc -l < supabase/setup.sql) lines)"

-- Table permissions for the API roles. Newer Supabase projects don't grant
-- these by default to tables made in SQL. Row level security (0001) still
-- decides which rows each staff member can see or change.
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
-- anon (customers without sign-in) gets no tables: only the form functions
-- granted in 0003 / 0004 / 0006.

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public grant execute on functions to authenticated, service_role;

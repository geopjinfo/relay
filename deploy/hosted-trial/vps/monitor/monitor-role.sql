-- The login postgres_exporter uses on each Relay stack's database (REQ-800, D-3333). monitor.sh
-- runs this as the database's owner through psql, with the password in the :pw variable, on
-- every up, so a rotated password in monitor.env takes effect. pg_monitor reads the statistics
-- views and settings and nothing else: no table data, no writes.
SET client_min_messages = warning;
SELECT 'CREATE ROLE relay_monitor LOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'relay_monitor')
\gexec
ALTER ROLE relay_monitor WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
  CONNECTION LIMIT 3 PASSWORD :'pw';
GRANT pg_monitor TO relay_monitor;

-- The read-only login pgweb uses at /pgweb/ (D-3334). pg_read_all_data reads every table, and
-- BYPASSRLS lets it see rows the workspace policies would hide, since an operator browsing jobs
-- and runs needs all of them. It can't write: the role's transactions are read-only by default,
-- pgweb opens them read-only too, and it holds no write grant to fall back on.
SELECT 'CREATE ROLE relay_browse LOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'relay_browse')
\gexec
ALTER ROLE relay_browse WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION BYPASSRLS
  CONNECTION LIMIT 2 PASSWORD :'browse_pw';
ALTER ROLE relay_browse SET default_transaction_read_only = on;
ALTER ROLE relay_browse SET statement_timeout = '30s';
GRANT pg_read_all_data TO relay_browse;

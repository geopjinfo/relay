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

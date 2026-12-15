import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GenericContainer,
  Network,
  Wait,
  type StartedNetwork,
  type StartedTestContainer,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// REQ-800 (D-3333): monitor-role.sql, fed to psql the way monitor.sh feeds it, gives
// postgres_exporter a login that reads the statistics and no table data, and the real exporter
// reports the database up through it.
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string): string => readFileSync(join(repoRoot, path), 'utf8');
const imageOf = (file: string, name: string): string =>
  new RegExp(`image: (${name.replace('/', '\\/')}:\\S+)`).exec(read(file))?.[1] ?? 'missing';
const POSTGRES = imageOf('compose.yaml', 'pgvector/pgvector');
const EXPORTER = imageOf(
  'deploy/hosted-trial/vps/monitor/compose.yaml',
  'prometheuscommunity/postgres-exporter',
);
const SQL = read('deploy/hosted-trial/vps/monitor/monitor-role.sql');
const FIRST = 'a'.repeat(48);
const SECOND = 'b'.repeat(48);

let network: StartedNetwork;
let db: StartedTestContainer;
let exporter: StartedTestContainer | undefined;

// As monitor.sh: the password as a psql variable on stdin, then the file.
async function applyRole(password: string) {
  const r = await db.exec([
    'sh',
    '-c',
    `printf '\\\\set pw %s\\n' ${password} | cat - /tmp/role.sql | psql -X -q -v ON_ERROR_STOP=1 -U relay -d relay`,
  ]);
  expect(r.exitCode, r.output).toBe(0);
  return r.output;
}

// Over the network address, as the exporter connects: the image trusts loopback without a password.
async function asMonitor(password: string, sql: string) {
  return db.exec(
    [
      'psql',
      '-X',
      '-h',
      'relay-trial-postgres-1',
      '-U',
      'relay_monitor',
      '-d',
      'relay',
      '-tAc',
      sql,
    ],
    { env: { PGPASSWORD: password } },
  );
}

beforeAll(async () => {
  network = await new Network().start();
  db = await new GenericContainer(POSTGRES)
    .withNetwork(network)
    .withNetworkAliases('relay-trial-postgres-1')
    .withEnvironment({ POSTGRES_USER: 'relay', POSTGRES_PASSWORD: 'relay', POSTGRES_DB: 'relay' })
    .withCopyContentToContainer([{ content: SQL, target: '/tmp/role.sql' }])
    .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/, 2))
    .start();
  const seed = await db.exec([
    'psql',
    '-U',
    'relay',
    '-d',
    'relay',
    '-c',
    "CREATE TABLE runs (id text); INSERT INTO runs VALUES ('run_1');",
  ]);
  expect(seed.exitCode, seed.output).toBe(0);
}, 180_000);

afterAll(async () => {
  await exporter?.stop();
  await db.stop();
  await network.stop();
});

describe('REQ-800: the databases’ monitoring login', () => {
  it('REQ-800: makes relay_monitor with pg_monitor only, and it reads no table data', async () => {
    expect(await applyRole(FIRST)).not.toMatch(/NOTICE|ERROR/);
    const role = await db.exec([
      'psql',
      '-U',
      'relay',
      '-d',
      'relay',
      '-tAc',
      "SELECT rolsuper, rolcreaterole, rolcreatedb, rolbypassrls, rolconnlimit, pg_has_role('relay_monitor', 'pg_monitor', 'member') FROM pg_roles WHERE rolname = 'relay_monitor'",
    ]);
    expect(role.output.trim()).toBe('f|f|f|f|3|t');
    const stats = await asMonitor(FIRST, 'SELECT count(*) > 0 FROM pg_stat_activity');
    expect(stats.output.trim()).toBe('t');
    const data = await asMonitor(FIRST, 'SELECT id FROM runs');
    expect(data.exitCode).not.toBe(0);
    expect(data.output).toMatch(/permission denied for table runs/);
  });

  it('REQ-800: running it again changes the password and nothing else', async () => {
    expect(await applyRole(SECOND)).not.toMatch(/NOTICE|ERROR/);
    expect((await asMonitor(FIRST, 'SELECT 1')).exitCode).not.toBe(0);
    expect((await asMonitor(SECOND, 'SELECT 1')).output.trim()).toBe('1');
  });

  it('REQ-800: postgres_exporter reports the database up as relay_monitor', async () => {
    exporter = await new GenericContainer(EXPORTER)
      .withNetwork(network)
      .withEnvironment({
        DATA_SOURCE_URI: 'relay-trial-postgres-1:5432/relay?sslmode=disable',
        DATA_SOURCE_USER: 'relay_monitor',
        DATA_SOURCE_PASS: SECOND,
      })
      .withExposedPorts(9187)
      .withWaitStrategy(Wait.forListeningPorts())
      .start();
    const metrics = await (
      await fetch(`http://${exporter.getHost()}:${String(exporter.getMappedPort(9187))}/metrics`)
    ).text();
    expect(metrics).toMatch(/^pg_up 1$/m);
    expect(metrics).toMatch(/^pg_stat_database_xact_commit\{datid="\d+",datname="relay"\} \d+/m);
  }, 120_000);
});

import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '../../../../test/harness/test-db.js';
import { composeWorker } from '../../src/compose.js';
import { loadWorkerConfig } from '../../src/config.js';

// REQ-745 (D-3002): the composed multi-mode worker's org due sampler reads across workspaces, as
// the queue gauges do. Without the scope every read threw UnscopedWorkerError, was logged every
// 30 s and left relay_org_jobs_due empty. The worker connects as a relay_worker login, as
// compose.multi.yaml runs it.
const PASSWORD = randomBytes(12).toString('hex');
const LOGIN = `relay_worker_od_${randomBytes(4).toString('hex')}`;
let db: TestDatabase;
beforeAll(async () => {
  db = await createTestDatabase();
  await db.pool.query(`CREATE ROLE ${LOGIN} LOGIN PASSWORD '${PASSWORD}' IN ROLE relay_worker;`);
});
afterAll(async () => {
  await db.drop();
});

function workerUrl(): string {
  const url = new URL(db.url);
  url.username = LOGIN;
  url.password = PASSWORD;
  return url.toString();
}

it('REQ-745: a multi-mode worker fills relay_org_jobs_due from its first read', async () => {
  const worker = composeWorker(
    loadWorkerConfig({
      NODE_ENV: 'test',
      LOG_LEVEL: 'warn',
      DATABASE_URL: workerUrl(),
      WORKER_ID: 'org-due-1',
      WORKER_POLL_MS: '50',
      WORKER_DRAIN_MS: '1000',
      AI_MODEL: 'alpha-small',
      AI_API_KEY: 'mock-key',
      RELAY_PROFILE: 'production',
      RELAY_TENANCY: 'multi',
      RELAY_EMAIL_TRANSPORT: 'smtp',
      RELAY_SMTP_URL: 'smtps://relay@mail.example.com',
      RELAY_EMAIL_FROM: 'Relay <relay@example.com>',
      // The default metrics bind is 127.0.0.1, which multi mode protects like any service host.
      METRICS_HOST: '0.0.0.0',
    }),
  );
  try {
    // A successful read always sets `other`, even on an empty queue; a failed one clears it.
    const deadline = Date.now() + 10_000;
    let values: readonly { labels: Record<string, unknown>; value: number }[] = [];
    while (Date.now() < deadline) {
      const metric = worker.metrics.registry.getSingleMetric('relay_org_jobs_due');
      values = metric === undefined ? [] : (await metric.get()).values;
      if (values.length > 0) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(values).toEqual([{ labels: { org_id: 'other' }, value: 0 }]);
  } finally {
    await worker.shutdown.stop();
    await worker.shutdown.close();
  }
}, 30_000);

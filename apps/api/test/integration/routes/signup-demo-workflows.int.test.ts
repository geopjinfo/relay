import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { SHOWCASE_SEED_IDS } from '@relay/db';
import { setTenancyMode } from '../../../src/tenancy/request-tenant.js';
import { seedsJson, startApi, type ApiHarness } from '../../support/api-harness.js';

// REQ-719 part four (D-3243): with RELAY_SEED_DEMO=showcase a self-serve sign-up's personal org
// starts with the trial org's demo workflows, so a reviewer has something to run.
const TERMS = '2026-12-09';
const JSON_CSRF = { 'x-relay-csrf': '1', 'content-type': 'application/json' };
const MULTI = {
  RELAY_PROFILE: 'production',
  RELAY_TENANCY: 'multi',
  RELAY_DEMO_TOKEN: '',
  RELAY_DEMO_TOKEN_DISABLED: 'true',
  RELAY_LOCAL_LOGIN: 'true',
  RELAY_PUBLIC_URL: 'https://relay.example.test',
  RELAY_TERMS_VERSION: TERMS,
};
const Trigger = z.object({ trigger: z.object({ secret: z.string().optional() }).optional() });
const PACK = z
  .object({ workflows: z.array(Trigger.extend({ id: z.string() })) })
  .parse(seedsJson).workflows;
const SEED_IDS = [...PACK.map((w) => w.id), ...SHOWCASE_SEED_IDS].sort();
const PACK_SECRETS = PACK.flatMap((w) => w.trigger?.secret ?? []);

let octet = 10;
async function signUpAndList(h: ApiHarness) {
  const email = `${randomUUID().slice(0, 8)}@example.com`;
  const res = await h.app.inject({
    method: 'POST',
    url: '/signup',
    headers: JSON_CSRF,
    remoteAddress: `10.21.${String((octet += 1))}.7`,
    payload: JSON.stringify({
      email,
      password: 'correct horse battery staple',
      display_name: 'Ada Lovelace',
      accept_terms_version: TERMS,
    }),
  });
  expect(res.statusCode, res.body).toBe(202);
  const ws = await h.db
    .selectFrom('workspace_memberships as m')
    .innerJoin('users as u', 'u.id', 'm.user_id')
    .select('m.workspace_id')
    .where('u.email', '=', email)
    .executeTakeFirstOrThrow();
  return h.db
    .selectFrom('workflows')
    .select(['slug', 'status', 'definition'])
    .where('workspace_id', '=', ws.workspace_id)
    .orderBy('slug')
    .execute();
}

describe('demo workflows in a new personal org (REQ-719 part four, D-3243)', () => {
  let on: ApiHarness;
  let off: ApiHarness;

  beforeAll(async () => {
    setTenancyMode('multi');
    on = await startApi({ env: { ...MULTI, RELAY_SEED_DEMO: 'showcase' } });
    off = await startApi({ env: MULTI });
  });
  afterAll(async () => {
    setTenancyMode('single');
    await on.close();
    await off.close();
  });

  it('REQ-719: with RELAY_SEED_DEMO=showcase the personal org has the pack seeds and showcases published, with fresh secrets', async () => {
    const rows = await signUpAndList(on);
    expect(rows.map((r) => r.slug)).toEqual(SEED_IDS);
    expect(rows.every((r) => r.status === 'published')).toBe(true);
    const secrets = rows.flatMap((r) => Trigger.parse(r.definition).trigger?.secret ?? []);
    expect(secrets.length).toBeGreaterThan(0);
    for (const s of secrets) expect(PACK_SECRETS).not.toContain(s);
    // Each org gets its own copies: a second sign-up is seeded too, and the first keeps its own.
    expect((await signUpAndList(on)).map((r) => r.slug)).toEqual(SEED_IDS);
  });

  it('REQ-719: without the flag a new personal org starts empty, as self-host has it', async () => {
    expect(await signUpAndList(off)).toEqual([]);
  });
});

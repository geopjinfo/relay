import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// REQ-800 (D-3332): the real Authelia with the VPS monitoring's own authelia.yml answers the edge's
// forward-auth check. A request with no session goes to the portal, and a password alone isn't
// enough: the ops paths need the TOTP step as well.
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const read = (path: string): string => readFileSync(join(repoRoot, path), 'utf8');
const IMAGE =
  /image: (authelia\/authelia:\S+)/.exec(
    read('deploy/hosted-trial/vps/monitor/compose.yaml'),
  )?.[1] ?? 'missing';
const DOMAIN = 'relay.example.com';
const PASSWORD = 'correct-horse-battery-staple-42';

let authelia: StartedTestContainer;
let base: string;

beforeAll(async () => {
  const hash = spawnSync(
    'docker',
    [
      'run',
      '--rm',
      '--network',
      'none',
      IMAGE,
      'authelia',
      'crypto',
      'hash',
      'generate',
      'argon2',
      '--password',
      PASSWORD,
    ],
    { encoding: 'utf8' },
  );
  const digest = /Digest: (\S+)/.exec(hash.stdout)?.[1];
  if (digest === undefined) throw new Error(`no digest: ${hash.stderr}`);
  authelia = await new GenericContainer(IMAGE)
    .withEnvironment({
      X_AUTHELIA_CONFIG_FILTERS: 'template',
      RELAY_MONITOR_DOMAIN: DOMAIN,
      AUTHELIA_SESSION_SECRET: 's'.repeat(64),
      AUTHELIA_STORAGE_ENCRYPTION_KEY: 'k'.repeat(64),
      AUTHELIA_IDENTITY_VALIDATION_RESET_PASSWORD_JWT_SECRET: 'j'.repeat(64),
    })
    .withCopyContentToContainer([
      {
        content: read('deploy/hosted-trial/vps/monitor/authelia.yml'),
        target: '/config/configuration.yml',
      },
      {
        content: `users:\n  admin:\n    displayname: "Ops"\n    email: "ops@${DOMAIN}"\n    password: "${digest}"\n`,
        target: '/config/users.yml',
      },
    ])
    // The compose file gives it a named volume here.
    .withTmpFs({ '/data': 'rw' })
    .withExposedPorts(9091)
    .withWaitStrategy(Wait.forLogMessage(/Startup complete/))
    .start();
  base = `http://${authelia.getHost()}:${String(authelia.getMappedPort(9091))}/authelia`;
}, 180_000);

afterAll(async () => {
  await authelia.stop();
});

// What the edge's forward_auth sends: the original request's scheme, host and path.
const forwarded = (uri: string) => ({
  'X-Forwarded-Proto': 'https',
  'X-Forwarded-Host': DOMAIN,
  'X-Forwarded-Uri': uri,
  'X-Forwarded-Method': 'GET',
  'X-Forwarded-For': '203.0.113.7',
});

async function check(uri: string, cookie?: string) {
  return fetch(`${base}/api/authz/forward-auth`, {
    redirect: 'manual',
    headers: { ...forwarded(uri), ...(cookie === undefined ? {} : { Cookie: cookie }) },
  });
}

async function firstFactor(password: string) {
  return fetch(`${base}/api/firstfactor`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Forwarded-Proto': 'https',
      'X-Forwarded-Host': DOMAIN,
      'X-Forwarded-For': '203.0.113.7',
      Origin: `https://${DOMAIN}`,
    },
    body: JSON.stringify({ username: 'admin', password, keepMeLoggedIn: false }),
  });
}

describe('REQ-800: Authelia in front of the ops paths', () => {
  it('REQ-800: a request with no session is sent to the portal, which carries where it was going', async () => {
    for (const uri of ['/grafana/', '/prometheus/graph', '/jaeger/search', '/docs']) {
      const r = await check(uri);
      expect(r.status, uri).toBe(302);
      const location = new URL(r.headers.get('location') ?? '');
      expect(`${location.origin}${location.pathname}`, uri).toBe(`https://${DOMAIN}/authelia/`);
      expect(location.searchParams.get('rd'), uri).toBe(`https://${DOMAIN}${uri}`);
    }
  });

  it('REQ-800: the right password alone signs in to the first step but opens no ops path', async () => {
    expect((await firstFactor('wrong-password')).status).toBe(401);
    const signIn = await firstFactor(PASSWORD);
    expect(signIn.status).toBe(200);
    const cookie = /authelia_session=[^;]+/.exec(signIn.headers.get('set-cookie') ?? '')?.[0];
    expect(cookie).toBeDefined();
    const r = await check('/grafana/', cookie);
    expect(r.status).not.toBe(200);
    expect(r.headers.get('remote-user')).toBeNull();
  });
});

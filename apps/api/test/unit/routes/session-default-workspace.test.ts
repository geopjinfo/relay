import { pino } from 'pino';
import { afterEach, describe, expect, it } from 'vitest';
import { ErrorBody, WORKSPACE_HEADER } from '@relay/contract';
import { buildApi, type RelayFastify, type RouteRegistrar } from '../../../src/app.js';
import { loadApiConfig } from '../../../src/config.js';
import type { ApiKeyVerifier } from '../../../src/lib/api-key.js';
import type { AccessResolver } from '../../../src/lib/permissions.js';
import { hashSessionToken, type SessionVerifier } from '../../../src/lib/session-token.js';
import { currentWorkspaceId, setTenancyMode } from '../../../src/tenancy/request-tenant.js';

const ALICE = 'a'.repeat(43);
const BASE = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://relay:relay@localhost:5432/relay',
  RELAY_DEMO_TOKEN: 't'.repeat(43),
  RELAY_PROFILE: 'production',
  RELAY_LOCAL_LOGIN: 'true',
  RELAY_DEMO_TOKEN_DISABLED: 'true',
};

const routes: RouteRegistrar = (app) => {
  app.get('/runs', () => ({ workspace: currentWorkspaceId() }));
  app.get('/ops/flags', () => ({ workspace: currentWorkspaceId() }));
};

const sessions: SessionVerifier = {
  find: (hash) =>
    Promise.resolve(
      hash.equals(hashSessionToken(ALICE)) ? { sessionId: 'ses_a', userId: 'usr_alice' } : null,
    ),
  touch: () => undefined,
};
const access: AccessResolver = {
  workspaceId: 'ws_default',
  accessOf: () => Promise.resolve({ role: 'viewer', grants: new Map(), caps: new Map() }),
  workflowOf: () => Promise.resolve(null),
};
const noKeys: ApiKeyVerifier = {
  env: 'test',
  servedWorkspaceId: 'ws_default',
  find: () => Promise.resolve(null),
  touch: () => undefined,
};

let app: RelayFastify | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
  setTenancyMode('single');
});

function buildMulti(defaultWorkspace?: (token: string) => Promise<string | null>): {
  api: RelayFastify;
  asked: string[];
} {
  const asked: string[] = [];
  app = buildApi(loadApiConfig(BASE), {
    logger: pino({ level: 'silent' }),
    platformRoutes: [routes],
    publicRoutes: [],
    apiKeys: noKeys,
    sessions,
    access,
    ...(defaultWorkspace === undefined
      ? {}
      : {
          defaultWorkspace: (token: string) => {
            asked.push(token);
            return defaultWorkspace(token);
          },
        }),
  });
  return { api: app, asked };
}

const cookie = { cookie: `__Host-relay_session=${ALICE}` };

describe('a signed-in request without a workspace header (REQ-710, REQ-718)', () => {
  it("REQ-718: multi mode serves the session's remembered or only workspace when the header is absent", async () => {
    setTenancyMode('multi');
    const { api, asked } = buildMulti(() => Promise.resolve('ws_default'));
    for (const url of ['/ops/flags', '/runs']) {
      const res = await api.inject({ method: 'GET', url, headers: cookie });
      expect(res.statusCode, res.body).toBe(200);
      expect(JSON.parse(res.body)).toEqual({ workspace: 'ws_default' });
    }
    expect(asked).toEqual([ALICE, ALICE]);
  });

  it('REQ-710: with no workspace to fall back to, a missing header is still 400 naming it', async () => {
    setTenancyMode('multi');
    const { api } = buildMulti(() => Promise.resolve(null));
    const res = await api.inject({ method: 'GET', url: '/runs', headers: cookie });
    expect(res.statusCode).toBe(400);
    expect(ErrorBody.parse(JSON.parse(res.body)).error.message).toContain(WORKSPACE_HEADER);
  });

  it('REQ-710: a malformed header is 400 and never falls back', async () => {
    setTenancyMode('multi');
    const { api, asked } = buildMulti(() => Promise.resolve('ws_default'));
    const res = await api.inject({
      method: 'GET',
      url: '/runs',
      headers: { ...cookie, [WORKSPACE_HEADER]: "ws_x' OR 1=1" },
    });
    expect(res.statusCode).toBe(400);
    expect(asked).toEqual([]);
  });

  it('REQ-710: a named workspace wins and the fallback is not asked', async () => {
    setTenancyMode('multi');
    const { api, asked } = buildMulti(() => Promise.resolve('ws_other'));
    const res = await api.inject({
      method: 'GET',
      url: '/runs',
      headers: { ...cookie, [WORKSPACE_HEADER]: 'ws_default' },
    });
    expect(JSON.parse(res.body)).toEqual({ workspace: 'ws_default' });
    expect(asked).toEqual([]);
  });

  it('REQ-710: single mode never asks for a fallback', async () => {
    const { api, asked } = buildMulti(() => Promise.resolve('ws_other'));
    const res = await api.inject({ method: 'GET', url: '/runs', headers: cookie });
    expect(res.statusCode).toBe(200);
    expect(asked).toEqual([]);
  });
});

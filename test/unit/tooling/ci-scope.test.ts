import { describe, expect, it } from 'vitest';
import { affected, readWorkspaces, scope } from '../../../scripts/ci-scope.mjs';

// REQ-802, D-3621: a pull request runs the tests its change can reach; the core gets everything.

const ws = [
  { dir: 'packages/contract', name: '@relay/contract', project: 'contract', deps: [] },
  { dir: 'packages/clients', name: '@relay/clients', project: 'clients', deps: [] },
  {
    dir: 'apps/api',
    name: '@relay/api',
    project: 'api',
    deps: ['@relay/contract', '@relay/clients'],
  },
  { dir: 'apps/console', name: '@relay/console', project: 'console', deps: ['@relay/contract'] },
  { dir: 'apps/cli', name: '@relay/cli', project: 'cli', deps: ['@relay/api'] },
];

describe('ci-scope', () => {
  it('REQ-802: a console-only change runs every unit project, the console int and e2e projects, and the browser tests', () => {
    expect(scope(['apps/console/src/routes/runs.tsx'], ws)).toEqual({
      full: false,
      projects: ['*:unit', 'console:int', 'console:e2e'],
      browser: true,
      reason: '',
    });
  });

  it('REQ-802: a shared package brings in every workspace that depends on it, transitively', () => {
    expect(affected(['packages/clients/src/http.ts'], ws)).toEqual([
      'apps/api',
      'apps/cli',
      'packages/clients',
    ]);
    const s = scope(['packages/contract/src/index.ts'], ws);
    expect(s.full).toBe(false);
    expect(s.projects).toEqual(
      expect.arrayContaining(['api:int', 'cli:e2e', 'console:int', 'contract:int']),
    );
    expect(s.projects).not.toContain('clients:int');
  });

  it('REQ-802: an api change runs the browser tests too, since they drive the console against it', () => {
    expect(scope(['apps/api/src/routes/runs-routes.ts'], ws).browser).toBe(true);
    expect(scope(['packages/clients/src/http.ts'], ws).browser).toBe(true);
  });

  it('REQ-802: a docs or root unit-test change runs only the unit projects', () => {
    expect(scope(['docs/RUNBOOK.md', 'test/unit/tooling/x.test.ts'], ws)).toEqual({
      full: false,
      projects: ['*:unit'],
      browser: false,
      reason: '',
    });
  });

  it.each([
    'packages/engine/src/runner.ts',
    'packages/db/migrations/0233_x.sql',
    'apps/worker/src/main.ts',
    'apps/api/src/services/approval-service.ts',
    'apps/api/src/lib/idempotency-key.ts',
    'apps/api/src/routes/webhook-routes.ts',
    'apps/api/src/services/secret-service.ts',
    'test/harness/postgres-global-setup.ts',
    'test/e2e/kill.e2e.test.ts',
    'test/adversarial/injection.test.ts',
    'pack/docs/API_CONTRACT.md',
    '.github/workflows/ci.yml',
    'scripts/ci-scope.mjs',
    'scripts/gate-drills.mjs',
    'vitest.config.ts',
    'pnpm-lock.yaml',
    'package.json',
    'tsconfig.base.json',
  ])('REQ-802: a change to %s runs the whole suite', (file) => {
    const s = scope(['apps/console/src/a.tsx', file], ws);
    expect(s).toMatchObject({ full: true, projects: [], browser: true });
    expect(s.reason).toBe(`${file} changed`);
  });

  it('REQ-802: every workspace in the repo maps to the Vitest project its directory names', () => {
    const real = readWorkspaces();
    expect(real.length).toBeGreaterThan(5);
    for (const w of real) expect(w.project).toBe(w.dir.split('/')[1]);
    expect(real.map((w) => w.dir)).toEqual(expect.arrayContaining(['apps/api', 'packages/engine']));
  });
});

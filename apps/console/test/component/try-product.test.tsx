// @vitest-environment jsdom
import '../support/dom.js';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DemoRunList, DemoWorkflowList } from '@relay/contract';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../src/api/api-fetch.js';
import { createVisitorStore } from '../../src/api/demo-visitor-store.js';
import { createTokenStore } from '../../src/api/token-store.js';
import { App } from '../../src/app/app.js';
import { createQueryClient } from '../../src/app/query-client.js';
import { axeViolations } from '../support/axe.js';
import { fakeFetch, json, type Responder } from '../support/fake-api.js';

// REQ-797: the hosted trial sells what Relay does, in scenarios a visitor recognises, and never
// talks about how the project is graded or what stands in for the real services.
const TOKEN = `rdv_${'A'.repeat(43)}`;
const EXPIRES = '2099-01-01T00:00:00.000Z';
const REFUND = 'wf_refund_once';

const WORKFLOWS: DemoWorkflowList = {
  workflows: [{ workflow_id: REFUND, name: 'Refund once', description: null }],
};
const RUNS: DemoRunList = {
  runs: [
    {
      run_id: 'run_p1',
      workflow_id: REFUND,
      status: 'succeeded',
      created_at: '2026-12-12T00:00:00.000Z',
      finished_at: '2026-12-12T00:00:05.000Z',
    },
  ],
};
// Assignment words: the trial is a product page, so none of these may show.
const ASSIGNMENT = /showcase|\bmock\b|\bpack\b|graded|capstone|drill/i;

function renderTry(routes: Record<string, Responder>, joined: boolean) {
  window.sessionStorage.clear();
  if (joined) {
    window.sessionStorage.setItem('relay.demo.visitor', TOKEN);
    window.sessionStorage.setItem('relay.demo.visitor_expires', EXPIRES);
  }
  window.location.hash = '#/try';
  const tokens = createTokenStore(window.sessionStorage);
  const visitors = createVisitorStore(window.sessionStorage);
  const fake = fakeFetch(routes);
  const client = createApiClient({ fetch: fake.fetch, tokens });
  const demo = { client: createApiClient({ fetch: fake.fetch, tokens: visitors }), visitors };
  return render(<App services={{ client, tokens, demo }} queryClient={createQueryClient()} />);
}

beforeEach(() => {
  window.sessionStorage.clear();
});

describe('#/try product copy (REQ-797)', () => {
  it('REQ-797: before joining, shows the three scenarios and what can be broken on purpose', async () => {
    const { container } = renderTry({}, false);
    await screen.findByRole('heading', { level: 1, name: 'Try Relay' });
    const scenarios = screen.getByRole('list', { name: 'What you can try' });
    const names = within(scenarios)
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent);
    expect(names).toEqual([
      'Refund a customer once',
      'Triage tickets without being talked into a refund',
      'Roll back a bad deploy',
      'Break it on purpose',
    ]);
    expect(screen.getByRole('button', { name: 'Start the trial' })).toBeEnabled();
    expect(screen.getByText('Live demo · Sample data')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(ASSIGNMENT);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('REQ-797: once joined, names runs by workflow and never uses assignment words', async () => {
    const user = userEvent.setup();
    const { container } = renderTry(
      {
        'GET /demo/workflows': () => json(200, WORKFLOWS),
        'GET /demo/runs': () => json(200, RUNS),
        'GET /chaos/demo/stats': () =>
          json(200, { kills: 0, executed: 3, replayed: 2, duplicates: 0, kill_available: false }),
      },
      true,
    );
    const runs = await screen.findByRole('list', { name: 'Your runs' });
    expect(await within(runs).findByRole('button', { name: /Refund once · run_p1/ })).toBeVisible();
    expect(
      await screen.findByRole('region', { name: 'What the services saw' }),
    ).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Sample'), 'Over the limit, manager approves');
    expect(container.textContent).not.toMatch(ASSIGNMENT);
  });
});

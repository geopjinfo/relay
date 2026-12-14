// @vitest-environment jsdom
import '../support/dom.js';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../support/axe.js';
import { json } from '../support/fake-api.js';
import { runOf, stepOf } from '../support/fixtures.js';
import { renderSignedIn } from '../support/render.js';

const run = runOf('wf_slow_fulfillment', {
  status: 'succeeded',
  input: { order_id: 'ord_7', amount: 340 },
  steps: [stepOf({ step_seq: 1, node_id: 'fulfil', type: 'order_action' })],
});

const routes = { 'GET /runs/run_1': () => json(200, run) };

/** Whether `a` comes before `b` in the document. */
const before = (a: Element, b: Element): boolean =>
  (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe('run page panels as in the app preview (D-3206)', () => {
  it('REQ-361, REQ-245: What happened reads under the timeline, before the step and the payload', async () => {
    renderSignedIn({ hash: '#/runs/run_1', routes });
    await screen.findByRole('table', { name: 'Step timeline' });
    const timeline = screen.getByRole('heading', { level: 2, name: 'Timeline' });
    const story = screen.getByRole('heading', { level: 2, name: 'What happened' });
    const payload = screen.getByRole('heading', { level: 2, name: 'Trigger payload' });
    expect(before(timeline, story)).toBe(true);
    expect(before(story, payload)).toBe(true);
  });

  it('REQ-245: with no step open the step panel says how to open one, beside the payload with its copy button', async () => {
    renderSignedIn({ hash: '#/runs/run_1', routes });
    await screen.findByRole('table', { name: 'Step timeline' });
    const step = screen.getByRole('region', { name: 'Step' });
    expect(step).toHaveTextContent(
      'Pick a step in the timeline to see its output, input and attempts.',
    );
    const payload = screen.getByRole('region', { name: 'Trigger payload' });
    expect(within(payload).getByRole('button', { name: 'Copy trigger payload' })).toBeVisible();
    // One pair: the step at the preview's 1.65 share, the payload beside it from 80rem.
    const pair = step.parentElement;
    expect(pair).toBe(payload.parentElement);
    expect(pair).toHaveClass('xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]');
    expect(await axeViolations(document.body)).toEqual([]);
  });

  it('REQ-245: on a phone the timeline keeps its bars and drops the type tile and the node id', async () => {
    renderSignedIn({ hash: '#/runs/run_1', routes });
    const table = await screen.findByRole('table', { name: 'Step timeline' });
    const row = within(table)
      .getByRole('rowheader', { name: /^Step ?1$/ })
      .closest('tr');
    if (row === null) throw new Error('no row for step 1');
    const track = row.querySelector('.waterfall-track');
    expect(track).not.toHaveClass('max-md:hidden');
    expect(table.querySelector('[data-timeline-ticks]')?.closest('th')).not.toHaveClass(
      'max-md:hidden',
    );
    expect(within(row).getByText('fulfil', { selector: 'span' })).toHaveClass('max-md:hidden');
  });

  it('REQ-245: an open step takes the step panel’s place', async () => {
    renderSignedIn({ hash: '#/runs/run_1?step=1', routes });
    const step = await screen.findByRole('region', { name: /^Step 1: / });
    expect(screen.queryByRole('region', { name: 'Step' })).not.toBeInTheDocument();
    expect(step.parentElement).toBe(
      screen.getByRole('region', { name: 'Trigger payload' }).parentElement,
    );
  });
});

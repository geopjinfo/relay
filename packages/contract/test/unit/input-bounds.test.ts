import { describe, expect, it } from 'vitest';
import { EventsQuery } from '../../src/events.js';
import { WorkflowDefinition } from '../../src/workflows.js';

describe('contract input bounds', () => {
  it('REQ-235: the event filter takes every workflow id a definition takes', () => {
    const id = 'w'.repeat(150);
    const def = {
      id,
      name: 'n',
      trigger: { type: 'manual' },
      entry: 'a',
      limits: { max_steps: 1 },
      nodes: [{ id: 'a', type: 'delay', params: { seconds: 1 }, next: null }],
    };
    expect(WorkflowDefinition.safeParse(def).success).toBe(true);
    expect(EventsQuery.safeParse({ workflow_id: id }).success).toBe(true);
    expect(EventsQuery.safeParse({ workflow_id: '' }).success).toBe(false);
  });
});

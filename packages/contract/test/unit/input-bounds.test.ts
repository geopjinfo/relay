import { describe, expect, it } from 'vitest';
import { EventsQuery } from '../../src/events.js';
import { GatewayKeyInput } from '../../src/gateway-keys.js';
import { SubjectErasureRequest } from '../../src/retention.js';
import { PutSecretRequest } from '../../src/secrets.js';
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

  it('REQ-423: a non-numeric monthly budget is a validation issue, not a throw', () => {
    const input = { label: 'l', routes: ['openai/gpt'], rpm_limit: 10 };
    expect(GatewayKeyInput.safeParse({ ...input, monthly_budget_micros: '0' }).success).toBe(true);
    const bad = GatewayKeyInput.safeParse({ ...input, monthly_budget_micros: 'abc' });
    expect(bad.success).toBe(false);
    expect(
      GatewayKeyInput.safeParse({ ...input, monthly_budget_micros: '1000000000001' }).success,
    ).toBe(false);
  });

  it('REQ-267: an erasure subject with an unpaired surrogate is refused; a pair is kept', () => {
    expect(SubjectErasureRequest.safeParse({ subject: 'a\ud800b', confirm: true }).success).toBe(
      false,
    );
    expect(SubjectErasureRequest.safeParse({ subject: 'b\udc00a', confirm: true }).success).toBe(
      false,
    );
    const pair = SubjectErasureRequest.safeParse({ subject: 'x\u{1F600}y', confirm: true });
    expect(pair.data?.subject).toBe('x\u{1F600}y');
  });

  it('REQ-223: a secret value with an unpaired surrogate is refused; a pair is kept', () => {
    expect(PutSecretRequest.safeParse({ value: 'a\ud800b' }).success).toBe(false);
    expect(PutSecretRequest.safeParse({ value: '\u{1F600}' }).data?.value).toBe('\u{1F600}');
  });
});

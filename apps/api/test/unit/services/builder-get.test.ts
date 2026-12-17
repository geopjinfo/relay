import { describe, expect, it } from 'vitest';
import type { WorkflowRecord, WorkflowUiRow } from '@relay/db';
import { createBuilderService } from '../../../src/services/builder-service.js';

type Uow = Parameters<typeof createBuilderService>[0]['uow'];
type Repos = Parameters<Parameters<Uow['transaction']>[0]>[0];

const at = (x: number) => ({ x, y: 0 });
const workflow = (ids: readonly string[]) =>
  ({
    id: 'wf_a',
    status: 'draft',
    definition: { nodes: ids.map((id) => ({ id })) },
  }) as unknown as WorkflowRecord;
const layout = (revision: number, ids: readonly string[]): WorkflowUiRow => ({
  ui: {
    schema: 1,
    nodes: Object.fromEntries(ids.map((id, i) => [id, at(i)])),
    notes: [],
    groups: [],
  },
  revision,
  updatedBy: null,
  updatedAt: null,
});

describe('builder get', () => {
  it('REQ-313: a commit landing between the two reads never pairs its new revision with the old nodes', async () => {
    let wf = workflow(['a']);
    let ui = layout(1, ['a']);
    let committed = false;
    // A draft commit adds node b and its layout, bumping the revision, right after the first read.
    const commitBetween = () => {
      if (committed) return;
      committed = true;
      wf = workflow(['a', 'b']);
      ui = layout(2, ['a', 'b']);
    };
    const repos = {
      workflows: {
        get: () => {
          const read = wf;
          commitBetween();
          return Promise.resolve(read);
        },
      },
      workflowUi: {
        get: () => {
          const read = ui;
          commitBetween();
          return Promise.resolve(read);
        },
      },
    } as unknown as Repos;
    const service = createBuilderService({
      uow: { transaction: (fn) => fn(repos) },
      liveEdit: false,
    });
    const res = await service.get('wf_a');
    if (!res.ok) throw new Error(res.error.message);
    // Saved back with its revision, the layout must keep every node that revision stored.
    const stored = res.value.revision === 2 ? ['a', 'b'] : ['a'];
    expect(Object.keys(res.value.ui.nodes)).toEqual(stored);
  });
});

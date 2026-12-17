import { describe, expect, it } from 'vitest';
import type {
  ListedApproval,
  StoredApprovalAnswer as ApprovalAnswer,
  StoredApprovalVote as ApprovalVote,
} from '@relay/db';
import {
  createApprovalPolicyService,
  type ApprovalPolicyRepositories,
} from '../../../src/services/approval-policy-service.js';

const gate = {
  id: 'apr_1',
  runId: 'run_1',
  workflowId: 'wf_a',
  nodeId: 'gate',
} as ListedApproval;

describe('approval votes and answers', () => {
  it('REQ-287: a vote and the answer it committed with are read together or not at all', async () => {
    const votes: ApprovalVote[] = [];
    const answers: ApprovalAnswer[] = [];
    let committed = false;
    // Another approver's vote and answer commit just after the first read of this request.
    const commitBetween = () => {
      if (committed) return;
      committed = true;
      votes.push({ userId: 'usr_b', role: 'approver', comment: null, votedAt: new Date(1) });
      answers.push({
        author: 'usr_b',
        decision: 'approved',
        policyVersion: 1,
        answers: { ok: true },
        answeredAt: new Date(1),
      });
    };
    const policies = {
      listCurrent: () => Promise.resolve([]),
      put: () => Promise.reject(new Error('not used')),
      pinnedFor: () => Promise.resolve(null),
      assigneeOf: () => Promise.resolve(null),
      listVotes: () => {
        const read = [...votes];
        commitBetween();
        return Promise.resolve(read);
      },
      listAnswers: () => {
        const read = [...answers];
        commitBetween();
        return Promise.resolve(read);
      },
      listDecisions: () => {
        const read = { votes: [...votes], answers: [...answers] };
        commitBetween();
        return Promise.resolve(read);
      },
    };
    const repos = {
      policies,
      workflows: { get: () => Promise.resolve(null) },
      approvals: { getListed: () => Promise.resolve(gate) },
      audit: { append: () => Promise.resolve() },
    } as unknown as ApprovalPolicyRepositories;
    const service = createApprovalPolicyService({ uow: { transaction: (fn) => fn(repos) } });
    const res = await service.votes('apr_1');
    if (!res.ok) throw new Error(res.error.message);
    expect(res.value.votes.map((v) => v.userId)).toEqual(res.value.answers.map((a) => a.author));
  });
});

import { pino } from 'pino';
import { SLACK_APPROVE_ACTION } from '@relay/contract';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApi, type RelayFastify } from '../../../src/app.js';
import { loadApiConfig } from '../../../src/config.js';
import { signSlackRequest } from '../../../src/lib/slack-signature.js';
import { slackInteractionRoutes } from '../../../src/routes/slack-interaction-routes.js';
import type { SlackReply } from '../../../src/services/slack-interaction-service.js';

const config = loadApiConfig({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://relay:relay@localhost:5432/relay',
  RELAY_DEMO_TOKEN: 't'.repeat(43),
});
const SECRET = 'slack-signing-secret';

let app: RelayFastify | undefined;
afterEach(async () => {
  await app?.close();
});

function pressBody(): string {
  const payload = {
    type: 'block_actions',
    team: { id: 'T0TEAM', domain: 'acme' },
    user: { id: 'U0ANA', username: 'ana.lima', team_id: 'T0TEAM' },
    response_url: 'https://hooks.slack.com/actions/T0TEAM/1/abc',
    actions: [
      {
        action_id: SLACK_APPROVE_ACTION,
        block_id: 'relay_decide',
        value: JSON.stringify({ r: 'run_slow', n: 'gate', s: 1 }),
      },
    ],
  };
  return new URLSearchParams({ payload: JSON.stringify(payload) }).toString();
}

describe('slack interaction route', () => {
  it('REQ-461: a press is acknowledged before a slow decision finishes, and the reply follows', async () => {
    let decide: ((reply: SlackReply) => void) | undefined;
    const replies: SlackReply[] = [];
    app = buildApi(config, {
      logger: pino({ level: 'silent' }),
      platformRoutes: [],
      publicRoutes: [
        slackInteractionRoutes({
          controller: {
            press: () =>
              new Promise<SlackReply>((resolve) => {
                decide = resolve;
              }),
          },
          signingSecret: SECRET,
          respond: (_url, reply) => {
            replies.push(reply);
            return Promise.resolve();
          },
        }),
      ],
    });
    const raw = pressBody();
    const at = Math.floor(Date.now() / 1_000);
    const res = await app.inject({
      method: 'POST',
      url: '/integrations/slack/interactions',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'x-slack-request-timestamp': String(at),
        'x-slack-signature': signSlackRequest(SECRET, at, raw),
      },
      payload: raw,
    });
    expect(res.statusCode).toBe(200);
    expect(replies).toEqual([]);
    decide?.({ kind: 'final', text: 'Approved' });
    await expect.poll(() => replies).toEqual([{ kind: 'final', text: 'Approved' }]);
  });
});

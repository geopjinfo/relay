// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../../src/api/api-fetch.js';
import { ApiProvider } from '../../../src/api/api-context.js';
import { createSessionStore } from '../../../src/api/session-store.js';
import { createTokenStore } from '../../../src/api/token-store.js';
import { createWorkspaceStore } from '../../../src/api/workspace-store.js';
import { createQueryClient, moveCacheToWorkspace } from '../../../src/app/query-client.js';
import { SessionsContext } from '../../../src/app/shell.js';
import { useAccountChange, useDeleteAccount } from '../../../src/hooks/use-account.js';
import { fakeFetch, json } from '../../support/fake-api.js';
import { TEST_SESSION } from '../../support/render.js';

afterEach(() => {
  window.sessionStorage.clear();
});

/** The account call is answered by hand, after the tab has moved to ws_2. */
function harness() {
  let answer: () => void = () => undefined;
  const held = new Promise<Response>((resolve) => {
    answer = () => {
      resolve(new Response(null, { status: 204 }));
    };
  });
  const tokens = createTokenStore(window.sessionStorage);
  tokens.set('rly_test');
  const workspace = createWorkspaceStore(window.sessionStorage);
  workspace.set('ws_1');
  const fake = fakeFetch({
    'PATCH /account': () => held,
    'DELETE /account': () => held,
    'GET /account': () => json(200, {}),
  });
  const client = createApiClient({ fetch: fake.fetch, tokens, workspace });
  const queryClient = createQueryClient(workspace.get());
  const sessions = createSessionStore();
  sessions.set({
    status: 'signed_in',
    methods: { local: true, oidc: false },
    session: TEST_SESSION,
  });
  const wrapper = (props: { children: ReactNode }): JSX.Element => (
    <ApiProvider services={{ client, tokens, workspace }}>
      <QueryClientProvider client={queryClient}>
        <SessionsContext value={sessions}>{props.children}</SessionsContext>
      </QueryClientProvider>
    </ApiProvider>
  );
  const move = (): void => {
    workspace.set('ws_2');
    moveCacheToWorkspace(queryClient, 'ws_2');
  };
  const reply = (): void => {
    answer();
  };
  return { wrapper, sessions, move, answer: reply };
}

describe('account changes across a workspace switch (REQ-726)', () => {
  it('REQ-726: a rename that answers after a switch still renames the user menu', async () => {
    const h = harness();
    const { result } = renderHook(() => useAccountChange(), { wrapper: h.wrapper });
    act(() => {
      result.current.mutate({ kind: 'rename', displayName: 'Ops Lead' });
    });
    act(() => {
      h.move();
      h.answer();
    });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    const now = h.sessions.get();
    expect(now.status === 'signed_in' && now.session.user.display_name).toBe('Ops Lead');
  });

  it('REQ-726: deleting the account signs out even when the tab switched workspace meanwhile', async () => {
    const h = harness();
    const { result } = renderHook(() => useDeleteAccount(), { wrapper: h.wrapper });
    act(() => {
      result.current.mutate({ confirm_email: TEST_SESSION.user.email });
    });
    act(() => {
      h.move();
      h.answer();
    });
    await waitFor(() => {
      expect(h.sessions.get().status).toBe('signed_out');
    });
  });
});

// @vitest-environment jsdom
import '../support/dom.js';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, type JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient, moveCacheToWorkspace } from '../../src/app/query-client.js';
import { ToastProvider } from '../../src/components/toaster.js';
import { useUndoToast } from '../../src/components/undo-toast.js';

function Offers(props: { undo: () => Promise<unknown> }): JSX.Element {
  const { offer } = useUndoToast('workflow:wf_1');
  useEffect(() => {
    offer({
      title: 'Published wf_1',
      label: 'Undo',
      undo: props.undo,
      done: 'Rolled back',
      refresh: [],
    });
  }, [offer, props.undo]);
  return <p>page</p>;
}

describe('REQ-362: an Undo stays in the workspace it was offered in', () => {
  it('REQ-718: Undo after a workspace switch refuses instead of sending the reverse call to the new workspace', async () => {
    const user = userEvent.setup();
    const queryClient = createQueryClient('ws_a');
    const undo = vi.fn(() => Promise.resolve());
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <Offers undo={undo} />
        </ToastProvider>
      </QueryClientProvider>,
    );
    const button = await screen.findByRole('button', { name: 'Undo' }, { timeout: 5_000 });
    act(() => {
      moveCacheToWorkspace(queryClient, 'ws_b');
    });
    await user.click(button);
    expect(await screen.findAllByText('Couldn’t undo: Published wf_1')).not.toHaveLength(0);
    expect(undo).not.toHaveBeenCalled();
  });
});

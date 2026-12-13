import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type JSX } from 'react';
import {
  clearTwoStepCheck,
  setTwoStepShowing,
  skippedRecently,
  skipTwoStep,
  useTwoStepPrompt,
} from '../app/two-step-prompt.js';
import { useAccount } from '../hooks/use-account.js';
import { TwoStepGuide } from './two-step-guide.js';

type Showing = 'required' | 'optional' | null;

/**
 * Reads the account once and decides (REQ-799): required, or refused until it's on, shows the
 * guide in the page's place with no way past it but Sign out; optional and not skipped in 14
 * days shows it with Skip; anything else spends the mark and leaves the page alone.
 */
export function TwoStepCheck({ userId }: { userId: string }): JSX.Element | null {
  const prompt = useTwoStepPrompt();
  const client = useQueryClient();
  const account = useAccount();
  const data = account.data;
  // Latched until the person leaves the guide, so the re-read after Done doesn't drop it.
  const [showing, setShowing] = useState<Showing>(null);
  let decided: Showing | 'page' | 'wait' = 'wait';
  if (showing !== null) decided = showing;
  else if (account.isError || data === null) decided = 'page';
  else if (data !== undefined) {
    if (!data.has_password || data.totp_enabled) decided = 'page';
    else if (prompt.required || data.totp_required) decided = 'required';
    else if (prompt.check && !skippedRecently(userId)) decided = 'optional';
    else decided = 'page';
  }
  if (showing === null && (decided === 'required' || decided === 'optional')) setShowing(decided);

  useEffect(() => {
    if (decided === 'page') clearTwoStepCheck(client);
  }, [decided, client]);
  const on = decided === 'required' || decided === 'optional';
  useEffect(() => {
    setTwoStepShowing(on);
  }, [on]);
  useEffect(
    () => () => {
      setTwoStepShowing(false);
    },
    [],
  );

  if (!on) return null;
  const leave = (): void => {
    clearTwoStepCheck(client);
    setShowing(null);
  };
  return (
    <TwoStepGuide
      required={decided === 'required'}
      onLeave={leave}
      {...(decided === 'optional'
        ? {
            onSkip: () => {
              skipTwoStep(userId);
              leave();
            },
          }
        : {})}
    />
  );
}

import { useEffect, useState, type JSX } from 'react';
import { Button } from './button.js';
import { Check, Copy, ICON } from './icons.js';
import { useToast } from './toaster.js';

type CopyState = 'idle' | 'copied' | 'failed';
const RESET_MS = 2_000;

/**
 * Copies `value` to the clipboard (REQ-242). Every copy button says how it went the same way: a
 * "Copied" toast, or a "Couldn't copy" alert that stays until dismissed (REQ-353), and the icon
 * shows a check for two seconds. Each click counts, so a second copy shows a new toast and
 * restarts the timer. The toast region is the one announcement, so a table of ids adds no live
 * regions of its own.
 */
export function CopyButton(props: { value: string; label: string }): JSX.Element {
  const [{ state, seq }, setResult] = useState<{ state: CopyState; seq: number }>({
    state: 'idle',
    seq: 0,
  });
  const toast = useToast();
  const setState = (next: CopyState) => {
    setResult((prev) => ({ state: next, seq: prev.seq + 1 }));
  };
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => {
      setState('idle');
    }, RESET_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [state, seq]);
  const Icon = state === 'copied' ? Check : Copy;
  return (
    <Button
      variant="ghost"
      className="min-h-6 min-w-6 px-1! py-0.5!"
      aria-label={props.label}
      onClick={() => {
        // Started inside a promise, so a missing clipboard (an insecure origin, an old
        // browser) lands in the failure branch like a refused write.
        void Promise.resolve()
          .then(() => navigator.clipboard.writeText(props.value))
          .then(
            () => {
              setState('copied');
              toast({ title: 'Copied', tone: 'success' });
            },
            () => {
              setState('failed');
              toast({ title: "Couldn't copy", tone: 'error' });
            },
          );
      }}
    >
      <Icon {...ICON} />
    </Button>
  );
}

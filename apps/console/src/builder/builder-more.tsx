import { Popover } from '@base-ui/react/popover';
import type { JSX } from 'react';
import { buttonClass } from '../components/button.js';
import { POPOVER } from '../components/card.js';
import { Ellipsis, ICON } from '../components/icons.js';
import type { ShellChrome } from '../components/shell-slot.js';

/**
 * The builder bar's overflow (D-3207): the shell draws no top bar here, so the environment, the
 * live pause (WCAG 2.2.2) and the account menu with sign-out sit behind one ghost icon button,
 * drawn like the preview's ghost icon buttons.
 */
export function BuilderMore(props: { chrome: ShellChrome }): JSX.Element {
  return (
    <Popover.Root modal={false}>
      <Popover.Trigger
        aria-label="More"
        title="More: workspace, live updates and account"
        className={buttonClass('ghost', 'size-8 px-0! text-fg-muted')}
      >
        <Ellipsis {...ICON} size={16} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={4} className="z-20">
          <Popover.Popup
            data-builder-more=""
            className={`grid w-72 justify-items-start gap-3 ${POPOVER}`}
          >
            <Popover.Title className="m-0 label-caps text-fg-subtle">
              Workspace and account
            </Popover.Title>
            <div className="flex flex-wrap items-center gap-2">{props.chrome.environment}</div>
            {props.chrome.user}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

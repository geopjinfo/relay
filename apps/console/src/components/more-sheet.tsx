import { Dialog } from '@base-ui/react/dialog';
import type { JSX, ReactNode, RefObject } from 'react';
import type { NavItem } from './app-shell.js';
import { DIALOG_BACKDROP } from './dialog-frame.js';
import { ChevronRight, ICON } from './icons.js';

/**
 * The phone's More sheet (D-3313): every page the tab bar leaves out, under the sidebar's group
 * labels, and the workspace switcher. Extrapolated from the preview's phone approval sheet.
 */
export function MoreSheet(props: {
  items: readonly NavItem[];
  workspace?: ReactNode;
  trigger: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}): JSX.Element {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className={`${DIALOG_BACKDROP} z-20`} />
        <Dialog.Popup
          finalFocus={props.trigger}
          className="sheet-up fixed inset-x-0 bottom-0 z-20 grid max-h-[85dvh] content-start gap-2 overflow-y-auto rounded-dialog border-t border-border-strong bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0))] text-fg"
        >
          <Dialog.Title className="m-0 text-base">More</Dialog.Title>
          <div className="grid [&_[data-workspace-card]]:m-0">{props.workspace}</div>
          <ul className="m-0 grid list-none gap-px p-0">
            {props.items.map((item, i) => {
              const opensGroup =
                item.group !== undefined && item.group !== props.items[i - 1]?.group;
              const Icon = item.icon;
              return (
                <li key={item.href} className="grid">
                  {opensGroup && (
                    <p className="m-0 px-2 pt-3 pb-1 label-caps text-fg-subtle">{item.group}</p>
                  )}
                  <a
                    href={item.href}
                    aria-current={item.current ? 'page' : undefined}
                    onClick={props.onClose}
                    className="flex min-h-11 items-center gap-2.5 rounded-control px-2 text-sm text-fg no-underline hover:bg-hover aria-[current=page]:bg-subtle aria-[current=page]:font-semibold"
                  >
                    <Icon {...ICON} size={16} aria-hidden="true" className="text-fg-muted" />
                    <span className="flex-1">{item.label}</span>
                    {item.off === true && (
                      <span className="font-mono text-2xs text-fg-subtle">Off</span>
                    )}
                    <ChevronRight
                      {...ICON}
                      size={14}
                      aria-hidden="true"
                      className="text-fg-subtle"
                    />
                  </a>
                </li>
              );
            })}
          </ul>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

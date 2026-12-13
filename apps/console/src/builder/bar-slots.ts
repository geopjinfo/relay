import { createContext } from 'react';

/**
 * The builder bar's open spots (D-2355, D-3208): the page draws the bar before the workflow
 * loads, and the editor fills the draft chip beside the name, the right end of the title row and
 * the tools row once it has a draft.
 */
export interface BarSlots {
  readonly status: HTMLElement | null;
  readonly actions: HTMLElement | null;
  readonly tools: HTMLElement | null;
}

export const BarSlotsContext = createContext<BarSlots>({
  status: null,
  actions: null,
  tools: null,
});

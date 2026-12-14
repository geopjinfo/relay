// @vitest-environment jsdom
import '../support/dom.js';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '../support/fake-api.js';
import { renderConsole, renderSignedIn } from '../support/render.js';
import { axeViolations } from '../support/axe.js';

function phone(matches: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width: 47.99rem') ? matches : false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }));
}

beforeEach(() => {
  phone(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('phone tab bar (app preview)', () => {
  it('REQ-241: a phone gets Home, Runs, Approvals, Workflows and More at the foot, with the current tab marked (D-3313)', async () => {
    renderSignedIn({ hash: '#/runs' });
    const tabs = await screen.findByRole('navigation', { name: 'Tabs' });
    const links = within(tabs).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Home', 'Runs', 'Approvals', 'Workflows']);
    expect(within(tabs).getByRole('link', { name: 'Runs' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(tabs).getByRole('button', { name: 'More' })).toBeInTheDocument();
    expect(tabs).toHaveClass('fixed', 'bottom-0');
    // The strip under the bar gives way to the tabs.
    expect(screen.getByRole('navigation', { name: 'Main', hidden: true })).toHaveClass(
      'max-md:hidden',
    );
    expect(document.getElementById('main')).toHaveClass('pb-24');
  });

  it('REQ-241: More opens a sheet with every other page, and choosing one closes it (D-3313)', async () => {
    const user = userEvent.setup();
    renderSignedIn({ hash: '#/runs', routes: { 'GET /templates': () => json(200, []) } });
    const tabs = await screen.findByRole('navigation', { name: 'Tabs' });
    await user.click(within(tabs).getByRole('button', { name: 'More' }));
    const sheet = await screen.findByRole('dialog', { name: 'More' });
    expect(within(sheet).getByRole('link', { name: /Settings/ })).toBeInTheDocument();
    expect(within(sheet).queryByRole('link', { name: /^Runs/ })).toBeNull();
    expect(await axeViolations(sheet)).toEqual([]);
    await user.click(within(sheet).getByRole('link', { name: /Templates/ }));
    expect(screen.queryByRole('dialog', { name: 'More' })).toBeNull();
  });

  it('REQ-241, REQ-257: a token tab keeps its strip, with no tab bar', async () => {
    renderConsole({ hash: '#/workflows', routes: { 'GET /workflows': () => json(200, []) } });
    await screen.findByRole('navigation', { name: 'Main' });
    expect(screen.queryByRole('navigation', { name: 'Tabs' })).toBeNull();
  });

  it('REQ-241: wider than a phone there is no tab bar', async () => {
    phone(false);
    renderSignedIn({ hash: '#/runs' });
    await screen.findByRole('navigation', { name: 'Main' });
    expect(screen.queryByRole('navigation', { name: 'Tabs' })).toBeNull();
  });
});

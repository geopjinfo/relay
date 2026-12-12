import type { Plugin } from 'vite';

/*
 * "Try it" in the hero (REQ-486): a link to a hosted trial's `#/try` page, only when the build
 * names one with RELAY_SITE_TRY_URL. Without it the page keeps its two calls to action, so a
 * build never links to a trial that doesn't exist.
 */

const MARKER = '<!-- try-link -->';
const ACCOUNT_MARKER = '<!-- account-links -->';

/** The trial page's address from RELAY_SITE_TRY_URL, or null when unset or empty. */
export function tryUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const value = env.RELAY_SITE_TRY_URL?.trim() ?? '';
  if (value === '') return null;
  const url = URL.canParse(value) ? new URL(value) : undefined;
  const ok =
    url !== undefined &&
    url.protocol === 'https:' &&
    url.username === '' &&
    url.password === '' &&
    url.search === '' &&
    url.hash === '#/try';
  if (!ok) {
    throw new Error(`RELAY_SITE_TRY_URL must be an https URL ending in #/try, got "${value}"`);
  }
  return url.href;
}

/** The console the try page belongs to: the same address with its `#/try` fragment dropped. */
export function consoleUrlOf(tryPage: string): string {
  const url = new URL(tryPage);
  url.hash = '';
  return url.href;
}

const escape = (v: string): string => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/**
 * The hero's "Try it" and the header's Sign in and Sign up, each marker replaced by its links or
 * removed when there is no trial. The two account links open the trial's own console.
 */
export function withTryLink(html: string, url: string | null): string {
  if (!html.includes(MARKER)) throw new Error('index.html has no try-link marker');
  if (!html.includes(ACCOUNT_MARKER)) throw new Error('index.html has no account-links marker');
  const consoleUrl = url === null ? null : consoleUrlOf(url);
  return html
    .replace(MARKER, url === null ? '' : `<a class="btn-link" href="${escape(url)}">Try it</a>`)
    .replace(
      ACCOUNT_MARKER,
      consoleUrl === null
        ? ''
        : `<a class="nav-btn" href="${escape(consoleUrl)}">Sign in</a>\n          <a class="nav-btn primary" href="${escape(consoleUrl)}#/signup">Sign up</a>`,
    );
}

export function tryLink(url: string | null): Plugin {
  return {
    name: 'relay-site-try-link',
    // Only the landing page carries the "Try it" marker; the proof page has none (REQ-594).
    transformIndexHtml: {
      order: 'pre',
      handler: (html, ctx) => (ctx.path === '/index.html' ? withTryLink(html, url) : html),
    },
  };
}

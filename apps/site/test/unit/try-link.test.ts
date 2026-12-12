import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { consoleUrlOf, tryUrl, withTryLink } from '../../plugins/try-link.js';

const read = (path: string): string =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const html = read('../../index.html');
const TRY = 'https://demo.relay.example/console/#/try';

describe('"Try it" in the hero (REQ-486)', () => {
  it('REQ-486: with no trial named, the hero keeps its two calls to action and no marker', () => {
    expect(tryUrl({})).toBeNull();
    expect(tryUrl({ RELAY_SITE_TRY_URL: ' ' })).toBeNull();
    const out = withTryLink(html, null);
    expect(out).not.toContain('try-link');
    expect(out).not.toContain('Try it');
  });

  it('REQ-486: with a trial named, the hero links to its #/try page after See it run', () => {
    const out = withTryLink(html, tryUrl({ RELAY_SITE_TRY_URL: TRY }));
    const hero = /<p class="cta">([\s\S]*?)<\/p>/.exec(out)?.[1] ?? '';
    const labels = [...hero.matchAll(/>([^<>]+)<\/a\s*>/g)].map((m) => (m[1] ?? '').trim());
    expect(labels).toEqual(['See it run', 'Try it', 'Read the docs']);
    expect(hero).toContain(`<a class="btn-link" href="${TRY}">Try it</a>`);
  });

  it('REQ-486: with no trial named, the header has no Sign in or Sign up and no marker', () => {
    const out = withTryLink(html, null);
    expect(out).not.toContain('account-links');
    expect(out).not.toContain('Sign in');
    expect(out).not.toContain('Sign up');
  });

  it("REQ-486: with a trial named, the header's Sign in and Sign up open that trial's console", () => {
    const out = withTryLink(html, tryUrl({ RELAY_SITE_TRY_URL: TRY }));
    const nav = /<nav aria-label="Site">([\s\S]*?)<\/nav>/.exec(out)?.[1] ?? '';
    const links = [...nav.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [
      (m[2] ?? '').trim(),
      m[1],
    ]);
    expect(links).toEqual([
      ['How it works', '#story'],
      ['Questions', '#faq-title'],
      ['Docs', 'https://github.com/geopjinfo/relay-capstone#readme'],
      ['Source', 'https://github.com/geopjinfo/relay-capstone'],
      ['Sign in', 'https://demo.relay.example/console/'],
      ['Sign up', 'https://demo.relay.example/console/#/signup'],
    ]);
  });

  it("REQ-486: Sign in opens the try page's own path with no fragment, wherever the console sits", () => {
    expect(consoleUrlOf('https://demo.relay.example/console/#/try')).toBe(
      'https://demo.relay.example/console/',
    );
    expect(consoleUrlOf('https://demo.relay.example/app/#/try')).toBe(
      'https://demo.relay.example/app/',
    );
    expect(consoleUrlOf('https://demo.relay.example:8443/#/try')).toBe(
      'https://demo.relay.example:8443/',
    );
  });

  it('REQ-486: refuses an address that is not an https #/try page', () => {
    for (const bad of [
      'http://demo.relay.example/console/#/try',
      'http://127.0.0.1:8080/console/#/try',
      'https://demo.relay.example/console/',
      'https://user:pw@demo.relay.example/console/#/try',
      'https://demo.relay.example/console/?x=1#/try',
      'javascript:alert(1)//#/try',
    ]) {
      expect(() => tryUrl({ RELAY_SITE_TRY_URL: bad }), bad).toThrow(/RELAY_SITE_TRY_URL/);
    }
  });

  it('REQ-486: the build reads RELAY_SITE_TRY_URL, and the image takes it as a build argument', () => {
    expect(read('../../vite.config.ts')).toMatch(/plugins: \[tryLink\(tryUrl\(\)\)/);
    expect(read('../../Dockerfile')).toMatch(/^ARG RELAY_SITE_TRY_URL=$/m);
    expect(read('../../Dockerfile')).toContain('RELAY_SITE_TRY_URL="$RELAY_SITE_TRY_URL" pnpm');
  });
});

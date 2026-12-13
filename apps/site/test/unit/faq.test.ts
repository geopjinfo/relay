// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ABUSE_ADDRESS } from '../../src/legal.js';

// jsdom can't read files by import.meta.url, so find the page from the repo root.
const site = (path: string): string => readFileSync(join(process.cwd(), 'apps/site', path), 'utf8');
const html = site('index.html');
const repo = 'https://github.com/geopjinfo/relay';

function text(fragment: string): string {
  return fragment
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function faq(id: string): { open: boolean; question: string; answer: string; proof: string } {
  const m = new RegExp(
    `<div class="faq-item" id="${id}">\\s*<details( open)?>([\\s\\S]*?)</details>\\s*(<a[\\s\\S]*?</a\\s*>)\\s*</div>`,
  ).exec(html);
  const body = m?.[2] ?? '';
  return {
    open: m?.[1] !== undefined,
    question: text(/^\s*<summary><h3>([\s\S]*?)<\/h3><\/summary>/.exec(body)?.[1] ?? ''),
    answer: text(/<p>([\s\S]*?)<\/p>/.exec(body)?.[1] ?? ''),
    proof: m?.[3] ?? '',
  };
}

const FAQ_IDS = ['faq-crash', 'faq-ai', 'faq-data', 'faq-self-host'];

describe('FAQ and footer (REQ-402)', () => {
  it('REQ-402: answers the four questions people ask first, in order, each an accordion', () => {
    const ids = [...html.matchAll(/<div class="faq-item" id="([^"]+)">/g)].map((m) => m[1]);
    expect(ids).toEqual(FAQ_IDS);
    expect(faq('faq-crash').question).toMatch(/server crashes/);
    expect(faq('faq-ai').question).toMatch(/AI go off script/);
    expect(faq('faq-data').question).toMatch(/Who sees my data/);
    expect(faq('faq-self-host').question).toMatch(/host it yourself/);
    // The first answer is open, so the section never reads as a bare list of questions.
    expect(FAQ_IDS.map((id) => faq(id).open)).toEqual([true, false, false, false]);
    // Each Proof link sits after its disclosure, so it can take focus while the answer is closed.
    for (const id of FAQ_IDS) expect(faq(id).proof, id).toContain(`data-claim="${id}"`);
  });

  it('REQ-402: each answer leads with the plain answer and stays inside what Relay does', () => {
    expect(faq('faq-crash').answer).toMatch(/^The run picks up where it stopped\./);
    expect(faq('faq-crash').answer).toMatch(
      /a service that honours the key acted on it at most once/,
    );
    expect(faq('faq-ai').answer).toMatch(/^It can only choose from the options you set\./);
    expect(faq('faq-ai').answer).toMatch(/one more try/);
    expect(faq('faq-data').answer).toMatch(/^You do\./);
    expect(faq('faq-data').answer).toMatch(/your own Postgres/);
    expect(faq('faq-self-host').answer).toContain('docker compose up');
    // compose's api refuses to start without a strong token, so the answer says to set one.
    expect(faq('faq-self-host').answer).toMatch(/RELAY_DEMO_TOKEN .*docker compose up/);
    for (const id of FAQ_IDS) {
      expect(faq(id).answer.split(/(?<=\.)\s/).length, id).toBeLessThanOrEqual(4);
    }
  });

  it('REQ-402: the footer links docs, changelog, security and licence', () => {
    const foot = /<footer class="foot">([\s\S]*?)<\/footer>/.exec(html)?.[1] ?? '';
    const links = [...foot.matchAll(/<a href="([^"]+)"\s*>([^<]+)<\/a\s*>/g)].map((m) => [
      (m[2] ?? '').trim(),
      m[1] ?? '',
    ]);
    expect(Object.fromEntries(links)).toEqual({
      Docs: `${repo}#readme`,
      Source: repo,
      Changelog: `${repo}/blob/main/CHANGELOG.md`,
      Security: `${repo}/security`,
      Licence: `${repo}/blob/main/LICENSE`,
      // The legal pages and the abuse address (REQ-784), checked in site.test.ts.
      Terms: '/terms.html',
      Privacy: '/privacy.html',
      'Acceptable use': '/acceptable-use.html',
      [ABUSE_ADDRESS]: `mailto:${ABUSE_ADDRESS}`,
    });
    expect(text(foot)).toContain('Apache-2.0');
  });
});

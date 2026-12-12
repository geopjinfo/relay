// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { mountHero, pointerShift, type HeroHost } from '../../src/hero/hero.js';
import { parseClaimsData } from '../../src/proof/claims.js';

const read = (path: string): string =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const html = read('../../index.html');
const css = read('../../src/site.css');
const { measured } = parseClaimsData(
  JSON.parse(read('../../src/claims.json')),
  JSON.parse(read('../../src/measured.json')),
);
const hero = /<section class="hero"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';

function text(fragment: string): string {
  return fragment
    .replace(/<[^>]+>/g, ' ')
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/ ([.,])/g, '$1')
    .trim();
}

function page(): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

function host(over: Partial<HeroHost> = {}): HeroHost {
  return {
    reduced: () => false,
    scrollY: () => 0,
    size: () => ({ width: 1000, height: 800 }),
    frame: (cb) => {
      cb();
      return 1;
    },
    ...over,
  };
}

describe('hero (REQ-391)', () => {
  it('REQ-391: leads with the product promise, accented, and one paragraph on what Relay does', () => {
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(hero)?.[1] ?? '';
    expect(text(h1)).toBe("Automate the work that can't go wrong twice.");
    expect(text(/<em[^>]*>([\s\S]*?)<\/em/.exec(h1)?.[1] ?? '')).toBe("can't go wrong twice.");
    expect(text(/<p class="hero-label">([\s\S]*?)<\/p>/.exec(hero)?.[1] ?? '')).toBe(
      'Open source · self-hosted · Apache-2.0',
    );
    const lead = text(/<p class="lead">([\s\S]*?)<\/p>/.exec(hero)?.[1] ?? '');
    expect(lead).toMatch(/^Relay runs AI workflows for /);
    // The lead names the three things behind "twice": resume, approvals and bounded AI.
    expect(lead).toMatch(/picks up where it stopped/);
    expect(lead).toMatch(/approve/);
    expect(lead).toMatch(/only chooses from the options you allow/);
  });

  it('REQ-391: offers See it run and Read the docs, with Try it between them on the trial', () => {
    const links = [
      ...hero.matchAll(
        /<a\s+class="btn-link[^"]*"\s+href="([^"]+)"(?:\s+data-cta="[^"]*")?\s*>([^<]+)<\/a\s*>/g,
      ),
    ];
    expect(links.map((m) => (m[2] ?? '').trim())).toEqual(['See it run', 'Read the docs']);
    expect(links[0]?.[1]).toBe('#demo-title');
    expect(html).toContain('id="demo-title"');
    expect(links[1]?.[1]).toBe('https://github.com/geopjinfo/relay-capstone#readme');
    expect(hero.indexOf('<!-- try-link -->')).toBeGreaterThan(hero.indexOf('See it run'));
  });

  it('REQ-391: each hero figure is a measured result or the template count, never sample data', () => {
    const doc = page();
    const items = [...doc.querySelectorAll('.hero-figures li')];
    expect(items).toHaveLength(3);
    for (const li of items.filter((el) => el.hasAttribute('data-measured'))) {
      const result = measured.find((r) => r.id === li.getAttribute('data-measured'));
      expect(result?.status, li.textContent).toBe('measured');
      // The headline number appears in the recorded figure.
      const big = (li.querySelector('b')?.textContent ?? '').trim();
      const figure = result?.figure ?? '';
      const head = big.replace(/,/g, '');
      expect(
        figure.replace(/,/g, '').includes(head) || /^0 of (\d+)$/.test(big),
        `${big} vs ${figure}`,
      ).toBe(true);
    }
    const tpl = doc.querySelector('.hero-figures li[data-templates] b')?.textContent.trim();
    const cards = (/<section class="templates"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '').match(
      /class="template-card"/g,
    );
    expect(Number(tpl)).toBe(cards?.length ?? 0);
  });

  it('REQ-391: the run card and chips are decoration, built from classes with no inline style', () => {
    const doc = page();
    const stage = doc.querySelector('.hero-stage');
    expect(stage?.getAttribute('aria-hidden')).toBe('true');
    expect([...doc.querySelectorAll('.run-rows li')].map((li) => li.className)).toEqual([
      'r-trigger',
      'r-ai',
      'r-cond',
      'r-wait',
      'r-send',
      'r-mail',
    ]);
    expect(doc.querySelectorAll('.hero-stage .chip')).toHaveLength(3);
    // The card says it is an example, so its timings are never read as a measurement.
    expect(stage?.querySelector('.run-card-head')?.textContent.trim()).toMatch(/^Example run/);
    expect(hero).not.toMatch(/\sstyle=/);
  });

  it('REQ-391: the entrance and parallax animate transform and opacity only, and stop under reduced motion', () => {
    const frames = [...css.matchAll(/@keyframes ([\w-]+) \{([\s\S]*?)\n\}/g)];
    for (const name of ['rise', 'appear', 'draw', 'drift', 'drift-far', 'drift-near', 'fill']) {
      const body = frames.find((m) => m[1] === name)?.[2] ?? '';
      expect(body, name).not.toBe('');
      for (const prop of body.matchAll(/([a-z-]+):/g)) {
        expect(['opacity', 'transform']).toContain(prop[1]);
      }
    }
    // Every drift stays inside ADR-0013's 12 px.
    for (const name of ['drift', 'drift-far', 'drift-near']) {
      const body = frames.find((m) => m[1] === name)?.[2] ?? '';
      const px = Number(/translateY\((-?\d+)px\)/.exec(body)?.[1]);
      expect(Math.abs(px)).toBeLessThanOrEqual(12);
    }
    // The hero's animations only run inside the no-preference query, never at the top level.
    const motion = /@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/.exec(css);
    expect(motion?.[1]).toMatch(/\.hero h1 \.w \{\s*animation: rise/);
    expect(css).toMatch(/\.cursor \{[^}]*animation: blink 1\.1s steps\(1\) 5;/);
  });
});

describe('hero script (REQ-391)', () => {
  it('REQ-391: pointer parallax keeps every layer within 12 px', () => {
    const size = { width: 1000, height: 800 };
    for (const [x, y] of [
      [0, 0],
      [1000, 800],
      [-500, 5000],
      [500, 400],
    ] as const) {
      const { px, py } = pointerShift(x, y, size);
      // The deepest layer has depth 12.
      expect(Math.abs(px * 12)).toBeLessThanOrEqual(12);
      expect(Math.abs(py * 12)).toBeLessThanOrEqual(12);
    }
    expect(pointerShift(500, 400, size)).toEqual({ px: 0, py: 0 });
  });

  it('REQ-391: the marquee loops with a pause button, and stays a still list under reduced motion', () => {
    const doc = page();
    mountHero(doc, host());
    const marquee = doc.querySelector('.marquee');
    const pause = doc.querySelector<HTMLButtonElement>('.marquee-pause');
    expect(marquee?.classList.contains('playing')).toBe(true);
    pause?.click();
    expect(marquee?.classList.contains('paused')).toBe(true);
    expect(pause?.getAttribute('aria-pressed')).toBe('true');
    expect(pause?.textContent).toBe('Play');

    const still = page();
    const frame = vi.fn(() => 1);
    mountHero(still, host({ reduced: () => true, frame }));
    expect(still.querySelector('.marquee')?.classList.contains('playing')).toBe(false);
    still.defaultView?.dispatchEvent(new Event('pointermove'));
    expect(frame).not.toHaveBeenCalled();
  });

  it('REQ-391: the marquee copy is hidden from assistive tech, so each name is read once', () => {
    const doc = page();
    const rows = [...doc.querySelectorAll('.marquee-row')];
    expect(rows).toHaveLength(2);
    expect(rows[1]?.getAttribute('aria-hidden')).toBe('true');
    expect(rows[0]?.textContent).toBe(rows[1]?.textContent);
  });
});

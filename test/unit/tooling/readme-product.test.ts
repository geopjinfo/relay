import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoDir = fileURLToPath(new URL('../../../', import.meta.url));
const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
const headings = readme
  .split('\n')
  .filter((l) => /^#{1,2} /.test(l))
  .map((l) => l.replace(/^#+ /, ''));

// The brief grades these sections by name, so they keep their headings and stay below the pitch.
const GRADED = [
  'Setup',
  'API documentation',
  'Architecture',
  'Design decisions',
  'Run state machine',
  'Exactly-once recovery approach',
  'Known limitations',
];

const section = (name: string): string => {
  const start = readme.indexOf(`\n## ${name}\n`);
  const next = readme.indexOf('\n## ', start + 1);
  return readme.slice(start, next === -1 ? undefined : next);
};

describe('README product top (REQ-797)', () => {
  it('REQ-797: opens with the headline, then quickstart, features and the reviewers section', () => {
    const top = readme.slice(readme.indexOf('\n# Relay\n'));
    expect(top).toMatch(/^\n# Relay\n\n\*\*Automate the work that can't go wrong twice\.\*\*/);
    expect(headings.slice(1, 4)).toEqual(['Quickstart', 'Features', 'For reviewers']);
    expect(readme).toContain('open source (Apache-2.0) and free to self-host');
  });

  it('REQ-797: every graded section is still there, after the reviewers section, and linked from it', () => {
    const reviewers = headings.indexOf('For reviewers');
    const reviewerText = section('For reviewers');
    for (const name of GRADED) {
      expect(headings.indexOf(name), name).toBeGreaterThan(reviewers);
      const anchor = name.toLowerCase().replace(/ /g, '-');
      expect(reviewerText, name).toContain(`](#${anchor})`);
    }
    expect(reviewerText).toContain('](docs/verification-report.md)');
  });

  it('REQ-797: the quickstart commands are the ones Setup documents', () => {
    const quick = section('Quickstart');
    const setup = section('Setup');
    expect(quick).toContain('docker compose up -d --build --wait');
    expect(setup).toContain('docker compose up -d --build --wait');
    expect(setup).toContain('cp .env.example .env');
    expect(setup).toContain('s|^RELAY_DEMO_TOKEN=.*|RELAY_DEMO_TOKEN=$(openssl rand -base64 32)|');
  });

  it('REQ-797: links name the renamed repository, and the pitch never says how it is graded', () => {
    expect(readme.replace(/airtribe-projects\/relay-capstone/g, '')).not.toContain(
      'relay-capstone',
    );
    const pitch = readme.slice(0, readme.indexOf('\n## For reviewers\n'));
    expect(pitch).not.toMatch(/graded|capstone|\bpack\b|assignment/i);
  });
});

import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openRecordingFile } from '../../src/ai/recordings-file.js';

describe('recordings file (REQ-551)', () => {
  it('REQ-551: a recordings file removed while the worker runs comes back readable by its owner only', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'relay-rec-')), 'answers.jsonl');
    const append = openRecordingFile(file);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    rmSync(file);
    const mask = process.umask(0o022);
    try {
      await append('{"a":1}\n');
    } finally {
      process.umask(mask);
    }
    expect(readFileSync(file, 'utf8')).toBe('{"a":1}\n');
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });
});

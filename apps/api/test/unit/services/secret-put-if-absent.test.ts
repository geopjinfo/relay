import { createLocalSecretCipher } from '@relay/clients';
import type { SecretRepository, SecretVersion, UnitOfWork } from '@relay/db';
import { describe, expect, it, vi } from 'vitest';
import {
  createSecretService,
  type SecretRepositories,
} from '../../../src/services/secret-service.js';

const WS = 'ws_put';
const SOURCE = {
  actorType: 'system',
  actorId: null,
  channel: 'cli',
  requestId: null,
  traceId: null,
} as const;
const unused = (): never => {
  throw new Error('not used by this test');
};

describe('secret put if absent', () => {
  it('REQ-509: a version another writer stored while this one waited on the key lock is kept, not replaced', async () => {
    const cipher = createLocalSecretCipher(Buffer.alloc(32, 3));
    const { wrapped } = await cipher.newKey(WS);
    const stored: SecretVersion[] = [];
    const addVersion = vi.fn(unused);
    const secrets: SecretRepository = {
      // The other writer commits its version while this one waits for the lock.
      lockKey: () => {
        stored.push({
          name: 'GH',
          version: 1,
          status: 'active',
          createdAt: new Date(),
          revokedAt: null,
        });
        return Promise.resolve(wrapped);
      },
      createKey: unused,
      rewrapKey: unused,
      nextVersion: () => Promise.resolve(stored.length + 1),
      addVersion,
      list: unused,
      versions: () => Promise.resolve([...stored]),
      revoke: unused,
      currentVersions: unused,
      orgId: unused,
      readKey: unused,
      activeVersions: unused,
    };
    const uow: UnitOfWork<SecretRepositories> = {
      transaction: (fn) => fn({ secrets, audit: { append: () => Promise.resolve() } }),
    };
    const service = createSecretService({ uow, cipher, workspaceId: WS });

    const res = await service.putIfAbsent('GH', 'value', SOURCE);

    expect(res).toEqual({ ok: true, value: { kind: 'kept', version: 1 } });
    expect(addVersion).not.toHaveBeenCalled();
  });
});

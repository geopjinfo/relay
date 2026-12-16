import { describe, expect, it } from 'vitest';
import { createProviderKeyStore } from '../../../src/api/provider-key-store.js';

describe('provider key store (REQ-653)', () => {
  it('REQ-653: with storage blocked the key lives in memory only, so forgetting it succeeds', () => {
    const store = createProviderKeyStore(null);
    store.set('sk-throwaway-1234');
    expect(store.get()).toBe('sk-throwaway-1234');
    expect(store.clear()).toBe(true);
    expect(store.get()).toBeNull();
  });
});

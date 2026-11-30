import { describe, expect, it } from 'vitest';
import * as schema from '../src/schema/index.js';
import { hashPassword, verifyPassword } from '../src/password.js';
import { id } from '../src/seed/ids.js';

const tableSymbol = Symbol.for('drizzle:IsDrizzleTable');

describe('schema', () => {
  it('defines the full data model contract', () => {
    const tables = Object.values(schema).filter(
      (value) =>
        (value as unknown as Record<symbol, unknown> | null)?.[tableSymbol] === true,
    );
    expect(tables).toHaveLength(76);
  });

  it('exposes every domain barrel', () => {
    for (const name of [
      'organizations',
      'products',
      'warrantyClaims',
      'workOrders',
      'technicians',
      'inventoryMovements',
      'slaInstances',
      'outboxEvents',
      'knowledgeArticles',
      'aiExecutions',
    ]) {
      expect(schema).toHaveProperty(name);
    }
  });
});

describe('seed ids', () => {
  it('is deterministic and stable across runs', () => {
    expect(id('org.meridian')).toBe(id('org.meridian'));
    expect(id('org.meridian')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('separates different keys', () => {
    expect(id('user.owner')).not.toBe(id('user.admin'));
  });
});

describe('password hashing', () => {
  it('verifies the demo password and rejects a wrong one', () => {
    const hash = hashPassword('Aftercare!2026');
    expect(hash.startsWith('scrypt$16384$8$1$')).toBe(true);
    expect(verifyPassword('Aftercare!2026', hash)).toBe(true);
    expect(verifyPassword('not-the-password', hash)).toBe(false);
  });

  it('uses a fresh salt per hash', () => {
    expect(hashPassword('same')).not.toBe(hashPassword('same'));
  });
});

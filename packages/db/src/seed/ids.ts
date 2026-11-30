import { createHash } from 'node:crypto';

/**
 * Deterministic UUID v5-style id derived from a readable key.
 * The same key always produces the same id, which is what makes the demo seed
 * idempotent without a lookup table.
 */
export function id(key: string): string {
  const hash = createHash('sha1').update(`aftercare.seed.v1:${key}`, 'utf8').digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x50; // version 5
  bytes[8] = (bytes[8]! & 0x3f) | 0x80; // RFC 4122 variant
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

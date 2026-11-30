import { promises as dns } from 'node:dns';
import { ApiException } from '../common/api-error';

/**
 * Webhook destinations must resolve to a public address. The check runs when
 * the endpoint is saved and again before every delivery so a DNS answer that
 * changes later (rebinding) cannot reach a private service.
 */
export interface WebhookUrlPolicy {
  production: boolean;
  /** Only the loopback literal is allowed in non-production, for local tests. */
  allowLoopback?: boolean;
}

function ipv4Private(host: string): boolean {
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts as [number, number, number, number];
  return (
    a === 0
    || a === 10
    || a === 127
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 0)
    || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19))
    || a >= 224
  );
}

function ipv6Private(host: string): boolean {
  const value = host.toLowerCase();
  if (value === '::' || value === '::1') return true;
  if (value.startsWith('fc') || value.startsWith('fd')) return true; // ULA fc00::/7
  if (/^fe[89ab]/.test(value)) return true; // link-local fe80::/10
  if (value.startsWith('ff')) return true; // multicast
  if (value.startsWith('::ffff:')) return ipv4Private(value.slice('::ffff:'.length));
  return false;
}

function isPrivateAddress(address: string): boolean {
  if (address.includes(':')) return ipv6Private(address);
  return ipv4Private(address);
}

export async function assertWebhookUrl(raw: string, policy: WebhookUrlPolicy): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ApiException('VALIDATION_FAILED', 400, 'Webhook URL is invalid', { field: 'url' });
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ApiException('VALIDATION_FAILED', 400, 'Webhook URL must be HTTP or HTTPS', { field: 'url' });
  }
  if (policy.production && parsed.protocol !== 'https:') {
    throw new ApiException('VALIDATION_FAILED', 400, 'Webhook URL must use HTTPS in production', { field: 'url' });
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost')) {
    throw new ApiException('VALIDATION_FAILED', 400, 'Webhook URL points to a private address', { field: 'url' });
  }

  let addresses: string[];
  if (/^[0-9.]+$/.test(host) || host.includes(':')) {
    addresses = [host];
  } else {
    try {
      addresses = (await dns.lookup(host, { all: true })).map((entry) => entry.address);
    } catch {
      throw new ApiException('VALIDATION_FAILED', 400, 'Webhook host does not resolve', { field: 'url' });
    }
  }
  if (addresses.length === 0) {
    throw new ApiException('VALIDATION_FAILED', 400, 'Webhook host does not resolve', { field: 'url' });
  }
  const loopback = addresses.every((address) => address === '127.0.0.1' || address === '::1');
  if (!policy.production && policy.allowLoopback && loopback) return;
  if (addresses.some(isPrivateAddress)) {
    throw new ApiException('VALIDATION_FAILED', 400, 'Webhook URL points to a private address', { field: 'url' });
  }
}

import { timingSafeEqual } from 'node:crypto';
import { hashKey, type UploadKey } from './config.js';

/** Returns the upload key named by an "Authorization: Bearer <key>" header, or null. */
export function findUploadKey(header: string | null, keys: UploadKey[]): UploadKey | null {
  if (!header?.startsWith('Bearer ')) return null;
  const presented = header.slice('Bearer '.length).trim();
  if (!presented) return null;

  const hash = hashKey(presented);
  let found: UploadKey | null = null;
  // Compare against every key so the time taken does not depend on which one matched.
  for (const key of keys) {
    if (timingSafeEqual(hash, key.hash)) found = key;
  }
  return found;
}

/** Fixed-window counter per uploader, kept in memory. */
export class RateLimiter {
  private windows = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs = 60_000,
  ) {}

  /** Records one request and returns false when the uploader is over its limit. */
  take(id: string, now = Date.now()): boolean {
    const window = this.windows.get(id);
    if (!window || now - window.start >= this.windowMs) {
      this.windows.set(id, { start: now, count: 1 });
      return true;
    }
    window.count += 1;
    return window.count <= this.limit;
  }
}

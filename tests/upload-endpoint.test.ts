import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const KEY = 'k'.repeat(40);
process.env.PUBLIC_URL = 'https://logs.example.test/';
process.env.UPLOAD_KEYS = `test:${KEY},other:${'o'.repeat(40)}`;
process.env.DATABASE_PATH = ':memory:';
process.env.UPLOAD_RATE_LIMIT = '1000';

const { POST } = await import('../src/routes/api/v1/logs/upload/+server.ts');
const { getDb } = await import('../src/lib/server/db.ts');

const SOLDIER_LOG = readFileSync(join(import.meta.dir, 'fixtures', 'mge', '1v1-soldier.log'), 'utf8');

async function post(body: unknown, auth: string | null = `Bearer ${KEY}`) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth !== null) headers.Authorization = auth;
  const request = new Request('https://logs.example.test/api/v1/logs/upload', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  // The handler only reads the request.
  const response = await POST({ request } as Parameters<typeof POST>[0]);
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

describe('POST /api/v1/logs/upload', () => {
  it('stores a log and returns its URL, like mge.tf', async () => {
    const res = await post({ matchid: '260428051241f6e8', log: SOLDIER_LOG, hostname: 'Test #1' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.url).toMatch(/^https:\/\/logs\.example\.test\/\d+$/);

    const row = getDb().query('SELECT uploader, hostname FROM logs WHERE source_id = ?').get(
      '260428051241f6e8',
    ) as { uploader: string; hostname: string };
    expect(row).toEqual({ uploader: 'test', hostname: 'Test #1' });
  });

  it('returns the same URL for a repeated upload', async () => {
    const a = await post({ matchid: 'repeat1', log: SOLDIER_LOG });
    const b = await post({ matchid: 'repeat1', log: SOLDIER_LOG });
    expect(b.status).toBe(200);
    expect(b.body.url).toBe(a.body.url);
  });

  it('rejects a missing or wrong key', async () => {
    for (const auth of [null, 'Bearer ', `Bearer ${KEY}x`, KEY, `Basic ${KEY}`]) {
      const res = await post({ matchid: 'nokey', log: SOLDIER_LOG }, auth);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ success: false, error: 'invalid API key' });
    }
  });

  it('rejects malformed requests', async () => {
    expect((await post('{not json')).status).toBe(400);
    expect((await post(['array'])).status).toBe(400);
    expect((await post({ log: SOLDIER_LOG })).status).toBe(400);
    expect((await post({ matchid: 'a/b', log: SOLDIER_LOG })).status).toBe(400);
    expect((await post({ matchid: 'nolog' })).status).toBe(400);
  });

  it('rejects logs over 600 KB', async () => {
    const res = await post({ matchid: 'huge', log: 'x'.repeat(600 * 1024 + 1) });
    expect(res.status).toBe(413);
  });

  it('answers 422 with an error for players when the log cannot be parsed', async () => {
    const res = await post({ matchid: 'unparseable', log: 'hello\n' });
    expect(res.status).toBe(422);
    expect(res.body).toEqual({ success: false, error: 'missing meta_data' });
  });
});

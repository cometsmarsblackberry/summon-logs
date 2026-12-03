// Adapted from mge.tf (https://github.com/mgetf/website-next),
// src/routes/api/v1/logs/upload/+server.ts at commit a2561bf.
// Copyright (C) 2026 mge.tf contributors. Modified for summon-logs on 2026-11-27:
// upload keys come from configuration, and the response URL uses PUBLIC_URL.
// Licensed under AGPL-3.0-or-later; see LICENSE.
//
// Takes the same request as mge.tf, so the mge_logs SourceMod plugin can upload
// here unchanged: POST JSON { matchid, log, hostname } with
// "Authorization: Bearer <key>". Success is HTTP 200 with { success, url }.
// mge_logs shows the "error" field of a 4xx reply to the players in chat.
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { findUploadKey, RateLimiter } from '#lib/server/auth.js';
import { getConfig } from '#lib/server/config.js';
import { getDb } from '#lib/server/db.js';
import { isValidSourceId, MAX_LOG_BYTES, uploadMgeLog } from '#lib/server/logs.js';
import { ParseError } from '#lib/server/parsers/index.js';

let limiter: RateLimiter | null = null;

function fail(status: number, error: string): Response {
  return json({ success: false, error }, { status });
}

export const POST: RequestHandler = async ({ request }) => {
  const config = getConfig();
  const key = findUploadKey(request.headers.get('Authorization'), config.uploadKeys);
  if (!key) return fail(401, 'invalid API key');

  limiter ??= new RateLimiter(config.uploadsPerMinute);
  if (!limiter.take(key.name)) return fail(429, 'too many uploads, try again later');

  let body: { matchid?: unknown; log?: unknown; hostname?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Invalid JSON body');
  }
  if (typeof body !== 'object' || body === null) return fail(400, 'Invalid JSON body');

  const { matchid, log, hostname } = body;

  if (typeof matchid !== 'string' || !isValidSourceId(matchid.trim())) {
    return fail(400, 'Missing or invalid field: matchid');
  }

  if (typeof log !== 'string' || !log.trim()) {
    return fail(400, 'Missing or invalid field: log');
  }

  if (Buffer.byteLength(log, 'utf-8') > MAX_LOG_BYTES) {
    return fail(413, 'Log exceeds maximum allowed size');
  }

  const hostnameValue = typeof hostname === 'string' ? hostname.trim() || undefined : undefined;

  try {
    const { id } = uploadMgeLog(getDb(), {
      sourceId: matchid.trim(),
      logText: log,
      hostname: hostnameValue,
      uploader: key.name,
    });
    return json({ success: true, url: `${config.publicUrl}/${id}` });
  } catch (err) {
    if (err instanceof ParseError) return fail(422, err.message);
    console.error('[summon-logs] upload failed:', err);
    return fail(500, 'Internal server error');
  }
};

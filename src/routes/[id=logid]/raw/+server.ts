import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDb } from '#lib/server/db.js';
import { getRawLog } from '#lib/server/logs.js';

export const GET: RequestHandler = ({ params }) => {
  const id = params.id;
  const text = getRawLog(getDb(), id);
  if (text === null) error(404, 'Log not found');

  return new Response(text, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `inline; filename="log-${id}.log"`,
      'Cache-Control': 'public, max-age=3600',
    },
  });
};

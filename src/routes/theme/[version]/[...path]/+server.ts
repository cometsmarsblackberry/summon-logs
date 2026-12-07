import { getTheme, themeFileResponse } from '#lib/server/theme.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) =>
  themeFileResponse(getTheme(), params.version, params.path);

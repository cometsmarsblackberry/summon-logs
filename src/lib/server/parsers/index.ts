import { parse as parseMge } from './mge/parser.js';
import type { ParsedMatch } from './mge/types.js';

export interface ParserInfo {
  name: string;
  /** Changes whenever the parser's output can change, so stored results can be told apart. */
  version: string;
}

/** The upload was understood but its log cannot be parsed. The message is shown to players. */
export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParseError';
  }
}

export const MGE_PARSER: ParserInfo = { name: 'mge-logs-parser', version: '6f48e35-summon1' };

/** Parses an mge_logs match log, with the same input checks as mge-logs-parser's HTTP service. */
export function parseMgeLog(logText: string): ParsedMatch {
  if (!logText.trim()) throw new ParseError('empty log');
  if (!logText.includes('"meta_data"')) throw new ParseError('missing meta_data');

  let parsed: ParsedMatch;
  try {
    parsed = parseMge(logText);
  } catch (err) {
    console.error('[summon-logs] MGE parser failed:', err);
    throw new ParseError('internal parse error');
  }
  if (!parsed.meta.map) throw new ParseError('log has no map');
  if (parsed.players.length === 0) throw new ParseError('log has no players');
  return parsed;
}

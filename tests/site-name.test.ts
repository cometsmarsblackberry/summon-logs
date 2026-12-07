import { describe, expect, it } from 'bun:test';
import { splitSiteName } from '../src/lib/utils/siteName.ts';

describe('splitSiteName', () => {
  it('splits off the top-level domain of a domain name', () => {
    expect(splitSiteName('logs.example.com')).toEqual({ name: 'logs.example', suffix: '.com' });
    expect(splitSiteName('example.tf')).toEqual({ name: 'example', suffix: '.tf' });
  });

  it('keeps other names whole', () => {
    for (const name of ['Summon Logs', 'Logs v1.2', 'Example Logs.tf', '.com', 'logs..com', 'logs.c', 'logs.']) {
      expect(splitSiteName(name)).toEqual({ name, suffix: '' });
    }
  });
});

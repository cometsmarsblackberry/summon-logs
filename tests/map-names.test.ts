import { describe, expect, it } from 'bun:test';
import { friendlyMapName } from '../src/lib/utils/mapNames.ts';

describe('friendlyMapName', () => {
  it('drops the prefix and the version tags', () => {
    expect(friendlyMapName('mge_triumph_beta7_rc1')).toBe('Triumph');
    expect(friendlyMapName('mge_chillypunch_final4_fix2')).toBe('Chillypunch');
    expect(friendlyMapName('mge_training_v8_beta4b')).toBe('Training');
  });

  it('recognizes other version tags', () => {
    const tags = ['v2', 'b5', 'a3', 'alpha', 'beta', 'rc2', 'final', 'fix', 'fixed', '2', '3b'];
    for (const tag of tags) {
      expect(friendlyMapName(`mge_arena_${tag}`)).toBe('Arena');
    }
  });

  it('keeps words that are part of the name', () => {
    expect(friendlyMapName('mge_big_bridge_v3')).toBe('Big Bridge');
    expect(friendlyMapName('mge_spire_lite')).toBe('Spire Lite');
    expect(friendlyMapName('mge_bball_v2')).toBe('Bball');
  });

  it('keeps the first part even if it looks like a version tag', () => {
    expect(friendlyMapName('mge_b4')).toBe('B4');
  });

  it('ignores letter case in the prefix and tags', () => {
    expect(friendlyMapName('MGE_Triumph_Beta7_RC1')).toBe('Triumph');
  });

  it('returns other names unchanged', () => {
    expect(friendlyMapName('cp_badlands')).toBe('cp_badlands');
    expect(friendlyMapName('mge_')).toBe('mge_');
    expect(friendlyMapName('mge___')).toBe('mge___');
    expect(friendlyMapName('')).toBe('');
  });
});

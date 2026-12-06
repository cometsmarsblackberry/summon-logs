import { describe, expect, it } from 'bun:test';
import { canAirshot, sideAirshots } from '../src/lib/utils/airshots.ts';
import type { PlayerRecord } from '../src/lib/types/matchLog.ts';

function player(weapons: string[], airshots = 0): PlayerRecord {
  const weaponBreakdown = Object.fromEntries(
    weapons.map((weapon) => [weapon, { kills: 0, damage: 100, shotsFired: 1, shotsHit: 1 }]),
  );
  return { stats: { airshots, weaponBreakdown } } as unknown as PlayerRecord;
}

describe('canAirshot', () => {
  it('accepts Soldier and Demoman primaries and the Crusader’s Crossbow', () => {
    expect(canAirshot(player(['quake_rl', 'shotgun_soldier']))).toBe(true);
    expect(canAirshot(player(['tf_projectile_rocket']))).toBe(true);
    expect(canAirshot(player(['iron_bomber']))).toBe(true);
    expect(canAirshot(player(['crusaders_crossbow']))).toBe(true);
  });

  it('rejects weapons supstats2 never logs airshots for', () => {
    expect(canAirshot(player(['scattergun', 'pistol_scout']))).toBe(false);
    expect(canAirshot(player(['tf_projectile_pipe_remote']))).toBe(false);
    expect(canAirshot(player([]))).toBe(false);
  });

  it('trusts a logged airshot from a weapon it does not know', () => {
    expect(canAirshot(player(['some_new_launcher'], 2))).toBe(true);
  });
});

describe('sideAirshots', () => {
  it('sums a 2v2 side and counts it as possible if either player could airshot', () => {
    expect(sideAirshots([player(['quake_rl'], 3), player(['scattergun'])])).toEqual({
      count: 3,
      possible: true,
    });
  });

  it('marks a side that used no airshot weapon', () => {
    expect(sideAirshots([player(['scattergun'])])).toEqual({ count: 0, possible: false });
  });

  it('keeps a missed chance apart from no chance', () => {
    expect(sideAirshots([player(['quake_rl'])])).toEqual({ count: 0, possible: true });
  });
});

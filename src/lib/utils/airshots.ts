import type { PlayerRecord } from '#lib/types/matchLog.js';

// supstats2 logs an airshot only for a direct hit from a Soldier's or Demoman's primary
// weapon, or from the Crusader's Crossbow, on a player at least 170 units off the ground.
// These are those weapons' names in game logs, from TF2's item schema. Reskins share the
// name of the weapon they reskin.
const AIRSHOT_WEAPONS = new Set([
  // Soldier
  'tf_projectile_rocket', // Rocket Launcher
  'rocketlauncher_directhit',
  'blackbox',
  'liberty_launcher',
  'cow_mangler',
  'quake_rl', // Original
  'dumpster_device', // Beggar's Bazooka
  'airstrike',
  // Demoman
  'tf_projectile_pipe', // Grenade Launcher
  'loch_n_load',
  'iron_bomber',
  'loose_cannon',
  'loose_cannon_impact',
  // Medic
  'crusaders_crossbow',
]);

/** Whether the player used a weapon that can score airshots, or scored one anyway. */
export function canAirshot(player: PlayerRecord): boolean {
  return (
    player.stats.airshots > 0 ||
    Object.keys(player.stats.weaponBreakdown).some((weapon) => AIRSHOT_WEAPONS.has(weapon))
  );
}

export interface SideAirshots {
  /** Airshots scored by the side's players together. */
  count: number;
  /** Whether any of the side's players could have scored one. */
  possible: boolean;
}

export function sideAirshots(side: PlayerRecord[]): SideAirshots {
  return {
    count: side.reduce((sum, player) => sum + player.stats.airshots, 0),
    possible: side.some(canAirshot),
  };
}

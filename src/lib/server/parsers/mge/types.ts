// From mge-logs-parser (https://github.com/mgetf/mge-logs-parser), src/types.ts at
// commit 6f48e35. Modified for summon-logs on 2026-12-04: adds PlayerRecord.classes
// and ClassChangeEvent.
// Copyright (c) 2026 mgetf. MIT License; see licenses/mge-logs-parser.txt.
export type Gamemode = 'mge' | 'bball' | 'koth' | 'ammomod' | 'midair' | 'endif' | 'ultiduo';
export type Format = '1v1' | '2v2';
export type Team = 'Red' | 'Blue';
export type ChatScope = 'all' | 'team';

export interface ParsedMatch {
  meta: MatchMeta;
  players: PlayerRecord[];
  events: MatchEvent[];
  chat: ChatMessage[];
}

export interface MatchMeta {
  matchId: string;
  map: string;
  arena: string;
  gamemode: Gamemode;
  fragLimit: number;
  format: Format;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  aborted: boolean;
  abortReason: 'player_disconnect' | 'map_change' | 'plugin_unload' | null;
}

export interface PlayerRecord {
  steamId: string;
  name: string;
  team: Team;
  startClass: string;
  // Every class the player used, in the order they first used it.
  classes: string[];
  won: boolean;
  score: number;
  elo: EloRecord | null;
  stats: PlayerStats;
}

export interface EloRecord {
  before: number;
  after: number;
  delta: number;
}

export interface PlayerStats {
  kills: number;
  deaths: number;
  damageDone: number;
  damageReceived: number;
  dpm: number;
  shotsFired: number;
  shotsHit: number;
  accuracy: number | null;
  airshots: number;
  headshotKills: number;
  weaponBreakdown: Record<string, WeaponStats>;
  medicStats: MedicStats | null;
}

export interface WeaponStats {
  kills: number;
  damage: number;
  shotsFired: number;
  shotsHit: number;
}

export interface MedicStats {
  chargesDeployed: number;
  chargesDropped: number;
  avgChargeDuration: number | null;
  medigun: string | null;
}

export type MatchEvent = KillEvent | DamageEvent | AirshotEvent | ClassChangeEvent;

export interface KillEvent {
  type: 'kill';
  timestamp: string;
  attackerSteamId: string;
  victimSteamId: string;
  weapon: string;
  headshot: boolean;
  airshot: boolean;
}

export interface DamageEvent {
  type: 'damage';
  timestamp: string;
  attackerSteamId: string;
  victimSteamId: string;
  damage: number;
  realDamage: number;
  weapon: string;
  headshot: boolean;
  airshot: boolean;
}

// A class change during the duel, from the "changed role to" lines that mge_logs
// writes after the ones for the starting classes.
export interface ClassChangeEvent {
  type: 'class_change';
  timestamp: string;
  steamId: string;
  class: string;
  // MGEMod gave the player's opponents a point for changing class during a fight.
  pointToOpponent: boolean;
}

export interface AirshotEvent {
  type: 'airshot';
  timestamp: string;
  attackerSteamId: string;
  victimSteamId: string;
  height: number;
}

export interface ChatMessage {
  timestamp: string;
  steamId: string;
  scope: ChatScope;
  message: string;
}

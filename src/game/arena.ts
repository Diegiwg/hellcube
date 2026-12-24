import { CubeRenderer } from "../engine/renderer";
import { Rng, hashSeed } from "../engine/rng";
import { RGB, rgb, shadeHex } from "../engine/color";
import { Camera, Vec3, clamp, damp, dist, dist2, lerpAngle, wrapAngle, yawOf, TAU, easeOutCubic } from "../engine/math";
import { FrameInput } from "../engine/input";
import { SfxName } from "../engine/audio";
import { ATTRS, ATTR_MAX, BuildStats, CharacterDef, Equipment, MAX_LEVEL, NodeType, WeaponSpec } from "./types";
import { getCharacter } from "./data/characters";
import {
  ActDef,
  BossPattern,
  ELITE_MODS,
  EliteMod,
  ENEMY_BASE,
  EnemyKind,
  FINAL_ACT,
  ROOM_MODIFIERS,
  RoomModifierId,
  getAct,
  pickEliteChampion,
  pickSurgePack,
  pickSurvivalPack,
  scaleFor,
  survivalDuration,
  survivalSpawnInterval,
} from "./data/acts";
import { WEAPON_BASES } from "./data/items";
import { computeStats, xpToNext } from "./stats";
import { RunState } from "./run";
import { ARENA_X, ARENA_Z, LayoutId, Obstacle, chooseLayout, layoutObstacles, pointBlocked, resolveObstacles, segmentBlocked, shellSeed } from "./layout";
import { assets } from "../engine/assets";
import { NavGrid } from "./nav";
import { ORDERS, OrderType } from "./orders";
import * as models from "./models";

export { ARENA_X, ARENA_Z };
export const PLAYER_HIT_R = 0.2;

/** Moves dead entries into a free list, compacting the active array in place (no allocations). */
function compactDead<T extends { dead: boolean }>(arr: T[], free: T[]): void {
  let w = 0;
  for (let i = 0; i < arr.length; i++) {
    const o = arr[i];
    if (o.dead) free.push(o);
    else {
      if (w !== i) arr[w] = o;
      w++;
    }
  }
  arr.length = w;
}

const FALLBACK_WEAPON: WeaponSpec = { ...WEAPON_BASES.nailgun.spec, archetype: "nailgun" };

const MAX_PARTICLES = 900;
const MAX_DECALS = 900;
const MAX_GIBS = 240;
const MAX_TEXTS = 70;
const MAX_BULLETS = 1800;
const MAX_SHOTS = 360;

export interface Enemy {
  id: number;
  kind: EnemyKind;
  name: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  hp: number;
  maxHp: number;
  dmg: number;
  bulletDmg: number;
  speed: number;
  yaw: number;
  state: "spawning" | "idle" | "windup" | "charge" | "rest" | "cast" | "dying";
  stateT: number;
  cd: number;
  attackCd: number;
  hitFlash: number;
  spawnT: number;
  dead: boolean;
  elite: boolean;
  mod?: EliteMod;
  isBoss: boolean;
  walkPhase: number;
  anim: number;
  phase: number;
  orbitDir: number;
  orbitAngle: number;
  orbitRadius: number;
  chargeDx: number;
  chargeDz: number;
  chargeCount: number;
  pattern: BossPattern | null;
  patternIndex: number;
  patternT: number;
  patternStep: number;
  patternSub: number;
  patternNext: number;
  xp: number;
  ashMin: number;
  ashMax: number;
  heartChance: number;
  bulletColor: RGB;
  sizeMul: number;
  /** Seconds remaining under the Preacher's Hex (+22% damage taken). */
  hexT: number;
  /** Seconds remaining staggered by Dead Weight (no AI while > 0). */
  stunT: number;
  /** Command rank: grunt 1, spitter/wisp 2, brute 3, elite +2, boss 9. Rank >= 3 can command a squad. */
  rank: number;
  commanderId: number | null;
  order: OrderType;
  orderAngle: number;
  orderT: number;
  orderCd: number;
  flankSide: number;
  /** Last known position of this enemy's commander (updated by updateSquads). */
  leaderX: number;
  leaderZ: number;
}

export interface PlayerState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  yaw: number;
  aimYaw: number;
  aimX: number;
  aimZ: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  dashCd: number;
  dashCdMax: number;
  dashT: number;
  dashDx: number;
  dashDz: number;
  iframes: number;
  hurtFlash: number;
  fireCd: number;
  walkPhase: number;
  weaponKick: number;
  firing: boolean;
  trailT: number;
  /** Shots fired since the room started (drives the Hell Nail's Showstopper). */
  shotCounter: number;
  /** Seconds left of the Barber's Whisk's post-dash crit window. */
  dashBuffT: number;
  /** Per-run phase offset so identical rigs don't animate in lockstep. */
  idleSeed: number;
}

export interface Shot {
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  dmg: number;
  pierce: number;
  crit: boolean;
  life: number;
  age: number;
  homing: number;
  knockback: number;
  size: number;
  color: RGB;
  heavy: boolean;
  /** Meat Grinder: ×1.8 damage to enemies below 35% HP. */
  execute: boolean;
  /** Sermon: applies Hex (+22% damage taken) on hit. */
  hex: boolean;
  /** Dead Weight: staggers non-boss enemies. */
  stun: boolean;
  /** Bone Picker: kills drop an extra Ash cube. */
  bonusAsh: boolean;
  hitIds: number[];
  dead: boolean;
  trailT: number;
}

export interface EBullet {
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  dmg: number;
  life: number;
  age: number;
  size: number;
  color: RGB;
  spin: number;
  dead: boolean;
  kind: "orb" | "big" | "ember";
}

export interface Pickup {
  x: number;
  z: number;
  vx: number;
  vz: number;
  kind: "ash" | "heart";
  value: number;
  age: number;
  dead: boolean;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  maxLife: number;
  color: RGB;
  glow: number;
  gravity: number;
  drag: number;
  kind: "spark" | "gore" | "dust" | "trail";
  settle: boolean;
  hex: number;
  dead: boolean;
}

export interface Decal {
  x: number;
  z: number;
  size: number;
  yaw: number;
  color: RGB;
  age: number;
}

export interface Gib {
  x: number;
  z: number;
  size: number;
  yaw: number;
  hex: number;
  color: RGB;
}

export interface Hazard {
  x: number;
  z: number;
  t: number;
  dur: number;
  exploded: boolean;
  gone: number;
}

export interface TextFloat {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  age: number;
  life: number;
  size: "sm" | "md" | "lg";
}

export interface Banner {
  text: string;
  sub: string;
  color: string;
  t: number;
  maxT: number;
}

export interface PortalState {
  x: number;
  z: number;
  active: boolean;
  t: number;
}

export interface ArenaHooks {
  sfx: (name: SfxName, opts?: { pitch?: number; vol?: number }) => void;
  rumble: (strong: number, weak: number, ms: number) => void;
  onCleared: () => void;
  onDeath: () => void;
  /** Campaign level-up: the app opens the attribute-choice modal while combat pauses. */
  onLevelUp?: (levels: number) => void;
}

const BLOOD_HEXES = [0x5c0a12, 0x6e0d16, 0x470810, 0x7a1018];

/** Seconds → "m:ss" for survival timers. */
function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

export class Arena {
  readonly run: RunState;
  readonly hooks: ArenaHooks;
  readonly act: ActDef;
  readonly charDef: CharacterDef;
  readonly rng: Rng;
  readonly depth: number;
  readonly nodeType: NodeType;
  readonly layout: LayoutId;
  readonly obstacles: Obstacle[];
  readonly modifiers: RoomModifierId[];
  readonly bossEncounter: boolean;
  /** Survival rooms: enemies keep spawning until timeLeft reaches 0. Boss rooms are kill-the-boss instead. */
  readonly survival: boolean;
  readonly surviveDuration: number;
  timeLeft: number;
  stats: BuildStats;

  player: PlayerState;
  enemies: Enemy[] = [];
  shots: Shot[] = [];
  bullets: EBullet[] = [];
  pickups: Pickup[] = [];
  particles: Particle[] = [];
  decals: Decal[] = [];
  gibs: Gib[] = [];
  hazards: Hazard[] = [];
  texts: TextFloat[] = [];
  portal: PortalState = { x: 0, z: -5.35, active: false, t: 0 };
  banner: Banner | null = null;

  phase: "intro" | "fighting" | "cleared" | "dead" | "done" = "intro";
  time = 0;
  hitstop = 0;
  shake = 0;
  flash = 0;
  flashColor: RGB = [0.85, 0.06, 0.06];
  god = false;
  /** Mirrored from Settings every frame by the app. */
  autoShoot = true;
  aimAssist = true;

  /** Grid flow field toward the player (rebuilt when the player changes cell). */
  readonly nav = new NavGrid();
  /** Static geometry (floor, walls, obstacles): loaded from the baked binary pack or captured at runtime. */
  private shellData: Float32Array | null = null;
  /** Where the static shell came from ("binary" = build-time asset pack, "runtime" = fallback capture). */
  shellSource: "binary" | "runtime" | null = null;

  private introT = 0.8;
  private spawnTimer = 0;
  private packIndex = 0;
  private decalIdx = 0;
  private gibIdx = 0;
  private nextEnemyId = 1;
  // Object pools: reused entries avoid per-frame garbage collection while fighting.
  private shotPool: Shot[] = [];
  private bulletPool: EBullet[] = [];
  private pickupPool: Pickup[] = [];
  private particlePool: Particle[] = [];
  private textPool: TextFloat[] = [];
  private enemyPool: Enemy[] = [];
  private particleRing = 0;
  private textRing = 0;
  private deathT = 0;
  private deathNotified = false;
  private hazardTimer = 1.4;
  private bossRef: Enemy | null = null;
  private frameTime = 0;
  // Run perks and survival objective state.
  private perkSet = new Set<string>();
  private frenzyT = 0;
  private killCounter = 0;
  private hexBurstDepth = 0;
  purge = 0;
  purgeGoal = 0;
  private surgeTimer = 0;
  private tutorial = false;
  private hintStage = 0;
  private dashRateT = 0;
  private critHealCd = 0;
  private bulwarkCd = 0;
  private killStreak = 0;
  private killStreakT = 0;
  /** Short-lived model-based VFX bursts (dash shockwave, hex detonation, purge, surge). */
  private fx: { id: string; x: number; z: number; t: number; dur: number; y: number }[] = [];

  constructor(run: RunState, hooks: ArenaHooks) {
    this.run = run;
    this.hooks = hooks;
    this.depth = clamp(run.depth, 1, 8);
    this.nodeType = run.nodeType ?? "battle";
    this.act = getAct(run.act);
    this.charDef = getCharacter(run.characterId);
    this.rng = new Rng(hashSeed(run.seed, run.act, this.depth, run.stats.rooms + 1));
    this.layout = chooseLayout(this.rng, run.act, this.depth, this.nodeType);
    // Deterministic seed so the arena matches the shell baked at build time (see scripts/gen-assets.ts).
    this.obstacles = layoutObstacles(this.layout, shellSeed(this.act.id, this.layout));
    this.nav.setObstacles(this.obstacles);
    this.modifiers = run.roomModifier ? [run.roomModifier] : [];
    this.bossEncounter = this.nodeType === "boss";
    this.survival = !this.bossEncounter;
    this.surviveDuration = this.survival ? survivalDuration(this.act.id, this.depth, this.nodeType) : 0;
    this.timeLeft = this.surviveDuration;
    this.perkSet = new Set(run.perks);
    this.stats = computeStats({
      characterId: run.characterId,
      traits: run.traits,
      baseAttrs: run.baseAttrs,
      level: run.level,
      equipment: run.equipment,
      relics: run.relics,
    });
    const maxHp = this.stats.maxHp;
    const startHp = clamp(run.hp > 0 ? run.hp : maxHp, 1, maxHp);
    this.player = {
      x: 0,
      z: 3.4,
      vx: 0,
      vz: 0,
      r: 0.34,
      yaw: Math.PI,
      aimYaw: Math.PI,
      aimX: 0,
      aimZ: -1,
      hp: startHp,
      maxHp,
      alive: true,
      dashCd: 0,
      dashCdMax: this.stats.dashCd,
      dashT: 0,
      dashDx: 0,
      dashDz: -1,
      iframes: 0.6,
      hurtFlash: 0,
      fireCd: 0,
      walkPhase: 0,
      weaponKick: 0,
      firing: false,
      trailT: 0,
      shotCounter: 0,
      dashBuffT: 0,
      idleSeed: this.rng.range(0, 10),
    };
    if (this.layout === "throne") this.player.z = 4.2;
    this.introT = this.bossEncounter ? 1.7 : 0.75;
    this.setIntroBanner();
  }

  private hasPerk(id: string): boolean {
    return this.perkSet.has(id);
  }

  private hasMod(id: RoomModifierId): boolean {
    return this.modifiers.includes(id);
  }

  private setIntroBanner(): void {
    if (this.bossEncounter) {
      const bd = this.act.boss;
      this.banner = { text: bd.name, sub: bd.title, color: this.act.accentHex, t: 2.4, maxT: 2.4 };
    } else {
      const mod = this.modifiers[0] ? ROOM_MODIFIERS[this.modifiers[0]] : null;
      const sub = mod
        ? `${mod.name} — ${mod.desc}`
        : this.act.id === 1 && this.depth === 1 && this.run.stats.rooms === 0
          ? `Hold out until 0:00 — keep moving, kills charge the purge bar`
          : `Hold out for ${formatClock(this.surviveDuration)}${this.nodeType === "elite" ? " · Champion ahead" : ""}`;
      this.banner = { text: "SURVIVE", sub, color: mod ? mod.color : "#e8dfd0", t: 2.1, maxT: 2.1 };
    }
  }

  weaponSpec(): WeaponSpec {
    return this.run.equipment.weapon?.weapon ?? FALLBACK_WEAPON;
  }

  /** Recomputes derived stats after equipment or attribute changes. */
  refreshStats(): void {
    const oldMax = this.stats.maxHp;
    this.stats = computeStats({
      characterId: this.run.characterId,
      traits: this.run.traits,
      baseAttrs: this.run.baseAttrs,
      level: this.run.level,
      equipment: this.run.equipment,
      relics: this.run.relics,
    });
    const p = this.player;
    p.maxHp = this.stats.maxHp;
    p.dashCdMax = this.stats.dashCd;
    if (p.alive) {
      if (p.maxHp > oldMax) p.hp += p.maxHp - oldMax;
      p.hp = clamp(p.hp, 1, p.maxHp);
    }
  }

  // -------------------------------------------------------------------------
  // Main update
  // -------------------------------------------------------------------------

  update(dt: number, input: FrameInput, mouseWorld: { x: number; z: number } | null): void {
    this.frameTime = dt;
    this.time += dt;
    for (let i = this.fx.length - 1; i >= 0; i--) {
      this.fx[i].t += dt;
      if (this.fx[i].t >= this.fx[i].dur) this.fx.splice(i, 1);
    }
    if (this.dashRateT > 0) this.dashRateT = Math.max(0, this.dashRateT - dt);
    if (this.critHealCd > 0) this.critHealCd = Math.max(0, this.critHealCd - dt);
    if (this.bulwarkCd > 0) this.bulwarkCd = Math.max(0, this.bulwarkCd - dt);
    if (this.killStreakT > 0) {
      this.killStreakT -= dt;
      if (this.killStreakT <= 0) this.killStreak = 0;
    }

    // Timers that keep running even in end states.
    this.shake = Math.max(0, this.shake - dt * (10 + this.shake * 7));
    this.flash = Math.max(0, this.flash - dt * 2.6);
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    this.updateTexts(dt);
    this.updateParticles(dt);

    if (this.phase === "dead") {
      this.deathT -= dt;
      this.updateBullets(dt, 0.25);
      this.updatePickups(dt, true);
      if (this.deathT <= 0 && !this.deathNotified) {
        this.deathNotified = true;
        this.hooks.onDeath();
      }
      return;
    }
    if (this.phase === "done") return;

    this.run.stats.time += dt;

    // Consumable hotkeys work even during the intro.
    if (this.player.alive) {
      if (input.healPressed) this.useBloodFlask();
      if (input.hellfirePressed) this.useHellfire();
    }

    this.updatePlayer(dt, input, mouseWorld);

    if (this.phase === "intro") {
      this.introT -= dt;
      if (this.introT <= 0) {
        if (this.bossEncounter) {
          this.spawnBoss();
          this.phase = "fighting";
          this.hooks.sfx("bossRoar");
          this.hooks.rumble(0.9, 0.7, 350);
        } else {
          this.startSurvival();
        }
      }
      return;
    }

    if (this.phase === "fighting") {
      this.nav.update(this.player.x, this.player.z);
      this.updateSquads(dt);
      this.updateEnemies(dt);
      this.updateHazards(dt);
      this.updateShots(dt);
      this.updateBullets(dt, 1);
      this.updatePickups(dt, false);
      // In-place compaction; dead non-boss enemies are recycled into the pool.
      let w = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const en = this.enemies[i];
        if (en.dead) {
          if (!en.isBoss) this.enemyPool.push(en);
        } else {
          if (w !== i) this.enemies[w] = en;
          w++;
        }
      }
      this.enemies.length = w;

      if (this.bossEncounter) {
        if (this.bossRef && this.bossRef.dead) {
          this.bossRef = null;
          this.enterCleared();
        }
      } else {
        this.updateSurvival(dt);
      }
      return;
    }

    if (this.phase === "cleared") {
      this.portal.t += dt;
      this.updateShots(dt);
      this.updateBullets(dt, 1);
      this.updatePickups(dt, true);
      if (this.portal.active && this.portal.t > 0.55 && dist(this.player.x, this.player.z, this.portal.x, this.portal.z) < 1.05) {
        this.phase = "done";
        this.hooks.onCleared();
      }
    }
  }

  // -------------------------------------------------------------------------
  // Player
  // -------------------------------------------------------------------------

  private updatePlayer(dt: number, input: FrameInput, mouseWorld: { x: number; z: number } | null): void {
    const p = this.player;
    const s = this.stats;
    if (!p.alive) return;

    // --- Aim & fire policy (auto shoot / aim assist are configurable in Options) ---
    const autoShoot = this.autoShoot;
    const aimAssist = this.aimAssist;
    let aimValid = false;
    let autoTargeted = false;
    let hasExplicitAim = false;

    if (input.aimMode === "mouse") {
      if (mouseWorld) {
        const dx = mouseWorld.x - p.x;
        const dz = mouseWorld.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.05) {
          p.aimX = dx / d;
          p.aimZ = dz / d;
          aimValid = true;
          hasExplicitAim = true;
        }
      }
    } else if (input.aimActive) {
      p.aimX = input.aimX;
      p.aimZ = input.aimZ;
      aimValid = true;
      hasExplicitAim = true;
    }

    if (input.device === "gamepad" && !hasExplicitAim) {
      if (autoShoot || (input.fireHeld && aimAssist)) {
        // No stick direction: lock onto the nearest enemy (auto-aim) and fire.
        const t = this.nearestEnemy(p.x, p.z, 16);
        if (t) {
          const dx = t.x - p.x;
          const dz = t.z - p.z;
          const d = Math.hypot(dx, dz) || 1;
          p.aimX = dx / d;
          p.aimZ = dz / d;
          aimValid = true;
          autoTargeted = true;
        }
      } else if (input.fireHeld) {
        // Manual mode: RT fires straight along the last aim direction.
        aimValid = true;
      }
    }

    // Soft aim assist: bend the aim toward the best enemy inside a cone.
    if (aimAssist && aimValid && !autoTargeted && hasExplicitAim) {
      const cone = input.device === "gamepad" ? 0.5 : 0.2;
      const best = this.findAssistTarget(p.x, p.z, p.aimX, p.aimZ, 12, cone);
      if (best) {
        const cur = yawOf(p.aimX, p.aimZ);
        const want = yawOf(best.x - p.x, best.z - p.z);
        const diff = wrapAngle(want - cur);
        const snapped = cur + diff * 0.82;
        p.aimX = Math.sin(snapped);
        p.aimZ = Math.cos(snapped);
      }
    }

    if (aimValid) p.aimYaw = yawOf(p.aimX, p.aimZ);
    p.yaw = lerpAngle(p.yaw, p.aimYaw, 1 - Math.exp(-22 * dt));
    // Auto Shoot QoL: when the assist is firing for you (no trigger held) do not empty shots
    // into a wall right in front of the muzzle — e.g. cursor resting on a wall or an enemy behind it.
    const wallAhead = autoShoot && !autoTargeted && !input.fireHeld && aimValid && segmentBlocked(p.x, p.z, p.x + p.aimX * 1.5, p.z + p.aimZ * 1.5, this.obstacles, 0.02);
    p.firing = aimValid && (input.fireHeld || autoShoot) && !wallAhead;

    // --- Movement ---
    const moveLen = Math.hypot(input.moveX, input.moveZ);
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += p.dashDx * 22 * dt;
      p.z += p.dashDz * 22 * dt;
      p.trailT -= dt;
      if (p.trailT <= 0) {
        p.trailT = 0.028;
        this.addTrail(p.x, p.z, this.charDef.palette.armor);
      }
      if (p.dashT <= 0) {
        p.vx = p.dashDx * s.moveSpeed * 0.6;
        p.vz = p.dashDz * s.moveSpeed * 0.6;
        if (this.hasPerk("dash_shock")) this.dashShockwave();
      }
    } else {
      const tvx = input.moveX * s.moveSpeed;
      const tvz = input.moveZ * s.moveSpeed;
      p.vx = damp(p.vx, tvx, 15, dt);
      p.vz = damp(p.vz, tvz, 15, dt);
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (moveLen > 0.1) p.walkPhase += dt * 9.5;
    }

    // Dash start
    if (input.dashPressed && p.dashCd <= 0 && p.dashT <= 0) {
      let dx = input.moveX;
      let dz = input.moveZ;
      if (Math.hypot(dx, dz) < 0.15) {
        dx = p.aimX;
        dz = p.aimZ;
      }
      const dl = Math.hypot(dx, dz) || 1;
      p.dashDx = dx / dl;
      p.dashDz = dz / dl;
      p.dashT = 0.16;
      p.dashCd = s.dashCd;
      p.dashCdMax = s.dashCd;
      p.iframes = Math.max(p.iframes, 0.34);
      p.trailT = 0;
      p.dashBuffT = 0.85;
      if (this.hasPerk("dash_reload")) {
        p.fireCd = 0;
        this.dashRateT = 1;
      }
      this.hooks.sfx("dash");
      this.hooks.rumble(0, 0.25, 60);
      this.spawnDust(p.x, p.z, 5, 0x9a8f88);
    }

    // Collisions
    const resolved = resolveObstacles(p.x, p.z, p.r, this.obstacles);
    p.x = resolved.x;
    p.z = resolved.z;
    p.x = clamp(p.x, -ARENA_X, ARENA_X);
    p.z = clamp(p.z, -ARENA_Z, ARENA_Z);

    // Timers
    if (p.dashCd > 0) p.dashCd -= dt * (this.hasPerk("low_hp_dash") && p.hp <= p.maxHp * 0.3 ? 1.6 : 1);
    if (p.iframes > 0) p.iframes -= dt;
    if (p.dashBuffT > 0) p.dashBuffT -= dt;
    if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt * 4);
    if (p.weaponKick > 0) p.weaponKick = Math.max(0, p.weaponKick - dt * 9);

    // --- Firing ---
    p.fireCd -= dt;
    if (p.firing && p.fireCd <= 0) {
      this.shoot();
      const rate = Math.max(0.2, this.weaponSpec().rate * s.fireRateMult * (this.frenzyT > 0 ? 1.2 : 1) * (this.dashRateT > 0 ? 1.25 : 1));
      p.fireCd = 1 / rate;
    }
    if (p.fireCd < -0.2) p.fireCd = 0;

    // Leftover pickups magnetize once the room is cleared.
    void moveLen;
  }

  private shoot(): void {
    const p = this.player;
    const s = this.stats;
    const w = this.weaponSpec();
    const special = w.special;
    const n = Math.max(1, w.count + s.extraProjectiles + (this.frenzyT > 0 ? 1 : 0));
    const fan = w.count > 1 ? w.spread : Math.max(w.spread, 0.135 * (n - 1));
    const baseYaw = p.aimYaw;
    // Keep the muzzle out of walls when hugging an obstacle: pull the spawn point back toward the player.
    let muzzle = 0.58;
    while (muzzle > 0.12 && pointBlocked(p.x + Math.sin(baseYaw) * muzzle, p.z + Math.cos(baseYaw) * muzzle, 0.06, this.obstacles)) {
      muzzle -= 0.1;
    }
    const px = p.x + Math.sin(baseYaw) * muzzle;
    const pz = p.z + Math.cos(baseYaw) * muzzle;

    // Signature weapon mechanics.
    p.shotCounter++;
    const showstopper = special === "showstopper" && p.shotCounter % 6 === 0;
    const dashCrit = special === "dash_crit" && p.dashBuffT > 0;
    const ashBonus = special === "ash_power" ? Math.min(0.6, (this.run.ash / 20) * 0.01) : 0;

    for (let i = 0; i < n; i++) {
      if (this.shots.length >= MAX_SHOTS) break;
      let off: number;
      if (n === 1) off = this.rng.range(-1, 1) * w.spread * 0.5;
      else off = (i / (n - 1) - 0.5) * fan;
      off += this.rng.range(-1, 1) * 0.012;
      const yaw = baseYaw + off;
      const crit = showstopper || dashCrit || this.rng.chance(s.critChance);
      let dmg = w.damage * s.damageMult;
      if (showstopper) dmg *= 2.6;
      if (ashBonus > 0) dmg *= 1 + ashBonus;
      if (crit) dmg *= s.critMult;
      const speed = w.speed * s.bulletSpeedMult * (dashCrit ? 1.35 : 1) * this.rng.range(0.96, 1.04);
      const shot = this.shotPool.pop() ?? {
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        r: 0,
        dmg: 0,
        pierce: 0,
        crit: false,
        life: 0,
        age: 0,
        homing: 0,
        knockback: 0,
        size: 0,
        color: w.color,
        heavy: false,
        execute: false,
        hex: false,
        stun: false,
        bonusAsh: false,
        hitIds: [],
        dead: false,
        trailT: 0,
      };
      shot.x = px;
      shot.z = pz;
      shot.vx = Math.sin(yaw) * speed;
      shot.vz = Math.cos(yaw) * speed;
      shot.r = w.size * 0.72;
      shot.dmg = dmg;
      shot.pierce = w.pierce + s.extraPierce + (showstopper ? 2 : 0);
      shot.crit = crit;
      shot.life = w.life;
      shot.age = 0;
      shot.homing = w.homing;
      shot.knockback = w.knockback * (special === "heavy_stun" ? 1.3 : 1);
      shot.size = w.size * (crit ? 1.3 : 1) * (showstopper ? 1.45 : 1);
      shot.color = crit ? rgb(0xfff0b0) : w.color;
      shot.heavy = w.heavy;
      shot.execute = special === "execute";
      shot.hex = special === "hex_mark";
      shot.stun = special === "heavy_stun";
      shot.bonusAsh = special === "ash_power";
      shot.hitIds.length = 0;
      shot.dead = false;
      shot.trailT = 0;
      this.shots.push(shot);
    }

    p.weaponKick = 1;
    this.shake = Math.min(0.3, this.shake + (w.heavy ? 0.14 : showstopper ? 0.08 : 0.025));
    const pitch =
      w.archetype === "repeater" || w.archetype === "whisk"
        ? 1.35
        : w.archetype === "scattergun" || w.archetype === "meatgrinder"
          ? 0.8
          : w.archetype === "hexorb" || w.archetype === "sermon"
            ? 1.15
            : w.archetype === "handcannon" || w.archetype === "deadweight"
              ? 0.7
              : 1;
    this.hooks.sfx(w.heavy ? "shootHeavy" : "shoot", { pitch: showstopper ? 0.8 : pitch });
    if (showstopper || dashCrit) this.hooks.sfx("crit", { pitch: showstopper ? 0.7 : 1.2, vol: 0.55 });
    // Muzzle flash cubes
    const fx = Math.sin(baseYaw);
    const fz = Math.cos(baseYaw);
    const flashCount = w.heavy ? 5 : showstopper ? 6 : 2;
    for (let i = 0; i < flashCount; i++) {
      this.addParticle({
        x: px + fx * 0.12 + this.rng.signed() * 0.08,
        y: 0.8 + this.rng.signed() * 0.06,
        z: pz + fz * 0.12 + this.rng.signed() * 0.08,
        vx: fx * this.rng.range(1, 3) + this.rng.signed() * 1.2,
        vy: this.rng.range(0.2, 1.2),
        vz: fz * this.rng.range(1, 3) + this.rng.signed() * 1.2,
        size: this.rng.range(0.05, 0.11),
        life: this.rng.range(0.08, 0.16),
        color: w.color,
        glow: 1,
        gravity: 0,
        drag: 2,
        kind: "spark",
        settle: false,
        hex: 0,
      });
    }
  }

  /** Perk: Shrapnel Crits — fires two extra shards from a critical hit toward nearby enemies. */
  private fireCritShards(x: number, z: number): void {
    const dmg = this.weaponSpec().damage * this.stats.damageMult * 0.45;
    for (let i = 0; i < 2; i++) {
      if (this.shots.length >= MAX_SHOTS) return;
      const target = this.nearestEnemy(x, z, 9, false);
      const yaw = target ? yawOf(target.x - x, target.z - z) + (i === 0 ? -0.12 : 0.12) : yawOf(this.player.aimX, this.player.aimZ) + (i === 0 ? -0.5 : 0.5);
      const shot = this.shotPool.pop() ?? {
        x: 0, z: 0, vx: 0, vz: 0, r: 0, dmg: 0, pierce: 0, crit: false, life: 0, age: 0, homing: 0, knockback: 0, size: 0, color: rgb(0xffe27a),
        heavy: false, execute: false, hex: false, stun: false, bonusAsh: false, hitIds: [], dead: false, trailT: 0,
      };
      shot.x = x;
      shot.z = z;
      shot.vx = Math.sin(yaw) * 24;
      shot.vz = Math.cos(yaw) * 24;
      shot.r = 0.1;
      shot.dmg = dmg;
      shot.pierce = 0;
      shot.crit = false;
      shot.life = 0.7;
      shot.age = 0;
      shot.homing = 0;
      shot.knockback = 0.2;
      shot.size = 0.12;
      shot.color = rgb(0xffe27a);
      shot.heavy = false;
      shot.execute = false;
      shot.hex = false;
      shot.stun = false;
      shot.bonusAsh = false;
      shot.hitIds.length = 0;
      shot.dead = false;
      shot.trailT = 0;
      this.shots.push(shot);
    }
  }

  /** Perk: Impact Dash — shockwave when a dash ends. */
  private dashShockwave(): void {
    const p = this.player;
    const dmg = 16 * this.stats.damageMult;
    for (const e of this.enemies) {
      if (e.dead || e.state === "spawning" || e.state === "dying") continue;
      const d2 = dist2(p.x, p.z, e.x, e.z);
      if (d2 > 2.6 * 2.6) continue;
      const d = Math.sqrt(d2) || 1;
      this.dealDamage(e, dmg, false, 2.2, (e.x - p.x) / d, (e.z - p.z) / d, true, null);
      if (!e.isBoss && !e.dead) e.stunT = Math.max(e.stunT, 0.25);
    }
    this.spawnFx("vfx_shockwave", p.x, p.z, 0.35, 0.05);
    this.shake = Math.max(this.shake, 0.22);
    this.hooks.sfx("explosion", { vol: 0.28, pitch: 1.5 });
  }

  private nearestEnemy(x: number, z: number, maxDist: number, requireLos = true): Enemy | null {
    let best: Enemy | null = null;
    let bestD = maxDist * maxDist;
    for (const e of this.enemies) {
      if (e.dead || e.state === "spawning" || e.state === "dying") continue;
      const d = dist2(x, z, e.x, e.z);
      if (d >= bestD) continue;
      if (requireLos && segmentBlocked(x, z, e.x, e.z, this.obstacles, 0.05)) continue;
      bestD = d;
      best = e;
    }
    return best;
  }

  /** Best enemy to nudge the aim toward: inside a cone around the current aim, preferring small angles. */
  private findAssistTarget(x: number, z: number, ax: number, az: number, maxDist: number, halfAngle: number): Enemy | null {
    let best: Enemy | null = null;
    let bestScore = Infinity;
    const cur = yawOf(ax, az);
    for (const e of this.enemies) {
      if (e.dead || e.state === "spawning" || e.state === "dying") continue;
      const dx = e.x - x;
      const dz = e.z - z;
      const d = Math.hypot(dx, dz);
      if (d > maxDist || d < 0.01) continue;
      if (segmentBlocked(x, z, e.x, e.z, this.obstacles, 0.05)) continue; // no aim assist through walls
      // Allow a little extra angular slack for big targets.
      const slack = Math.min(0.25, e.r / Math.max(1, d));
      const diff = Math.abs(wrapAngle(yawOf(dx, dz) - cur));
      if (diff > halfAngle + slack) continue;
      const score = diff * 10 + d * 0.08 - e.r * 0.6;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  damagePlayer(amount: number, srcX: number, srcZ: number): void {
    const p = this.player;
    if (!p.alive || this.phase === "dead" || this.phase === "done") return;
    if (this.god) return;
    if (p.iframes > 0 || p.dashT > 0) return;
    const dmg = Math.max(1, amount * (1 - this.stats.armor));
    p.hp -= dmg;
    p.iframes = 0.85;
    p.hurtFlash = 1;
    this.shake = Math.max(this.shake, 0.55);
    this.flash = Math.max(this.flash, 0.5);
    this.flashColor = [0.9, 0.05, 0.05];
    this.hitstop = Math.max(this.hitstop, 0.055);
    this.hooks.sfx("hurt");
    this.hooks.rumble(0.85, 0.6, 150);
    this.pushText(p.x, 2.0, p.z, `${Math.round(dmg)}`, "#ff5c5c", "md");
    const dx = p.x - srcX;
    const dz = p.z - srcZ;
    const dl = Math.hypot(dx, dz) || 1;
    p.vx += (dx / dl) * 7;
    p.vz += (dz / dl) * 7;
    if (p.hp > 0 && this.hasPerk("bulwark") && this.bulwarkCd <= 0) {
      this.bulwarkCd = 6;
      const burst = 1.4 * this.weaponSpec().damage * this.stats.damageMult;
      for (const e of this.enemies) {
        if (e.dead || e.state === "spawning" || e.state === "dying") continue;
        if (dist2(p.x, p.z, e.x, e.z) > 3.2 * 3.2) continue;
        const ex = e.x - p.x;
        const ez = e.z - p.z;
        const el = Math.hypot(ex, ez) || 1;
        this.dealDamage(e, burst, false, 3, ex / el, ez / el, true, null);
        if (!e.isBoss && !e.dead) e.stunT = Math.max(e.stunT, 0.4);
      }
      this.spawnFx("vfx_shockwave", p.x, p.z, 0.35, 0.05);
      this.pushText(p.x, 2.4, p.z, "LAST STAND!", "#ffd24a", "md");
      this.hooks.sfx("explosion", { vol: 0.4, pitch: 1.3 });
    }
    this.spawnBloodSpray(p.x, p.z, dx / dl, dz / dl, 10, 0xc2182a);
    this.addDecal(p.x + this.rng.signed() * 0.3, p.z + this.rng.signed() * 0.3, this.rng.range(0.3, 0.5), 0x7a1018);

    if (p.hp <= 0) {
      if (this.stats.special === "second_wind" && !this.run.secondWindUsed) {
        this.run.secondWindUsed = true;
        p.hp = Math.max(1, Math.round(p.maxHp * 0.25));
        p.iframes = 2.2;
        this.flash = 0.95;
        this.flashColor = [1, 0.82, 0.35];
        this.shake = 1.0;
        this.pushText(p.x, 2.4, p.z, "SECOND WIND!", "#ffd24a", "lg");
        this.hooks.sfx("levelup");
        this.hooks.rumble(1, 0.8, 320);
      } else {
        this.killPlayer();
      }
    }
  }

  private killPlayer(): void {
    const p = this.player;
    p.alive = false;
    p.hp = 0;
    this.phase = "dead";
    this.deathT = 1.6;
    this.deathNotified = false;
    this.shake = 1.3;
    this.flash = 1;
    this.flashColor = [0.8, 0.02, 0.03];
    this.hitstop = 0.12;
    this.hooks.sfx("death");
    this.hooks.rumble(1, 0.9, 500);
    this.spawnGore(p.x, p.z, 34, this.charDef.palette.armor, 1.35);
    this.spawnGore(p.x, p.z, 14, 0xc9b79a, 1.2);
    this.addDecal(p.x, p.z, 1.2, 0x6e0d16);
  }

  useBloodFlask(): boolean {
    const inv = this.run.inventory;
    const p = this.player;
    if (!p.alive) return false;
    if ((inv.consumables.blood_flask ?? 0) <= 0) {
      this.hooks.sfx("denied");
      return false;
    }
    if (p.hp >= p.maxHp - 0.5) {
      this.hooks.sfx("denied");
      this.pushText(p.x, 2.0, p.z, "FULL HP", "#b9b4ad", "sm");
      return false;
    }
    inv.consumables.blood_flask--;
    const heal = Math.round(p.maxHp * 0.35);
    p.hp = Math.min(p.maxHp, p.hp + heal);
    this.hooks.sfx("heal");
    this.pushText(p.x, 2.1, p.z, `+${heal}`, "#74e08a", "md");
    for (let i = 0; i < 12; i++) {
      this.addParticle({
        x: p.x + this.rng.signed() * 0.45,
        y: 0.4 + this.rng.range(0, 0.8),
        z: p.z + this.rng.signed() * 0.45,
        vx: this.rng.signed() * 0.6,
        vy: this.rng.range(1.2, 2.8),
        vz: this.rng.signed() * 0.6,
        size: this.rng.range(0.06, 0.12),
        life: this.rng.range(0.4, 0.8),
        color: rgb(0x74e08a),
        glow: 0.9,
        gravity: 0,
        drag: 1,
        kind: "spark",
        settle: false,
        hex: 0,
      });
    }
    return true;
  }

  useHellfire(): boolean {
    const inv = this.run.inventory;
    const p = this.player;
    if (!p.alive) return false;
    if ((inv.consumables.hellfire_flask ?? 0) <= 0) {
      this.hooks.sfx("denied");
      return false;
    }
    inv.consumables.hellfire_flask--;
    this.hooks.sfx("hellfire");
    this.hooks.rumble(0.9, 0.7, 240);
    this.flash = Math.max(this.flash, 0.75);
    this.flashColor = [1, 0.45, 0.1];
    this.shake = Math.max(this.shake, 0.8);
    this.pushText(p.x, 2.5, p.z, "HELLFIRE!", "#ff9a2a", "lg");
    this.clearBullets(true);
    this.hazards = [];
    const base = 110 * (1 + 0.6 * (this.act.id - 1) + 0.08 * (this.depth - 1)) * (1 + 0.12 * this.run.torment);
    for (const e of this.enemies) {
      if (e.dead || e.state === "spawning" || e.state === "dying") continue;
      this.dealDamage(e, base, false, 0, 0, 0, false);
    }
    // Expanding cube ring
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      this.addParticle({
        x: p.x + Math.sin(a) * 0.4,
        y: 0.5,
        z: p.z + Math.cos(a) * 0.4,
        vx: Math.sin(a) * 13,
        vy: this.rng.range(0.5, 2),
        vz: Math.cos(a) * 13,
        size: this.rng.range(0.1, 0.2),
        life: 0.5,
        color: i % 2 ? rgb(0xff9a2a) : rgb(0xff4a2a),
        glow: 1,
        gravity: 2,
        drag: 3,
        kind: "spark",
        settle: false,
        hex: 0,
      });
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Waves, boss and enemy spawning
  // -------------------------------------------------------------------------

  // -------------------------------------------------------------------------
  // Survival encounters: hold out until the timer runs out while packs keep spawning.
  // -------------------------------------------------------------------------

  /** Maximum living enemies in the arena — a proper horde, scaled by act and depth. */
  private hordeCap(): number {
    const base = 52 + this.depth * 5 + (this.act.id - 1) * 22; // 57 (act 1, depth 1) … 135 (act 3, depth 8)
    const cap = this.hasMod("swarm") ? Math.round(base * 1.25) : base;
    return Math.min(170, cap);
  }

  private startSurvival(): void {
    this.phase = "fighting";
    this.packIndex = 0;
    this.purge = 0;
    this.purgeGoal = Math.round(12 + this.depth * 1.5 + (this.act.id - 1) * 6);
    this.surgeTimer = 15;
    // First room of the game: gentler opening + control hints before the full horde.
    this.tutorial = this.act.id === 1 && this.depth === 1 && this.run.stats.rooms === 0 && this.nodeType !== "elite";
    this.hintStage = 0;
    if (this.nodeType === "elite") {
      // A champion opens the fight, surrounded by a horde.
      const champ = pickEliteChampion(this.rng, this.act.id, this.depth);
      const p1 = this.findSpawnPos(4.2);
      this.spawnEnemy(champ.kind, p1.x, p1.z, { elite: true, mod: champ.mod, delay: 0 });
      const escort = 4 + Math.min(4, this.depth);
      for (let i = 0; i < escort; i++) {
        const pos = this.findSpawnPos(4.4 + (i % 4) * 0.4);
        this.spawnEnemy("grunt", pos.x, pos.z, { delay: 0.08 * (i + 1) });
      }
      this.spawnPack();
      this.spawnTimer = 1.6;
    } else if (this.tutorial) {
      this.spawnPack();
      this.spawnTimer = 2.4;
    } else {
      // Open with two packs so the horde is already on screen when the fight begins.
      this.spawnPack();
      this.spawnPack();
      this.spawnTimer = 1.4;
    }
  }

  /** Purge objective: kills fill the purge meter; when full it burns seconds off the clock. */
  private triggerPurge(): void {
    const cut = Math.round(4 + this.depth * 0.5 + (this.act.id - 1) * 1.5);
    this.timeLeft = Math.max(0, this.timeLeft - cut);
    const p = this.player;
    this.pushText(p.x, 2.8, p.z, `PURGED! -${cut}s`, "#ffd24a", "lg");
    this.flash = Math.max(this.flash, 0.3);
    this.flashColor = [1, 0.85, 0.45];
    this.shake = Math.max(this.shake, 0.3);
    this.hooks.sfx("levelup", { vol: 0.55, pitch: 1.1 });
    this.spawnFx("vfx_purge", p.x, p.z, 0.55, 0.05);
  }

  /** Coordinated ranged volley + elite leader so danger arrives in readable spikes. */
  private triggerSurge(): void {
    this.banner = { text: "SURGE!", sub: "Ranged pack closing in", color: "#ff8a3c", t: 1.4, maxT: 1.4 };
    this.hooks.sfx("bossRoar", { vol: 0.26, pitch: 1.3 });
    this.spawnFx("vfx_surge", 0, 0, 0.8, 0.05);
    const defs = pickSurgePack(this.rng, this.act.id, this.depth, this.run.torment);
    const cap = this.hordeCap() + 10;
    defs.forEach((sp, i) => {
      if (this.enemies.length >= cap) return;
      const pos = this.findSpawnPos(4.8 + (i % 4) * 0.4);
      const e = this.spawnEnemy(sp.kind, pos.x, pos.z, { elite: sp.elite, mod: sp.mod, delay: i * 0.04 });
      if (sp.kind === "spitter" || sp.kind === "wisp") e.cd = 0.45 + this.rng.range(0, 0.15);
    });
  }

  private packIntensity(): number {
    return this.surviveDuration > 0 ? Math.min(1, Math.max(0, 1 - this.timeLeft / this.surviveDuration)) : 0;
  }

  private spawnPack(): void {
    const eliteRoom = this.nodeType === "elite";
    const defs = pickSurvivalPack(this.rng, this.act.id, this.depth, this.packIntensity(), eliteRoom, this.hasMod("swarm"), this.run.torment);
    defs.forEach((sp, i) => {
      const pos = this.findSpawnPos(4.6 + (i % 4) * 0.4);
      this.spawnEnemy(sp.kind, pos.x, pos.z, { elite: sp.elite, mod: sp.mod, delay: i * 0.05 });
    });
    this.packIndex++;
  }

  private updateSurvival(dt: number): void {
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.finishSurvival();
      return;
    }
    if (this.frenzyT > 0) this.frenzyT = Math.max(0, this.frenzyT - dt);
    // Tutorial hints on the very first room.
    if (this.tutorial) {
      const elapsed = this.surviveDuration - this.timeLeft;
      if (this.hintStage === 0 && elapsed > 1.2) {
        this.hintStage = 1;
        this.pushText(this.player.x, 2.7, this.player.z, "SPACE / A — DASH THROUGH DANGER", "#ffe9a8", "md");
      } else if (this.hintStage === 1 && elapsed > 9) {
        this.hintStage = 2;
        this.pushText(this.player.x, 2.7, this.player.z, "Q / B — BLOOD FLASK", "#ff9aa8", "md");
      } else if (this.hintStage === 2 && elapsed > 20) {
        this.hintStage = 3;
        this.pushText(this.player.x, 2.7, this.player.z, "KILLS CHARGE THE PURGE BAR", "#ffd24a", "md");
      }
    }
    // Surges: periodic coordinated volleys.
    this.surgeTimer -= dt;
    if (this.surgeTimer <= 0) {
      this.surgeTimer = Math.max(10, 16 - (this.act.id - 1) * 1.5);
      this.triggerSurge();
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    const cap = this.hordeCap();
    // Keep the screen full: when the horde has been thinned out, send extra packs immediately.
    const maxPacks = this.enemies.length < cap * 0.5 ? 3 : 1;
    for (let n = 0; n < maxPacks && this.enemies.length < cap; n++) this.spawnPack();
    const intensity = this.packIntensity();
    this.spawnTimer += survivalSpawnInterval(intensity, this.nodeType === "elite", this.run.torment) * this.rng.range(0.9, 1.1);
  }

  /** Timer reached zero: the remaining pack is purged in a shower of gore and the gate opens. */
  private finishSurvival(): void {
    const list = this.enemies;
    if (list.length > 0) {
      for (const e of list) {
        if (e.dead || e.isBoss) continue;
        const hex = this.enemyTintHex(e);
        this.spawnGore(e.x, e.z, e.state === "spawning" ? 6 : 14, hex, 1.0);
        this.addDecal(e.x + this.rng.range(-0.4, 0.4), e.z + this.rng.range(-0.4, 0.4), this.rng.range(0.3, 0.6), BLOOD_HEXES[this.rng.int(0, BLOOD_HEXES.length - 1)]);
      }
      list.length = 0;
      this.shake = Math.max(this.shake, 0.55);
      this.flash = Math.max(this.flash, 0.35);
      this.flashColor = [1, 0.85, 0.55];
      this.hooks.sfx("explosion", { vol: 0.6 });
      this.hooks.sfx("portal");
    }
    this.enterCleared();
  }

  private findSpawnPos(minPlayerDist: number): { x: number; z: number } {
    for (let tries = 0; tries < 60; tries++) {
      const x = this.rng.range(-ARENA_X + 1.0, ARENA_X - 1.0);
      const z = this.rng.range(-ARENA_Z + 1.0, ARENA_Z - 1.0);
      if (dist2(x, z, this.player.x, this.player.z) < minPlayerDist * minPlayerDist) continue;
      if (pointBlocked(x, z, 0.85, this.obstacles)) continue;
      return { x, z };
    }
    return { x: this.rng.range(-6, 6), z: this.rng.range(-5, -1) };
  }

  private spawnBoss(): void {
    const bd = this.act.boss;
    const e = this.spawnEnemy("boss", 0, -2.2, { delay: 0.0 });
    e.yaw = 0;
    e.attackCd = 1.3;
    e.spawnT = 1.0;
    e.state = "spawning";
    this.bossRef = e;
    void bd;
  }

  spawnEnemy(kind: EnemyKind, x: number, z: number, opts: { elite?: boolean; mod?: EliteMod; delay?: number } = {}): Enemy {
    const sc = scaleFor(this.act.id, this.depth, this.run.torment);
    const elite = !!opts.elite && kind !== "boss";
    const mod = elite ? opts.mod ?? this.rng.pick<EliteMod>(["frenzied", "armored", "volatile", "giant"]) : undefined;
    let name = "";
    let hp: number;
    let dmg: number;
    let bulletDmg: number;
    let speed: number;
    let r: number;
    let xp: number;
    let ashMin: number;
    let ashMax: number;
    let heartChance: number;
    let bulletColor: RGB;
    let sizeMul = 1;

    if (kind === "boss") {
      const bd = this.act.boss;
      const tHp = 1 + 0.16 * this.run.torment;
      const tDmg = 1 + 0.12 * this.run.torment;
      name = bd.name;
      hp = bd.hp * tHp;
      dmg = bd.dmg * tDmg;
      bulletDmg = bd.bulletDmg * tDmg;
      speed = bd.speed;
      r = bd.radius;
      xp = [170, 260, 380][Math.min(2, this.act.id - 1)];
      ashMin = 0;
      ashMax = 0;
      heartChance = 0;
      bulletColor = shadeHex(bd.palette.glow, 0.95);
    } else {
      const base = ENEMY_BASE[kind];
      name = base.name;
      hp = base.hp * sc.hp;
      dmg = base.dmg * sc.dmg;
      speed = base.speed;
      r = base.radius;
      xp = base.xp;
      ashMin = base.ashMin;
      ashMax = base.ashMax;
      heartChance = base.heartChance;
      const bb = kind === "spitter" ? 8 : kind === "wisp" ? 7 : 0;
      bulletDmg = bb * sc.dmg;
      bulletColor = kind === "spitter" ? shadeHex(this.act.tints.spitter, 1.25) : shadeHex(this.act.tints.wisp, 1.0);
      if (elite) {
        name = `${ELITE_MODS[mod!].name} ${name}`;
        hp *= 2.3;
        dmg *= 1.25;
        bulletDmg *= 1.2;
        xp = Math.round(xp * 2.5);
        ashMin += 3;
        ashMax += 3;
        heartChance = Math.max(0.25, heartChance * 2);
        r *= 1.12;
        sizeMul = 1.14;
        if (mod === "frenzied") speed *= 1.3;
        if (mod === "armored") hp *= 1.3;
        if (mod === "giant") {
          hp *= 1.4;
          r *= 1.32;
          dmg *= 1.2;
          speed *= 0.88;
          sizeMul = 1.5;
        }
      }
      if (this.hasMod("swarm")) hp *= 0.85;
      if (this.hasMod("glass")) {
        hp *= 0.75;
        dmg *= 1.25;
        bulletDmg *= 1.25;
      }
      if (this.hasMod("frenzy")) speed *= 1.2;
    }

    // Reuse a pooled enemy object when possible (bosses always get a fresh one).
    const e: Enemy = (kind !== "boss" ? this.enemyPool.pop() : undefined) ?? ({} as Enemy);
    const rankBase = kind === "grunt" ? 1 : kind === "brute" ? 3 : kind === "boss" ? 9 : 2;
    e.id = this.nextEnemyId++;
    e.kind = kind;
    e.name = name;
    e.x = x;
    e.z = z;
    e.vx = 0;
    e.vz = 0;
    e.r = r;
    e.hp = hp;
    e.maxHp = hp;
    e.dmg = dmg;
    e.bulletDmg = bulletDmg;
    e.speed = speed;
    e.yaw = yawOf(this.player.x - x, this.player.z - z);
    e.state = "spawning";
    e.stateT = 0;
    e.cd = this.rng.range(0.7, 1.7);
    e.attackCd = 0;
    e.hitFlash = 0;
    e.spawnT = 0.82 + (opts.delay ?? 0);
    e.dead = false;
    e.elite = elite;
    e.mod = mod;
    e.isBoss = kind === "boss";
    e.walkPhase = this.rng.range(0, 6);
    e.anim = this.rng.range(0, 10);
    e.phase = 1;
    e.orbitDir = this.rng.chance(0.5) ? 1 : -1;
    e.orbitAngle = this.rng.range(0, TAU);
    e.orbitRadius = kind === "wisp" ? this.rng.range(4.6, 6.2) : 5.5;
    e.chargeDx = 0;
    e.chargeDz = 0;
    e.chargeCount = 0;
    e.pattern = null;
    e.patternIndex = 0;
    e.patternT = 0;
    e.patternStep = 0;
    e.patternSub = 0;
    e.patternNext = 0;
    e.xp = xp;
    e.ashMin = ashMin;
    e.ashMax = ashMax;
    e.heartChance = heartChance;
    e.bulletColor = bulletColor;
    e.sizeMul = sizeMul;
    e.hexT = 0;
    e.stunT = 0;
    e.rank = rankBase + (elite ? 2 : 0);
    e.commanderId = null;
    e.order = "none";
    e.orderAngle = 0;
    e.orderT = 0;
    e.orderCd = this.rng.range(0.2, 0.9);
    e.flankSide = this.rng.chance(0.5) ? 1 : -1;
    e.leaderX = x;
    e.leaderZ = z;
    this.enemies.push(e);
    return e;
  }

  private spawnAdds(kinds: EnemyKind[], ox: number, oz: number): void {
    kinds.forEach((kind, i) => {
      let x = ox + this.rng.range(-3.2, 3.2);
      let z = oz + this.rng.range(-2.2, 2.2);
      for (let t = 0; t < 12; t++) {
        x = ox + this.rng.range(-3.6, 3.6);
        z = oz + this.rng.range(-2.4, 2.6);
        if (dist2(x, z, this.player.x, this.player.z) > 2.8 * 2.8 && !pointBlocked(x, z, 0.9, this.obstacles)) break;
      }
      x = clamp(x, -ARENA_X + 0.6, ARENA_X - 0.6);
      z = clamp(z, -ARENA_Z + 0.6, ARENA_Z - 0.6);
      const add = this.spawnEnemy(kind, x, z, { delay: 0.12 * i });
      add.commanderId = this.bossRef ? this.bossRef.id : null;
      add.orderCd = 0.5 + 0.15 * i;
    });
  }

  // -------------------------------------------------------------------------
  // Enemy AI
  // -------------------------------------------------------------------------

  /** Squads: rank >= 3 enemies (bosses, brutes, elites) command lower-ranked allies. */
  private updateSquads(dt: number): void {
    const p = this.player;
    const commanders: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.dead || e.state === "spawning" || e.state === "dying") continue;
      if (e.rank >= 3) commanders.push(e);
    }
    if (commanders.length > 1) commanders.sort((a, b) => b.rank - a.rank);

    // Assign every grunt / spitter / wisp to the nearest living commander (or none).
    for (const e of this.enemies) {
      if (e.dead || e.state === "spawning" || e.state === "dying") continue;
      if (e.rank >= 3) {
        e.commanderId = null;
        continue;
      }
      let cmd: Enemy | null = null;
      if (e.commanderId !== null) {
        for (const c of commanders) {
          if (c.id === e.commanderId) {
            cmd = c;
            break;
          }
        }
      }
      if (!cmd) {
        let bestD = 12 * 12;
        for (const c of commanders) {
          const d = dist2(e.x, e.z, c.x, c.z);
          if (d < bestD) {
            bestD = d;
            cmd = c;
          }
        }
        e.commanderId = cmd ? cmd.id : null;
        e.order = "none";
      }
      if (cmd) {
        e.leaderX = cmd.x;
        e.leaderZ = cmd.z;
      }
    }

    // Commanders issue orders on a timer.
    for (const c of commanders) {
      c.orderCd -= dt;
      if (c.orderCd > 0) continue;
      c.orderCd = c.isBoss ? Math.max(1.6, 2.6 - 0.3 * c.phase) : 3.2 + this.rng.range(0, 0.8);
      const pick = this.chooseOrder(c);
      let issued = 0;
      for (const m of this.enemies) {
        if (m.commanderId !== c.id || m.dead || m.state === "spawning" || m.state === "dying") continue;
        const prev = m.order;
        const order = this.memberOrderFor(pick.type, m);
        m.order = order;
        m.orderAngle = pick.angle;
        m.orderT = pick.duration + 0.8;
        m.flankSide = m.id % 2 === 0 ? 1 : -1;
        if (order === "hold" && m.kind === "spitter") m.cd = Math.min(m.cd, this.rng.range(0.4, 0.6));
        if (order === "circle" && m.kind === "wisp") m.orbitDir = pick.dir;
        if (prev !== order) issued++;
      }
      if (issued > 0) {
        const info = ORDERS[pick.type];
        this.pushText(c.x, c.r * 2.2 + (c.isBoss ? 2.6 : 1.7) * c.sizeMul, c.z, info.label, info.color, c.isBoss ? "lg" : "md");
      }
    }

    // Orders expire if the commander stops renewing them.
    for (const e of this.enemies) {
      if (e.order !== "none") {
        e.orderT -= dt;
        if (e.orderT <= 0) e.order = "none";
      }
    }
  }

  /** Adapts a squad order to what a given unit can actually do (spitters hold, wisps circle, grunts regroup). */
  private memberOrderFor(type: OrderType, m: Enemy): OrderType {
    if (m.kind === "spitter") return type === "rush" || type === "flank" || type === "circle" ? "hold" : type;
    if (m.kind === "wisp") return type === "flank" || type === "hold" ? "circle" : type;
    if (m.kind === "grunt" && type === "hold") return "regroup";
    return type;
  }

  private chooseOrder(c: Enemy): { type: OrderType; angle: number; duration: number; syncFire?: boolean; dir: number } {
    if (c.isBoss) {
      if (c.phase <= 1) return { type: "spread", angle: 0, duration: 3.6, dir: 1 };
      if (c.phase === 2) {
        return c.patternIndex % 2 === 0
          ? { type: "hold", angle: 0, duration: 3.2, syncFire: true, dir: 1 }
          : { type: "flank", angle: 0.95, duration: 3.6, dir: 1 };
      }
      return c.patternIndex % 2 === 0
        ? { type: "rush", angle: 0, duration: 3.0, dir: 1 }
        : { type: "spread", angle: 0, duration: 3.4, dir: 1 };
    }
    if (c.kind === "spitter") return { type: "hold", angle: 0, duration: 3.8, syncFire: true, dir: 1 };
    if (c.kind === "wisp") return { type: "circle", angle: 0, duration: 3.8, dir: c.orbitDir };
    if (c.kind === "brute") {
      return this.rng.chance(0.6) ? { type: "rush", angle: 0, duration: 3.4, dir: 1 } : { type: "flank", angle: 1.05, duration: 3.6, dir: 1 };
    }
    // Elite grunt pack leader.
    return this.rng.chance(0.5) ? { type: "flank", angle: 0.9, duration: 3.6, dir: 1 } : { type: "rush", angle: 0, duration: 3.0, dir: 1 };
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const fireMulBase = this.hasMod("frenzy") ? 1.2 : 1;

    for (const e of this.enemies) {
      if (e.dead) continue;
      e.anim += dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      if (e.hexT > 0) e.hexT = Math.max(0, e.hexT - dt);

      if (e.state === "spawning") {
        e.spawnT -= dt;
        if (e.spawnT <= 0) {
          e.state = "idle";
          e.spawnT = 0;
          this.spawnDust(e.x, e.z, 6, this.act.palette.wallTop);
          if (e.isBoss) {
            this.shake = Math.max(this.shake, 0.5);
          }
        }
        continue;
      }
      if (e.state === "dying") {
        e.stateT -= dt;
        if (this.rng.chance(dt * 14)) {
          const bx = e.x + this.rng.range(-e.r, e.r);
          const bz = e.z + this.rng.range(-e.r, e.r);
          this.explosionBurst(bx, 1.0 + this.rng.range(0, 1.4), bz, 8, rgb(this.act.boss.palette.glow), 0.9);
          this.shake = Math.max(this.shake, 0.35);
        }
        if (e.stateT <= 0) {
          e.dead = true;
        }
        continue;
      }

      // Knockback decay
      e.vx = damp(e.vx, 0, 7, dt);
      e.vz = damp(e.vz, 0, 7, dt);

      // Staggered by Dead Weight: no AI this frame, only slide with the knockback.
      if (e.stunT > 0) {
        e.stunT -= dt;
        const sx = e.x + e.vx * dt;
        const sz = e.z + e.vz * dt;
        const sres = resolveObstacles(sx, sz, e.r, this.obstacles);
        e.x = clamp(sres.x, -ARENA_X, ARENA_X);
        e.z = clamp(sres.z, -ARENA_Z, ARENA_Z);
        this.checkContact(e);
        continue;
      }

      let mx = 0;
      let mz = 0;
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const d = Math.hypot(dx, dz) || 1;
      const yawToPlayer = yawOf(dx, dz);
      const frenzy = e.mod === "frenzied" ? 1.3 : 1;
      const speedMul = frenzy * (this.hasMod("frenzy") ? 1.2 : 1);
      // Navigation helpers (cheap: at most 4 obstacles).
      const losBlocked = segmentBlocked(e.x, e.z, p.x, p.z, this.obstacles, 0.08);
      const flow = this.nav.dirAt(e.x, e.z);

      if (e.kind === "grunt") {
        e.yaw = lerpAngle(e.yaw, yawToPlayer, 1 - Math.exp(-9 * dt));
        let tx = dx / d;
        let tz = dz / d;
        let sp = e.speed * speedMul;
        const wob = Math.sin(e.anim * 2.3 + e.orbitAngle) * 0.42;
        let weave = wob * 0.42;
        if (e.order === "flank" && p.alive) {
          // Swing wide to a point beside the player, relative to the commander's approach line.
          const baseYaw = yawOf(p.x - e.leaderX, p.z - e.leaderZ) + e.orderAngle * e.flankSide;
          const fx = clamp(p.x + Math.sin(baseYaw) * 3.4, -ARENA_X + 0.6, ARENA_X - 0.6);
          const fz = clamp(p.z + Math.cos(baseYaw) * 3.4, -ARENA_Z + 0.6, ARENA_Z - 0.6);
          const fdx = fx - e.x;
          const fdz = fz - e.z;
          const fd = Math.hypot(fdx, fdz);
          weave = 0;
          if (fd > 0.9 && !segmentBlocked(e.x, e.z, fx, fz, this.obstacles, 0.05)) {
            tx = fdx / fd;
            tz = fdz / fd;
            sp *= 1.18;
          } else if (fd > 0.9 && flow) {
            tx = flow.x;
            tz = flow.z;
            sp *= 1.12;
          }
        } else if (e.order === "rush") {
          sp *= 1.22;
          weave *= 0.25;
          if (losBlocked && flow) {
            tx = flow.x;
            tz = flow.z;
            weave = 0;
          }
        } else if (e.order === "regroup" && p.alive) {
          const gx = e.leaderX - e.x;
          const gz = e.leaderZ - e.z;
          const gd = Math.hypot(gx, gz) || 1;
          if (gd > 3.0) {
            tx = gx / gd;
            tz = gz / gd;
            weave = 0;
          } else if (losBlocked && flow) {
            tx = flow.x;
            tz = flow.z;
            weave = 0;
          }
        } else if (losBlocked) {
          weave = 0;
          if (flow) {
            tx = flow.x;
            tz = flow.z;
          }
        }
        mx = (tx - tz * weave) * sp;
        mz = (tz + tx * weave) * sp;
        e.walkPhase += dt * sp * 2.3;
      } else if (e.kind === "spitter") {
        e.yaw = lerpAngle(e.yaw, yawToPlayer, 1 - Math.exp(-8 * dt));
        const sp = e.speed * speedMul;
        let tx = 0;
        let tz = 0;
        const holding = e.order === "hold";
        const minDist = holding ? 5.2 : 4.3;
        const maxDist = holding ? 8.4 : 7.6;
        if (e.order === "regroup" && dist2(e.x, e.z, e.leaderX, e.leaderZ) > 4.5 * 4.5) {
          const gx = e.leaderX - e.x;
          const gz = e.leaderZ - e.z;
          const gd = Math.hypot(gx, gz) || 1;
          if (losBlocked && flow) {
            tx = flow.x;
            tz = flow.z;
          } else {
            tx = gx / gd;
            tz = gz / gd;
          }
        } else {
          const radial = d < minDist ? -1 : d > maxDist ? 1 : 0;
          const strafe = radial === 0 ? e.orbitDir : e.orbitDir * 0.35;
          tx = (dx / d) * radial - (dz / d) * strafe;
          tz = (dz / d) * radial + (dx / d) * strafe;
          if (radial > 0 && losBlocked && flow) {
            tx = flow.x;
            tz = flow.z;
          } else if (radial < 0 && segmentBlocked(e.x, e.z, e.x + tx * 1.6, e.z + tz * 1.6, this.obstacles, e.r * 0.8)) {
            // Retreat is blocked: slide sideways instead of grinding into the wall.
            tx = -(dz / d) * e.orbitDir;
            tz = (dx / d) * e.orbitDir;
          } else if (radial === 0 && segmentBlocked(e.x, e.z, e.x + tx * 1.2, e.z + tz * 1.2, this.obstacles, e.r * 0.8)) {
            e.orbitDir *= -1;
            tx = -tx;
            tz = -tz;
          }
        }
        mx = tx * sp;
        mz = tz * sp;
        e.cd -= dt * fireMulBase * (e.mod === "frenzied" ? 1.3 : 1);
        if (e.cd <= 0 && d < 12.5 && p.alive && !losBlocked) {
          e.cd = 1.8 + this.rng.range(-0.15, 0.2);
          const count = e.elite ? 5 : 3;
          this.fireFan(e.x, e.z, yawToPlayer, count, 0.24, 6.6, e.bulletDmg, e.bulletColor, 0.3);
          this.spawnDust(e.x + Math.sin(yawToPlayer) * 0.4, e.z + Math.cos(yawToPlayer) * 0.4, 3, this.act.tints.spitter);
          this.hooks.sfx("shoot", { pitch: 0.6, vol: 0.45 });
        }
        e.walkPhase += dt * sp * 2.0;
      } else if (e.kind === "brute") {
        const sp = e.speed * speedMul;
        if (e.state === "idle") {
          e.yaw = lerpAngle(e.yaw, yawToPlayer, 1 - Math.exp(-5 * dt));
          let tx = dx / d;
          let tz = dz / d;
          const rushing = e.order === "rush";
          if (e.order === "regroup" && dist2(e.x, e.z, e.leaderX, e.leaderZ) > 5 * 5) {
            const gx = e.leaderX - e.x;
            const gz = e.leaderZ - e.z;
            const gd = Math.hypot(gx, gz) || 1;
            tx = gx / gd;
            tz = gz / gd;
          } else if (losBlocked && flow) {
            tx = flow.x;
            tz = flow.z;
          }
          const boost = rushing ? 1.15 : 1;
          mx = tx * sp * boost;
          mz = tz * sp * boost;
          e.walkPhase += dt * sp * 2.2;
          e.cd -= dt * fireMulBase * (rushing ? 1.15 : 1);
          if (e.cd <= 0 && d < (rushing ? 9.5 : 8.5) && d > 1.4 && p.alive && !losBlocked) {
            e.state = "windup";
            e.stateT = 0.82;
            e.chargeDx = dx / d;
            e.chargeDz = dz / d;
            e.cd = (rushing ? 2.9 : 3.7) + this.rng.range(-0.3, 0.3);
            this.hooks.sfx("dash", { pitch: 0.45, vol: 0.7 });
          }
        } else if (e.state === "windup") {
          e.stateT -= dt;
          if (e.stateT > 0.18) {
            // Track the player, then commit.
            e.chargeDx = dx / d;
            e.chargeDz = dz / d;
          }
          e.yaw = lerpAngle(e.yaw, yawOf(e.chargeDx, e.chargeDz), 1 - Math.exp(-14 * dt));
          if (e.stateT <= 0) {
            e.state = "charge";
            e.stateT = 0.62;
            this.hooks.sfx("shootHeavy", { pitch: 0.65, vol: 0.8 });
            this.hooks.rumble(0.4, 0.3, 90);
            this.spawnDust(e.x, e.z, 8, 0x9a8f88);
          }
        } else if (e.state === "charge") {
          e.stateT -= dt;
          const csp = 11.2 * (e.mod === "frenzied" ? 1.15 : 1) * (this.hasMod("frenzy") ? 1.1 : 1);
          mx = e.chargeDx * csp;
          mz = e.chargeDz * csp;
          e.walkPhase += dt * 22;
          if (this.rng.chance(dt * 26)) this.spawnDust(e.x - e.chargeDx * 0.5, e.z - e.chargeDz * 0.5, 1, 0x8a7f78);
          const nx = e.x + mx * dt;
          const nz = e.z + mz * dt;
          if (Math.abs(nx) > ARENA_X || Math.abs(nz) > ARENA_Z) {
            e.state = "rest";
            e.stateT = 0.6;
            e.vx = -e.chargeDx * 3;
            e.vz = -e.chargeDz * 3;
            this.shake = Math.max(this.shake, 0.45);
            this.hooks.sfx("explosion", { vol: 0.35 });
            this.spawnDust(clamp(nx, -ARENA_X, ARENA_X), clamp(nz, -ARENA_Z, ARENA_Z), 10, 0x9a8f88);
            mx = 0;
            mz = 0;
          } else if (e.stateT <= 0) {
            e.state = "rest";
            e.stateT = 0.55;
          }
        } else if (e.state === "rest") {
          e.stateT -= dt;
          if (e.stateT <= 0) e.state = "idle";
        }
      } else if (e.kind === "wisp") {
        const rush = e.order === "rush";
        e.orbitAngle += e.orbitDir * (rush ? 0.9 : 0.62) * dt;
        const baseRadius = rush ? 4.2 : e.order === "circle" ? 6.6 : e.orbitRadius;
        const radius = baseRadius + Math.sin(e.anim * 0.8 + e.orbitAngle) * 0.7;
        const tx = clamp(p.x + Math.sin(e.orbitAngle) * radius, -ARENA_X + 0.5, ARENA_X - 0.5);
        const tz = clamp(p.z + Math.cos(e.orbitAngle) * radius, -ARENA_Z + 0.5, ARENA_Z - 0.5);
        const wx = tx - e.x;
        const wz = tz - e.z;
        const wd = Math.hypot(wx, wz);
        const sp = e.speed * speedMul;
        if (wd > 0.12) {
          if (losBlocked && flow && wd > 1.2) {
            mx = flow.x * sp;
            mz = flow.z * sp;
          } else {
            mx = (wx / wd) * Math.min(sp, wd * 3.2);
            mz = (wz / wd) * Math.min(sp, wd * 3.2);
          }
        }
        e.yaw = lerpAngle(e.yaw, yawToPlayer, 1 - Math.exp(-8 * dt));
        e.cd -= dt * fireMulBase * (e.mod === "frenzied" ? 1.3 : 1);
        if (e.cd <= 0 && d < 12.5 && p.alive && !losBlocked) {
          e.cd = e.elite ? 1.35 : 1.6;
          const count = e.elite ? 9 : 6;
          const offset = e.anim * 0.7 + e.orbitAngle;
          this.fireRing(e.x, e.z, count, 5.1 + (this.depth >= 5 ? 0.3 : 0), e.bulletDmg, offset, e.bulletColor, 0.29);
          if (this.depth >= 6 || e.elite) {
            this.fireFan(e.x, e.z, yawToPlayer, 1, 0, 7.2, e.bulletDmg, e.bulletColor, 0.26);
          }
          this.hooks.sfx("shoot", { pitch: 1.5, vol: 0.35 });
        }
      } else if (e.kind === "boss") {
        this.updateBoss(e, dt, dx, dz, d, yawToPlayer);
        this.separateAndMoveEnemy(e, 0, 0, dt);
        this.checkContact(e);
        continue;
      }

      // Obstacle + bounds + displacement
      let nx = e.x + (mx + e.vx) * dt;
      let nz = e.z + (mz + e.vz) * dt;
      const res = resolveObstacles(nx, nz, e.r, this.obstacles);
      if (res.hit && e.kind === "brute" && e.state === "charge") {
        e.state = "rest";
        e.stateT = 0.65;
        e.vx = -e.chargeDx * 4;
        e.vz = -e.chargeDz * 4;
        this.shake = Math.max(this.shake, 0.5);
        this.hooks.sfx("explosion", { vol: 0.4 });
        this.spawnDust(res.x, res.z, 12, 0x9a8f88);
        nx = res.x;
        nz = res.z;
      } else {
        nx = res.x;
        nz = res.z;
      }
      e.x = clamp(nx, -ARENA_X, ARENA_X);
      e.z = clamp(nz, -ARENA_Z, ARENA_Z);
      this.checkContact(e);
    }

    // Soft separation so enemies do not stack into one cube.
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.isBoss || a.state === "spawning" || a.state === "dying") continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.isBoss || b.state === "spawning" || b.state === "dying") continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const min = (a.r + b.r) * 0.92;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = (min - d) * 0.5;
          const ux = dx / d;
          const uz = dz / d;
          const ma = a.kind === "brute" ? 0.25 : 1;
          const mb = b.kind === "brute" ? 0.25 : 1;
          a.x -= ux * push * ma;
          a.z -= uz * push * ma;
          b.x += ux * push * mb;
          b.z += uz * push * mb;
        }
      }
    }
  }

  private separateAndMoveEnemy(e: Enemy, mx: number, mz: number, dt: number): void {
    e.x = clamp(e.x + (mx + e.vx) * dt, -ARENA_X, ARENA_X);
    e.z = clamp(e.z + (mz + e.vz) * dt, -ARENA_Z, ARENA_Z);
  }

  private checkContact(e: Enemy): void {
    const p = this.player;
    if (!p.alive) return;
    const rr = e.r + p.r * 0.85;
    if (dist2(e.x, e.z, p.x, p.z) < rr * rr) {
      const mult = e.state === "charge" ? 1.35 : 1;
      this.damagePlayer(e.dmg * mult, e.x, e.z);
      // Push apart
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const dl = Math.hypot(dx, dz) || 1;
      const push = rr - Math.min(rr, Math.hypot(dx, dz)) + 0.05;
      if (!e.isBoss) {
        e.x += (dx / dl) * push;
        e.z += (dz / dl) * push;
      }
      p.x -= (dx / dl) * push * (e.isBoss ? 1 : 0.4);
      p.z -= (dz / dl) * push * (e.isBoss ? 1 : 0.4);
    }
  }

  // -------------------------------------------------------------------------
  // Boss AI
  // -------------------------------------------------------------------------

  private updateBoss(e: Enemy, dt: number, dx: number, dz: number, d: number, yawToPlayer: number): void {
    const bd = this.act.boss;
    const p = this.player;
    void d;
    const speedMul = (1 + 0.18 * (e.phase - 1)) * (this.hasMod("frenzy") ? 1.15 : 1);
    const fireMul = (1 + 0.16 * (e.phase - 1)) * (this.hasMod("frenzy") ? 1.15 : 1);

    // Phase transitions
    const frac = e.hp / e.maxHp;
    const newPhase = frac <= 0.33 ? 3 : frac <= 0.66 ? 2 : 1;
    if (newPhase > e.phase) {
      e.phase = newPhase;
      e.pattern = null;
      e.attackCd = 0.85;
      e.state = "idle";
      e.stateT = 0;
      e.hitFlash = 1;
      this.shake = 1.0;
      this.flash = 0.65;
      this.flashColor = [1, 0.28, 0.1];
      this.hitstop = Math.max(this.hitstop, 0.08);
      this.hooks.sfx("bossRoar");
      this.hooks.rumble(0.95, 0.8, 280);
      this.pushText(e.x, 3.8, e.z, e.phase === 2 ? "ENRAGED!" : "FINAL FURY!", "#ff6a3c", "lg");
      this.fireRing(e.x, e.z, 18 + e.phase * 2, 5.4, e.bulletDmg, this.rng.range(0, TAU), e.bulletColor, 0.3);
      this.spawnAdds(e.phase === 2 ? bd.addsPhase2 : bd.addsPhase3, e.x, e.z);
      return;
    }

    // Pattern cast tell: brief wind-up before the bullets start flying.
    if (e.state === "cast") {
      e.stateT -= dt;
      if (e.stateT > 0) return;
      e.state = "idle";
      e.stateT = 0;
    }

    if (e.state === "windup") {
      e.stateT -= dt;
      if (e.stateT > 0.22) {
        e.chargeDx = dx / (Math.hypot(dx, dz) || 1);
        e.chargeDz = dz / (Math.hypot(dx, dz) || 1);
      }
      e.yaw = lerpAngle(e.yaw, yawOf(e.chargeDx, e.chargeDz), 1 - Math.exp(-10 * dt));
      if (e.stateT <= 0) {
        e.state = "charge";
        e.stateT = 0.56;
        this.hooks.sfx("shootHeavy", { pitch: 0.5, vol: 0.9 });
        this.hooks.rumble(0.6, 0.4, 120);
        this.spawnDust(e.x, e.z, 12, 0x9a8f88);
      }
      return;
    }
    if (e.state === "charge") {
      e.stateT -= dt;
      const csp = 11.5 + 1.2 * e.phase;
      const nx = e.x + e.chargeDx * csp * dt;
      const nz = e.z + e.chargeDz * csp * dt;
      const hitWall = Math.abs(nx) > ARENA_X || Math.abs(nz) > ARENA_Z;
      const hitObstacle = !hitWall && segmentBlocked(e.x, e.z, nx, nz, this.obstacles, e.r * 0.55);
      e.x = clamp(nx, -ARENA_X, ARENA_X);
      e.z = clamp(nz, -ARENA_Z, ARENA_Z);
      if (this.rng.chance(dt * 30)) this.spawnDust(e.x - e.chargeDx * 0.8, e.z - e.chargeDz * 0.8, 1, 0x8a7f78);
      if (hitWall || hitObstacle || e.stateT <= 0) {
        e.state = "rest";
        e.stateT = 0.34;
        e.chargeCount++;
        if (hitWall || hitObstacle) {
          this.shake = Math.max(this.shake, 0.6);
          this.hooks.sfx("explosion", { vol: 0.5 });
          this.spawnDust(e.x, e.z, 14, 0x9a8f88);
          // A wall slam shakes loose a small ring.
          this.fireRing(e.x, e.z, 10, 4.6, e.bulletDmg, this.rng.range(0, TAU), e.bulletColor, 0.28);
        }
      }
      return;
    }
    if (e.state === "rest") {
      e.stateT -= dt;
      if (e.stateT <= 0) {
        const maxCharges = e.phase >= 3 ? 3 : 2;
        if (e.chargeCount < maxCharges) {
          e.state = "windup";
          e.stateT = e.chargeCount === 0 ? 0.8 : 0.56;
          e.chargeDx = dx / (Math.hypot(dx, dz) || 1);
          e.chargeDz = dz / (Math.hypot(dx, dz) || 1);
        } else {
          this.endBossPattern(e, 0.95);
        }
      }
      return;
    }

    if (e.pattern === null) {
      // Reposition slowly in the upper-middle of the arena.
      const wantX = clamp(p.x * 0.35 + Math.sin(e.anim * 0.33) * 4.2, -6.6, 6.6);
      const wantZ = clamp(-2.0 + Math.sin(e.anim * 0.27) * 2.2, -4.6, 2.6);
      const wx = wantX - e.x;
      const wz = wantZ - e.z;
      const wd = Math.hypot(wx, wz);
      if (wd > 0.15) {
        const sp = Math.min(e.speed * speedMul, wd * 2.4);
        e.x += (wx / wd) * sp * dt;
        e.z += (wz / wd) * sp * dt;
        e.walkPhase += dt * 3;
        const res = resolveObstacles(e.x, e.z, e.r * 0.9, this.obstacles);
        e.x = clamp(res.x, -ARENA_X, ARENA_X);
        e.z = clamp(res.z, -ARENA_Z, ARENA_Z);
      }
      e.yaw = lerpAngle(e.yaw, yawToPlayer, 1 - Math.exp(-3.5 * dt));
      e.attackCd -= dt;
      if (e.attackCd <= 0) {
        const rot = bd.rotation;
        let next = rot[e.patternIndex % rot.length];
        e.patternIndex++;
        if (next === "summon") {
          this.spawnAdds(e.phase >= 3 ? bd.addsPhase3 : bd.addsPhase2, e.x, e.z);
          this.pushText(e.x, 3.6, e.z, "COME, LITTLE ONES", "#ffd24a", "md");
          this.hooks.sfx("bossRoar", { vol: 0.5 });
          e.attackCd = 0.9;
          return;
        }
        this.startBossPattern(e, next);
      }
    } else {
      this.updateBossPattern(e, dt, fireMul, yawToPlayer, dx, dz);
    }
  }

  private startBossPattern(e: Enemy, pat: BossPattern): void {
    e.pattern = pat;
    e.patternT = 0;
    e.patternStep = 0;
    e.patternSub = 0;
    e.patternNext = 0;
    if (pat === "charge") {
      e.state = "windup";
      e.stateT = 0.8;
      e.chargeCount = 0;
      const dx = this.player.x - e.x;
      const dz = this.player.z - e.z;
      const dl = Math.hypot(dx, dz) || 1;
      e.chargeDx = dx / dl;
      e.chargeDz = dz / dl;
      this.hooks.sfx("dash", { pitch: 0.4, vol: 0.8 });
    } else {
      e.state = "cast";
      e.stateT = 0.55;
      this.hooks.sfx("shoot", { pitch: 0.45, vol: 0.35 });
    }
  }

  private endBossPattern(e: Enemy, cd: number): void {
    e.pattern = null;
    e.attackCd = cd;
    e.state = "idle";
    e.patternT = 0;
    e.patternStep = 0;
    e.patternSub = 0;
  }

  private updateBossPattern(e: Enemy, dt: number, fireMul: number, yawToPlayer: number, dx: number, dz: number): void {
    const p = this.player;
    const phase = e.phase;
    e.patternT += dt;
    const pt = e.patternT;
    const aim = Math.atan2(p.x - e.x, p.z - e.z);
    void dx;
    void dz;

    switch (e.pattern) {
      case "ring": {
        const bursts = 2 + phase;
        const count = 12 + phase * 2;
        const interval = 0.34 / fireMul;
        if (pt >= e.patternNext && e.patternStep < bursts) {
          const off = e.patternSub * 0.21;
          this.fireRing(e.x, e.z, count, 4.5 + 0.35 * phase, e.bulletDmg, off, e.bulletColor, 0.3);
          if (phase >= 3) this.fireRing(e.x, e.z, count, 5.4, e.bulletDmg, off + Math.PI / count, e.bulletColor, 0.26);
          e.patternStep++;
          e.patternSub++;
          e.patternNext += interval;
          this.hooks.sfx("shoot", { pitch: 0.55, vol: 0.5 });
        }
        if (e.patternStep >= bursts && pt >= e.patternNext + 0.22) this.endBossPattern(e, 1.05 - 0.12 * phase);
        break;
      }
      case "fan": {
        const volleys = 3;
        const interval = 0.3 / fireMul;
        if (pt >= e.patternNext && e.patternStep < volleys) {
          const count = 4 + phase;
          this.fireFan(e.x, e.z, aim, count, 0.66, 7.2 + 0.3 * phase, e.bulletDmg, e.bulletColor, 0.3);
          e.patternStep++;
          e.patternNext += interval;
          this.hooks.sfx("shoot", { pitch: 0.75, vol: 0.5 });
        }
        if (e.patternStep >= volleys && pt >= e.patternNext + 0.24) this.endBossPattern(e, 0.95);
        break;
      }
      case "spiral": {
        const duration = 2.5 + 0.25 * phase;
        const interval = 0.07 / fireMul;
        const arms = 1 + phase; // 2..4 arms
        const dirn = e.patternIndex % 2 === 0 ? 1 : -1;
        while (pt >= e.patternNext && e.patternNext < duration) {
          const base = e.patternNext * 3.3 * dirn;
          for (let a = 0; a < arms; a++) {
            const ang = base + (a * TAU) / arms;
            this.fireBullet(e.x, e.z, ang, 4.3 + 0.25 * phase, e.bulletDmg, e.bulletColor, 0.29);
          }
          e.patternNext += interval;
        }
        if (pt > duration + 0.3) this.endBossPattern(e, 1.0);
        break;
      }
      case "gaps": {
        const waves = 3;
        const interval = 0.44 / fireMul;
        if (pt >= e.patternNext && e.patternStep < waves) {
          const count = 22 + phase * 2;
          const gapCount = phase >= 3 ? 3 : 2;
          const gapHalf = phase === 1 ? 0.36 : phase === 2 ? 0.3 : 0.26;
          const center = yawToPlayer + 0.4 + e.patternStep * 0.5;
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * TAU + e.patternSub * 0.08;
            let inGap = false;
            for (let g = 0; g < gapCount; g++) {
              const gc = center + (g * TAU) / gapCount;
              if (Math.abs(wrapAngle(ang - gc)) < gapHalf) {
                inGap = true;
                break;
              }
            }
            if (!inGap) this.fireBullet(e.x, e.z, ang, 5.0 + 0.3 * phase, e.bulletDmg, e.bulletColor, 0.3);
          }
          e.patternStep++;
          e.patternSub++;
          e.patternNext += interval;
          this.hooks.sfx("shoot", { pitch: 0.5, vol: 0.5 });
        }
        if (e.patternStep >= waves && pt >= e.patternNext + 0.24) this.endBossPattern(e, 0.9);
        break;
      }
      case "cleave": {
        // The Butcher: three tight volleys of fast blade-lines sweeping across the arena.
        const volleys = 3;
        const interval = 0.2 / fireMul;
        if (pt >= e.patternNext && e.patternStep < volleys) {
          const side = (e.patternStep - 1) * 0.22;
          const count = 6 + phase;
          this.fireFan(e.x, e.z, aim + side, count, 0.3, 8.4 + 0.4 * phase, e.bulletDmg, e.bulletColor, 0.24);
          e.patternStep++;
          e.patternNext += interval;
          this.hooks.sfx("shootHeavy", { pitch: 0.8, vol: 0.45 });
          this.shake = Math.max(this.shake, 0.12);
        }
        if (e.patternStep >= volleys && pt >= e.patternNext + 0.3) this.endBossPattern(e, 0.85);
        break;
      }
      case "devour": {
        // The Glutton: swallows nearby bullets and spits them back as a heavy ring + fan.
        const pulses = 2;
        const interval = 0.55 / fireMul;
        if (pt >= e.patternNext && e.patternStep < pulses) {
          if (e.patternStep === 0) {
            let eaten = 0;
            for (const b of this.bullets) {
              if (b.dead) continue;
              if (dist2(b.x, b.z, e.x, e.z) < 9 * 9) {
                b.dead = true;
                eaten++;
                this.addParticle({ x: b.x, y: 0.6, z: b.z, vx: (e.x - b.x) * 2.2, vy: 0.8, vz: (e.z - b.z) * 2.2, size: b.size * 0.6, life: 0.35, color: b.color, glow: 0.9, gravity: 0, drag: 1, kind: "spark", settle: false, hex: 0 });
              }
            }
            this.pushText(e.x, 3.8, e.z, "DEVOUR!", "#a6ff3a", "md");
            this.flash = Math.max(this.flash, 0.18);
            this.flashColor = [0.4, 0.9, 0.25];
            this.fireRing(e.x, e.z, 20 + phase * 3, 5.6 + 0.25 * phase, e.bulletDmg, this.rng.range(0, TAU), e.bulletColor, 0.3);
            if (eaten > 0) this.fireFan(e.x, e.z, aim, 5 + phase, 0.7, 7.6, e.bulletDmg, e.bulletColor, 0.26);
          } else {
            this.fireFan(e.x, e.z, aim, 6 + phase, 0.8, 7.8, e.bulletDmg, e.bulletColor, 0.26);
            this.fireRing(e.x, e.z, 14 + phase * 2, 5.0, e.bulletDmg, this.rng.range(0, TAU), e.bulletColor, 0.28);
          }
          e.patternStep++;
          e.patternNext += interval;
          this.hooks.sfx("shootHeavy", { pitch: 0.5, vol: 0.5 });
        }
        if (e.patternStep >= pulses && pt >= e.patternNext + 0.3) this.endBossPattern(e, 1.0);
        break;
      }
      case "mirror": {
        // The Crowned: two counter-rotating spirals, one in boss colour and one in act accent.
        const duration = 2.4 + 0.25 * phase;
        const interval = 0.08 / fireMul;
        const arms = 1 + phase;
        while (pt >= e.patternNext && e.patternNext < duration) {
          const t = e.patternNext;
          for (let a = 0; a < arms; a++) {
            const base = (a * TAU) / arms;
            this.fireBullet(e.x, e.z, base + t * 3.2, 4.4 + 0.22 * phase, e.bulletDmg, e.bulletColor, 0.28);
            this.fireBullet(e.x, e.z, -base - t * 3.2 + 0.4, 4.4 + 0.22 * phase, e.bulletDmg, this.act.accent, 0.28);
          }
          e.patternNext += interval;
        }
        if (pt > duration + 0.3) this.endBossPattern(e, 1.0);
        break;
      }
      default:
        this.endBossPattern(e, 0.8);
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Bullets & projectiles
  // -------------------------------------------------------------------------

  fireBullet(x: number, z: number, yaw: number, speed: number, dmg: number, color: RGB, size = 0.3, kind: EBullet["kind"] = "orb"): void {
    if (this.bullets.length >= MAX_BULLETS) return;
    speed *= 1 + 0.05 * Math.min(4, Math.max(0, this.run.torment));
    const b = this.bulletPool.pop() ?? { x: 0, z: 0, vx: 0, vz: 0, r: 0, dmg: 0, life: 10, age: 0, size, color, spin: 0, dead: false, kind };
    b.x = x;
    b.z = z;
    b.vx = Math.sin(yaw) * speed;
    b.vz = Math.cos(yaw) * speed;
    b.r = size * 0.42;
    b.dmg = dmg;
    b.life = 10;
    b.age = 0;
    b.size = size;
    b.color = color;
    b.spin = this.rng.range(0, TAU);
    b.dead = false;
    b.kind = kind;
    this.bullets.push(b);
  }

  fireRing(x: number, z: number, count: number, speed: number, dmg: number, offset: number, color: RGB, size = 0.3): void {
    for (let i = 0; i < count; i++) {
      this.fireBullet(x, z, offset + (i / count) * TAU, speed, dmg, color, size);
    }
  }

  fireFan(x: number, z: number, yaw: number, count: number, spread: number, speed: number, dmg: number, color: RGB, size = 0.3): void {
    if (count <= 1) {
      this.fireBullet(x, z, yaw, speed, dmg, color, size);
      return;
    }
    for (let i = 0; i < count; i++) {
      const off = (i / (count - 1) - 0.5) * spread;
      this.fireBullet(x, z, yaw + off, speed, dmg, color, size);
    }
  }

  private clearBullets(withParticles: boolean): void {
    if (withParticles) {
      const step = Math.max(1, Math.floor(this.bullets.length / 60));
      for (let i = 0; i < this.bullets.length; i += step) {
        const b = this.bullets[i];
        if (b.dead) continue;
        this.addParticle({
          x: b.x,
          y: 0.55,
          z: b.z,
          vx: this.rng.signed() * 1.5,
          vy: this.rng.range(0.5, 2),
          vz: this.rng.signed() * 1.5,
          size: b.size * 0.6,
          life: this.rng.range(0.25, 0.5),
          color: b.color,
          glow: 0.8,
          gravity: 2,
          drag: 2,
          kind: "spark",
          settle: false,
          hex: 0,
        });
      }
    }
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      b.dead = true;
      this.bulletPool.push(b);
    }
    this.bullets.length = 0;
  }

  private updateBullets(dt: number, timeScale: number): void {
    const p = this.player;
    const pAlive = p.alive && this.phase !== "dead";
    const hitR = PLAYER_HIT_R + 0.06;
    for (const b of this.bullets) {
      if (b.dead) continue;
      const sdt = dt * timeScale;
      b.x += b.vx * sdt;
      b.z += b.vz * sdt;
      b.age += sdt;
      if (b.age > b.life) {
        b.dead = true;
        continue;
      }
      // Walls
      if (Math.abs(b.x) > ARENA_X + 0.35 || Math.abs(b.z) > ARENA_Z + 0.35) {
        b.dead = true;
        continue;
      }
      if (pointBlocked(b.x, b.z, b.r, this.obstacles)) {
        b.dead = true;
        this.burstParticles(b.x, 0.55, b.z, 3, b.color, 0.6);
        continue;
      }
      if (pAlive && timeScale > 0.5) {
        const rr = hitR + b.r;
        if (dist2(b.x, b.z, p.x, p.z) < rr * rr) {
          b.dead = true;
          this.damagePlayer(b.dmg, b.x, b.z);
          this.burstParticles(b.x, 0.55, b.z, 5, b.color, 0.9);
        }
      }
    }
    compactDead(this.bullets, this.bulletPool);
  }

  private updateShots(dt: number): void {
    const p = this.player;
    for (const s of this.shots) {
      if (s.dead) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.dead = true;
        continue;
      }
      if (s.homing > 0) {
        const target = this.nearestEnemy(s.x, s.z, 7.5, true);
        if (target) {
          const speed = Math.hypot(s.vx, s.vz);
          const cur = Math.atan2(s.vx, s.vz);
          const want = Math.atan2(target.x - s.x, target.z - s.z);
          const diff = wrapAngle(want - cur);
          const turn = clamp(diff, -s.homing * dt, s.homing * dt);
          const na = cur + turn;
          s.vx = Math.sin(na) * speed;
          s.vz = Math.cos(na) * speed;
        }
      }
      s.x += s.vx * dt;
      s.z += s.vz * dt;

      if (Math.abs(s.x) > ARENA_X + 0.45 || Math.abs(s.z) > ARENA_Z + 0.45) {
        s.dead = true;
        continue;
      }
      if (pointBlocked(s.x, s.z, s.r * 0.6, this.obstacles)) {
        s.dead = true;
        this.burstParticles(s.x, 0.65, s.z, 3, s.color, 0.6);
        continue;
      }

      // Trail
      s.trailT -= dt;
      if (s.trailT <= 0) {
        s.trailT = 0.028;
        this.addParticle({
          x: s.x,
          y: 0.65,
          z: s.z,
          vx: 0,
          vy: 0.2,
          vz: 0,
          size: s.size * 0.55,
          life: 0.14,
          color: s.color,
          glow: 0.6,
          gravity: 0,
          drag: 0,
          kind: "trail",
          settle: false,
          hex: 0,
        });
      }

      for (const e of this.enemies) {
        if (e.dead || e.state === "spawning" || e.state === "dying") continue;
        if (s.hitIds.includes(e.id)) continue;
        const rr = e.r + s.r;
        if (dist2(s.x, s.z, e.x, e.z) > rr * rr) continue;
        const dl = Math.hypot(s.vx, s.vz) || 1;
        const nx = s.vx / dl;
        const nz = s.vz / dl;
        s.hitIds.push(e.id);
        let dmg = s.dmg;
        if (s.execute && e.hp / e.maxHp < 0.35) dmg *= 1.8;
        this.dealDamage(e, dmg, s.crit, s.knockback, nx, nz, true, s);
        s.pierce--;
        if (s.pierce < 0) {
          s.dead = true;
          break;
        }
      }
    }
    compactDead(this.shots, this.shotPool);
    void p;
  }

  // -------------------------------------------------------------------------
  // Damage, death, drops
  // -------------------------------------------------------------------------

  private dealDamage(e: Enemy, amount: number, crit: boolean, knockback: number, nx: number, nz: number, fromPlayer: boolean, shot: Shot | null = null): void {
    if (e.dead || e.state === "spawning" || e.state === "dying") return;
    let dmg = amount;
    if (e.mod === "armored") dmg *= 0.7;
    if (e.hexT > 0) dmg *= 1.22;
    if (fromPlayer && shot && this.hasPerk("point_blank") && dist2(e.x, e.z, this.player.x, this.player.z) <= 2.5 * 2.5) dmg *= 1.35;
    e.hp -= dmg;
    e.hitFlash = 1;
    // Signature weapon riders.
    if (shot) {
      if (shot.hex && e.hp > 0) e.hexT = 2.5;
      if (shot.stun && !e.isBoss) {
        e.stunT = Math.max(e.stunT, 0.55);
        if (e.state === "windup" || e.state === "charge") {
          e.state = "idle";
          e.stateT = 0;
        }
      }
    }
    this.run.stats.damageDealt += dmg;
    if (fromPlayer) {
      const kb = e.isBoss ? 0 : e.kind === "brute" ? 0.35 : 1;
      e.vx += nx * knockback * kb;
      e.vz += nz * knockback * kb;
      // Lifesteal
      if (this.stats.lifesteal > 0) {
        const p = this.player;
        p.hp = Math.min(p.maxHp, p.hp + dmg * this.stats.lifesteal);
      }
    }
    // Hit feedback
    const hx = e.x - nx * e.r * 0.5;
    const hz = e.z - nz * e.r * 0.5;
    this.burstParticles(hx, 1.0, hz, crit ? 6 : 3, crit ? rgb(0xffe9a0) : rgb(0xff9a7a), crit ? 1 : 0.6, nx, nz);
    if (crit) this.addDecal(e.x + this.rng.signed() * 0.3, e.z + this.rng.signed() * 0.3, this.rng.range(0.2, 0.4), 0x6e0d16);
    this.pushText(e.x + this.rng.signed() * 0.25, e.r * 1.8 + 0.8, e.z, `${Math.max(1, Math.round(dmg))}${crit ? "!" : ""}`, crit ? "#ffe27a" : "#ffffff", crit ? "md" : "sm");
    this.hooks.sfx(crit ? "crit" : "hit", { pitch: e.isBoss ? 0.65 : this.rng.range(0.9, 1.15), vol: crit ? 0.9 : 0.6 });
    if (crit) this.hooks.rumble(0.3, 0.25, 60);
    if (crit && fromPlayer && shot && this.hasPerk("crit_shard")) this.fireCritShards(e.x, e.z);
    if (crit && fromPlayer && this.hasPerk("crit_heal") && this.critHealCd <= 0 && this.player.alive) {
      this.critHealCd = 0.12;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
    }

    if (e.hp <= 0) this.killEnemy(e, nx, nz, !!shot?.bonusAsh);
  }

  private killEnemy(e: Enemy, nx: number, nz: number, bonusAsh = false): void {
    if (e.state === "dying" || e.dead) return;
    const p = this.player;
    e.hp = 0;

    if (e.isBoss) {
      e.state = "dying";
      e.stateT = 1.7;
      this.clearBullets(true);
      this.hazards = [];
      this.shake = 1.4;
      this.flash = 0.95;
      this.flashColor = [1, 0.75, 0.45];
      this.hitstop = 0.16;
      this.hooks.sfx("bossDie");
      this.hooks.rumble(1, 1, 600);
      const pal = this.act.boss.palette;
      this.spawnGore(e.x, e.z, 70, pal.body, 1.7);
      this.spawnGore(e.x, e.z, 40, pal.accent, 1.5);
      this.spawnGore(e.x, e.z, 30, pal.glow, 1.3);
      for (let i = 0; i < 6; i++) {
        this.addDecal(e.x + this.rng.range(-2.4, 2.4), e.z + this.rng.range(-1.6, 1.6), this.rng.range(0.8, 1.6), BLOOD_HEXES[i % BLOOD_HEXES.length]);
      }
      this.pushText(e.x, 4.2, e.z, "SLAIN", "#ffd24a", "lg");
      this.addXp(e.xp);
      this.run.stats.kills++;
      // Drop a shower of Ash cubes and a couple of hearts.
      for (let i = 0; i < 10; i++) this.dropPickup(e.x + this.rng.range(-1.2, 1.2), e.z + this.rng.range(-1.2, 1.2), "ash", 4 + this.act.id);
      for (let i = 0; i < 2; i++) this.dropPickup(e.x + this.rng.range(-1.4, 1.4), e.z + this.rng.range(-1.4, 1.4), "heart", Math.max(6, Math.round(this.player.maxHp * 0.1)));
      return;
    }

    e.dead = true;
    this.run.stats.kills++;
    const tint = this.enemyTintHex(e);
    const goreCount = e.kind === "brute" ? 30 : e.kind === "wisp" ? 14 : 16;
    this.spawnGore(e.x, e.z, Math.round(goreCount * (e.elite ? 1.6 : 1)), e.kind === "wisp" ? this.act.tints.wisp : tint, e.kind === "brute" ? 1.35 : 1);
    const splats = e.kind === "brute" ? 4 : 2;
    for (let i = 0; i < splats; i++) {
      this.addDecal(e.x + this.rng.range(-0.7, 0.7), e.z + this.rng.range(-0.7, 0.7), this.rng.range(0.3, e.kind === "brute" ? 1.0 : 0.65), BLOOD_HEXES[this.rng.int(0, BLOOD_HEXES.length - 1)]);
    }
    this.shake = Math.max(this.shake, e.kind === "brute" ? 0.55 : e.elite ? 0.45 : 0.18);
    if (e.kind === "brute") this.hitstop = Math.max(this.hitstop, 0.045);
    this.hooks.sfx("kill", { pitch: e.kind === "brute" ? 0.65 : e.kind === "wisp" ? 1.4 : this.rng.range(0.9, 1.15), vol: e.elite ? 0.95 : 0.75 });
    if (e.elite) {
      this.flash = Math.max(this.flash, 0.25);
      this.flashColor = [1, 0.75, 0.35];
      this.hooks.rumble(0.5, 0.4, 130);
    }

    // Volatile elite: death ring.
    if (e.mod === "volatile") {
      this.fireRing(e.x, e.z, 10, 5.2, e.bulletDmg > 0 ? e.bulletDmg : e.dmg * 0.7, this.rng.range(0, TAU), e.bulletColor, 0.3);
      this.hooks.sfx("explosion", { vol: 0.45 });
      this.explosionBurst(e.x, 0.9, e.z, 12, rgb(this.act.boss.palette.glow), 1.0);
    }

    // Drops
    const tax = this.hasMod("tax");
    const ashCount = this.rng.int(e.ashMin, e.ashMax) + (tax ? 2 : 0) + (bonusAsh ? 1 : 0);
    for (let i = 0; i < ashCount; i++) {
      const ang = this.rng.range(0, TAU);
      const sp = this.rng.range(0.6, 2.4);
      this.dropPickup(e.x, e.z, "ash", e.elite ? 2 : 1, Math.sin(ang) * sp, Math.cos(ang) * sp);
    }
    if (this.rng.chance(e.heartChance)) {
      const heal = Math.max(5, Math.round(p.maxHp * 0.06 * (tax ? 0.5 : 1)));
      this.dropPickup(e.x, e.z, "heart", heal);
    }

    // On-kill effects
    if (this.stats.healOnKill > 0 && p.alive) {
      p.hp = Math.min(p.maxHp, p.hp + this.stats.healOnKill);
    }
    this.killCounter++;
    this.killStreak++;
    this.killStreakT = 2.2;
    const streakMarks: Record<number, string> = { 10: "MASSACRE!", 20: "BLOODBATH!", 35: "CARNAGE!", 50: "HELL UNLEASHED!" };
    const mark = streakMarks[this.killStreak];
    if (mark) {
      this.pushText(p.x, 3.0, p.z, `×${this.killStreak} ${mark}`, "#ffb347", "lg");
      this.flash = Math.max(this.flash, 0.2);
      this.flashColor = [1, 0.55, 0.2];
      this.hooks.sfx("levelup", { vol: 0.45, pitch: 1.35 });
    }
    if (this.hasPerk("kill_frenzy") && this.killCounter % 10 === 0) {
      this.frenzyT = 4;
      this.pushText(p.x, 2.6, p.z, "BLOOD RUSH!", "#ffd24a", "md");
      this.hooks.sfx("levelup", { vol: 0.4, pitch: 1.25 });
    }
    if (this.hasPerk("hex_burst") && e.hexT > 0 && this.hexBurstDepth < 3) {
      this.hexBurstDepth++;
      const dmg = this.weaponSpec().damage * this.stats.damageMult * 0.5;
      for (const other of this.enemies) {
        if (other === e || other.dead || other.state === "spawning" || other.state === "dying") continue;
        const d2 = dist2(e.x, e.z, other.x, other.z);
        if (d2 > 2.4 * 2.4) continue;
        const d = Math.sqrt(d2) || 1;
        this.dealDamage(other, dmg, false, 1.2, (other.x - e.x) / d, (other.z - e.z) / d, true, null);
      }
      this.explosionBurst(e.x, 0.8, e.z, 14, rgb(0xc77bff), 1.0);
      this.spawnFx("vfx_hex_burst", e.x, e.z, 0.45, 0.1);
      this.addDecal(e.x, e.z, 0.6, 0x4a1a6a);
      this.hooks.sfx("explosion", { vol: 0.3, pitch: 1.4 });
      this.hexBurstDepth--;
    }
    // Survival objective: kills charge the purge meter.
    if (this.survival && this.phase === "fighting") {
      this.purge++;
      if (this.purge >= this.purgeGoal) {
        this.purge = 0;
        this.triggerPurge();
      }
    }
    this.addXp(e.xp);
  }

  private enemyTintHex(e: Enemy): number {
    switch (e.kind) {
      case "grunt":
        return this.act.tints.grunt;
      case "spitter":
        return this.act.tints.spitter;
      case "brute":
        return this.act.tints.brute;
      case "wisp":
        return this.act.tints.wisp;
      default:
        return this.act.boss.palette.body;
    }
  }

  private dropPickup(x: number, z: number, kind: "ash" | "heart", value: number, vx = 0, vz = 0): void {
    const pk = this.pickupPool.pop() ?? { x: 0, z: 0, vx: 0, vz: 0, kind, value: 1, age: 0, dead: false };
    pk.x = clamp(x, -ARENA_X, ARENA_X);
    pk.z = clamp(z, -ARENA_Z, ARENA_Z);
    pk.vx = vx;
    pk.vz = vz;
    pk.kind = kind;
    pk.value = value;
    pk.age = this.rng.range(0, 3);
    pk.dead = false;
    this.pickups.push(pk);
  }

  private updatePickups(dt: number, magnetAll: boolean): void {
    const p = this.player;
    const radius = this.stats.pickupRadius;
    for (const pk of this.pickups) {
      if (pk.dead) continue;
      pk.age += dt;
      // Scatter velocity decays
      pk.x += pk.vx * dt;
      pk.z += pk.vz * dt;
      pk.vx = damp(pk.vx, 0, 5, dt);
      pk.vz = damp(pk.vz, 0, 5, dt);
      pk.x = clamp(pk.x, -ARENA_X, ARENA_X);
      pk.z = clamp(pk.z, -ARENA_Z, ARENA_Z);
      const d = dist(pk.x, pk.z, p.x, p.z);
      const magnet = magnetAll || this.phase === "cleared" || d < radius;
      if (magnet && p.alive) {
        const pull = (magnetAll ? 16 : 9) + Math.max(0, radius - d) * 2.5;
        const dx = p.x - pk.x;
        const dz = p.z - pk.z;
        const dl = d || 1;
        pk.x += (dx / dl) * pull * dt;
        pk.z += (dz / dl) * pull * dt;
      }
      if (d < 0.55 && p.alive) {
        pk.dead = true;
        if (pk.kind === "ash") {
          const gained = Math.max(1, Math.round(pk.value * this.stats.ashMult * (this.hasPerk("rich_soil") ? 1.25 : 1)));
          this.run.ash += gained;
          this.run.stats.ashEarned += gained;
          this.hooks.sfx("coin", { pitch: 0.95 + Math.min(0.5, (pk.age % 1) * 0.4), vol: 0.5 });
        } else {
          const heal = Math.min(Math.round(pk.value * (this.hasPerk("rich_soil") ? 1.5 : 1)), p.maxHp - p.hp);
          if (heal > 0) {
            p.hp = Math.min(p.maxHp, p.hp + heal);
            this.pushText(p.x, 2.0, p.z, `+${Math.round(heal)}`, "#74e08a", "sm");
            this.hooks.sfx("heal", { vol: 0.6 });
          }
          for (let i = 0; i < 5; i++) {
            this.addParticle({
              x: p.x + this.rng.signed() * 0.3,
              y: 0.5 + this.rng.range(0, 0.5),
              z: p.z + this.rng.signed() * 0.3,
              vx: this.rng.signed() * 0.6,
              vy: this.rng.range(1, 2.2),
              vz: this.rng.signed() * 0.6,
              size: this.rng.range(0.05, 0.1),
              life: 0.5,
              color: rgb(0xff4d6a),
              glow: 0.8,
              gravity: 0,
              drag: 1,
              kind: "spark",
              settle: false,
              hex: 0,
            });
          }
        }
      }
    }
    compactDead(this.pickups, this.pickupPool);
  }

  private addXp(amount: number): void {
    const run = this.run;
    // Roguelike has no XP and no levels: the Heel only changes through items.
    if (run.mode === "roguelike") return;
    run.xp += Math.round(amount * this.stats.xpMult);
    let leveled = 0;
    while (run.level < MAX_LEVEL && run.xp >= xpToNext(run.level)) {
      run.xp -= xpToNext(run.level);
      run.level++;
      // Once every attribute is maxed there is nothing to spend a point on; do not create a
      // dangling point that would trap the mandatory level-up modal.
      if (ATTRS.some((a) => run.baseAttrs[a] < ATTR_MAX)) run.attrPoints++;
      leveled++;
    }
    if (run.level >= MAX_LEVEL) run.xp = 0;
    if (leveled > 0) {
      this.refreshStats();
      const p = this.player;
      if (p.alive) {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.15 * leveled));
        this.pushText(p.x, 2.5, p.z, leveled > 1 ? `LEVEL UP! +${leveled}` : "LEVEL UP!", "#ffd24a", "lg");
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          this.addParticle({
            x: p.x + Math.sin(a) * 0.3,
            y: 0.4,
            z: p.z + Math.cos(a) * 0.3,
            vx: Math.sin(a) * 2.2,
            vy: this.rng.range(1.5, 3.5),
            vz: Math.cos(a) * 2.2,
            size: this.rng.range(0.06, 0.12),
            life: 0.6,
            color: rgb(0xffd24a),
            glow: 1,
            gravity: 2,
            drag: 2,
            kind: "spark",
            settle: false,
            hex: 0,
          });
        }
      }
      this.hooks.sfx("levelup");
      this.hooks.rumble(0.35, 0.3, 120);
      this.hooks.onLevelUp?.(leveled);
    }
  }

  // -------------------------------------------------------------------------
  // Hazards (Ember Rain)
  // -------------------------------------------------------------------------

  private updateHazards(dt: number): void {
    if (this.hasMod("ember_rain") && this.phase === "fighting" && this.player.alive) {
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        this.hazardTimer = 0.68 - Math.min(0.16, this.depth * 0.015);
        const p = this.player;
        const x = clamp(p.x + p.vx * 0.35 + this.rng.range(-0.9, 0.9), -ARENA_X + 0.8, ARENA_X - 0.8);
        const z = clamp(p.z + p.vz * 0.35 + this.rng.range(-0.9, 0.9), -ARENA_Z + 0.8, ARENA_Z - 0.8);
        this.hazards.push({ x, z, t: 0.88, dur: 0.88, exploded: false, gone: 0 });
      }
    }
    const sc = scaleFor(this.act.id, this.depth, this.run.torment);
    for (const h of this.hazards) {
      if (!h.exploded) {
        h.t -= dt;
        if (h.t <= 0) {
          h.exploded = true;
          h.gone = 0.25;
          const dmg = 8 * sc.dmg * (this.hasMod("glass") ? 1.25 : 1);
          const off = this.rng.range(0, TAU);
          this.fireRing(h.x, h.z, 8, 4.7, dmg, off, rgb(0xff8a2a), 0.3);
          this.explosionBurst(h.x, 0.5, h.z, 12, rgb(0xff8a2a), 1.0);
          this.shake = Math.max(this.shake, 0.16);
          this.hooks.sfx("explosion", { vol: 0.28, pitch: 1.4 });
        }
      } else {
        h.gone -= dt;
      }
    }
    if (this.hazards.some((h) => h.exploded && h.gone <= 0)) this.hazards = this.hazards.filter((h) => !(h.exploded && h.gone <= 0));
  }

  // -------------------------------------------------------------------------
  // Cleared / portal
  // -------------------------------------------------------------------------

  private enterCleared(): void {
    this.phase = "cleared";
    this.portal.active = true;
    this.portal.t = 0;
    this.clearBullets(true);
    this.hazards = [];
    this.banner = {
      text: this.bossEncounter ? "WARDEN SLAIN" : "SURVIVED",
      sub: "The gate is open — step into it",
      color: "#74e08a",
      t: 2.4,
      maxT: 2.4,
    };
    this.hooks.sfx("portal");
  }

  // -------------------------------------------------------------------------
  // Particles, decals, texts
  // -------------------------------------------------------------------------

  addParticle(p: Omit<Particle, "dead" | "maxLife">): void {
    if (this.particles.length >= MAX_PARTICLES) {
      // Overwrite the oldest active particle in place (ring): zero allocations, no shifting.
      const idx = this.particleRing % MAX_PARTICLES;
      this.particleRing = (this.particleRing + 1) % MAX_PARTICLES;
      const t = this.particles[idx];
      t.x = p.x;
      t.y = p.y;
      t.z = p.z;
      t.vx = p.vx;
      t.vy = p.vy;
      t.vz = p.vz;
      t.size = p.size;
      t.life = p.life;
      t.maxLife = p.life;
      t.color = p.color;
      t.glow = p.glow;
      t.gravity = p.gravity;
      t.drag = p.drag;
      t.kind = p.kind;
      t.settle = p.settle;
      t.hex = p.hex;
      t.dead = false;
      return;
    }
    const t = this.particlePool.pop() ?? { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.1, life: 0.5, maxLife: 0.5, color: p.color, glow: 0, gravity: 0, drag: 0, kind: p.kind, settle: false, hex: 0, dead: false };
    t.x = p.x;
    t.y = p.y;
    t.z = p.z;
    t.vx = p.vx;
    t.vy = p.vy;
    t.vz = p.vz;
    t.size = p.size;
    t.life = p.life;
    t.maxLife = p.life;
    t.color = p.color;
    t.glow = p.glow;
    t.gravity = p.gravity;
    t.drag = p.drag;
    t.kind = p.kind;
    t.settle = p.settle;
    t.hex = p.hex;
    t.dead = false;
    this.particles.push(t);
  }

  private burstParticles(x: number, y: number, z: number, count: number, color: RGB, force: number, biasX = 0, biasZ = 0): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, TAU);
      const sp = this.rng.range(1.2, 4.2) * force;
      this.addParticle({
        x,
        y,
        z,
        vx: Math.sin(a) * sp + biasX * 2.5,
        vy: this.rng.range(0.6, 3.2) * force,
        vz: Math.cos(a) * sp + biasZ * 2.5,
        size: this.rng.range(0.05, 0.11) * (0.8 + force * 0.4),
        life: this.rng.range(0.15, 0.38),
        color,
        glow: 0.8,
        gravity: 8,
        drag: 2.2,
        kind: "spark",
        settle: false,
        hex: 0,
      });
    }
  }

  private explosionBurst(x: number, y: number, z: number, count: number, color: RGB, force: number): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, TAU);
      const sp = this.rng.range(2, 7) * force;
      this.addParticle({
        x,
        y,
        z,
        vx: Math.sin(a) * sp,
        vy: this.rng.range(1, 5) * force,
        vz: Math.cos(a) * sp,
        size: this.rng.range(0.08, 0.18) * force,
        life: this.rng.range(0.25, 0.55),
        color,
        glow: 1,
        gravity: 7,
        drag: 1.8,
        kind: "spark",
        settle: false,
        hex: 0,
      });
    }
  }

  private spawnDust(x: number, z: number, count: number, hex: number): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, TAU);
      this.addParticle({
        x: x + this.rng.signed() * 0.2,
        y: 0.15,
        z: z + this.rng.signed() * 0.2,
        vx: Math.sin(a) * this.rng.range(0.5, 2.2),
        vy: this.rng.range(0.3, 1.2),
        vz: Math.cos(a) * this.rng.range(0.5, 2.2),
        size: this.rng.range(0.08, 0.16),
        life: this.rng.range(0.3, 0.6),
        color: shadeHex(hex, 0.9),
        glow: 0,
        gravity: 0,
        drag: 2.5,
        kind: "dust",
        settle: false,
        hex,
      });
    }
  }

  private addTrail(x: number, z: number, hex: number): void {
    this.addParticle({
      x,
      y: 0.75,
      z,
      vx: 0,
      vy: 0.2,
      vz: 0,
      size: 0.34,
      life: 0.22,
      color: shadeHex(hex, 1.1),
      glow: 0.45,
      gravity: 0,
      drag: 0,
      kind: "trail",
      settle: false,
      hex,
    });
  }

  private spawnGore(x: number, z: number, count: number, hex: number, force: number): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, TAU);
      const sp = this.rng.range(1.4, 5.6) * force;
      const size = this.rng.range(0.07, 0.2) * (0.8 + force * 0.25);
      this.addParticle({
        x: x + this.rng.signed() * 0.25,
        y: 0.5 + this.rng.range(0, 0.7),
        z: z + this.rng.signed() * 0.25,
        vx: Math.sin(a) * sp,
        vy: this.rng.range(2.2, 6.2) * force,
        vz: Math.cos(a) * sp,
        size,
        life: this.rng.range(0.55, 1.15),
        color: shadeHex(hex, this.rng.range(0.7, 1.05)),
        glow: 0,
        gravity: 17,
        drag: 0.9,
        kind: "gore",
        settle: true,
        hex,
      });
    }
  }

  private spawnBloodSpray(x: number, z: number, dx: number, dz: number, count: number, hex: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(dx, dz) + this.rng.range(-0.7, 0.7);
      const sp = this.rng.range(1.2, 4.8);
      this.addParticle({
        x,
        y: 0.8,
        z,
        vx: Math.sin(a) * sp,
        vy: this.rng.range(1.2, 3.6),
        vz: Math.cos(a) * sp,
        size: this.rng.range(0.05, 0.12),
        life: this.rng.range(0.35, 0.7),
        color: shadeHex(hex, this.rng.range(0.75, 1.0)),
        glow: 0,
        gravity: 16,
        drag: 1,
        kind: "gore",
        settle: true,
        hex,
      });
    }
  }

  private addDecal(x: number, z: number, size: number, hex: number): void {
    const d: Decal = { x, z, size, yaw: this.rng.range(0, TAU), color: shadeHex(hex, this.rng.range(0.85, 1.1)), age: 0 };
    if (this.decals.length < MAX_DECALS) this.decals.push(d);
    else {
      this.decals[this.decalIdx % MAX_DECALS] = d;
      this.decalIdx++;
    }
  }

  private addGib(x: number, z: number, size: number, hex: number): void {
    const g: Gib = { x, z, size, yaw: this.rng.range(0, TAU), hex, color: shadeHex(hex, this.rng.range(0.75, 1.05)) };
    if (this.gibs.length < MAX_GIBS) this.gibs.push(g);
    else {
      this.gibs[this.gibIdx % MAX_GIBS] = g;
      this.gibIdx++;
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (p.dead) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.dead = true;
        if (p.settle && p.kind === "gore") {
          this.addDecal(clamp(p.x, -12.4, 12.4), clamp(p.z, -7.4, 7.4), Math.max(0.14, p.size * 2.2), p.hex);
          if (this.rng.chance(0.16)) this.addGib(clamp(p.x, -12.4, 12.4), clamp(p.z, -7.4, 7.4), p.size, p.hex);
        }
        continue;
      }
      p.vy -= p.gravity * dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      if (p.kind === "dust" || p.kind === "trail") p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const floor = p.size * 0.5 + 0.02;
      if (p.y < floor) {
        p.y = floor;
        if (p.gravity > 0) {
          p.vy = -p.vy * 0.32;
          p.vx *= 0.6;
          p.vz *= 0.6;
          if (Math.abs(p.vy) < 0.6) {
            p.vy = 0;
            p.gravity = 0;
          }
        } else {
          p.vy = 0;
        }
      }
    }
    compactDead(this.particles, this.particlePool);
  }

  pushText(x: number, y: number, z: number, text: string, color: string, size: TextFloat["size"] = "sm"): void {
    const jitterX = size === "sm" ? this.rng.range(-0.15, 0.15) : 0;
    const life = size === "lg" ? 1.6 : size === "md" ? 1.15 : 0.75;
    if (this.texts.length >= MAX_TEXTS) {
      const idx = this.textRing % MAX_TEXTS;
      this.textRing = (this.textRing + 1) % MAX_TEXTS;
      const t = this.texts[idx];
      t.x = x + jitterX;
      t.y = y;
      t.z = z;
      t.text = text;
      t.color = color;
      t.age = 0;
      t.life = life;
      t.size = size;
      return;
    }
    const t = this.textPool.pop() ?? { x: 0, y: 0, z: 0, text: "", color: "#fff", age: 0, life: 1, size: "sm" };
    t.x = x + jitterX;
    t.y = y;
    t.z = z;
    t.text = text;
    t.color = color;
    t.age = 0;
    t.life = life;
    t.size = size;
    this.texts.push(t);
  }

  private updateTexts(dt: number): void {
    let w = 0;
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      t.age += dt;
      t.y += dt * (t.size === "sm" ? 1.4 : 0.8);
      if (t.age >= t.life) {
        this.textPool.push(t);
      } else {
        if (w !== i) this.texts[w] = t;
        w++;
      }
    }
    this.texts.length = w;
  }

  // -------------------------------------------------------------------------
  // Camera & rendering
  // -------------------------------------------------------------------------

  getCamera(aspect: number, shakeEnabled: boolean): Camera {
    const fov = (34 * Math.PI) / 180;
    // Fit roughly 23 world units across on 16:9, zooming out on narrower screens.
    let d = 37.0 / aspect;
    d = clamp(d, 21.0, 44);
    const pitch = (50 * Math.PI) / 180;
    const tx = clamp(this.player.x * 0.55, -3.4, 3.4);
    const tz = 0.2 + clamp(this.player.z * 0.5, -2.2, 2.2);
    let sx = 0;
    let sy = 0;
    if (shakeEnabled && this.shake > 0.001) {
      const t = this.time * 55;
      sx = (Math.sin(t * 1.7) + Math.sin(t * 3.1 + 1.3) * 0.5) * this.shake * 0.32;
      sy = Math.cos(t * 2.3 + 0.4) * this.shake * 0.26;
    }
    const eye: Vec3 = [tx + sx, Math.sin(pitch) * d, tz + Math.cos(pitch) * d + sy];
    const target: Vec3 = [tx + sx * 0.55, 0.4, tz + sy * 0.45];
    return { eye, target, fov };
  }

  fillScene(r: CubeRenderer, _renderTime: number): void {
    const t = this.time;
    // Static geometry (floor, walls, obstacles) comes from the build-time baked binary pack when available,
    // otherwise it is captured once per room at runtime (same code path, same result).
    if (!this.shellData) {
      const packed = assets.getShell(this.act.id, this.layout);
      if (packed) {
        this.shellData = packed;
        this.shellSource = "binary";
      } else {
        this.shellData = r.capture((rr) => models.drawArenaShell(rr, this.act, this.layout, this.obstacles));
        this.shellSource = "runtime";
      }
    }
    r.appendRaw(this.shellData);
    models.drawArenaDynamic(r, this.act, this.obstacles, t);
    models.drawDecals(r, this.decals, this.gibs);
    models.drawHazards(r, this.hazards, t);
    if (this.portal.active) models.drawPortal(r, this.portal.x, this.portal.z, this.portal.t, t, this.act);
    models.drawPickups(r, this.pickups, t);
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.state === "spawning") {
        models.drawSpawnTelegraph(r, e.x, e.z, e.r, e.spawnT, e.isBoss, t, this.act);
        continue;
      }
      models.drawEnemy(r, e, this.act, t);
      if (e.isBoss && e.state === "cast") {
        models.drawCastTelegraph(r, e.x, e.z, e.pattern, e.stateT, 0.55, t, e.r);
      }
      if (e.state === "windup") {
        models.drawChargeTelegraph(r, e.x, e.z, e.chargeDx, e.chargeDz, e.isBoss ? 7.5 : 4.8, e.stateT, e.isBoss ? 0.9 : 0.8, t, e.r);
      }
    }
    if (this.player.alive) {
      models.drawPlayer(r, this.player, this.charDef, this.run.equipment, this.weaponSpec(), t, this.stats);
    }
    if (this.bloodRushActive) {
      models.drawVfx(r, "vfx_frenzy", this.player.x, this.player.z, (t % 1.4) / 1.4, 0.04);
    }
    for (const f of this.fx) {
      models.drawVfx(r, f.id, f.x, f.z, f.t / f.dur, f.y);
    }
    models.drawShots(r, this.shots, t);
    models.drawBullets(r, this.bullets, t);
    models.drawParticles(r, this.particles);
  }

  // -------------------------------------------------------------------------
  // Dev helpers (used by the in-game dev console)
  // -------------------------------------------------------------------------

  devKillAll(): number {
    let n = 0;
    for (const e of this.enemies) {
      if (e.dead || e.state === "spawning" || e.state === "dying") continue;
      n++;
      if (e.isBoss) {
        // Skip the death throes in dev mode.
        this.clearBullets(false);
        e.dead = true;
        this.addXp(e.xp);
        this.run.stats.kills++;
        if (this.bossRef === e) this.bossRef = null;
        this.enterCleared();
      } else {
        this.killEnemy(e, 0, 1);
      }
    }
    return n;
  }

  /** Finishes the survival timer immediately (the next simulation step purges the pack). */
  devSkipWave(): void {
    if (!this.survival) return;
    this.timeLeft = Math.min(this.timeLeft, 0.02);
  }

  get bloodRushActive(): boolean {
    return this.frenzyT > 0;
  }

  /** Rapid-kill streak for the HUD rampage indicator. */
  get streakInfo(): { kills: number; remaining: number } {
    return { kills: this.killStreak, remaining: this.killStreakT };
  }

  private spawnFx(id: string, x: number, z: number, dur: number, y = 0): void {
    this.fx.push({ id, x, z, t: 0, dur, y });
  }

  /** Re-reads run perks (used after the dev console grants a perk mid-run). */
  refreshPerks(): void {
    this.perkSet = new Set(this.run.perks);
  }

  /** Dev helper: set the remaining survival time in seconds. */
  devSetTimer(seconds: number): void {
    if (!this.survival) return;
    this.timeLeft = clamp(seconds, 0.02, 3600);
  }

  devForceClear(): void {
    if (this.phase === "cleared" || this.phase === "done") return;
    this.clearBullets(true);
    this.enemies = [];
    if (this.bossRef) {
      this.bossRef.dead = true;
      this.bossRef = null;
    }
    this.enterCleared();
  }

  devSpawn(kind: EnemyKind, elite = false): Enemy {
    const pos = this.findSpawnPos(3.0);
    return this.spawnEnemy(kind, pos.x, pos.z, { elite, delay: 0 });
  }

  devClearBullets(): number {
    const n = this.bullets.length;
    this.clearBullets(true);
    return n;
  }

  devAddXp(amount: number): void {
    this.addXp(amount);
  }

  devKillPlayer(): void {
    this.god = false;
    const p = this.player;
    if (!p.alive) return;
    p.iframes = 0;
    p.dashT = 0;
    p.hp = 1;
    this.killPlayer();
  }

  devDamageAll(amount: number): void {
    for (const e of this.enemies) {
      if (e.dead || e.state === "spawning" || e.state === "dying") continue;
      this.dealDamage(e, amount, false, 0, 0, 0, false);
    }
  }

  /** Debug/test helper: current squad orders (commander name → members and their orders). */
  get squadInfo(): { commanders: number; members: number; orders: Record<string, number> } {
    const orders: Record<string, number> = {};
    let commanders = 0;
    let members = 0;
    for (const e of this.enemies) {
      if (e.rank >= 3) commanders++;
      if (e.commanderId !== null) {
        members++;
        orders[e.order] = (orders[e.order] ?? 0) + 1;
      }
    }
    return { commanders, members, orders };
  }

  /** Survival timer info for the HUD (null in boss rooms). */
  get survivalInfo(): { timeLeft: number; duration: number; intensity: number; urgent: boolean; purge: number; purgeGoal: number } | null {
    if (!this.survival) return null;
    return {
      timeLeft: Math.max(0, this.timeLeft),
      duration: this.surviveDuration,
      intensity: this.packIntensity(),
      urgent: this.timeLeft <= 10,
      purge: this.purge,
      purgeGoal: Math.max(1, this.purgeGoal),
    };
  }

  get boss(): Enemy | null {
    return this.bossRef && !this.bossRef.dead ? this.bossRef : null;
  }

  roomModifierDef() {
    return this.modifiers[0] ? ROOM_MODIFIERS[this.modifiers[0]] : null;
  }

  /** Used by the HUD for the room status label ("SURVIVE 0:47" or "WARDEN"). */
  get roomLabel(): string {
    if (this.bossEncounter) return "WARDEN";
    return `SURVIVE ${formatClock(this.timeLeft)}`;
  }

  /** "boss health bar" support. */
  get bossHealth(): { name: string; hp: number; max: number; phase: number } | null {
    const b = this.boss;
    if (!b) return null;
    return { name: b.name, hp: Math.max(0, b.hp), max: b.maxHp, phase: b.phase };
  }
}

export { ELITE_MODS, FINAL_ACT };
export type { Equipment };

# HELLCUBE full-game autoplay report

- **Date:** 2026-12-24 18:43 (local)
- **Mode:** campaign · **Character:** preacher · **Timescale:** 1.0×
- **Driver:** automated standard gamepad bot (`tests/fullgame_bot.js`) through the normal Input layer + real DOM clicks
- **Wall-clock:** 539.8 s
- **Verdict:** PASS — automated logic/audio/visual-state checks (not a human playtest)

> This is automated evidence, not a person playing. Feel, fun and audio mix still need human play.

## Checks

| Check | Result | Detail |
|---|---|---|
| reached victory screen | PASS | victory |
| no console/page errors during full run | PASS |  |
| visited combat, reward and victory screens (other node types listed in summary) | PASS | {'title': 1, 'hub': 1, 'map': 24, 'combat': 14, 'reward': 14, 'event': 2, 'rest': 4, 'shop': 1, 'victory': 1} |
| bosses defeated across acts (campaign: 3) | PASS | 3 |
| level-ups opened the mandatory modal and spent points | PASS | levelups=18 spent=18 left=0 |
| observed player/enemy animations and VFX | PASS | flags={'walk': True, 'dash': True, 'shoot_kick': True, 'spawning_telegraph': True, 'boss_pattern': True, 'boss_cast_telegraph': True, 'particles': True, 'decals': True, 'floaters': True, 'hazards': False} |
| baked audio pack loaded and unlocked | PASS | mode=pack decoded=28 ctx=running |
| combat/UI sound events fired | PASS | names=['bossDie', 'bossRoar', 'buy', 'click', 'coin', 'confirm', 'crit', 'dash', 'equip', 'explosion', 'heal', 'hellfire', 'hit', 'hurt', 'kill', 'levelup', 'portal', 'shoot', 'shootHeavy'] |
| music track changed with game state | PASS | ['title', 'hub', 'combat', 'boss', 'combat', 'boss', 'combat', 'boss', 'hub'] |
| no run-breaking errors recorded | PASS |  |

## Run summary

```json
{
  "elapsed_s": 539.8,
  "deaths": 0,
  "rooms": 14,
  "nodes": {
    "battle": 9,
    "event": 2,
    "elite": 2,
    "rest": 4,
    "boss": 3,
    "treasure": 3,
    "shop": 1
  },
  "rewards": 14,
  "perks_taken": 6,
  "levelups": 18,
  "attr_spent": 18,
  "max_enemies_on_screen": 171,
  "max_bullets_on_screen": 409,
  "bosses": 3,
  "boss_patterns_observed": [
    "charge",
    "devour",
    "fan",
    "gaps",
    "mirror",
    "ring",
    "spiral"
  ],
  "anim_flags": {
    "walk": true,
    "dash": true,
    "shoot_kick": true,
    "spawning_telegraph": true,
    "boss_pattern": true,
    "boss_cast_telegraph": true,
    "particles": true,
    "decals": true,
    "floaters": true,
    "hazards": false
  },
  "final_run": {
    "mode": "campaign",
    "act": 3,
    "depth": 8,
    "level": 19,
    "ash": 4203,
    "perks": [
      "crit_shard",
      "kill_frenzy",
      "hex_burst",
      "dash_shock",
      "rich_soil",
      "crit_heal",
      "bulwark",
      "point_blank"
    ],
    "relics": 0,
    "bag": 6,
    "stats": {
      "kills": 1976,
      "rooms": 24,
      "time": 340.5675000000444,
      "ashEarned": 4244,
      "damageDealt": 219952.08814793025
    },
    "hp": 404,
    "maxHp": 404,
    "attrPoints": 0,
    "secondWindUsed": false
  },
  "final_campaign": {
    "name": "Fullbot",
    "level": 19,
    "ash": 4203,
    "torment": 1,
    "unlockedAct": 3,
    "baseAttrs": {
      "might": 15,
      "vitality": 15,
      "agility": 11,
      "guile": 5
    },
    "stats": {
      "runs": 1,
      "wins": 1,
      "kills": 1976,
      "deaths": 0,
      "bestDepth": 24,
      "totalAsh": 4244
    },
    "equipment": {
      "weapon": {
        "uid": "it_my2358gk_r_fi5m",
        "defId": "sermon",
        "baseName": "Sermon",
        "name": "Wretched Sermon \u2726",
        "slot": "weapon",
        "rarity": "cursed",
        "ilvl": 11,
        "icon": "sermon",
        "weapon": {
          "archetype": "sermon",
          "perk": "Hexed: enemies hit are marked for 2.5s and take +22% damage from every source.",
          "special": "hex_mark",
          "damage": 39.04603315200001,
          "rate": 3,
          "speed": 17,
          "count": 3,
          "spread": 0.26,
          "pierce": 0,
          "life": 1.7,
          "size": 0.17,
          "homing": 5,
          "knockback": 0.1,
          "heavy": false,
          "color": [
            0.7803921568627451,
            0.4823529411764706,
            1
          ]
        },
        "mods": {
          "moveSpeedPct": 0.009999999999999995,
          "attrs": {
            "might": 2
          }
        },
        "blurb": "Three drifting hex-cubes that preach to the same congregation: whatever is in front of you.",
        "value": 414
      },
      "armor": {
        "uid": "it_my238vbp_1e_gy47",
        "defId": "harness",
        "baseName": "Hook Harness",
        "name": "Damned Hook Harness",
        "slot": "armor",
        "rarity": "cursed",
        "ilvl": 22,
        "icon": "harness",
        "weapon": null,
        "mods": {
          "damagePct": 0.0815,
          "armor": 0.04889999999999999,
          "attrs": {
            "might": 2,
            "agility": 2
          },
          "dashCdPct": -0.07,
          "maxHpPct": -0.1
        },
        "blurb": "A frame of meat hooks that turns every swing into a statement.",
        "value": 594
      },
      "trinket": {
        "uid": "it_my2373au_14_13fb",
        "defId": "heart",
        "baseName": "Pickled Heart",
        "name": "Damned Pickled Heart",
        "slot": "trinket",
        "rarity": "cursed",
        "ilvl": 18,
        "icon": "heart",
        "weapon": null,
        "mods": {
          "maxHpPct": 0.1208,
          "lifesteal": 0.0151,
          "attrs": {
            "vitality": 2,
            "might": 1
          },
          "fireRatePct": 0.1,
          "armor": -0.04
        },
        "blurb": "It still beats when you get close to dying. Rude little thing.",
        "value": 504
      }
    }
  },
  "audio": {
    "mode": "pack",
    "decoded": 28,
    "total": 28,
    "track": "hub",
    "bufferMusic": "music_hub",
    "ctx": "running"
  },
  "audio_tracks_seen": [
    "title",
    "hub",
    "combat",
    "boss",
    "combat",
    "boss",
    "combat",
    "boss",
    "hub"
  ],
  "sfx_events": {
    "confirm": 80,
    "click": 34,
    "portal": 40,
    "shoot": 3624,
    "crit": 540,
    "hit": 3110,
    "kill": 1973,
    "coin": 3649,
    "levelup": 295,
    "equip": 46,
    "dash": 283,
    "hurt": 89,
    "bossRoar": 23,
    "explosion": 225,
    "heal": 34,
    "shootHeavy": 135,
    "bossDie": 3,
    "buy": 1,
    "hellfire": 3
  },
  "screens": {
    "title": 1,
    "hub": 1,
    "map": 24,
    "combat": 14,
    "reward": 14,
    "event": 2,
    "rest": 4,
    "shop": 1,
    "victory": 1
  },
  "screenshots": [
    "00-create.png",
    "01-first-combat.png",
    "02-levelup.png",
    "06-altar.png",
    "03-act1-boss.png",
    "03b-act1-boss-late.png",
    "04-act2.png",
    "05-shop.png",
    "03-act2-boss.png",
    "03b-act2-boss-late.png",
    "04-act3.png",
    "03-act3-boss.png",
    "03b-act3-boss-late.png",
    "08-victory.png"
  ],
  "heap_start": 16127314,
  "heap_end": 18686698,
  "errors": []
}
```

## Screenshots

- `production/qa/evidence/fullgame/00-create.png`
- `production/qa/evidence/fullgame/01-first-combat.png`
- `production/qa/evidence/fullgame/02-levelup.png`
- `production/qa/evidence/fullgame/06-altar.png`
- `production/qa/evidence/fullgame/03-act1-boss.png`
- `production/qa/evidence/fullgame/03b-act1-boss-late.png`
- `production/qa/evidence/fullgame/04-act2.png`
- `production/qa/evidence/fullgame/05-shop.png`
- `production/qa/evidence/fullgame/03-act2-boss.png`
- `production/qa/evidence/fullgame/03b-act2-boss-late.png`
- `production/qa/evidence/fullgame/04-act3.png`
- `production/qa/evidence/fullgame/03-act3-boss.png`
- `production/qa/evidence/fullgame/03b-act3-boss-late.png`
- `production/qa/evidence/fullgame/08-victory.png`


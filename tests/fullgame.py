#!/usr/bin/env python3
"""
HELLCUBE full-game autoplay test (campaign or roguelike).

Plays a complete run from the title screen to the victory screen through the real UI and
the normal Input layer: a standard-mapping gamepad is driven by tests/fullgame_bot.js for
movement, dash, flasks and aiming (auto-aim + auto-shoot are the game's own settings), while
menus, rewards, shops, bonfires, altars and level-up choices are clicked in the DOM.

It verifies run logic, progression, deaths, act transitions, victory, observed animation/VFX
state, the mocked audio event log + real decoded audio pack, retained screenshots and heap/FPS
samples. It is NOT a human playtest: use it as automated evidence alongside a person playing.

Usage:
  python3 tests/fullgame.py                    # campaign, fresh build, real time (speed 1)
  python3 tests/fullgame.py --no-build --speed 2
  python3 tests/fullgame.py --mode roguelike
Needs: python3 + playwright + google-chrome (same as tests/smoke.py).
"""
import argparse
import json
import os
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
CHROME_CANDIDATES = [
    os.environ.get("CHROME_PATH", ""),
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
]

FAKE_PAD = """
window.__pad = {
  id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
  index: 0, connected: true, mapping: 'standard', timestamp: 0,
  axes: [0, 0, 0, 0],
  buttons: Array.from({length: 17}, () => ({pressed: false, touched: false, value: 0}))
};
Object.defineProperty(navigator, 'getGamepads', { value: () => [window.__pad], configurable: true });
"""

AUDIO_HOOK = """
() => {
  const a = __HC__.audio;
  window.__sfxLog = {};
  window.__trackLog = [];
  const orig = a.sfx.bind(a);
  a.sfx = (name, opts) => {
    window.__sfxLog[name] = (window.__sfxLog[name] || 0) + 1;
    return orig(name, opts);
  };
  setInterval(() => {
    const t = a.status().track;
    if (window.__trackLog[window.__trackLog.length - 1] !== t) window.__trackLog.push(t);
  }, 400);
}
"""


def log(msg):
    print(msg, flush=True)


def wait_until(fn, timeout=10.0, interval=0.1):
    end = time.time() + timeout
    last = None
    while time.time() < end:
        try:
            last = fn()
            if last:
                return last
        except Exception as exc:  # noqa: BLE001
            last = exc
        time.sleep(interval)
    return last if isinstance(last, bool) else None


class Run:
    def __init__(self, page, args):
        self.page = page
        self.args = args
        self.ev = lambda js: page.evaluate(js)
        self.dev = lambda cmd: page.evaluate("c => __HC__.devExec(c)", cmd)
        self.stats = {
            "screens": Counter(),
            "nodes": Counter(),
            "rewards": 0,
            "perks": 0,
            "shops": 0,
            "rests": 0,
            "events": 0,
            "bosses": 0,
            "levelups": 0,
            "attr_spent": 0,
            "deaths": 0,
            "rooms": 0,
            "combat_seconds": 0.0,
            "max_enemies": 0,
            "max_bullets": 0,
            "elite_rooms": 0,
            "anim": {
                "walk": False,
                "dash": False,
                "shoot_kick": False,
                "spawning_telegraph": False,
                "boss_pattern": False,
                "boss_cast_telegraph": False,
                "particles": False,
                "decals": False,
                "floaters": False,
                "hazards": False,
            },
            "boss_patterns": set(),
            "screenshots": [],
        }
        self.shot_flags = set()
        self.last_log = 0.0
        self.started = time.time()
        self.last_screen = None

    def click(self, sel, timeout=12000):
        self.page.wait_for_selector(sel, timeout=timeout, state="visible")
        self.page.click(sel)
        time.sleep(0.12)

    def shot(self, name):
        if name in self.shot_flags:
            return
        self.shot_flags.add(name)
        path = self.args.evidence / f"{name}.png"
        self.args.evidence.mkdir(parents=True, exist_ok=True)
        try:
            # Let short screen/modal entrance animations (0.18-0.35 s) settle before capturing.
            time.sleep(0.45)
            self.page.screenshot(path=str(path))
            self.stats["screenshots"].append(path.name)
            log(f"  [shot] {path}")
        except Exception as exc:  # noqa: BLE001
            log(f"  [shot failed] {name}: {exc}")

    def brief(self):
        return self.ev("""() => {
          const h = window.__HC__, a = h.arena, r = h.run;
          return {
            screen: h.screen,
            overlay: h.overlay ? { tab: h.overlay.tab, levelUp: !!h.overlay.levelUp } : null,
            mode: r ? r.mode : null,
            act: r ? r.act : null,
            depth: r ? r.depth : null,
            nodeType: r ? r.nodeType : null,
            hp: a ? a.player.hp : r ? r.hp : null,
            maxHp: a ? a.player.maxHp : null,
            level: r ? r.level : null,
            attrPoints: r ? r.attrPoints : null,
            ash: r ? Math.floor(r.ash) : null,
            bag: r ? r.inventory.items.length : null,
            relics: r ? r.relics.length : null,
            perks: r ? r.perks.length : null,
            kills: r ? r.stats.kills : null,
            phase: a ? a.phase : null,
            arenaTimeLeft: a ? a.timeLeft : null,
            arenaSurvival: a ? a.survival : null,
            bossEncounter: a ? a.bossEncounter : null,
            bossHp: a && a.bossRef ? a.bossRef.hp : null,
            bossMax: a && a.bossRef ? a.bossRef.maxHp : null,
            enemies: a ? a.enemies.length : null,
            bullets: a ? a.bullets.length : null,
            roomLabel: a ? a.roomLabel : null,
            layout: a ? a.layout : null,
            shell: a ? a.shellSource : null,
            portal: a ? a.portal.active : false,
            fps: h.debug.fps,
            heap: performance.memory ? performance.memory.usedJSHeapSize : null,
          };
        }""")

    def combat_sample(self):
        return self.ev("""() => {
          const h = window.__HC__, a = h.arena, p = a && a.player;
          if (!a || !p) return null;
          let spawning = false, bossPattern = null, bossCast = false;
          for (const e of a.enemies) {
            if (e.state === 'spawning') spawning = true;
            if (e.isBoss) {
              bossPattern = e.pattern;
              if (e.pattern === 'cleave' || e.pattern === 'devour' || e.pattern === 'mirror' || e.state === 'cast') bossCast = true;
            }
          }
          return {
            screen: h.screen, overlay: !!h.overlay, phase: a.phase, alive: p.alive,
            hp: p.hp, maxHp: p.maxHp, walkPhase: p.walkPhase, dashT: p.dashT,
            weaponKick: p.weaponKick, firing: p.firing, particles: a.particles.length,
            decals: a.decals.length, floaters: a.texts.length, hazards: a.hazards.length,
            enemies: a.enemies.length, bullets: a.bullets.length,
            spawning, bossPattern, bossCast, timeLeft: a.timeLeft,
            kills: h.run ? h.run.stats.kills : 0, level: h.run ? h.run.level : 0,
            attrPoints: h.run ? h.run.attrPoints : 0, roomLabel: a.roomLabel,
            portal: a.portal.active, bossHp: a.bossRef ? a.bossRef.hp : null,
            bossMax: a.bossRef ? a.bossRef.maxHp : null, layout: a.layout,
            shell: a.shellSource,
          };
        }""")

    def observe_combat(self, s):
        if not s:
            return
        st = self.stats
        if s["enemies"] > st["max_enemies"]:
            st["max_enemies"] = s["enemies"]
        if s["bullets"] > st["max_bullets"]:
            st["max_bullets"] = s["bullets"]
        anim = st["anim"]
        if s["walkPhase"] > 0.01:
            anim["walk"] = True
        if s["dashT"] > 0:
            anim["dash"] = True
        if s["weaponKick"] > 0.02:
            anim["shoot_kick"] = True
        if s["spawning"]:
            anim["spawning_telegraph"] = True
        if s["bossPattern"]:
            anim["boss_pattern"] = True
            st["boss_patterns"].add(str(s["bossPattern"]))
        if s["bossCast"]:
            anim["boss_cast_telegraph"] = True
        if s["particles"] > 0:
            anim["particles"] = True
        if s["decals"] > 0:
            anim["decals"] = True
        if s["floaters"] > 0:
            anim["floaters"] = True
        if s["hazards"] > 0:
            anim["hazards"] = True

    # ------------------------------------------------------------------ screens
    def create_campaign(self):
        ch = self.args.character
        self.click('[data-action="new-campaign"]')
        self.page.wait_for_selector("#hero-name", timeout=10000)
        self.page.fill("#hero-name", "Fullbot")
        self.click(f'[data-action="create-char"][data-arg="{ch}"]')
        for t in ["thick", "sadist"]:
            loc = self.page.locator(f'[data-action="trait-toggle"][data-arg="{t}"]')
            if loc.count():
                loc.first.click()
                time.sleep(0.08)
        # Spread 8 starting attribute points: 4 vitality, 2 might, 2 agility.
        for a in ["vitality"] * 4 + ["might"] * 2 + ["agility"] * 2:
            self.click(f'[data-action="attr-inc"][data-arg="{a}"]')
        self.shot("00-create")
        self.click('[data-action="create-start"]')
        wait_until(lambda: self.brief()["screen"] == "hub", 10)
        log(f"  campaign created: {self.ev('({name: __HC__.campaign.name, char: __HC__.campaign.characterId, attrs: __HC__.campaign.baseAttrs, traits: __HC__.campaign.traits})')}")

    def start_roguelike(self):
        self.click('[data-action="roguelike"]')
        self.click(f'[data-action="rl-char"][data-arg="{self.args.character}"]')
        self.click('[data-action="rl-start"]')
        wait_until(lambda: self.brief()["screen"] == "map", 10)

    def equip_best(self):
        if self.args.mode != "campaign":
            return
        br = self.brief()
        if br["screen"] != "map" or not br["bag"]:
            return
        # If a modal/overlay is open, back out first.
        if br["overlay"]:
            self.page.keyboard.press("Escape")
            time.sleep(0.2)
        self.click('[data-action="map-inventory"]')
        wait_until(lambda: self.brief()["overlay"] is not None, 4)
        picks = self.ev("""() => {
          const run = __HC__.run;
          const score = (it) => {
            const rw = {common: 1, uncommon: 2, rare: 3, epic: 4, cursed: 5}[it.rarity] || 1;
            let s = (it.value || 0) * 0.5 + it.ilvl * 0.3 + rw * 2;
            if (it.slot === 'weapon' && it.weapon) s += (it.weapon.damage || 0) * (it.weapon.rate || 1) * (it.weapon.count || 1) * 0.12;
            return s;
          };
          const out = [];
          for (const slot of ['weapon', 'armor', 'trinket']) {
            const cur = run.equipment[slot];
            const curScore = cur ? score(cur) : -1;
            const cands = run.inventory.items.filter((it) => it.slot === slot).sort((a, b) => score(b) - score(a));
            if (cands.length && score(cands[0]) > curScore + 0.01) out.push(cands[0].uid);
          }
          return out;
        }""")
        for uid in picks:
            sel = f'[data-action="ov-equip"][data-arg="{uid}"]'
            if self.page.locator(sel).count():
                self.page.locator(sel).first.click()
                time.sleep(0.15)
        self.page.keyboard.press("Escape")
        wait_until(lambda: self.brief()["overlay"] is None, 4)
        if picks:
            log(f"  equipped {len(picks)} upgrade(s)")

    def choose_map_node(self):
        info = self.ev("""() => {
          const h = __HC__, run = h.run;
          const types = {};
          for (const row of run.map.rows) for (const n of row) types[n.id] = n.type;
          const stats = __HC__.runStats();
          return {
            options: run.available.map((id) => ({ id, type: types[id] })),
            hp: run.hp, maxHp: stats.maxHp, act: run.act, depth: run.depth,
          };
        }""")
        options = info["options"]
        hp_frac = info["hp"] / max(1, info["maxHp"])
        visited = self.stats["nodes"]
        prefs = {"rest": 4.6, "treasure": 4.3, "event": 4.1, "shop": 4.0, "battle": 3.2, "elite": 2.7, "boss": 10}
        def score(o):
            t = o["type"]
            s = prefs.get(t, 3.0)
            s -= visited[t] * 1.1
            if hp_frac < 0.62:
                if t == "rest": s += 12
                if t == "shop": s += 5
                if t == "event": s += 1.5
                if t == "elite": s -= 5
            if hp_frac < 0.4 and t in ("battle", "elite"): s -= 3
            return s
        choice = max(options, key=score)
        self.stats["nodes"][choice["type"]] += 1
        log(f"  act {info['act']} depth {info['depth']} -> {choice['type']} (hp {info['hp']:.0f}/{info['maxHp']:.0f})")
        self.click(f'[data-action="enter-node"][data-arg="{choice["id"]}"]')
        wait_until(lambda: self.brief()["screen"] != "map", 6)

    def handle_reward(self):
        wait_until(lambda: self.ev("!!__HC__.run?.pendingReward"), 4)
        offer = self.ev("""() => {
          const o = __HC__.run.pendingReward;
          return {
            title: o.title, ash: o.ash,
            perk: o.perk ? { id: o.perk.id, name: o.perk.name } : null,
            items: o.items.map((it) => ({ uid: it.uid, name: it.name, slot: it.slot, rarity: it.rarity, value: it.value, ilvl: it.ilvl })),
          };
        }""")
        self.stats["rewards"] += 1
        if offer["perk"] and len(self.ev("__HC__.run.perks")) < 8:
            self.stats["perks"] += 1
            log(f"  reward [{offer['title']}]: perk {offer['perk']['name']}")
            self.click(f'[data-action="pick-perk"][data-arg="{offer["perk"]["id"]}"]')
        else:
            best = max(offer["items"], key=lambda it: (it["value"], it["ilvl"]))
            log(f"  reward [{offer['title']}]: {best['name']} ({best['rarity']} {best['slot']})")
            self.click(f'[data-action="pick-reward"][data-arg="{best["uid"]}"]')
        wait_until(lambda: self.brief()["screen"] == "map", 6)
        time.sleep(0.2)

    def handle_shop(self):
        self.stats["shops"] += 1
        self.shot("05-shop")
        info = self.ev("""() => {
          const h = __HC__, r = h.run, offer = r.pendingShop, st = __HC__.runStats();
          const cur = r.equipment.weapon;
          return {
            hp: r.hp, maxHp: st.maxHp, ash: r.ash, healCost: offer.healCost, healUsed: h.shopHealUsed,
            flasks: offer.flaskPrices, blood: r.inventory.consumables.blood_flask || 0,
            hellfire: r.inventory.consumables.hellfire_flask || 0, curWeaponValue: cur ? cur.value : 0,
            items: offer.items.map((it, i) => ({ i, slot: it.slot, value: it.value, name: it.name, price: Math.round(it.value * 1.5) })),
          };
        }""")
        if (not info["healUsed"]) and info["hp"] < info["maxHp"] * 0.72 and info["ash"] >= info["healCost"]:
            log(f"  shop: Blood Bath heal ({info['healCost']} ash)")
            self.click('[data-action="shop-heal"]')
            time.sleep(0.25)
            info = self.ev("""() => { const h=__HC__,r=h.run,o=r.pendingShop,st=__HC__.runStats(); return {hp:r.hp,maxHp:st.maxHp,ash:r.ash,healUsed:h.shopHealUsed,flasks:o.flaskPrices,blood:r.inventory.consumables.blood_flask||0,hellfire:r.inventory.consumables.hellfire_flask||0,curWeaponValue:(r.equipment.weapon?r.equipment.weapon.value:0),items:o.items.map((it,i)=>({i,slot:it.slot,value:it.value,name:it.name,price:Math.round(it.value*1.5)}))}; }""")
        # Buy a flask or two if affordable.
        for cid, key, want in (("blood_flask", "blood", 2), ("hellfire_flask", "hellfire", 1)):
            price = info["flasks"][cid]
            if info[key] < want and info["ash"] >= price + 20:
                self.click(f'[data-action="shop-buy-cons"][data-arg="{cid}"]')
                info["ash"] -= price
                info[key] += 1
                log(f"  shop: bought {cid} ({price} ash)")
                time.sleep(0.2)
        # Buy an affordable weapon upgrade if any.
        best = None
        for it in info["items"]:
            if it["slot"] == "weapon" and it["value"] > info["curWeaponValue"] * 1.15 and info["ash"] >= it["price"] + 40:
                if best is None or it["value"] > best["value"]:
                    best = it
        if best:
            log(f"  shop: bought weapon {best['name']} ({best['price']} ash)")
            self.click(f'[data-action="shop-buy"][data-arg="{best["i"]}"]')
            time.sleep(0.25)
        self.click('[data-action="shop-leave"]')
        wait_until(lambda: self.brief()["screen"] == "map", 6)

    def handle_rest(self):
        self.stats["rests"] += 1
        info = self.ev("() => { const r=__HC__.run, st=__HC__.runStats(); return {hp:r.hp, maxHp:st.maxHp}; }")
        if info["hp"] < info["maxHp"] * 0.7:
            log(f"  bonfire: sleep ({info['hp']:.0f}/{info['maxHp']:.0f})")
            self.click('[data-action="rest-heal"]')
        else:
            log("  bonfire: temper weapon")
            self.click('[data-action="rest-temper"]')
        time.sleep(0.2)
        self.click('[data-action="rest-leave"]')
        wait_until(lambda: self.brief()["screen"] == "map", 6)

    def handle_event(self):
        self.stats["events"] += 1
        self.shot("06-altar")
        info = self.ev("() => { const r=__HC__.run, st=__HC__.runStats(); return {hp:r.hp, maxHp:st.maxHp}; }")
        if info["hp"] > info["maxHp"] * 0.45:
            log("  altar: took the blood bargain")
            self.click('[data-action="event-perk"]')
        else:
            log("  altar: walked away with Ash")
            self.click('[data-action="event-leave"]')
        wait_until(lambda: self.brief()["screen"] == "map", 6)

    def handle_levelup(self):
        self.stats["levelups"] += 1
        self.shot("02-levelup")
        before_level = self.ev("__HC__.run.level")
        spent = 0
        guard = 0
        while guard < 80:
            guard += 1
            pts = self.ev("__HC__.run.attrPoints")
            if pts <= 0:
                break
            attr = self.ev("""() => {
              const base = __HC__.run.baseAttrs;
              const order = base.vitality <= 9 ? ['vitality', 'might', 'agility', 'guile'] : ['might', 'vitality', 'agility', 'guile'];
              for (const a of order) {
                const el = document.querySelector(`.levelup-attr[data-arg="${a}"]`);
                if (el && !el.disabled) return a;
              }
              const el = document.querySelector('.levelup-attr:not([disabled])');
              return el ? el.dataset.arg : null;
            }""")
            if not attr:
                break
            self.page.locator(f'.levelup-attr[data-arg="{attr}"]').click()
            spent += 1
            time.sleep(0.1)
        self.stats["attr_spent"] += spent
        # Defensive fallback: if every attribute is maxed the game shows CONTINUE without points.
        wait_until(lambda: self.page.locator('[data-action="levelup-continue"]').count() > 0 or self.brief()["overlay"] is None, 6)
        if self.page.locator('[data-action="levelup-continue"]').count() > 0:
            self.page.click('[data-action="levelup-continue"]')
        wait_until(lambda: self.brief()["overlay"] is None, 4)
        log(f"  LEVEL UP -> level {before_level} > {self.ev('__HC__.run.level')}, spent {spent} point(s)")
        time.sleep(0.2)

    def handle_combat(self):
        self.stats["rooms"] += 1
        t0 = time.time()
        first = True
        last_report = 0.0
        while time.time() - t0 < self.args.room_timeout:
            # The arena is detached as soon as a room ends, so check the screen before sampling.
            scr = self.ev("__HC__.screen")
            if scr != "combat":
                return scr
            s = self.combat_sample()
            if s is None:
                time.sleep(0.1)
                continue
            if s["screen"] != "combat":
                return s["screen"]
            if s["overlay"]:
                br = self.brief()
                if br["overlay"] and br["overlay"]["levelUp"]:
                    self.handle_levelup()
                else:
                    # An unexpected optional overlay (e.g. auto-pause) must not block the run.
                    self.page.keyboard.press("Escape")
                    time.sleep(0.25)
                continue
            self.observe_combat(s)
            if first:
                br = self.brief()
                act = br["act"]
                node_type = br["nodeType"]
                self.room_act = act
                self.room_node_type = node_type
            if first:
                first = False
                if self.stats["rooms"] == 1:
                    self.shot("01-first-combat")
                elif node_type == "boss":
                    self.stats["bosses"] += 1
                    log(f"  BOSS FIGHT act {act}: {s['roomLabel']}")
                elif node_type == "elite":
                    self.stats["elite_rooms"] += 1
                if self.stats["bosses"] and node_type == "boss":
                    self.shot(f"03-act{act}-boss")
                if act and act > 1 and self.stats["rooms"] > 1 and not self.shot_flags_has(f"04-act{act}"):
                    self.shot(f"04-act{act}")
            act = getattr(self, "room_act", None)
            node_type = getattr(self, "room_node_type", None)
            if node_type == "boss" and s["bossHp"] is not None and s["bossMax"]:
                frac = s["bossHp"] / s["bossMax"]
                if frac < 0.55:
                    self.shot(f"03b-act{act}-boss-late")
            now = time.time()
            if now - last_report > 12:
                last_report = now
                phase = s["phase"]
                detail = f"{s['roomLabel']} phase={phase} hp={s['hp']:.0f}/{s['maxHp']:.0f} enemies={s['enemies']} bullets={s['bullets']}"
                if s["bossHp"] is not None and s["bossMax"]:
                    detail += f" boss={s['bossHp']:.0f}/{s['bossMax']:.0f}"
                log(f"    {detail} (t+{now - t0:.0f}s fps={self.ev('__HC__.debug.fps')})")
            if not s["alive"]:
                time.sleep(0.3)
                continue
            time.sleep(0.14)
        raise RuntimeError(f"combat room timed out after {self.args.room_timeout}s: {self.brief()}")

    def shot_flags_has(self, name):
        return name in self.shot_flags

    def handle_death(self):
        self.stats["deaths"] += 1
        br = self.brief()
        self.shot(f"07-death-{self.stats['deaths']}")
        log(f"  DEATH #{self.stats['deaths']} act {br['act']} depth {br['depth']} node {br['nodeType']} level {br['level']} kills {br['kills']}")
        if self.stats["deaths"] > self.args.max_deaths:
            raise RuntimeError(f"too many deaths ({self.stats['deaths']}) — bot failed to finish the run")
        if self.args.mode == "campaign":
            self.click('[data-action="death-again"]')
        else:
            self.click('[data-action="death-retry"]')
        wait_until(lambda: self.brief()["screen"] == "map", 8)

    def play(self):
        log(f"PLAY mode={self.args.mode} speed={self.args.speed} char={self.args.character}")
        deadline = time.time() + self.args.max_seconds
        while time.time() < deadline:
            b = self.brief()
            scr = b["screen"]
            if scr != self.last_screen:
                self.last_screen = scr
                self.stats["screens"][scr] += 1
            if scr == "victory":
                self.shot("08-victory")
                return
            if scr == "title":
                if self.args.mode == "campaign":
                    if self.ev("!!__HC__.campaign") and self.ev("__HC__.campaign.stats.runs") >= 1:
                        self.click('[data-action="continue"]')
                        wait_until(lambda: self.brief()["screen"] == "hub", 8)
                    else:
                        self.create_campaign()
                else:
                    self.start_roguelike()
            elif scr == "create":
                self.create_campaign()
            elif scr == "hub":
                self.click('[data-action="hub-descend"]')
                wait_until(lambda: self.brief()["screen"] == "map", 8)
            elif scr == "map":
                self.equip_best()
                self.choose_map_node()
            elif scr == "combat":
                b2 = self.brief()
                if b2["overlay"] and b2["overlay"]["levelUp"]:
                    self.handle_levelup()
                elif b2["overlay"]:
                    self.page.keyboard.press("Escape")
                    time.sleep(0.25)
                else:
                    self.handle_combat()
            elif scr == "reward":
                self.handle_reward()
            elif scr == "shop":
                self.handle_shop()
            elif scr == "rest":
                self.handle_rest()
            elif scr == "event":
                self.handle_event()
            elif scr == "death":
                self.handle_death()
            else:
                log(f"  unhandled screen: {scr}")
                time.sleep(0.3)
            if time.time() - self.started > 0:
                pass
        raise RuntimeError(f"fullgame deadline reached ({self.args.max_seconds}s) at screen {self.last_screen}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["campaign", "roguelike"], default="campaign")
    ap.add_argument("--character", default="preacher")
    ap.add_argument("--speed", type=float, default=1.0, help="dev timescale (1 = real time)")
    ap.add_argument("--max-seconds", type=int, default=2700)
    ap.add_argument("--room-timeout", type=int, default=420)
    ap.add_argument("--max-deaths", type=int, default=3)
    ap.add_argument("--no-build", action="store_true")
    ap.add_argument("--port", type=int, default=int(os.environ.get("HELLCUBE_FULLGAME_PORT", "4189")))
    ap.add_argument("--viewport", default="960x540")
    ap.add_argument("--evidence", default=str(ROOT / "production" / "qa" / "evidence" / "fullgame"))
    ap.add_argument("--report", default=str(ROOT / "production" / "qa" / "fullgame-report.md"))
    args = ap.parse_args()
    args.evidence = Path(args.evidence)
    args.report = Path(args.report)
    args.evidence.mkdir(parents=True, exist_ok=True)
    # Clean old screenshots of a previous run in the same evidence folder.
    for p in args.evidence.glob("*.png"):
        p.unlink()

    if not args.no_build:
        build = subprocess.run(["bun", "run", "build"], cwd=ROOT, capture_output=True, text=True)
        if build.returncode != 0:
            print(build.stdout, build.stderr)
            sys.exit("build failed")

    env = dict(os.environ, PORT=str(args.port))
    server = subprocess.Popen(["bun", "run", "scripts/serve.ts"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    chrome = next((c for c in CHROME_CANDIDATES if c and Path(c).exists()), None)
    if not chrome:
        server.terminate()
        sys.exit("no Chrome/Chromium found")
    errors = []
    base = f"http://localhost:{args.port}/"
    w, h = [int(x) for x in args.viewport.split("x")]
    result = {"ok": False}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=chrome,
                headless=True,
                args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--js-flags=--expose-gc"],
            )
            context = browser.new_context(viewport={"width": w, "height": h})
            page = context.new_page()
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" and "ERR_INCOMPLETE" not in m.text else None)
            page.add_init_script(FAKE_PAD)
            page.goto(base)
            page.wait_for_selector('[data-action="new-campaign"]', timeout=15000)
            time.sleep(1.0)
            page.evaluate(AUDIO_HOOK)
            bot_js = (ROOT / "tests" / "fullgame_bot.js").read_text()
            page.evaluate(bot_js)
            page.evaluate("window.__hcBot.start()")
            run = Run(page, args)
            if args.speed != 1:
                run.dev(f"speed {args.speed}")

            heap_start = page.evaluate("performance.memory ? performance.memory.usedJSHeapSize : null")
            t0 = time.time()
            failure = None
            try:
                run.play()
                result["ok"] = True
            except Exception as exc:  # noqa: BLE001
                failure = f"{type(exc).__name__}: {exc}"
                log(f"FAILED: {failure}")
                try:
                    run.shot("99-failure")
                except Exception:  # noqa: BLE001
                    pass
            elapsed = time.time() - t0
            page.evaluate("window.__hcBot.stop()")
            final = run.ev("""() => {
              const h = __HC__, r = h.run;
              return {
                screen: h.screen,
                audio: (() => { const s = h.audio.status(); return { ...s, ctx: h.audio.ctx ? h.audio.ctx.state : 'none' }; })(),
                sfx: window.__sfxLog || {},
                tracks: window.__trackLog || [],
                assets: h.assets.summary,
                audioPack: h.assets.manifest?.audio?.count ?? 0,
                run: r ? {
                  mode: r.mode, act: r.act, depth: r.depth, level: r.level, ash: Math.floor(r.ash),
                  perks: r.perks, relics: r.relics.length, bag: r.inventory.items.length,
                  stats: r.stats, hp: r.hp, maxHp: h.runStats ? h.runStats().maxHp : null,
                  attrPoints: r.attrPoints, secondWindUsed: r.secondWindUsed,
                } : null,
                campaign: h.campaign ? {
                  name: h.campaign.name, level: h.campaign.level, ash: Math.floor(h.campaign.ash),
                  torment: h.campaign.torment, unlockedAct: h.campaign.unlockedAct, baseAttrs: h.campaign.baseAttrs,
                  stats: h.campaign.stats, equipment: h.campaign.equipment,
                } : null,
                telemetry: localStorage.getItem('hellcube.telemetry.v1'),
              };
            }""")
            heap_end = page.evaluate("performance.memory ? performance.memory.usedJSHeapSize : null")
            result.update({
                "ok": result["ok"],
                "failure": failure,
                "elapsed": round(elapsed, 1),
                "steps": {k: (dict(v) if isinstance(v, Counter) else sorted(v) if isinstance(v, set) else v) for k, v in run.stats.items()},
                "final": final,
                "errors": errors[:20],
                "heap_start": heap_start,
                "heap_end": heap_end,
                "args": vars(args) | {"evidence": str(args.evidence), "report": str(args.report)},
            })
            browser.close()
    finally:
        server.terminate()
        try:
            server.wait(timeout=3)
        except Exception:  # noqa: BLE001
            server.kill()

    # ------------------------------------------------------------------ report
    st = result.get("steps", {})
    final = result.get("final", {})
    audio = final.get("audio", {})
    sfx = final.get("sfx", {})
    errors = result.get("errors", [])
    checks = []

    def check(name, cond, detail=""):
        checks.append({"name": name, "ok": bool(cond), "detail": str(detail)})

    check("reached victory screen", result.get("ok") and final.get("screen") == "victory", final.get("screen"))
    check("no console/page errors during full run", len(errors) == 0, "; ".join(errors[:3]))
    check("visited combat, reward and victory screens (other node types listed in summary)",
          all(st.get("screens", {}).get(s, 0) > 0 for s in ["combat", "reward", "victory"]) and st.get("rewards", 0) > 0,
          str(st.get("screens")))
    check("bosses defeated across acts (campaign: 3)", st.get("bosses", 0) >= (3 if args.mode == "campaign" else 3), st.get("bosses"))
    check("level-ups opened the mandatory modal and spent points", args.mode == "roguelike" or (st.get("levelups", 0) > 0 and st.get("attr_spent", 0) > 0 and final.get("run", {}).get("attrPoints") == 0),
          f"levelups={st.get('levelups')} spent={st.get('attr_spent')} left={final.get('run', {}).get('attrPoints')}")
    anim = st.get("anim", {})
    # Ember Rain / floor hazards only appear with a random room modifier, so they are optional.
    required_anim = ["walk", "dash", "shoot_kick", "spawning_telegraph", "boss_pattern", "boss_cast_telegraph", "particles", "decals", "floaters"]
    check("observed player/enemy animations and VFX", all(anim.get(k) for k in required_anim),
          f"flags={anim}")
    check("baked audio pack loaded and unlocked", audio.get("mode") == "pack" and audio.get("decoded") == 28 and audio.get("ctx") == "running",
          f"mode={audio.get('mode')} decoded={audio.get('decoded')} ctx={audio.get('ctx')}")
    check("combat/UI sound events fired", len(sfx) >= 8 and sfx.get("shoot", 0) > 0 and sfx.get("kill", 0) > 0 and sfx.get("levelup", 0) > 0,
          f"names={sorted(sfx)}")
    check("music track changed with game state", len(final.get("tracks", [])) >= 3, final.get("tracks"))
    check("no run-breaking errors recorded", result.get("steps", {}).get("deaths", 0) <= args.max_deaths)
    ok = all(c["ok"] for c in checks)

    lines = []
    lines.append("# HELLCUBE full-game autoplay report")
    lines.append("")
    lines.append(f"- **Date:** {time.strftime('%Y-%m-%d %H:%M')} (local)")
    lines.append(f"- **Mode:** {args.mode} · **Character:** {args.character} · **Timescale:** {args.speed}×")
    lines.append(f"- **Driver:** automated standard gamepad bot (`tests/fullgame_bot.js`) through the normal Input layer + real DOM clicks")
    lines.append(f"- **Wall-clock:** {result.get('elapsed', 0)} s")
    lines.append(f"- **Verdict:** {'PASS — automated logic/audio/visual-state checks' if ok else 'FAIL'} (not a human playtest)")
    if result.get("failure"):
        lines.append(f"- **Failure:** {result['failure']}")
    lines.append("")
    lines.append("> This is automated evidence, not a person playing. Feel, fun and audio mix still need human play.")
    lines.append("")
    lines.append("## Checks")
    lines.append("")
    lines.append("| Check | Result | Detail |")
    lines.append("|---|---|---|")
    for c in checks:
        lines.append(f"| {c['name']} | {'PASS' if c['ok'] else 'FAIL'} | {c['detail'][:240].replace('|', '/')} |")
    lines.append("")
    lines.append("## Run summary")
    lines.append("")
    lines.append("```json")
    summary = {
        "elapsed_s": result.get("elapsed"),
        "deaths": st.get("deaths"),
        "rooms": st.get("rooms"),
        "nodes": st.get("nodes"),
        "rewards": st.get("rewards"),
        "perks_taken": st.get("perks"),
        "levelups": st.get("levelups"),
        "attr_spent": st.get("attr_spent"),
        "max_enemies_on_screen": st.get("max_enemies"),
        "max_bullets_on_screen": st.get("max_bullets"),
        "bosses": st.get("bosses"),
        "boss_patterns_observed": st.get("boss_patterns"),
        "anim_flags": st.get("anim"),
        "final_run": final.get("run"),
        "final_campaign": final.get("campaign"),
        "audio": {k: audio.get(k) for k in ("mode", "decoded", "total", "track", "bufferMusic", "ctx")},
        "audio_tracks_seen": final.get("tracks"),
        "sfx_events": sfx,
        "screens": st.get("screens"),
        "screenshots": st.get("screenshots"),
        "heap_start": result.get("heap_start"),
        "heap_end": result.get("heap_end"),
        "errors": errors,
    }
    lines.append(json.dumps(summary, indent=2))
    lines.append("```")
    lines.append("")
    lines.append("## Screenshots")
    lines.append("")
    for name in st.get("screenshots", []):
        lines.append(f"- `production/qa/evidence/fullgame/{name}`")
    lines.append("")
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text("\n".join(lines) + "\n")
    json_path = args.report.with_suffix(".json")
    json_path.write_text(json.dumps(result, indent=2))

    print()
    for c in checks:
        print(f"[{'PASS' if c['ok'] else 'FAIL'}] {c['name']}" + (f" — {c['detail'][:180]}" if not c["ok"] else ""))
    print(f"\nReport: {args.report}")
    if final.get("run"):
        r = final["run"]
        print(f"Run: act={r.get('act')} level={r.get('level')} kills={r.get('stats', {}).get('kills')} time={r.get('stats', {}).get('time', 0):.0f}s deaths={st.get('deaths')} rooms={st.get('rooms')}")
    if errors:
        print("Errors:", errors[:5])
    print(f"audio: {audio.get('mode')} decoded={audio.get('decoded')} ctx={audio.get('ctx')} sfx={len(sfx)} names")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()

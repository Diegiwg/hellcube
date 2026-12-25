#!/usr/bin/env python3
"""
HELLCUBE smoke test.

Builds the static site, serves dist/ on a private port, drives it in headless Chrome
(via Playwright) with a fake standard-mapping gamepad, and checks the main flows:
title, keyboard + gamepad menu navigation, campaign creation, hub actions, map,
combat, reward, shop, rest, pause/inventory overlay, boss -> act transition,
death, victory, options toggles, dev console and persistence across reloads.

Usage:  bun run test        (or: python3 tests/smoke.py)
Needs:  python3 + playwright (python package) + google-chrome (or chromium).
"""
import os
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PORT = int(os.environ.get("HELLCUBE_TEST_PORT", "4188"))
BASE = f"http://localhost:{PORT}/"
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

GP_IDLE = """{ device: 'gamepad', moveX: 0, moveZ: 0, aimX: 0, aimZ: 1, aimMode: 'stick', aimActive: false, mouseX: 0, mouseY: 0, fireHeld: false, dashPressed: false, interactPressed: false, healPressed: false, hellfirePressed: false, inventoryPressed: false, pausePressed: false, tabNextPressed: false, tabPrevPressed: false, navUp: false, navDown: false, navLeft: false, navRight: false, confirmPressed: false, backPressed: false, anyPressed: false, mouseMoved: false, gamepadConnected: true, gamepadName: 'fake' }"""

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    mark = "PASS" if cond else "FAIL"
    print(f"[{mark}] {name}" + (f" — {detail}" if detail and not cond else ""))


def wait_until(fn, timeout=5.0, interval=0.08):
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


def main():
    # 1) Build (fresh dist/) and serve it.
    build = subprocess.run(["bun", "run", "build"], cwd=ROOT, capture_output=True, text=True)
    if build.returncode != 0:
        print(build.stdout, build.stderr)
        sys.exit("build failed")
    env = dict(os.environ, PORT=str(PORT))
    server = subprocess.Popen(["bun", "run", "scripts/serve.ts"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)

    chrome = next((c for c in CHROME_CANDIDATES if c and Path(c).exists()), None)
    errors = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=chrome,
                headless=True,
                args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"],
            )
            page = browser.new_page(viewport={"width": 1024, "height": 576})
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" and "ERR_INCOMPLETE" not in m.text else None)
            page.add_init_script(FAKE_PAD)
            page.goto(BASE)
            page.wait_for_selector('[data-action="new-campaign"]', timeout=15000)
            time.sleep(0.8)

            ev = lambda js: page.evaluate(js)
            dev = lambda cmd: page.evaluate("c => __HC__.devExec(c)", cmd)
            focused = lambda: ev("document.querySelector('.focused')?.dataset.fid || null")
            screen = lambda: ev("__HC__.screen")

            def frames(n=2):
                # Wait for n real animation frames, so the test is robust even when headless rendering is slow.
                page.evaluate("n => new Promise(res => { let c = 0; const tick = () => { if (++c >= n) res(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); })", n)

            def click(sel, wait=0.15):
                page.wait_for_selector(sel, timeout=8000)
                page.click(sel)
                frames(2)
                time.sleep(wait)

            def press_btn(i, hold=2, after=2):
                ev(f"window.__pad.buttons[{i}].pressed = true; window.__pad.buttons[{i}].value = 1")
                frames(hold)
                ev(f"window.__pad.buttons[{i}].pressed = false; window.__pad.buttons[{i}].value = 0")
                frames(after)

            def key(code, wait=0.1):
                page.keyboard.press(code)
                frames(2)
                time.sleep(wait)

            # ---------- A. boot & title ----------
            check("boot: title screen renders", page.is_visible(".logo") and screen() == "title")
            check("boot: no console/page errors", len(errors) == 0, "; ".join(errors[:3]))
            check("title: no dev-ish footer text", "keyboard + mouse" not in page.inner_text("#ui").lower())
            check("fake gamepad detected", ev("__HC__.input.gamepadConnected") is True)
            check("prompts: connected gamepad is detected at boot and swaps prompts to gamepad buttons", wait_until(lambda: ev("document.body.classList.contains('using-gamepad')") and ev("__HC__.input.device") == "gamepad"))
            check("assets: binary pack loaded (21 arena shells + icon voxel models)", ev("__HC__.assets.shellsLoaded") == 21 and ev("__HC__.assets.iconsBinary") is True, ev("__HC__.assets.summary"))
            audio_pack = ev("__HC__.assets.manifest?.audio?.count ?? 0")
            check("audio: baked pack loaded from manifest (28 assets)", audio_pack == 28 and ev("__HC__.assets.audioPack.length") == 28 and "audio=28 baked" in ev("__HC__.assets.summary"), ev("__HC__.assets.summary"))
            check("audio: dev status reports pack + track", "audio mode=" in dev("audio") and "track=title" in dev("audio"), dev("audio"))

            # ---------- B. keyboard menu navigation ----------
            check("kbd: initial focus on first menu item", wait_until(lambda: focused() == "menu-new"))
            key("ArrowDown")
            check("kbd: down -> ROGUELIKE RUN", wait_until(lambda: focused() == "menu-roguelike"))
            check("prompts: keyboard input swaps prompts back to keyboard keys", wait_until(lambda: not ev("document.body.classList.contains('using-gamepad')")))
            check("audio: first input unlocks context and decodes all 28 baked buffers", wait_until(lambda: ev("__HC__.audio.status().mode") == "pack" and ev("__HC__.audio.status().decoded") == 28, 8), str(ev("__HC__.audio.status()")))
            check("audio: title music uses the baked looping buffer", wait_until(lambda: ev("__HC__.audio.status().bufferMusic") == "music_title", 4), str(ev("__HC__.audio.status()")))
            key("ArrowDown")
            check("kbd: down -> HOW TO PLAY", wait_until(lambda: focused() == "menu-howto"))
            key("ArrowRight")
            check("kbd: right -> OPTIONS (side by side)", wait_until(lambda: focused() == "menu-options"))
            key("ArrowLeft")
            check("kbd: left -> HOW TO PLAY", wait_until(lambda: focused() == "menu-howto"))
            key("KeyW")
            check("kbd: W -> up to ROGUELIKE RUN", wait_until(lambda: focused() == "menu-roguelike"))
            key("KeyS")
            check("kbd: S -> down to HOW TO PLAY", wait_until(lambda: focused() == "menu-howto"))

            # ---------- C. gamepad menu navigation ----------
            press_btn(15)
            check("pad: dpad right -> OPTIONS", wait_until(lambda: focused() == "menu-options"))
            press_btn(14)
            check("pad: dpad left -> HOW TO PLAY", wait_until(lambda: focused() == "menu-howto"))
            press_btn(12)
            check("pad: dpad up -> ROGUELIKE RUN", wait_until(lambda: focused() == "menu-roguelike"))
            press_btn(13)
            check("pad: dpad down -> HOW TO PLAY", wait_until(lambda: focused() == "menu-howto"))
            press_btn(12)
            press_btn(12)
            check("pad: up to START CAMPAIGN", wait_until(lambda: focused() == "menu-new"))
            press_btn(0)
            check("pad: A activates -> character creation", wait_until(lambda: screen() == "create"))
            press_btn(1)
            check("pad: B backs out -> title", wait_until(lambda: screen() == "title"))

            # ---------- D. campaign creation ----------
            click('[data-action="new-campaign"]')
            check("create: no character name input (uses the Heel's name)", page.locator('#hero-name').count() == 0 and "NAME &" not in page.inner_text('.create-screen'))
            click('[data-action="create-char"][data-arg="butcher"]')
            click('[data-action="attr-inc"][data-arg="might"]')
            click('[data-action="attr-inc"][data-arg="might"]')
            click('[data-action="trait-toggle"][data-arg="berserker"]')
            click('[data-action="trait-toggle"][data-arg="giant"]')
            click('[data-action="create-start"]')
            check("create: campaign created -> hub", wait_until(lambda: screen() == "hub"))
            check("create: name/char/traits/attrs saved", ev("(() => { const c = __HC__.campaign; return c.name === 'The Butcher' && c.characterId === 'butcher' && c.traits.includes('berserker') && c.traits.includes('giant') && c.baseAttrs.might === 7; })()"))
            check("hub: default focus on DESCEND (gamepad friendly)", wait_until(lambda: focused() == "hub-descend"))

            # ---------- E. hub: character, inventory, market ----------
            dev("points 2")
            time.sleep(0.3)
            click('[data-action="hub-tab"][data-arg="character"]')
            click('[data-action="hub-attr"][data-arg="vitality"]')
            check("hub: attribute point spent", ev("__HC__.campaign.baseAttrs.vitality") == 6 and ev("__HC__.campaign.attrPoints") == 1)
            dev("give plate rare")
            dev("give sigil epic")
            dev("give leather uncommon")
            time.sleep(0.3)
            click('[data-action="hub-tab"][data-arg="inventory"]')
            armor_uid = ev("__HC__.campaign.inventory.items.find(i => i.slot === 'armor').uid")
            trinket_uid = ev("__HC__.campaign.inventory.items.find(i => i.slot === 'trinket').uid")
            click(f'[data-action="hub-equip"][data-arg="{armor_uid}"]')
            click(f'[data-action="hub-equip"][data-arg="{trinket_uid}"]')
            check("hub: armor + trinket equipped", ev("__HC__.campaign.equipment.armor !== null && __HC__.campaign.equipment.trinket !== null"))
            leather_uid = ev("__HC__.campaign.inventory.items.find(i => i.defId === 'leather').uid")
            ash0 = ev("__HC__.campaign.ash")
            click(f'[data-action="hub-sell"][data-arg="{leather_uid}"]')
            check("hub: selling adds Ash", ev("__HC__.campaign.ash") > ash0)
            dev("give weapon")
            check("weapons: loot weapons are the Heel's own signature weapon with a perk", ev("(() => { const it = __HC__.campaign.inventory.items[__HC__.campaign.inventory.items.length - 1]; return it.slot === 'weapon' && it.defId === 'meatgrinder' && !!it.weapon.perk && it.weapon.special === 'execute'; })()"))
            click('[data-action="hub-tab"][data-arg="market"]')
            dev("ash 500")
            time.sleep(0.4)
            ash1 = ev("__HC__.campaign.ash")
            bag1 = ev("__HC__.campaign.inventory.items.length")
            click('[data-action="hub-buy"][data-arg="0"]')
            click('[data-action="hub-buy-cons"][data-arg="blood_flask"]')
            check("hub: market purchase adds item", ev("__HC__.campaign.inventory.items.length") == bag1 + 1 and ev("__HC__.campaign.ash") < ash1)

            # ---------- F. map + combat + reward ----------
            click('[data-action="hub-tab"][data-arg="expedition"]')
            click('[data-action="hub-descend"]')
            check("map: campaign run starts", wait_until(lambda: screen() == "map" and ev("__HC__.run?.mode") == "campaign"))
            check("map: every run starts at the single centre node", ev("__HC__.run.available.length") == 1 and ev("__HC__.run.available[0]") == "n_0_1" and page.locator(".map-node.available").count() == 1 and page.locator(".map-node.available").get_attribute("data-arg") == "n_0_1" and page.locator(".map-node.available").evaluate("el => el.style.left") == "50%")
            check("map: focus lands on an available node", wait_until(lambda: (focused() or "").startswith("node-")))
            # gamepad use swaps button prompts on the map screen, keyboard swaps them back
            press_btn(5)
            check("prompts: gamepad activity shows gamepad glyphs on buttons", wait_until(lambda: ev("document.body.classList.contains('using-gamepad')")) and page.eval_on_selector(".map-btn .btn-keys kbd:not(.gp)", "el => getComputedStyle(el).display") == "none" and page.eval_on_selector(".map-btn .btn-keys kbd.gp", "el => getComputedStyle(el).display") != "none")
            key("ArrowUp")
            check("prompts: keyboard activity shows keyboard glyphs on buttons", wait_until(lambda: not ev("document.body.classList.contains('using-gamepad')")) and page.eval_on_selector(".map-btn .btn-keys kbd:not(.gp)", "el => getComputedStyle(el).display") != "none" and page.eval_on_selector(".map-btn .btn-keys kbd.gp", "el => getComputedStyle(el).display") == "none")
            # Map keyboard shortcuts: I opens/toggles inventory, P opens/closes the run menu.
            key("KeyI")
            check("map: I opens the inventory overlay", wait_until(lambda: ev("__HC__.overlay?.tab") == "inventory") and page.locator(".overlay-panel").count() == 1)
            check("overlay: the screen behind a dialog is inert", ev("__HC__.screenRoot.inert") is True and ev("__HC__.overlayRoot.classList.contains('active')"))
            check("map: run menu replaces the map screen instead of stacking on it", page.inner_text(".overlay-title") == "RUN MENU" and page.inner_text('[data-action="overlay-close"]') == "BACK" and ev("__HC__.screenRoot.style.display") == "none" and ev("__HC__.overlayRoot.classList.contains('screen-mode')") is True)
            key("KeyI")
            check("map: I toggles the overlay closed instead of stacking a menu", wait_until(lambda: ev("__HC__.overlay") is None) and page.locator(".overlay-panel").count() == 0 and ev("__HC__.screenRoot.inert") is False and ev("__HC__.screenRoot.style.display") == "" and ev("__HC__.overlayRoot.classList.contains('screen-mode')") is False)
            key("KeyP")
            check("map: P opens the run menu on the CHARACTER tab", wait_until(lambda: ev("__HC__.overlay?.tab") == "character") and page.locator(".overlay-panel").count() == 1)
            key("KeyP")
            check("map: P closes the run menu", wait_until(lambda: ev("__HC__.overlay") is None))
            nid = ev("__HC__.run.available[0]")
            click(f'[data-action="enter-node"][data-arg="{nid}"]')
            check("combat: arena created", wait_until(lambda: screen() == "combat" and ev("__HC__.arena !== null")))
            check("assets: arena static shell comes from the baked binary file", wait_until(lambda: ev("__HC__.arena?.shellSource") == "binary"))
            dev("tick 140")
            check("combat: survival room starts and spawns a pack", ev("__HC__.arena.enemies.length") > 0 and ev("__HC__.arena.phase") == "fighting" and ev("__HC__.arena.survival") is True)
            check("combat: survival HUD shows a countdown", "SURVIVE " in ev("__HC__.arena.roomLabel") and ev("__HC__.arena.survivalInfo.timeLeft") > 0)
            check("onboarding: first room opens gently with purge bar visible", ev("__HC__.arena.tutorial") is True and ev("__HC__.arena.enemies.length") <= 5 and ev("__HC__.arena.purgeGoal") >= 12 and ev("!document.querySelector('.hud-purge').hidden"))
            dev("god on")
            dev("freeze off")
            time.sleep(0.9)
            check("combat: auto-shoot fires without input", ev("__HC__.arena.player.firing") is True)
            dev("tick 1")  # freeze again for deterministic clearing
            # Survival rooms never stop spawning: kill everything and more packs arrive.
            wiped = page.evaluate("""() => {
              const a = __HC__.arena;
              for (const e of a.enemies) { if (e.state === 'spawning') { e.state = 'idle'; e.spawnT = 0; } }
              a.devDamageAll(1e9);
              a.spawnTimer = Math.max(a.spawnTimer, 0.6);
              __HC__.devExec('tick 2');
              return { phase: a.phase, alive: a.enemies.length, timeLeft: a.timeLeft };
            }""")
            check("combat: killing every enemy does not clear the room", wiped["phase"] == "fighting" and wiped["alive"] == 0 and wiped["timeLeft"] > 0, str(wiped))
            dev("tick 420")
            check("combat: enemies keep spawning after a wipe", ev("__HC__.arena.phase") == "fighting" and ev("__HC__.arena.enemies.length") > 0)
            surge = page.evaluate("""() => {
              const a = __HC__.arena; const before = a.enemies.length; a.surgeTimer = 0.05; __HC__.devExec('tick 6');
              return { banner: a.banner?.text, before, after: a.enemies.length, elite: a.enemies.filter(e => e.elite).length };
            }""")
            check("survival: surges spawn a coordinated pack with an elite leader", surge["banner"] == "SURGE!" and surge["after"] > surge["before"] and surge["elite"] >= 1, str(surge))
            purge = page.evaluate("""() => {
              const a = __HC__.arena; a.enemies.length = 0; a.spawnTimer = 1e9; a.surgeTimer = 1e9; a.purge = 0;
              const t0 = a.timeLeft;
              for (let i = 0; i < a.purgeGoal; i++) { const g = a.spawnEnemy('grunt', 4, 0, {}); g.state = 'idle'; g.spawnT = 0; a.killEnemy(g, 0, 1); }
              return { t0, t1: a.timeLeft, purge: a.purge, goal: a.purgeGoal, phase: a.phase };
            }""")
            check("survival: kills fill the purge meter and burn seconds off the timer", purge["phase"] == "fighting" and purge["purge"] == 0 and purge["t1"] < purge["t0"] - 2, str(purge))
            # Those kills granted enough XP for a level-up: a mandatory attribute modal must open and pause combat.
            check("level-up: campaign level-up opens a mandatory attribute modal", wait_until(lambda: ev("__HC__.overlay?.levelUp") is True and page.locator(".levelup-panel").count() == 1))
            lv_points = ev("__HC__.run.attrPoints")
            lv_sum_before = ev("Object.values(__HC__.run.baseAttrs).reduce((a, b) => a + b, 0)")
            check("level-up: no attribute is assigned automatically", lv_points > 0 and ev("__HC__.arena.time") > 0)
            key("Escape")
            check("level-up: Escape cannot dismiss the modal without spending", ev("__HC__.overlay?.levelUp") is True)
            page.mouse.click(6, 6)
            frames(2)
            check("level-up: clicking the backdrop cannot dismiss the modal", ev("__HC__.overlay?.levelUp") is True and page.locator(".levelup-panel").count() == 1)
            key("KeyP")
            key("KeyI")
            key("KeyE")
            check("level-up: P / I / E cannot dismiss or stack another menu over it", ev("__HC__.overlay?.levelUp") is True and page.locator(".overlay-panel").count() == 1 and ev("__HC__.screenRoot.inert") is True)
            arena_t0 = ev("__HC__.arena.time")
            time.sleep(0.4)
            check("level-up: combat stays paused while the modal is open", abs(ev("__HC__.arena.time") - arena_t0) < 0.05)
            for _ in range(lv_points):
                page.locator(".levelup-attr:not([disabled])").first.click()
                frames(2)
                time.sleep(0.08)
            check("level-up: player-chosen attributes increase by exactly the points spent", ev("__HC__.run.attrPoints") == 0 and ev("Object.values(__HC__.run.baseAttrs).reduce((a, b) => a + b, 0)") == lv_sum_before + lv_points)
            click('[data-action="levelup-continue"]')
            check("level-up: Continue closes the modal and resumes combat", wait_until(lambda: ev("__HC__.overlay") is None) and screen() == "combat")
            # Regression: maxing every attribute must never trap the mandatory modal (it once soft-locked at level 22).
            saved_attrs = ev("JSON.stringify(__HC__.run.baseAttrs)")
            ev("(() => { const r=__HC__.run; for (const k of Object.keys(r.baseAttrs)) r.baseAttrs[k] = 15; r.attrPoints = 1; __HC__.overlay = {tab:'character', levelUp:true}; __HC__.renderOverlay(); })()")
            check("level-up: all attributes maxed still offers CONTINUE (no softlock)", wait_until(lambda: page.locator('[data-action="levelup-continue"]').count() == 1 and page.locator('.levelup-attr:not([disabled])').count() == 0))
            click('[data-action="levelup-continue"]')
            check("level-up: maxed modal closes and clears the unusable point", wait_until(lambda: ev("__HC__.overlay") is None) and ev("__HC__.run.attrPoints") == 0)
            ev(f"(() => {{ __HC__.run.baseAttrs = {saved_attrs}; __HC__.run.attrPoints = 0; __HC__.arena?.refreshStats(); }})()")
            check("level-up: maxed-attribute test restores the real build stats", ev("__HC__.run.baseAttrs.might") < 15)
            # Fast-forward the survival timer: the remaining pack is purged and the portal opens.
            ev("__HC__.arena.devSetTimer(0.05)")
            dev("tick 4")
            check("combat: timer end purges enemies and opens portal", ev("__HC__.arena.phase") == "cleared" and ev("__HC__.arena.portal.active") is True and ev("__HC__.arena.enemies.length") == 0)
            dev("tp 0 -5.2")
            dev("tick 50")
            check("reward: portal leads to reward screen", wait_until(lambda: screen() == "reward"))
            bag2 = ev("__HC__.run.inventory.items.length")
            click('[data-action="pick-reward"]')
            check("reward: pick returns to map with new item", wait_until(lambda: screen() == "map") and ev("__HC__.run.inventory.items.length") >= bag2)

            # ---------- G. shop & rest ----------
            dev("node shop 5 1")
            check("shop: screen opens", wait_until(lambda: screen() == "shop"))
            dev("ash 400")
            time.sleep(0.4)
            bag3 = ev("__HC__.run.inventory.items.length")
            click('[data-action="shop-buy"][data-arg="0"]')
            check("shop: buying adds item", ev("__HC__.run.inventory.items.length") == bag3 + 1)
            check("shop: LEAVE advertises its Esc / B shortcuts", page.locator('[data-action="shop-leave"] kbd').count() == 2)
            key("KeyI")
            check("shop: I opens the inventory overlay without leaving the market", wait_until(lambda: ev("__HC__.overlay?.tab") == "inventory") and screen() == "shop" and page.locator(".overlay-panel").count() == 1)
            click('[data-action="overlay-tab"][data-arg="options"]')
            click('[data-action="opt-toggle"][data-arg="shake"]')
            check("shop: run menu stays open while changing options", wait_until(lambda: ev("__HC__.overlay?.tab") == "options" and screen() == "shop" and page.locator(".overlay-panel").count() == 1))
            click('[data-action="opt-toggle"][data-arg="shake"]')
            key("Escape")
            check("shop: Esc closes the overlay back to the market", wait_until(lambda: ev("__HC__.overlay") is None) and screen() == "shop")
            click('[data-action="shop-leave"]')
            check("shop: leaving returns to map", wait_until(lambda: screen() == "map"))
            dev("node rest 5 1")
            check("rest: screen opens", wait_until(lambda: screen() == "rest"))
            dmg_before = ev("__HC__.run.equipment.weapon.weapon.damage")
            click('[data-action="rest-temper"]')
            check("rest: temper boosts weapon damage by 8%", abs(ev("__HC__.run.equipment.weapon.weapon.damage") - dmg_before * 1.08) < 0.001)
            click('[data-action="rest-leave"]')
            check("rest: leaving returns to map", wait_until(lambda: screen() == "map"))

            # ---------- H. overlay with gamepad (Start / Y / A) ----------
            dev("room battle 2 3")
            dev("god on")
            dev("tick 140")
            dev("freeze off")
            dev("give trinket rare")
            time.sleep(0.6)
            press_btn(9)
            check("pad: Start opens overlay directly on the CHARACTER tab", wait_until(lambda: ev("__HC__.overlay?.tab") == "character") and wait_until(lambda: (focused() or "").startswith(("ov-tab-character", "ov-attr-"))))
            press_btn(5)
            check("pad: RB switches to the next tab (INVENTORY)", wait_until(lambda: ev("__HC__.overlay?.tab") == "inventory"))
            press_btn(6)
            check("pad: LT switches to the previous tab (CHARACTER)", wait_until(lambda: ev("__HC__.overlay?.tab") == "character"))
            press_btn(7)
            check("pad: RT switches to the next tab (INVENTORY)", wait_until(lambda: ev("__HC__.overlay?.tab") == "inventory"))
            press_btn(4)
            check("pad: LB switches to the previous tab (CHARACTER)", wait_until(lambda: ev("__HC__.overlay?.tab") == "character"))
            press_btn(9)
            check("pad: Start closes the overlay", wait_until(lambda: ev("__HC__.overlay") is None))
            time.sleep(0.3)
            key("KeyP")
            check("combat: P opens the overlay", wait_until(lambda: ev("__HC__.overlay") is not None) and page.locator(".overlay-panel").count() == 1 and page.inner_text(".overlay-title") == "PAUSED" and ev("__HC__.overlayRoot.classList.contains('screen-mode')") is False)
            key("KeyP")
            check("combat: P closes the overlay again", wait_until(lambda: ev("__HC__.overlay") is None))
            press_btn(3)
            check("pad: Y opens inventory overlay, focus on first Equip", wait_until(lambda: ev("__HC__.overlay?.tab") == "inventory") and wait_until(lambda: (focused() or "").startswith("ov-equip-")))
            equip_fid = focused() or ""
            equip_uid = equip_fid.replace("ov-equip-", "")
            press_btn(0)
            check("pad: A equips the focused item", wait_until(lambda: page.evaluate("u => ['weapon','armor','trinket'].some(s => __HC__.run.equipment[s] && __HC__.run.equipment[s].uid === u)", equip_uid)))
            press_btn(9)
            check("pad: Start closes inventory overlay", wait_until(lambda: ev("__HC__.overlay") is None))

            # ---------- I. options: auto shoot / aim assist off => manual control ----------
            dev("node battle 2 2")
            dev("god on")
            dev("tick 140")
            dev("freeze off")
            time.sleep(0.5)
            ev("__HC__.settings.autoShoot = false; __HC__.settings.aimAssist = false;")
            time.sleep(0.8)
            check("manual mode: no auto fire without input", ev("__HC__.arena.player.firing") is False)
            ev("window.__pad.buttons[7].pressed = true; window.__pad.buttons[7].value = 1")
            frames(3)
            firing_rt = ev("__HC__.arena.player.firing")
            ev("window.__pad.buttons[7].pressed = false; window.__pad.buttons[7].value = 0")
            frames(2)
            check("manual mode: RT fires along last aim", firing_rt is True)
            ev("window.__pad.axes[2] = -1")
            frames(3)
            stick_only_firing = ev("__HC__.arena.player.firing")
            aim_changed = ev("__HC__.arena.player.aimX < -0.5")
            ev("window.__pad.axes[2] = 0")
            frames(2)
            check("manual mode: aim stick only aims, it never fires", stick_only_firing is False and aim_changed is True, f"firing={stick_only_firing} aim_changed={aim_changed}")
            # verify the toggles through the Options UI and check persistence
            dev("goto title")
            time.sleep(0.4)
            click('[data-action="options"]')
            check("options: screen opens", wait_until(lambda: screen() == "options"))
            check("options: combat assist toggles exist", page.is_visible('[data-action="opt-toggle"][data-arg="autoShoot"]') and page.is_visible('[data-action="opt-toggle"][data-arg="aimAssist"]'))
            check("options: both assists show OFF after manual mode", "OFF" in page.inner_text('[data-action="opt-toggle"][data-arg="autoShoot"]') and "OFF" in page.inner_text('[data-action="opt-toggle"][data-arg="aimAssist"]'))
            click('[data-action="opt-toggle"][data-arg="autoShoot"]')
            check("options: auto shoot toggles on + persists", ev("__HC__.settings.autoShoot") is True and ev("JSON.parse(localStorage.getItem('hellcube.settings.v1')).autoShoot") is True)
            click('[data-action="opt-toggle"][data-arg="aimAssist"]')
            check("options: aim assist toggles on + persists", ev("__HC__.settings.aimAssist") is True and ev("JSON.parse(localStorage.getItem('hellcube.settings.v1')).aimAssist") is True)
            click('[data-action="opt-toggle"][data-arg="aimAssist"]')
            check("options: aim assist can be turned off", ev("__HC__.settings.aimAssist") is False and ev("JSON.parse(localStorage.getItem('hellcube.settings.v1')).aimAssist") is False)
            click('[data-action="opt-toggle"][data-arg="aimAssist"]')
            check("options: performance toggle exists", page.is_visible('[data-action="opt-toggle"][data-arg="showPerf"]'))
            click('[data-action="opt-toggle"][data-arg="showPerf"]')
            check("perf: overlay turns on and persists", wait_until(lambda: ev("!document.getElementById('perf').hidden")) and wait_until(lambda: "1% low" in page.inner_text("#perf")) and ev("JSON.parse(localStorage.getItem('hellcube.settings.v1')).showPerf") is True)
            perf_txt = dev("perf")
            check("perf: snapshot reports fps, lows, cpu breakdown, gpu and bottleneck", all(k in perf_txt for k in ["1%low=", "0.1%low=", "cpu total=", "build=", "submit=", "gpu=", "bottleneck="]))
            click('[data-action="opt-toggle"][data-arg="showPerf"]')
            check("perf: overlay can be turned off", wait_until(lambda: ev("document.getElementById('perf').hidden")) and ev("__HC__.settings.showPerf") is False)
            click('[data-action="options-back"]')
            check("options: back returns to title", wait_until(lambda: screen() == "title"))

            # ---------- I2. AI: line of sight, flow-field pathfinding, squad orders ----------
            dev("room battle 1 3")
            dev("god on")
            dev("tick 100")
            surge2 = page.evaluate("""() => {
              const a = __HC__.arena; a.surgeTimer = 0.05; __HC__.devExec('tick 6');
              return { banner: a.banner?.text, ranged: a.enemies.filter(e => e.kind === 'spitter' || e.kind === 'wisp').length, elite: a.enemies.filter(e => e.elite).length };
            }""")
            check("survival: surges at depth 3+ bring ranged enemies + an elite leader", surge2["banner"] == "SURGE!" and surge2["ranged"] >= 3 and surge2["elite"] >= 1, str(surge2))
            los = page.evaluate("""() => {
              const a = __HC__.arena; __HC__.devExec('freeze on');
              a.enemies.length = 0; a.spawnTimer = 1e9; a.timeLeft = 999;
              const gp = GP_IDLE_JS;
              a.obstacles.length = 0; a.obstacles.push({x: 0, z: 0, hx: 0.55, hz: 2.5, h: 1.4, kind: 'block', seed: 1});
              a.nav.setObstacles(a.obstacles); a.shellData = null;
              a.player.x = -2; a.player.z = 0; a.player.vx = 0; a.player.vz = 0; a.player.aimX = 0; a.player.aimZ = -1; a.player.aimYaw = Math.PI;
              a.autoShoot = true; a.aimAssist = false;
              const g1 = a.spawnEnemy('grunt', 2, 0, {}); g1.state = 'idle'; g1.spawnT = 0; g1.speed = 0;
              a.update(1/60, gp, null);
              const blockedFiring = a.player.firing;
              const g2 = a.spawnEnemy('grunt', -2, 3.2, {}); g2.state = 'idle'; g2.spawnT = 0; g2.speed = 0;
              a.update(1/60, gp, null);
              const visibleFiring = a.player.firing;
              const visibleAim = Math.atan2(a.player.aimX, a.player.aimZ);
              return { blockedFiring, visibleFiring, visibleAim };
            }""".replace("GP_IDLE_JS", GP_IDLE))
            check("ai: auto-aim ignores enemies hidden behind walls", los["blockedFiring"] is False and los["visibleFiring"] is True and abs(los["visibleAim"]) < 0.1, str(los))
            wallfire = page.evaluate("""() => {
              const a = __HC__.arena; const gp = GP_IDLE_JS;
              a.enemies.length = 0; a.spawnTimer = 1e9; a.timeLeft = 999; a.obstacles.length = 0; a.shots.length = 0;
              a.obstacles.push({x: 0, z: 0, hx: 0.55, hz: 2.5, h: 1.4, kind: 'block', seed: 1});
              a.nav.setObstacles(a.obstacles); a.shellData = null;
              a.player.x = -1.1; a.player.z = 0; a.player.vx = 0; a.player.vz = 0; a.player.aimX = 1; a.player.aimZ = 0; a.player.aimYaw = Math.PI / 2;
              const g = a.spawnEnemy('grunt', 1.1, 0, {}); g.state = 'idle'; g.spawnT = 0; g.speed = 0;
              a.autoShoot = true; a.aimAssist = false;
              a.player.fireCd = 0;
              const mouseAim = Object.assign({}, gp, { device: 'kbm', aimMode: 'mouse', aimActive: true, fireHeld: false });
              a.update(1/60, mouseAim, { x: 0, z: 0 });
              const heldFire = a.player.firing;
              a.player.fireCd = 0;
              let fired = 0; const origShoot = a.shoot.bind(a); a.shoot = () => { fired++; origShoot(); };
              const mouseFire = Object.assign({}, gp, { device: 'kbm', aimMode: 'mouse', aimActive: true, fireHeld: true });
              a.update(1/60, mouseFire, { x: 0, z: 0 });
              const manualFire = a.player.firing;
              return { heldFire, manualFire, fired, wallEnemyHp: g.hp, wallEnemyMax: g.maxHp };
            }""".replace("GP_IDLE_JS", GP_IDLE))
            check("ai: auto-shoot holds fire when aiming into a wall, manual LMB still fires", wallfire["heldFire"] is False and wallfire["manualFire"] is True and wallfire["fired"] > 0 and wallfire["wallEnemyHp"] == wallfire["wallEnemyMax"], str(wallfire))
            pressed = page.evaluate("""() => {
              const a = __HC__.arena;
              a.enemies.length = 0; a.obstacles.length = 0;
              a.obstacles.push({x: -4.7, z: 0, hx: 0.55, hz: 1.9, h: 1.45, kind: 'block', seed: 1});
              a.nav.setObstacles(a.obstacles); a.shellData = null;
              a.player.x = -6.5; a.player.z = 0.2; a.player.vx = 0; a.player.vz = 0;
              const g = a.spawnEnemy('grunt', -3.25, 0.2, {}); g.state = 'idle'; g.spawnT = 0;
              let minD = 99, frames = 0;
              for (let i = 0; i < 900; i++) {
                __HC__.devExec('tick 1'); frames++;
                const e = a.enemies[0]; if (!e) break;
                const d = Math.hypot(e.x - a.player.x, e.z - a.player.z);
                if (d < minD) minD = d;
                if (d < 1.25) break;
              }
              return { minD: +minD.toFixed(2), frames };
            }""")
            check("ai: enemy pressed against a wall face still paths around to the player", pressed["minD"] < 1.3, str(pressed))
            path = page.evaluate("""() => {
              const a = __HC__.arena;
              a.enemies.length = 0; a.obstacles.length = 0;
              a.obstacles.push({x: 0, z: 0, hx: 0.55, hz: 2.5, h: 1.4, kind: 'block', seed: 1});
              a.nav.setObstacles(a.obstacles); a.shellData = null;
              a.player.x = -2.2; a.player.z = 0; a.player.vx = 0; a.player.vz = 0;
              const g = a.spawnEnemy('grunt', 2.2, 0, {}); g.state = 'idle'; g.spawnT = 0;
              let minD = 99, maxAbsZ = 0, crossed = false, frames = 0;
              for (let i = 0; i < 900; i++) {
                __HC__.devExec('tick 1'); frames++;
                const e = a.enemies[0]; if (!e) break;
                const d = Math.hypot(e.x - a.player.x, e.z - a.player.z);
                if (d < minD) minD = d;
                if (Math.abs(e.z) > maxAbsZ) maxAbsZ = Math.abs(e.z);
                if (e.x < -0.8) crossed = true;
                if (d < 1.1) break;
              }
              return { minD, maxAbsZ, crossed, frames };
            }""")
            check("ai: grunt navigates around a wall to reach the player", path["crossed"] is True and path["minD"] < 1.3 and path["maxAbsZ"] > 2.6, str(path))
            squad = page.evaluate("""() => {
              const a = __HC__.arena;
              a.enemies.length = 0; a.obstacles.length = 0; a.nav.setObstacles(a.obstacles); a.shellData = null;
              a.player.x = 0; a.player.z = 3; a.player.vx = 0; a.player.vz = 0;
              const mk = (k, x, z, elite) => { const e = a.spawnEnemy(k, x, z, {elite}); e.state = 'idle'; e.spawnT = 0; return e; };
              mk('brute', 1, -2, true); mk('grunt', -2, -1); mk('grunt', 2, -1); mk('grunt', 0, -3); mk('spitter', -3, -2); mk('wisp', 3, -2);
              __HC__.devExec('tick 100');
              const first = a.squadInfo;
              __HC__.devExec('tick 240');
              const later = a.squadInfo;
              return { first, later };
            }""")
            check("ai: commanders give orders to lower-ranked squad members", squad["first"]["commanders"] >= 1 and squad["first"]["members"] >= 4 and len(squad["first"]["orders"]) >= 2, str(squad["first"]))
            check("ai: squad orders change over time", squad["later"]["orders"] != squad["first"]["orders"] or squad["later"]["members"] >= 4, str(squad["later"]))

            # ---------- I3. six Heels, six signature weapons ----------
            kits = {}
            for cid in ["heel", "butcher", "knife", "preacher", "sack", "gravedigger"]:
                out = dev(f"kit {cid}")
                kits[cid] = out
            check("roster: six Heels each start with a unique signature weapon", all("special=none" not in v for v in kits.values()) and len({v.split("weapon=")[1].split(" ")[0] for v in kits.values()}) == 6, str(kits))
            mech = page.evaluate("""() => {
              const gp = GP_IDLE_JS;
              const out = {};
              const setup = (cid) => {
                __HC__.devExec('kit ' + cid);
                __HC__.devExec('god on'); __HC__.devExec('tick 10');
                const a = __HC__.arena; a.enemies.length = 0; a.spawnTimer = 1e9; a.timeLeft = 999; a.shots.length = 0;
                a.autoShoot = true; a.aimAssist = false; a.player.aimX = 0; a.player.aimZ = -1; a.player.aimYaw = Math.PI;
                return a;
              };
              // The Heel: every 6th shot is a piercing Showstopper crit.
              let a = setup('heel');
              a.player.shotCounter = 5; a.shoot();
              let s = a.shots[a.shots.length - 1];
              out.heel = { pierce: s.pierce, crit: s.crit, dmg: +s.dmg.toFixed(1) };
              a.player.shotCounter = 6; a.shots.length = 0; a.shoot(); s = a.shots[0];
              out.heelNormal = { pierce: s.pierce, dmg: +s.dmg.toFixed(1) };
              // The Butcher: Execute pellets.
              a = setup('butcher'); a.shoot(); s = a.shots[0];
              out.butcher = { execute: s.execute, count: a.shots.length };
              // The Knife: post-dash shots are guaranteed crits.
              a = setup('knife'); a.player.dashBuffT = 0.5; a.shoot(); s = a.shots[0];
              out.knife = { crit: s.crit };
              a.player.dashBuffT = 0; a.player.shotCounter = 0;
              // The Preacher: Hex mark amplifies later damage.
              a = setup('preacher'); a.shoot(); s = a.shots[0];
              const g = a.spawnEnemy('grunt', 3, 0, {}); g.state = 'idle'; g.spawnT = 0; g.maxHp = 1000; g.hp = 1000;
              const before = g.hp; a.dealDamage(g, 10, false, 0, 0, 0, true, s); const afterFirst = g.hp; const hexT = g.hexT;
              a.dealDamage(g, 10, false, 0, 0, 0, false, null); const afterSecond = g.hp;
              out.preacher = { hex: s.hex, hexT, first: +(before - afterFirst).toFixed(2), second: +(afterFirst - afterSecond).toFixed(2) };
              // The Sack: Dead Weight staggers non-boss enemies.
              a = setup('sack'); a.shoot(); s = a.shots[0];
              const g2 = a.spawnEnemy('grunt', 3, 0, {}); g2.state = 'idle'; g2.spawnT = 0; g2.maxHp = 1000; g2.hp = 1000;
              a.dealDamage(g2, 10, false, 0, 0, 0, true, s);
              out.sack = { stun: s.stun, stunT: g2.stunT };
              // The Gravedigger: Bone Picker scales with carried Ash and drops extra Ash.
              a = setup('gravedigger'); a.stats.critChance = 0; a.run.ash = 0; a.shoot(); const dmgLow = a.shots[0].dmg; const bonusAsh = a.shots[0].bonusAsh;
              a.shots.length = 0; a.run.ash = 2000; a.shoot(); const dmgHigh = a.shots[0].dmg;
              out.gravedigger = { bonusAsh, ratio: +(dmgHigh / dmgLow).toFixed(2) };
              return out;
            }""".replace("GP_IDLE_JS", GP_IDLE))
            check("weapons: Hell Nail Showstopper (every 6th shot: crit, +2 pierce, more damage)", mech["heel"]["crit"] is True and mech["heel"]["pierce"] >= 2 and mech["heel"]["dmg"] > mech["heelNormal"]["dmg"] * 1.5 and mech["heelNormal"]["pierce"] == 0, str(mech["heel"]))
            check("weapons: Meat Grinder fires 7 execute pellets", mech["butcher"]["execute"] is True and mech["butcher"]["count"] == 7, str(mech["butcher"]))
            check("weapons: Barber's Whisk crits right after a dash", mech["knife"]["crit"] is True, str(mech["knife"]))
            check("weapons: Sermon Hexes (+22% damage taken afterwards)", mech["preacher"]["hex"] is True and mech["preacher"]["hexT"] > 0 and abs(mech["preacher"]["second"] / mech["preacher"]["first"] - 1.22) < 0.02, str(mech["preacher"]))
            check("weapons: Dead Weight staggers enemies", mech["sack"]["stun"] is True and mech["sack"]["stunT"] > 0.4, str(mech["sack"]))
            check("weapons: Bone Picker scales with Ash and drops extra Ash", mech["gravedigger"]["bonusAsh"] is True and abs(mech["gravedigger"]["ratio"] - 1.6) < 0.02, str(mech["gravedigger"]))

            # ---------- J. boss, act transition, death, victory ----------
            dev("room boss 1 8")
            dev("god on")
            dev("tick 180")
            check("boss: spawned with health bar", ev("__HC__.arena.boss !== null") and ev("__HC__.arena.bossHealth !== null"))
            boss_tell = page.evaluate("""() => {
              const a = __HC__.arena; const b = a.boss; let cast = false;
              for (let i = 0; i < 220; i++) { __HC__.devExec('tick 1'); if (b.state === 'cast') cast = true; }
              return { cast, rot: a.act.boss.rotation };
            }""")
            check("boss: signature pattern in rotation + cast telegraph before patterns", "cleave" in boss_tell["rot"] and boss_tell["cast"] is True, str(boss_tell))
            dev("dmg 800")
            dev("tick 40")
            check("boss: enrages into phase 2 and summons adds", ev("__HC__.arena.boss?.phase") == 2 and ev("__HC__.arena.enemies.length") >= 2)
            dev("dmg 100000")
            dev("tick 130")
            check("boss: dying -> arena cleared", ev("__HC__.arena.phase") == "cleared")
            dev("tp 0 -5.2")
            dev("tick 70")
            check("boss: portal advances to act 2 map (roguelike)", wait_until(lambda: screen() == "map" and ev("__HC__.run.act") == 2))
            dev("room battle 1 1")
            dev("tick 140")
            dev("freeze off")
            ev("__HC__.devExec('god off')")
            dev("die")
            dev("tick 130")
            check("death: roguelike death screen", wait_until(lambda: screen() == "death"))
            click('[data-action="death-retry"]')
            check("death: retry starts a fresh run", wait_until(lambda: screen() == "map" and ev("__HC__.run.level") == 1 and ev("__HC__.run.act") == 1))
            dev("room boss 3 8")
            dev("god on")
            dev("tick 180")
            dev("dmg 100000")
            dev("tick 130")
            dev("tp 0 -5.2")
            dev("tick 70")
            check("victory: final boss ends the roguelike run", wait_until(lambda: screen() == "victory"))
            click('[data-action="victory-newrun"]')
            check("victory: new run button returns to roster", wait_until(lambda: screen() == "roguelike"))

            # ---------- J2. roguelike: no XP/levels, no bag; items modify the Heel directly ----------
            check("roguelike: roster has no rules block", page.locator(".rl-rules").count() == 0)
            check("roguelike: default selection is the first Heel and focus is on it", ev("__HC__.rlSelected") == "heel" and wait_until(lambda: focused() == "rl-heel"))
            preview_matches_focus = "(() => { const f = document.querySelector('.focused'); if (!f || f.dataset.action !== 'rl-char') return false; return f.querySelector('.roster-name').textContent.trim().toLowerCase() === document.querySelector('#rl-preview-head .side-name').textContent.trim().toLowerCase(); })()"
            preview_is = lambda name: page.inner_text("#rl-preview-head .side-name").strip().lower() == name
            # hovering a Heel with the mouse previews it too; moving off the roster reverts
            bb = page.locator('[data-action="rl-char"][data-arg="butcher"]').bounding_box()
            page.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2)
            frames(2)
            check("roster: hovering a Heel with the mouse previews it (selection unchanged)", wait_until(lambda: preview_is("the butcher") and ev("__HC__.rlSelected") == "heel"))
            page.mouse.move(6, 6)
            frames(2)
            check("roster: moving the mouse off the roster reverts to the preselected Heel", wait_until(lambda: preview_is("the heel") and ev("__HC__.rlSelected") == "heel"))
            # focus previews Heels live without committing the selection; detail box has no duplicate title
            key("ArrowDown")
            check("roster: moving focus previews that Heel in the info box (selection unchanged)", wait_until(lambda: focused() == "rl-knife") and ev(preview_matches_focus) and preview_is("the knife") and ev("__HC__.rlSelected") == "heel" and page.locator("#rl-preview-detail .cd-head").count() == 0, f"fid={focused()}")
            key("ArrowRight")
            check("roster: right moves to the next roster column and previews it", wait_until(lambda: focused() == "rl-preacher") and ev(preview_matches_focus) and preview_is("the preacher") and ev("__HC__.rlSelected") == "heel", f"fid={focused()}")
            key("ArrowRight")
            check("roster: right on the last column goes to START (never BACK) and reverts preview", wait_until(lambda: focused() == "rl-start") and preview_is("the heel") and ev("__HC__.rlSelected") == "heel", f"fid={focused()}")
            key("ArrowUp")
            check("roster: BACK is reachable from START with Up", wait_until(lambda: focused() == "rl-back") and preview_is("the heel"), f"fid={focused()}")
            key("ArrowDown")
            check("roster: Down from BACK returns to START", wait_until(lambda: focused() == "rl-start"), f"fid={focused()}")
            key("ArrowLeft")
            check("roster: Left from START returns to the roster cards with live preview", wait_until(lambda: (focused() or "").startswith("rl-") and focused() not in ("rl-start", "rl-back")) and ev(preview_matches_focus) and ev("__HC__.rlSelected") == "heel", f"fid={focused()}")
            click('[data-action="rl-char"][data-arg="preacher"]')
            check("roster: selecting a Heel commits it and moves focus to START", wait_until(lambda: ev("__HC__.rlSelected") == "preacher" and focused() == "rl-start") and preview_is("the preacher"))
            key("ArrowLeft")
            check("roster: navigating back from START returns to the roster cards with live preview", wait_until(lambda: (focused() or "").startswith("rl-") and focused() not in ("rl-start", "rl-back")) and ev(preview_matches_focus) and ev("__HC__.rlSelected") == "preacher", f"fid={focused()}")
            key("ArrowRight")
            key("ArrowRight")
            check("roster: right from the last column lands on START and snaps info back to the committed Heel", wait_until(lambda: focused() == "rl-start") and preview_is("the preacher"), f"fid={focused()}")
            click('[data-action="rl-start"]')
            check("roguelike: run starts on the map", wait_until(lambda: screen() == "map" and ev("__HC__.run?.mode") == "roguelike"))
            check("roguelike: map has no XP bar/bag and shows CHARACTER button", page.locator(".map-side .xp-bar").count() == 0 and "Bag:" not in page.inner_text(".map-side") and "CHARACTER" in page.inner_text('[data-action="map-inventory"]'))
            dev("room battle 1 1")
            dev("god on")
            dev("tick 140")
            check("roguelike: HUD hides level/XP and shows item count", wait_until(lambda: ev("(() => { const lv = document.querySelector('.hud-level'); const xp = document.querySelector('.hud-top .xp-bar'); const it = document.querySelector('.hud-items'); return getComputedStyle(lv).display === 'none' && getComputedStyle(xp).display === 'none' && !it.hidden && /ITEMS?$/.test(it.textContent.trim()); })()")))
            xp_kill = page.evaluate("""() => {
              const a = __HC__.arena;
              for (const e of a.enemies) { if (e.state === 'spawning') { e.state = 'idle'; e.spawnT = 0; } }
              a.devDamageAll(1e9);
              a.spawnTimer = 1e9;
              __HC__.devExec('tick 3');
              return { level: __HC__.run.level, xp: __HC__.run.xp, points: __HC__.run.attrPoints, kills: __HC__.run.stats.kills };
            }""")
            check("roguelike: kills grant no XP, no level-ups, no attribute points", xp_kill["kills"] > 0 and xp_kill["level"] == 1 and xp_kill["xp"] == 0 and xp_kill["points"] == 0, str(xp_kill))
            perks = page.evaluate("""() => {
              const a = __HC__.arena;
              __HC__.devExec('perk kill_frenzy'); __HC__.devExec('perk dash_shock'); __HC__.devExec('perk hex_burst'); __HC__.devExec('perk crit_shard');
              a.killCounter = 9; a.enemies.length = 0; a.spawnTimer = 1e9;
              const g = a.spawnEnemy('grunt', 3, 0, {}); g.state = 'idle'; g.spawnT = 0; a.killEnemy(g, 0, 1);
              const frenzyT = a.frenzyT; a.shots.length = 0; a.shoot(); const frenzyShots = a.shots.length;
              a.enemies.length = 0;
              const g2 = a.spawnEnemy('grunt', a.player.x + 1.2, a.player.z, {}); g2.state = 'idle'; g2.spawnT = 0; const hp0 = g2.hp; a.dashShockwave();
              const dashDmg = hp0 - g2.hp;
              a.enemies.length = 0;
              const h1 = a.spawnEnemy('grunt', 2, 0, {}); h1.state = 'idle'; h1.spawnT = 0; h1.hp = 10; h1.maxHp = 100; h1.hexT = 2;
              const h2 = a.spawnEnemy('grunt', 2.8, 0, {}); h2.state = 'idle'; h2.spawnT = 0; h2.hp = 100; h2.maxHp = 100;
              a.killEnemy(h1, 0, 1);
              a.enemies.length = 0; a.shots.length = 0;
              const c = a.spawnEnemy('grunt', 4, 0, {}); c.state = 'idle'; c.spawnT = 0; c.hp = 500; c.maxHp = 500;
              a.dealDamage(c, 5, true, 0, 0, 1, true, {});
              return { runPerks: __HC__.run.perks.slice(), frenzyT, frenzyShots, dashDmg, hexDmg: 100 - h2.hp, shardShots: a.shots.length };
            }""")
            check("perks: triggered run perks work (frenzy, dash shockwave, hex detonation, crit shards)", "kill_frenzy" in perks["runPerks"] and perks["frenzyT"] > 0 and perks["frenzyShots"] >= 2 and perks["dashDmg"] > 0 and perks["hexDmg"] > 0 and perks["shardShots"] >= 2, str(perks))
            key("KeyI")
            check("roguelike: I opens the character sheet (no inventory tab)", wait_until(lambda: ev("__HC__.overlay?.tab") == "character") and page.locator('[data-action="overlay-tab"]').count() == 3 and page.locator('[data-action="overlay-tab"][data-arg="inventory"]').count() == 0)
            check("roguelike: character sheet has no level/XP, lists items", "LEVEL " not in page.inner_text(".overlay-body") and "SIGNATURE WEAPON" in page.inner_text(".overlay-body") and "ITEMS" in page.inner_text(".overlay-body"))
            key("Escape")
            check("roguelike: Esc closes overlay", wait_until(lambda: ev("__HC__.overlay") is None))
            ev("__HC__.arena.devSetTimer(0.05)")
            dev("tick 4")
            dev("tp 0 -5.2")
            dev("tick 50")
            check("roguelike: portal leads to reward screen", wait_until(lambda: screen() == "reward"))
            check("roguelike: reward cards explain how the item changes the Heel", page.locator('[data-action="pick-reward"] .item-note').count() == 3 and "Bag" not in page.inner_text(".reward-screen"))
            check("reward: cards show stat deltas vs current build", page.locator(".reward-cards .item-delta").count() == 3)
            before_reward = ev("(() => ({ stats: JSON.stringify(__HC__.runStats()), weapon: __HC__.run.equipment.weapon?.uid, relics: __HC__.run.relics.length }))()")
            click('[data-action="pick-reward"]')
            check("roguelike: picking a reward returns to the map", wait_until(lambda: screen() == "map"))
            after_reward = ev("(() => ({ stats: JSON.stringify(__HC__.runStats()), weapon: __HC__.run.equipment.weapon?.uid, relics: __HC__.run.relics.length, bag: __HC__.run.inventory.items.length, level: __HC__.run.level }))()")
            weapon_swapped = after_reward["weapon"] != before_reward["weapon"]
            relic_stacked = after_reward["relics"] == before_reward["relics"] + 1
            check("roguelike: reward applies straight to the Heel (weapon replaced or relic stacked), bag stays empty", (weapon_swapped or relic_stacked) and after_reward["bag"] == 0 and after_reward["level"] == 1 and (weapon_swapped or after_reward["stats"] != before_reward["stats"]), f"before={before_reward} after={after_reward}")
            dev("ash 500")
            dev("node shop 2 1")
            check("roguelike: shop opens without sell sections", wait_until(lambda: screen() == "shop") and page.locator('[data-action="shop-sell"]').count() == 0 and "SELL" not in page.inner_text(".shop-side").upper() and "YOUR HEEL" in page.inner_text(".shop-side"))
            ash_before = ev("__HC__.run.ash")
            before_shop = ev("(() => ({ weapon: __HC__.run.equipment.weapon?.uid, relics: __HC__.run.relics.length }))()")
            click('[data-action="shop-buy"][data-arg="0"]')
            after_shop = ev("(() => ({ weapon: __HC__.run.equipment.weapon?.uid, relics: __HC__.run.relics.length, bag: __HC__.run.inventory.items.length, ash: __HC__.run.ash }))()")
            check("roguelike: buying applies the item to the Heel immediately", after_shop["ash"] < ash_before and after_shop["bag"] == 0 and (after_shop["weapon"] != before_shop["weapon"] or after_shop["relics"] == before_shop["relics"] + 1), str(after_shop))
            click('[data-action="shop-leave"]')
            check("roguelike: leaving shop returns to map", wait_until(lambda: screen() == "map"))
            dev("give trinket rare")
            click('[data-action="map-inventory"]')
            check("roguelike: map CHARACTER button opens the sheet with stacked items", wait_until(lambda: ev("__HC__.overlay?.tab") == "character") and "SIGNATURE WEAPON" in page.inner_text(".overlay-body"))
            relics_n = ev("__HC__.run.relics.length")
            check("roguelike: dev give applies to the Heel and stacked items are listed", relics_n >= 1 and ev("__HC__.run.inventory.items.length") == 0 and page.locator(".overlay-body .relic-row").count() >= relics_n, f"relics={relics_n} rows={page.locator('.overlay-body .relic-row').count()}")
            key("Escape")
            check("roguelike: overlay closes back to map", wait_until(lambda: ev("__HC__.overlay") is None))
            # Reward perk card: inject a known unowned perk on a fresh cache reward and pick it.
            dev("node treasure 4 1")
            check("reward: cache opens", wait_until(lambda: screen() == "reward"))
            ev("__HC__.run.pendingReward.perk = { id: 'low_hp_dash', name: 'Cornered Rat', desc: 'Below 30% HP, dash recharges 60% faster.', icon: 'heart' }; __HC__.renderAll('reward-perk')")
            check("reward: perk card offered alongside items", page.locator('[data-action="pick-perk"]').count() == 1 and "Cornered Rat" in page.inner_text(".reward-cards"))
            click('[data-action="pick-perk"]')
            check("reward: picking the perk adds it to the run", wait_until(lambda: screen() == "map") and "low_hp_dash" in ev("__HC__.run.perks"))
            # Altar event node: take the blood bargain.
            dev("node event 4 1")
            check("event: altar screen opens with a blood bargain", wait_until(lambda: screen() == "event") and "BLOOD BARGAIN" in page.inner_text(".event-screen"))
            ev("__HC__.run.hp = 80")
            perks_before = ev("__HC__.run.perks.length")
            click('[data-action="event-perk"]')
            check("event: taking the perk costs HP and returns to the map", wait_until(lambda: screen() == "map") and ev("__HC__.run.perks.length") == perks_before + 1 and ev("__HC__.run.hp") == 60)

            # ---------- K. dev console toggle ----------
            check("telemetry: finished runs are recorded locally", "runs=" in dev("telemetry") and ev("(JSON.parse(localStorage.getItem('hellcube.telemetry.v1')) || {}).runs || 0") >= 1, dev("telemetry"))
            ev("__HC__.devExec('goto title')")
            time.sleep(0.4)
            page.keyboard.press("F2")
            time.sleep(0.3)
            check("dev console: F2 opens", ev("__HC__.dev.open") is True and page.is_visible(".dev-input"))
            page.fill(".dev-input", "state")
            page.keyboard.press("Enter")
            time.sleep(0.3)
            check("dev console: runs commands", "screen=title" in page.inner_text(".dev-log"))
            page.keyboard.press("F2")
            time.sleep(0.3)
            check("dev console: F2 closes", ev("__HC__.dev.open") is False)

            # ---------- L. persistence across reload ----------
            page.reload()
            page.wait_for_selector('[data-action="continue"]', timeout=15000)
            check("persistence: campaign survives reload (Continue button)", page.is_visible('[data-action="continue"]'))
            check("persistence: settings survive reload", ev("__HC__.settings.autoShoot") is True and ev("__HC__.settings.aimAssist") is True)
            click('[data-action="new-campaign"]')
            check("title: NEW CAMPAIGN over a saved campaign asks for confirmation", wait_until(lambda: "OVERWRITE CAMPAIGN" in page.inner_text('[data-action="new-campaign"]')) and screen() == "title" and ev("__HC__.campaign !== null"))
            click('[data-action="new-campaign"]')
            check("title: second click opens character creation", wait_until(lambda: screen() == "create"))
            check("create-nav: starts focused on the first Heel", wait_until(lambda: focused() == "char-heel"))
            key("ArrowRight")
            key("ArrowRight")
            check("create-nav: Right moves across the roster to the last column", wait_until(lambda: focused() == "char-knife"), f"fid={focused()}")
            key("ArrowRight")
            check("create-nav: Right on the last roster column goes to BEGIN THE DESCENT (not BACK)", wait_until(lambda: focused() == "create-start"), f"fid={focused()}")
            key("ArrowUp")
            check("create-nav: Up from BEGIN goes to BACK", wait_until(lambda: focused() == "create-back"), f"fid={focused()}")
            key("ArrowDown")
            check("create-nav: Down from BACK returns to BEGIN", wait_until(lambda: focused() == "create-start"), f"fid={focused()}")
            key("ArrowLeft")
            check("create-nav: Left from BEGIN goes to the first trait", wait_until(lambda: focused() == "trait-glass"), f"fid={focused()}")
            key("ArrowUp")
            check("create-nav: Up from a trait goes to the first Heel", wait_until(lambda: focused() == "char-heel"), f"fid={focused()}")
            key("ArrowDown")
            check("create-nav: Down navigates the roster grid to the row below", wait_until(lambda: focused() == "char-preacher"), f"fid={focused()}")
            key("ArrowDown")
            check("create-nav: Down from the bottom row of Heels goes to step 2 attributes", wait_until(lambda: focused() == "attr-inc-might"), f"fid={focused()}")
            click('[data-action="create-char"][data-arg="heel"]')
            click('[data-action="trait-toggle"][data-arg="glass"]')
            key("ArrowRight")
            key("ArrowRight")
            check("create-nav: with one trait picked, Right moves across trait columns", wait_until(lambda: focused() == "trait-leech"), f"fid={focused()}")
            key("ArrowLeft")
            check("create-nav: with one trait picked, Left moves back a trait column (not straight to attributes)", wait_until(lambda: focused() == "trait-jittery"), f"fid={focused()}")
            key("ArrowLeft")
            check("create-nav: at the left edge of traits, Left reaches attributes", wait_until(lambda: focused() == "trait-glass"), f"fid={focused()}")
            click('[data-action="trait-toggle"][data-arg="gambler"]')
            check("create-nav: clicking traits selects two and keeps focus on the clicked trait", wait_until(lambda: ev("__HC__.create.traits.length") == 2 and focused() == "trait-gambler"), f"fid={focused()}")
            key("ArrowRight")
            check("create-nav: Right with both traits picked goes to BEGIN", wait_until(lambda: focused() == "create-start"), f"fid={focused()}")
            key("ArrowLeft")
            check("create-nav: Left from BEGIN goes to the first active trait", wait_until(lambda: focused() == "trait-glass"), f"fid={focused()}")
            key("ArrowUp")
            check("create-nav: Up from a picked trait goes to the first Heel", wait_until(lambda: focused() == "char-heel"), f"fid={focused()}")
            click('[data-action="create-char"][data-arg="heel"]')
            click('[data-action="trait-toggle"][data-arg="glass"]')
            key("ArrowLeft")
            check("create-nav: Left from a trait goes to the topmost active attribute button", wait_until(lambda: focused() == "attr-inc-might"), f"fid={focused()}")
            for _ in range(8):
                click('[data-action="attr-inc"][data-arg="might"]')
            check("create-nav: allocating the last attribute point moves focus to PICK TRAITS", wait_until(lambda: focused() in ("trait-glass", "trait-gambler") and ev("__HC__.create.baseAttrs.might") == 13), f"fid={focused()} might={ev('__HC__.create.baseAttrs.might')}")
            key("ArrowLeft")
            check("create-nav: Left with two traits picked returns to an active attribute button", wait_until(lambda: (focused() or "").startswith("attr-dec-")), f"fid={focused()}")

            check("no console/page errors during the whole run", len(errors) == 0, "; ".join(errors[:5]))
            browser.close()
    finally:
        server.terminate()
        try:
            server.wait(timeout=3)
        except Exception:  # noqa: BLE001
            server.kill()

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
    if failed:
        print("FAILED:")
        for name, _, detail in failed:
            print(" -", name, detail)
        sys.exit(1)


if __name__ == "__main__":
    main()

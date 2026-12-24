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

            # ---------- B. keyboard menu navigation ----------
            check("kbd: initial focus on first menu item", wait_until(lambda: focused() == "menu-new"))
            key("ArrowDown")
            check("kbd: down -> ROGUELIKE RUN", wait_until(lambda: focused() == "menu-roguelike"))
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
            page.fill("#hero-name", "Smoke")
            click('[data-action="create-char"][data-arg="butcher"]')
            click('[data-action="attr-inc"][data-arg="might"]')
            click('[data-action="attr-inc"][data-arg="might"]')
            click('[data-action="trait-toggle"][data-arg="berserker"]')
            click('[data-action="trait-toggle"][data-arg="giant"]')
            click('[data-action="create-start"]')
            check("create: campaign created -> hub", wait_until(lambda: screen() == "hub"))
            check("create: name/char/traits/attrs saved", ev("(() => { const c = __HC__.campaign; return c.name === 'Smoke' && c.characterId === 'butcher' && c.traits.includes('berserker') && c.traits.includes('giant') && c.baseAttrs.might === 7; })()"))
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
            check("map: focus lands on an available node", wait_until(lambda: (focused() or "").startswith("node-")))
            nid = ev("__HC__.run.available[0]")
            click(f'[data-action="enter-node"][data-arg="{nid}"]')
            check("combat: arena created", wait_until(lambda: screen() == "combat" and ev("__HC__.arena !== null")))
            dev("tick 140")
            check("combat: wave spawned", ev("__HC__.arena.enemies.length") > 0 and ev("__HC__.arena.phase") == "fighting")
            dev("god on")
            dev("freeze off")
            time.sleep(0.9)
            check("combat: auto-shoot fires without input", ev("__HC__.arena.player.firing") is True)
            dev("tick 1")  # freeze again for deterministic clearing
            dev("dmg 100000")
            dev("tick 10")
            waves = ev("__HC__.arena.waveInfo.total")
            for _ in range(waves):
                if ev("__HC__.arena.phase") == "cleared":
                    break
                dev("tick 200")
                dev("dmg 100000")
                dev("tick 12")
            check("combat: all waves cleared, portal opens", ev("__HC__.arena.phase") == "cleared" and ev("__HC__.arena.portal.active") is True)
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
            click('[data-action="options-back"]')
            check("options: back returns to title", wait_until(lambda: screen() == "title"))

            # ---------- J. boss, act transition, death, victory ----------
            dev("room boss 1 8")
            dev("god on")
            dev("tick 180")
            check("boss: spawned with health bar", ev("__HC__.arena.boss !== null") and ev("__HC__.arena.bossHealth !== null"))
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

            # ---------- K. dev console toggle ----------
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

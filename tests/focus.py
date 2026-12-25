"""F1 regression suite. Run python3 tests/focus.py after bun run build."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright
from smoke import CHROME_CANDIDATES, FAKE_PAD, ROOT


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(page, full_hd, captures):
    def capture(name):
        if captures:
            captures.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=captures / f"after-{page.viewport_size['width']}-{name}.png")

    def settle():
        page.evaluate("""async () => {
          for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
        }""")

    def key(code):
        page.keyboard.press(code)
        settle()

    def pad(*buttons):
        for pressed in (True, False):
            page.evaluate("""([ids, down]) => {
              for (const id of ids) __pad.buttons[id].pressed = down
            }""", [buttons, pressed])
            settle()

    def expect(fid):
        actual = page.evaluate("""() => {
          const el = document.activeElement
          const root = document.querySelector('#overlay.active') || document.querySelector('#ui')
          const ring = root.querySelectorAll('.focused')
          const r = el.getBoundingClientRect()
          const style = getComputedStyle(el)
          return [el.dataset.fid, ring.length, ring[0] === el,
            style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
            r.top >= 6 && r.left >= 6 && r.bottom <= innerHeight-6 && r.right <= innerWidth-6,
            el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))]
        }""")
        assert actual == [fid, 1, True, True, True, True], (fid, actual)

    page.wait_for_selector('[data-fid=menu-new]')
    settle()
    page.mouse.move(1, 1)
    settle()
    key('ArrowDown')
    expect('menu-roguelike')
    page.keyboard.down('Enter')
    settle()
    expect('rl-heel')
    page.keyboard.press('Enter')  # repeated keydown while held
    settle()
    expect('rl-heel')
    key('ArrowRight')
    expect('rl-butcher')
    key('Space')
    expect('rl-start')
    page.set_viewport_size(dict(width=960, height=540))
    settle()
    expect('rl-start')
    if full_hd:
        page.set_viewport_size(dict(width=1920, height=1080))
        settle()
        expect('rl-start')
    key('Escape')
    page.click('[data-fid=menu-options]')
    settle()
    assert not page.evaluate("document.body.classList.contains('kb-nav')")
    key('Tab')
    expect('opt-music')
    before = float(page.input_value('[data-fid=opt-music]'))
    key('ArrowRight')
    assert abs(float(page.input_value('[data-fid=opt-music]')) - before - .05) < 1e-6
    key('ArrowLeft')
    assert float(page.input_value('[data-fid=opt-music]')) == before
    key('ArrowDown')
    expect('opt-sfx')
    key('Shift+Tab')
    expect('opt-music')
    key('Tab')
    key('Tab')
    expect('opt-muted')
    for code in ['Enter', 'Space', 'NumpadEnter']:
        old = page.evaluate('__HC__.settings.muted')
        key(code)
        assert page.evaluate('__HC__.settings.muted') != old, code
        expect('opt-muted')
    page.mouse.move(20, 30)
    settle()
    assert not page.evaluate("document.body.classList.contains('kb-nav')")
    key('ArrowUp')
    expect('opt-sfx')
    key('Escape')
    page.click('[data-fid=menu-roguelike]')
    settle()
    pad(0, 1)
    assert page.evaluate('__HC__.screen') == 'title'
    page.click('[data-fid=menu-roguelike]')
    settle()
    pad(14)
    expect('rl-heel')
    pad(15)
    expect('rl-butcher')
    pad(0)
    expect('rl-start')
    capture('start')
    pad(0)
    expect('node-n_0_1')
    capture('map')
    key('i')
    page.wait_for_selector('#overlay.active')
    settle()
    # Cycle the entire active dialog using native Tab and reverse Tab.
    controls = page.locator('#overlay button:visible:enabled, #overlay input:visible:enabled').count()
    start = page.evaluate('document.activeElement.dataset.fid')
    assert controls > 1 and start
    for code in ('Tab', 'Shift+Tab'):
        for _ in range(controls):
            key(code)
            assert page.evaluate("document.activeElement.closest('#overlay') !== null")
        expect(start)
    key('Escape')
    expect('node-n_0_1')
    # Hold D-pad Right while Y opens the sheet. It must not move off Character.
    page.evaluate("__pad.buttons[15].pressed = true")
    settle()
    opener = page.evaluate("document.activeElement.dataset.fid")
    assert opener in ('map-inventory', 'map-menu')
    page.evaluate("__pad.buttons[3].pressed = true")
    page.wait_for_selector('#overlay.active')
    page.wait_for_timeout(950)
    page.evaluate("async () => { for(let i=0;i<20;i++) await new Promise(requestAnimationFrame) }")
    expect('ov-tab-character')
    page.evaluate("() => { __pad.buttons[15].pressed = __pad.buttons[3].pressed = false }")
    settle()
    pad(15)
    expect('ov-tab-howto')
    pad(1)
    expect(opener)
    key('F2')
    page.keyboard.type('hello world')
    key('ArrowLeft')
    assert page.input_value('.dev-input') == 'hello world'
    key('Escape')
    expect(opener)
    assert page.evaluate('window.scrollY') == 0
    print('PASS keyboard, pointer, pad, resize, sliders, activation, modal and focus restoration')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--full-hd', action='store_true', help='Run at 1920x1080 with a resize round trip')
    parser.add_argument('--captures', type=Path)
    args = parser.parse_args()
    root = Path(os.environ.get('HELLCUBE_DIST', ROOT / 'dist'))
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=next((p for p in CHROME_CANDIDATES if p and Path(p).exists()), None),
                args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            width = 1920 if args.full_hd else 1280
            page = browser.new_page(viewport=dict(width=width, height=width * 9 // 16))
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.add_init_script(FAKE_PAD)
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            exercise(page, args.full_hd, args.captures)
            assert not errors, errors
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    main()

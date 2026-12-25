"""Run after bun run build. Strict mode checks N01. --observe records the baseline."""
import argparse
import functools
import http.server
import json
import os
from pathlib import Path
import shutil
import threading

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


READ = """() => {
  const items = [...document.querySelectorAll('#ui .focused')];
  const el = items[0];
  const result = {count: items.length, focus: el?.dataset.fid || null,
    native: !!el && document.activeElement === el,
    keyboard: document.body.classList.contains('kb-nav'),
    committed: window.__HC__?.rlSelected};
  if (!el) return result;
  const r = el.getBoundingClientRect();
  let l = 0, t = 0, b = innerHeight, a = innerWidth;
  for(let p = el.parentElement; p; p = p.parentElement) {
    const c = getComputedStyle(p), q = p.getBoundingClientRect();
    if(c.overflowY !== 'visible') {
      t = Math.max(t,q.top+p.clientTop);
      b = Math.min(b,q.top+p.clientTop+p.clientHeight);
    }
    if(c.overflowX !== 'visible') {
      l = Math.max(l,q.left+p.clientLeft);
      a = Math.min(a,q.left+p.clientLeft+p.clientWidth);
    }
  }
  result.y = [Math.round(r.top),Math.round(r.bottom)];
  result.visible = r.width>0 && r.height>0 && r.top>=t && r.bottom<=b &&
    r.left>=l && r.right<=a && el.contains(document.elementFromPoint(
      (r.left+r.right)/2,(r.top+r.bottom)/2));
  return result;
}"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--observe', action='store_true')
    parser.add_argument('--sizes', nargs='+', default=['960x540'])
    args = parser.parse_args()
    if not (ROOT / 'dist/index.html').exists():
        parser.error('Build first with bun run build')
    handler = functools.partial(QuietHandler, directory=str(ROOT / 'dist'))
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    failures = 0
    errors = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.getenv('CHROME_PATH') or shutil.which('google-chrome')
                or shutil.which('chromium'),
                args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            for size in args.sizes:
                width, height = map(int, size.split('x'))
                page = browser.new_page(viewport=dict(width=width, height=height))
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(f'http://127.0.0.1:{server.server_port}/')
                page.click('[data-fid=menu-roguelike]')
                page.mouse.move(1, 1)
                page.wait_for_selector('[data-fid=rl-heel]')
                page.evaluate('async () => { await document.fonts.ready }')
                for key, expected, hero in [
                    (None, 'rl-heel', 'heel'),
                    ('ArrowRight', 'rl-butcher', 'heel'),
                    ('Enter', 'rl-start', 'butcher'),
                    ('Enter', 'node-n_0_1', 'butcher'),
                ]:
                    if key:
                        page.keyboard.press(key)
                    page.evaluate("""async () => {
                      for (let i=0;i<4;i++) await new Promise(requestAnimationFrame);
                    }""")
                    page.wait_for_timeout(350)
                    row = page.evaluate(READ)
                    passed = (row['count'] == 1 and row['focus'] == expected
                              and row.get('visible') and row.get('committed') == hero
                              and (not key or (row['native'] and row['keyboard'])))
                    failures += int(not passed)
                    print(json.dumps(dict(size=size, key=key, expected=expected,
                                          passed=bool(passed), **row)), flush=True)
                page.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()
    print(json.dumps(dict(failed_steps=failures, page_errors=errors)))
    return int(bool(errors or (failures and not args.observe)))


if __name__ == '__main__':
    raise SystemExit(main())

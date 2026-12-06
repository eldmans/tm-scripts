# -*- coding: utf-8 -*-
"""
Headless Chromium regression test for MOSSAD Grok Library filter & slideshow (v1.4.75).
Runs against the built mossad.user.js bundle in a real browser DOM (real MutationObserver,
real CSS display:none !important, real getComputedStyle, real getBoundingClientRect).
Usage: python tests/v189_browser_test.py
"""
import json
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUNDLE_PATH = os.path.join(ROOT, "mossad.user.js")

CHROME_PATHS = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
]


def find_browser():
    for p in CHROME_PATHS:
        if os.path.exists(p):
            return p
    return None


def main():
    browser = find_browser()
    if not browser:
        print("ERROR: Chrome/Edge not found")
        sys.exit(1)

    with open(BUNDLE_PATH, "r", encoding="utf-8") as f:
        bundle = f.read()

    # Patch only hostname in-memory for the local test harness so mossadMain() boots as grok.com
    test_bundle = re.sub(
        r"const\s+hostname\s*=\s*location\.hostname\.toLowerCase\(\)\s*;",
        "const hostname='grok.com';",
        bundle,
        count=1,
    )

    expose = (
        "window.__TEST_API = { "
        "grokApplyLibraryFilterAndBadges, grokLibraryStepFiltered, "
        "getGrokMedia, getActiveVideo, triggerNextSlide, scheduleNextSlideCycle, "
        "stopSlideshow, startSlideshow, config, "
        "setActiveState: (v) => { slideshowActive = v; slideshowPaused = false; } "
        "};\n"
    )
    idx = test_bundle.rfind("} // /mossadMain")
    assert idx != -1, "Could not find } // /mossadMain marker in mossad.user.js"
    test_bundle = test_bundle[:idx] + expose + test_bundle[idx:]

    html = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  body {{ margin: 0; background: #111; color: #eee; }}
  #lib-grid {{ display: grid; grid-template-columns: repeat(3, 220px); gap: 12px; padding: 16px; }}
  [role="listitem"] {{ width: 220px; height: 180px; position: relative; background: #222; }}
  [role="listitem"] video, [role="listitem"] img {{ width: 220px; height: 180px; display: block; }}
  [role="dialog"] {{ position: fixed; inset: 0; background: rgba(0,0,0,0.9); z-index: 1000; display: flex; align-items: center; justify-content: center; }}
  [role="dialog"] .viewer-wrap {{ width: 640px; height: 480px; position: relative; }}
  [role="dialog"] video, [role="dialog"] img {{ width: 640px; height: 480px; display: block; position: absolute; top: 0; left: 0; }}
</style>
<script>
window.__bootErr = null;
window.addEventListener('error', function(e) {{ window.__bootErr = (e.message || e) + ' @' + e.lineno; }});
window.__gm = {{}};
function GM_getValue(k, d) {{ return k in window.__gm ? window.__gm[k] : d; }}
function GM_setValue(k, v) {{ window.__gm[k] = v; }}
function GM_deleteValue(k) {{ delete window.__gm[k]; }}
function GM_addValueChangeListener() {{ return 1; }}
function GM_registerMenuCommand() {{ return 1; }}
function GM_unregisterMenuCommand() {{}}
function GM_openInTab() {{}}
window.__gmDownloads = [];
function GM_download(opts) {{
  window.__gmDownloads.push(typeof opts === 'string' ? opts : (opts && opts.url));
  if (opts && typeof opts.onload === 'function') setTimeout(opts.onload, 10);
}}
function GM_xmlhttpRequest(opts) {{
  if (opts && typeof opts.onload === 'function') {{
    setTimeout(() => opts.onload({{ status: 200, response: new Blob([new Uint8Array(16)], {{ type: 'video/mp4' }}), responseHeaders: '' }}), 10);
  }}
}}
var GM_info = {{ script: {{ version: 'test' }} }};
</script>
</head>
<body>
<main id="lib-grid"></main>
<pre id="test-result">RUNNING</pre>
<script>
const U1 = '11111111-0000-4000-8000-000000000001';
const U2 = '22222222-0000-4000-8000-000000000002';
const U3 = '33333333-0000-4000-8000-000000000003';
const U4 = '44444444-0000-4000-8000-000000000004';

const grid = document.getElementById('lib-grid');

// Card 1: video without duration (NaN -> SVG play badge)
const vc1 = document.createElement('div');
vc1.setAttribute('role', 'listitem');
const fav1 = document.createElement('button');
fav1.setAttribute('aria-label', 'Favorite');
const link1 = document.createElement('a');
link1.href = 'https://grok.com/imagine/post/' + U1;
const v1 = document.createElement('video');
v1.setAttribute('src', 'https://assets.grok.com/generated/' + U1 + '/thumb.mp4');
link1.appendChild(v1);
vc1.append(fav1, link1);

// Card 2: photo card
const pc1 = document.createElement('div');
pc1.setAttribute('role', 'listitem');
const im1 = document.createElement('img');
im1.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
Object.defineProperty(im1, 'naturalWidth', {{ get: () => 512 }});
Object.defineProperty(im1, 'naturalHeight', {{ get: () => 512 }});
pc1.appendChild(im1);

// Card 3: second video card
const vc2 = document.createElement('div');
vc2.setAttribute('role', 'listitem');
const fav2 = document.createElement('button');
fav2.setAttribute('aria-label', 'Favorite');
const link2 = document.createElement('a');
link2.href = 'https://grok.com/imagine/post/' + U2;
const v2 = document.createElement('video');
v2.setAttribute('src', 'https://assets.grok.com/generated/' + U2 + '/thumb.mp4');
link2.appendChild(v2);
vc2.append(fav2, link2);

grid.append(vc1, pc1, vc2);
</script>
<script src="/mossad.js"></script>
<script>
(async () => {{
  const results = [];
  const check = (name, cond, info = '') => {{
    results.push({{ name, ok: !!cond, info: String(info || '') }});
  }};
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const A = window.__TEST_API;

  try {{
    if (!A) throw new Error('__TEST_API missing, bootErr=' + window.__bootErr);
    A.config.grokLibraryFilter = 'video';
    A.config.downloadType = 'none';
    A.config.autoFS = false;
    A.config.slideshowDirections = ['down'];

    // Test 1: No infinite MutationObserver loop when video cards have no duration (SVG play badge)
    let scanCalls = 0;
    const prevWinApply = window.grokApplyLibraryFilterAndBadges;
    window.grokApplyLibraryFilterAndBadges = function() {{
      scanCalls++;
      return prevWinApply.apply(this, arguments);
    }};
    window.grokApplyLibraryFilterAndBadges();
    await sleep(900);
    check('no_infinite_mutation_loop', scanCalls <= 2, 'scanCalls=' + scanCalls);

    // Check grid filtering in CSS
    check('photo_card_hidden_display_none', getComputedStyle(pc1).display === 'none', getComputedStyle(pc1).display);
    check('video_card_visible', getComputedStyle(vc1).display !== 'none', getComputedStyle(vc1).display);

    // Test 2: Open viewer modal with 0x0 loading video + poster img -> must NEVER be hidden
    let gridPauseCalls = 0;
    Object.defineProperty(v1, 'paused', {{ get: () => false, configurable: true }});
    v1.pause = () => {{ gridPauseCalls++; }};

    const dlg = document.createElement('div');
    dlg.setAttribute('role', 'dialog');
    const wrap = document.createElement('div');
    wrap.className = 'viewer-wrap';
    const poster = document.createElement('img');
    poster.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    Object.defineProperty(poster, 'naturalWidth', {{ get: () => 512 }});
    Object.defineProperty(poster, 'naturalHeight', {{ get: () => 512 }});
    const dv = document.createElement('video');
    dv.setAttribute('src', 'https://assets.grok.com/generated/' + U1 + '/video_a.mp4');
    Object.defineProperty(dv, 'duration', {{ get: () => 5, configurable: true }});
    Object.defineProperty(dv, 'paused', {{ get: () => false, configurable: true }});
    let dlgPauseCalls = 0;
    dv.pause = () => {{ dlgPauseCalls++; }};
    const nextBtn = document.createElement('button');
    nextBtn.setAttribute('aria-label', 'Next');
    wrap.append(poster, dv, nextBtn);
    dlg.appendChild(wrap);
    document.body.appendChild(dlg);

    prevWinApply();
    await sleep(200);
    check('dialog_never_hidden', getComputedStyle(dlg).display !== 'none' && !dlg.querySelector('[data-mossad-lib-hidden="1"]'));
    check('background_grid_video_paused_when_dialog_open', gridPauseCalls >= 1 && dlgPauseCalls === 0, 'gridPause=' + gridPauseCalls + ' dlgPause=' + dlgPauseCalls);

    // Test 3: Dialog open -> grokLibraryStepFiltered clicks Next ONCE and never clicks grid Favorite/links behind modal
    let nextClicks = 0, gridClicks = 0;
    nextBtn.addEventListener('click', () => {{ nextClicks++; }});
    fav1.addEventListener('click', () => {{ gridClicks++; }});
    fav2.addEventListener('click', () => {{ gridClicks++; }});
    link1.addEventListener('click', (e) => {{ e.preventDefault(); gridClicks++; }});
    link2.addEventListener('click', (e) => {{ e.preventDefault(); gridClicks++; }});
    A.grokLibraryStepFiltered('down', true);
    check('dialog_step_uses_viewer_next_once_no_grid_click', nextClicks === 1 && gridClicks === 0, 'next=' + nextClicks + ' grid=' + gridClicks);

    // Test 4: getActiveVideo & getGrokMedia stay locked to dialog even while dialog media src is empty (loading)
    dv.removeAttribute('src');
    const loadingMedia = A.getGrokMedia();
    check('getGrokMedia_does_not_leak_to_grid_while_dialog_loading', loadingMedia === null || (loadingMedia.url && loadingMedia.url.startsWith('data:')), JSON.stringify(loadingMedia));
    dv.setAttribute('src', 'https://assets.grok.com/generated/' + U1 + '/video_a.mp4');
    check('getActiveVideo_prefers_dialog_video', A.getActiveVideo() === dv);

    // Test 5: 60s auto-dl guard uses media URL on /library, so Video A and Video B both download!
    A.config.downloadType = 'video';
    A.config.checkHistory = false;
    A.setActiveState(true);
    sessionStorage.removeItem('mossad_auto_dl_url');
    sessionStorage.removeItem('mossad_auto_dl_time');
    A.triggerNextSlide('test-a');
    await sleep(120);
    const dlAfterA = sessionStorage.getItem('mossad_auto_dl_url') || '';
    dv.setAttribute('src', 'https://assets.grok.com/generated/' + U2 + '/video_b.mp4');
    A.triggerNextSlide('test-b');
    await sleep(120);
    const dlAfterB = sessionStorage.getItem('mossad_auto_dl_url') || '';
    A.stopSlideshow();
    check('library_autodl_guard_distinguishes_videos', dlAfterA.includes('video_a.mp4') && dlAfterB.includes('video_b.mp4'), dlAfterA + ' -> ' + dlAfterB);

    // Test 6: scheduleNextSlideCycle skips photo in dialog when filter === 'video' (does not start photo countdown)
    dv.remove();
    A.config.downloadType = 'none';
    A.config.slideshowDelay = 5;
    A.config.grokLibraryFilter = 'video';
    let photoNextClicks = 0;
    const onNextPhoto = () => {{ photoNextClicks++; }};
    nextBtn.addEventListener('click', onNextPhoto);
    A.setActiveState(true);
    A.scheduleNextSlideCycle(0);
    await sleep(260);
    A.stopSlideshow();
    nextBtn.removeEventListener('click', onNextPhoto);
    check('video_filter_skips_photo_instead_of_photo_timer', photoNextClicks >= 1, 'photoNextClicks=' + photoNextClicks);

    // Test 7: Grid mode (no dialog) steps to next video card link, never Favorite button
    dlg.remove();
    nextClicks = 0;
    let link2Clicks = 0, fav2Clicks = 0;
    vc1.setAttribute('aria-current', 'true');
    fav2.addEventListener('click', () => {{ fav2Clicks++; }});
    link2.addEventListener('click', (e) => {{ e.preventDefault(); link2Clicks++; }});
    A.grokLibraryStepFiltered('down', true);
    check('grid_step_clicks_link_once_not_action_button', link2Clicks === 1 && fav2Clicks === 0, 'link2=' + link2Clicks + ' fav2=' + fav2Clicks);
  }} catch (e) {{
    results.push({{ name: 'exception', ok: false, info: e && (e.stack || e.message) }});
  }}

  document.getElementById('test-result').textContent = JSON.stringify(results);
}})();
</script>
</body>
</html>
"""

    import http.server
    import threading

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path == "/mossad.js":
                body = test_bundle.encode("utf-8")
                ctype = "application/javascript; charset=utf-8"
            else:
                body = html.encode("utf-8")
                ctype = "text/html; charset=utf-8"
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        res = subprocess.run(
            [browser, "--headless=new", "--virtual-time-budget=4000", "--dump-dom", f"http://127.0.0.1:{port}/library"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="ignore",
            timeout=30,
        )
        m = re.search(r'<pre id="test-result">([\s\S]*?)</pre>', res.stdout)
        if not m:
            print("FAIL: Could not read test-result from headless browser output")
            print(res.stdout[-1000:])
            print(res.stderr[-500:])
            sys.exit(1)
        data = json.loads(m.group(1))
        failed = 0
        for item in data:
            status = "PASS" if item["ok"] else "FAIL"
            print(f"{status} {item['name']}" + (f" ({item['info']})" if not item["ok"] and item["info"] else ""))
            if not item["ok"]:
                failed += 1
        print(f"\n{len(data) - failed}/{len(data)} passed")
        sys.exit(1 if failed else 0)
    finally:
        srv.shutdown()
        srv.server_close()


if __name__ == "__main__":
    main()

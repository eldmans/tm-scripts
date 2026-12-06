// v1.4.75 — Grok Library: защита от бесконечного MutationObserver, скрытия модалки, кликов за модалкой и ложного 60с дубль-блока DL. Run: node v189_test.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(process.env.BUNDLE_SRC || path.join(__dirname, '..', 'mossad.user.js'), 'utf8');
const extra = `window.__P={ isGrokLibraryMediaView, grokGetLibraryFilter, grokSetLibraryFilter, grokApplyLibraryFilterAndBadges, grokLibraryStepFiltered, getGrokMedia, getActiveVideo, triggerNextSlide, config };\n`;
const i0 = src.lastIndexOf('} // /mossadMain');
const tmp = path.join(__dirname, '.bundle_v189.js');
fs.writeFileSync(tmp, src.slice(0, i0) + extra + src.slice(i0));
process.env.BUNDLE = tmp;

const { load, sleep, U } = require('./ss_harness');
const res = [];
const ok = (n, c, i = '') => { res.push(c); console.log(c ? 'PASS' : 'FAIL', n, c ? '' : i); };
const items = [{ uuid: U(1), convId: 'c' }];

(async () => {
  try {
    const { w } = load({
      items,
      url: 'https://grok.com/library',
      pre: (win) => {
        const d = win.document;
        d.body.innerHTML = '<main id="lib-grid"></main>';
        const grid = d.getElementById('lib-grid');

        // Video card without duration (NaN -> ▶ svg badge)
        const vc = d.createElement('div');
        vc.setAttribute('role', 'listitem');
        const favBtn = d.createElement('button');
        favBtn.setAttribute('aria-label', 'Favorite');
        const link = d.createElement('a');
        link.setAttribute('href', `/imagine/post/${U(1)}`);
        const v1 = d.createElement('video');
        v1.setAttribute('src', `https://assets.grok.com/generated/${U(1)}/v.mp4`);
        Object.defineProperty(v1, 'duration', { get: () => NaN, configurable: true });
        link.appendChild(v1);
        vc.append(favBtn, link);

        // Photo card
        const pc = d.createElement('div');
        pc.setAttribute('role', 'listitem');
        const im = d.createElement('img');
        im.setAttribute('src', `https://assets.grok.com/generated/${U(2)}/p.jpg`);
        Object.defineProperty(im, 'naturalWidth', { get: () => 512 });
        Object.defineProperty(im, 'naturalHeight', { get: () => 512 });
        pc.appendChild(im);

        // Open viewer dialog with poster img + loading video (0x0)
        const dlg = d.createElement('div');
        dlg.setAttribute('role', 'dialog');
        const poster = d.createElement('img');
        poster.setAttribute('src', `https://assets.grok.com/generated/${U(1)}/poster.jpg`);
        Object.defineProperty(poster, 'naturalWidth', { get: () => 512 });
        Object.defineProperty(poster, 'naturalHeight', { get: () => 512 });
        const dv = d.createElement('video');
        dv.setAttribute('src', `https://assets.grok.com/generated/${U(1)}/generated_video.mp4`);
        const nextBtn = d.createElement('button');
        nextBtn.setAttribute('aria-label', 'Next');
        dlg.append(poster, dv, nextBtn);

        grid.append(vc, pc);
        d.body.appendChild(dlg);
      }
    });
    await sleep(60);
    const d = w.document;
    const P = w.__P;
    P.config.grokLibraryFilter = 'video';
    P.grokApplyLibraryFilterAndBadges();

    const dlg = d.querySelector('[role="dialog"]');
    const pc = d.querySelectorAll('[role="listitem"]')[1];
    ok('1a grid photo card hidden in video mode', pc.getAttribute('data-mossad-lib-hidden') === '1');
    ok('1b dialog and its poster/video never hidden by video filter', !dlg.hasAttribute('data-mossad-lib-hidden') && !dlg.querySelector('[data-mossad-lib-hidden="1"]'));

    const badge = d.querySelector('[role="listitem"] [data-mossad-lib-badge="1"]');
    ok('1c badge has state marker to prevent repeated innerHTML mutation', !!(badge && badge.dataset.mossadBadgeState === 'play:card'));

    // Dialog open: step must click viewer Next button once, not background grid Favorite button
    let favClicks = 0, nextClicks = 0;
    d.querySelector('[aria-label="Favorite"]').addEventListener('click', () => { favClicks++; });
    d.querySelector('[aria-label="Next"]').addEventListener('click', () => { nextClicks++; });
    P.grokLibraryStepFiltered('down', true);
    ok('2a open dialog steps via viewer Next once and does not click grid', nextClicks === 1 && favClicks === 0, `next=${nextClicks} fav=${favClicks}`);
  } catch (e) {
    console.log('FAIL exception', e.stack);
    res.push(false);
  }
  try { fs.unlinkSync(tmp); } catch (_) {}
  const f = res.filter(x => !x).length;
  console.log(`\n${res.length - f}/${res.length} passed`);
  process.exit(f ? 1 : 0);
})();

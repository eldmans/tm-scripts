// v1.4.68 — Grok Library: длительность / ▶ на видео-карточках и 3-режимный фильтр (👁 / 📷🚫 / 📷) с задержкой 500 мс. Run: node v184_test.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(process.env.BUNDLE_SRC || path.join(__dirname, '..', 'mossad.user.js'), 'utf8');
const extra = `window.__P={ isGrokLibraryMediaView, grokGetLibraryFilter, grokSetLibraryFilter, grokApplyLibraryFilterAndBadges, grokLibraryStepFiltered, config };\n`;
const i0 = src.lastIndexOf('} // /mossadMain');
const tmp = path.join(__dirname, '.bundle_v184.js');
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

        // Video card 1 with known duration (6.4s -> 0:06)
        const vc1 = d.createElement('div');
        vc1.setAttribute('role', 'listitem');
        const v1 = d.createElement('video');
        v1.setAttribute('src', 'https://assets.grok.com/v1.mp4');
        Object.defineProperty(v1, 'duration', { get: () => 6.4, configurable: true });
        vc1.appendChild(v1);

        // Video card 2 without duration (NaN -> ▶ circle)
        const vc2 = d.createElement('div');
        vc2.setAttribute('role', 'listitem');
        const v2 = d.createElement('video');
        v2.setAttribute('src', 'https://assets.grok.com/v2.mp4');
        Object.defineProperty(v2, 'duration', { get: () => NaN, configurable: true });
        vc2.appendChild(v2);

        // Photo card
        const pc1 = d.createElement('div');
        pc1.setAttribute('role', 'listitem');
        const im1 = d.createElement('img');
        im1.setAttribute('src', 'https://assets.grok.com/p1.jpg');
        Object.defineProperty(im1, 'naturalWidth', { get: () => 512 });
        Object.defineProperty(im1, 'naturalHeight', { get: () => 512 });
        pc1.appendChild(im1);

        grid.append(vc1, vc2, pc1);
      }
    });
    await sleep(60);
    const d = w.document;
    const P = w.__P;
    P.grokApplyLibraryFilterAndBadges();

    const cards = Array.from(d.querySelectorAll('[role="listitem"]'));
    const b0 = cards[0].querySelector('[data-mossad-lib-badge="1"]');
    const b1 = cards[1].querySelector('[data-mossad-lib-badge="1"]');
    const b2 = cards[2].querySelector('[data-mossad-lib-badge="1"]');
    ok('1a video card with duration shows 0:06 badge', !!b0 && b0.textContent === '0:06', b0 && b0.textContent);
    ok('1b video card without duration shows ▶ svg', !!b1 && !!b1.querySelector('svg'));
    ok('1c photo card has no video badge', !b2);

    const btnFilter = d.getElementById('mossad-btn-lib-filter');
    const btnLoop = d.getElementById('mossad-btn-loop-single');
    ok('2a topBar filter button placed right after R', btnLoop && btnFilter && btnLoop.nextElementSibling === btnFilter);

    // Click 1 -> video mode (debounced 500ms)
    btnFilter.click();
    ok('2b icon switches immediately to video SVG, DOM waits 500ms', P.grokGetLibraryFilter() === 'video' && !cards[2].dataset.mossadLibHidden);
    await sleep(600);
    ok('2c after 500ms photo card hidden, videos visible', cards[2].dataset.mossadLibHidden === '1' && !cards[0].dataset.mossadLibHidden && !cards[1].dataset.mossadLibHidden);

    // Click 2 -> photo mode, R dimmed
    btnFilter.click();
    ok('3a R button dimmed in photo-only mode', P.grokGetLibraryFilter() === 'photo' && btnLoop.style.opacity === '0.38', btnLoop.style.opacity);
    await sleep(600);
    ok('3b after 500ms video cards hidden, photo visible', cards[0].dataset.mossadLibHidden === '1' && cards[1].dataset.mossadLibHidden === '1' && !cards[2].dataset.mossadLibHidden);

    // Non-media tab (/library/files) must NOT hide anything
    w.history.pushState(null, '', '/library/files');
    P.grokApplyLibraryFilterAndBadges();
    ok('4 /library/files restores hidden items and removes badges', !cards[0].dataset.mossadLibHidden && !cards[2].dataset.mossadLibHidden && !cards[0].querySelector('[data-mossad-lib-badge="1"]'));
  } catch (e) {
    console.log('FAIL exception', e.stack);
    res.push(false);
  }
  try { fs.unlinkSync(tmp); } catch (_) {}
  const f = res.filter(x => !x).length;
  console.log(`\n${res.length - f}/${res.length} passed`);
  process.exit(f ? 1 : 0);
})();

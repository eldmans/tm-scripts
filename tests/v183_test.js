// v1.4.67 — Универсальная домашняя страница сайта (Home), два профиля Grok (Old/New), автосохранение при первом нажатии. Run: node v183_test.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(process.env.BUNDLE_SRC || path.join(__dirname, '..', 'mossad.user.js'), 'utf8');
const extra = `window.__P={ mossadGetSiteHome, mossadSetSiteHome, mossadResetSiteHome, mossadNavigateHome, openSettingsWindow, closeSettingsWindow, grokSetUiMode, grokEffectiveUiMode };\n`;
const i0 = src.lastIndexOf('} // /mossadMain');
const tmp = path.join(__dirname, '.bundle_v183.js');
fs.writeFileSync(tmp, src.slice(0, i0) + extra + src.slice(i0));
process.env.BUNDLE = tmp;

const { load, sleep, U } = require('./ss_harness');
const res = [];
const ok = (n, c, i = '') => { res.push(c); console.log(c ? 'PASS' : 'FAIL', n, c ? '' : i); };
const items = [{ uuid: U(1), convId: 'c' }];

function pressKey(w, key, opts = {}) {
  const ev = new w.KeyboardEvent('keydown', Object.assign({ key, code: key === 'Home' ? 'Home' : undefined, bubbles: true, cancelable: true }, opts));
  w.document.dispatchEvent(ev);
  return ev;
}

(async () => {
  try {
    // 1. Non-Grok site: Pinterest — empty default, first Home captures URL, shared across containers
    const sharedGm = {};
    {
      const { w, navs } = load({ items, url: 'https://www.pinterest.com/eldmans/boards/', preGm: sharedGm });
      await sleep(50);
      const P = w.__P;
      ok('1a non-Grok default homepage is empty', P.mossadGetSiteHome() === '', P.mossadGetSiteHome());

      P.openSettingsWindow('cursite');
      const m = w.document.getElementById('mossad-hk-modal');
      ok('1b non-Grok cursite has 1 homepage input (not grok old/new)', !!m.querySelector('#mossad-site-home') && !m.querySelector('#mossad-site-home-old') && !m.querySelector('#mossad-site-home-new'));

      // Check hotkey label renamed
      P.openSettingsWindow('hotkeys');
      const hkRow = m.querySelector('[data-hk="history"] .mossad-hk-handle');
      ok('1c hotkey label renamed to Перейти на домашнюю страницу сайта', hkRow && hkRow.textContent === 'Перейти на домашнюю страницу сайта', hkRow && hkRow.textContent);

      // Home inside MOSSAD modal input must NOT capture/navigate
      const searchIn = m.querySelector('#mossad-settings-search');
      searchIn.focus();
      const evModal = pressKey(w, 'Home');
      ok('1d Home inside MOSSAD modal input does not capture/navigate', !evModal.defaultPrevented && P.mossadGetSiteHome() === '' && navs.length === 0);
      P.closeSettingsWindow(false);
      w.document.body.focus && w.document.body.focus();
      if (w.document.activeElement && w.document.activeElement.blur) w.document.activeElement.blur();

      // First Home press on Pinterest captures current URL to GM
      const ev1 = pressKey(w, 'Home');
      ok('1e first Home saves current URL to GM without navigating', ev1.defaultPrevented && P.mossadGetSiteHome() === 'https://www.pinterest.com/eldmans/boards/' && navs.length === 0, P.mossadGetSiteHome());
      Object.assign(sharedGm, w.__gm);
    }

    // 2. Second container on Pinterest sees saved GM homepage and navigates when on another page
    {
      const { w, navs } = load({ items, url: 'https://www.pinterest.com/pin/999/', preGm: sharedGm });
      await sleep(50);
      const P = w.__P;
      ok('2a second container reads shared homepage from GM', P.mossadGetSiteHome() === 'https://www.pinterest.com/eldmans/boards/', P.mossadGetSiteHome());

      // Text input smart guard on non-Grok site
      const inp = w.document.createElement('input');
      inp.type = 'text';
      inp.value = 'cats';
      w.document.body.appendChild(inp);
      inp.focus();
      inp.setSelectionRange(2, 2);
      const evMid = pressKey(w, 'Home');
      ok('2b Home in non-empty input (caret mid) lets native caret move', !evMid.defaultPrevented && navs.length === 0);

      inp.setSelectionRange(0, 0);
      const evWarn = pressKey(w, 'Home');
      const toastEl = w.document.getElementById('mossad-toast');
      ok('2c Home at start warns on 1st press', !evWarn.defaultPrevented && navs.length === 0 && toastEl && /Повторное нажатие/.test(toastEl.textContent), toastEl && toastEl.textContent);

      const evConfirm = pressKey(w, 'Home');
      ok('2d Home at start navigates on 2nd press within 5s', evConfirm.defaultPrevented && navs.length === 1);
    }

    // 3. Same-page smooth scroll when already on configured homepage
    {
      let scrolled = 0;
      const { w, navs } = load({
        items,
        url: 'https://www.pinterest.com/eldmans/boards/',
        preGm: sharedGm,
        pre: (win) => { win.scrollTo = () => { scrolled++; }; }
      });
      await sleep(50);
      const evSame = pressKey(w, 'Home');
      ok('3 same-page Home scrolls to top without navigating', evSame.defaultPrevented && scrolled >= 1 && navs.length === 0, `scrolled=${scrolled} navs=${navs.length}`);
    }

    // 4. Action-binding (remapped & disabled history hotkey)
    {
      const { w, T, navs } = load({ items, url: 'https://www.pinterest.com/pin/555/', preGm: sharedGm });
      await sleep(50);
      T.config.hk.history = { key: '', ctrl: false, alt: false, shift: false };
      const evOff = pressKey(w, 'Home');
      ok('4a disabled history hotkey ignores Home', !evOff.defaultPrevented && navs.length === 0);

      T.config.hk.history = { key: 'h', ctrl: false, alt: true, shift: false };
      const evPlainHome = pressKey(w, 'Home');
      ok('4b remapped history hotkey ignores plain Home', !evPlainHome.defaultPrevented && navs.length === 0);
      const evAltH = pressKey(w, 'h', { altKey: true });
      ok('4c remapped Alt+H triggers home navigation', evAltH.defaultPrevented && navs.length === 1);
    }

    // 5. Grok Old vs New dual profiles
    const grokGm = {};
    {
      const { w, navs } = load({
        items,
        url: 'https://grok.com/imagine/post/' + U(1),
        preGm: grokGm,
        pre: (win) => {
          const aSaved = win.document.createElement('a');
          aSaved.setAttribute('href', '/imagine/saved');
          aSaved.addEventListener('click', (e) => { e.preventDefault(); win.__clickedSaved = true; });
          const aLib = win.document.createElement('a');
          aLib.setAttribute('href', '/library');
          aLib.addEventListener('click', (e) => { e.preventDefault(); win.__clickedLib = true; });
          win.document.body.append(aSaved, aLib);
        }
      });
      await sleep(50);
      const P = w.__P;
      ok('5a Grok defaults: old=/imagine/saved, new=/library', P.mossadGetSiteHome('old') === 'https://grok.com/imagine/saved' && P.mossadGetSiteHome('new') === 'https://grok.com/library');

      P.openSettingsWindow('cursite');
      const m = w.document.getElementById('mossad-hk-modal');
      const inOld = m.querySelector('#mossad-site-home-old');
      const inNew = m.querySelector('#mossad-site-home-new');
      ok('5b Grok cursite has both Old and New homepage fields', !!inOld && !!inNew && inOld.value === 'https://grok.com/imagine/saved' && inNew.value === 'https://grok.com/library');

      // Test old mode navigation (clicks /imagine/saved link)
      P.grokSetUiMode('old');
      P.closeSettingsWindow(false);
      pressKey(w, 'Home');
      ok('5c Grok Old mode navigates to /imagine/saved', !!w.__clickedSaved && !w.__clickedLib);

      // Switch container to new mode -> navigates to /library
      w.__clickedSaved = false;
      P.grokSetUiMode('new');
      pressKey(w, 'Home');
      ok('5d Grok New mode navigates to /library', !!w.__clickedLib && !w.__clickedSaved);

      // Edit New field in settings & flush on close
      P.openSettingsWindow('cursite');
      const inNew2 = w.document.getElementById('mossad-hk-modal').querySelector('#mossad-site-home-new');
      inNew2.value = 'https://grok.com/library?tab=videos';
      P.closeSettingsWindow(true);
      ok('5e Grok New custom URL flushed on close to GM', P.mossadGetSiteHome('new') === 'https://grok.com/library?tab=videos' && P.mossadGetSiteHome('old') === 'https://grok.com/imagine/saved', P.mossadGetSiteHome('new'));
      Object.assign(grokGm, w.__gm);
    }

    // 6. Second Grok New container inherits custom New URL; clearing New enables first-press capture
    {
      const { w } = load({
        items,
        url: 'https://grok.com/imagine/post/' + U(1),
        preGm: grokGm,
        preLs: { mossad_grok_ui_mode: 'new' }
      });
      await sleep(50);
      const P = w.__P;
      ok('6a second Grok New container receives shared custom New URL', P.mossadGetSiteHome('new') === 'https://grok.com/library?tab=videos');

      P.mossadSetSiteHome('', 'new');
      ok('6b clearing New field leaves it empty', P.mossadGetSiteHome('new') === '');
      pressKey(w, 'Home');
      ok('6c first Home after clearing New captures current URL only for New', P.mossadGetSiteHome('new') === 'https://grok.com/imagine/post/' + U(1) && P.mossadGetSiteHome('old') === 'https://grok.com/imagine/saved');
    }
  } catch (e) {
    console.log('FAIL exception', e.stack);
    res.push(false);
  }
  try { fs.unlinkSync(tmp); } catch (_) {}
  const f = res.filter(x => !x).length;
  console.log(`\n${res.length - f}/${res.length} passed`);
  process.exit(f ? 1 : 0);
})();

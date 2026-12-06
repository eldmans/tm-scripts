// v1.4.69 — Этап 2: 3 блока главного меню, синхронный масштаб, б.сш, hold post в настройках, wait_end, меню на HF. Run: node v185_test.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(process.env.BUNDLE_SRC || path.join(__dirname, '..', 'mossad.user.js'), 'utf8');
const extra = `window.__P={ config, openSettingsWindow, mossadPdAction, performPostDownloadAction, mossadIsHfHostedIframe };\n`;
const i0 = src.lastIndexOf('} // /mossadMain');
const tmp = path.join(__dirname, '.bundle_v185.js');
fs.writeFileSync(tmp, src.slice(0, i0) + extra + src.slice(i0));
process.env.BUNDLE = tmp;

const { load, sleep, U } = require('./ss_harness');
const res = [];
const ok = (n, c, i = '') => { res.push(c); console.log(c ? 'PASS' : 'FAIL', n, c ? '' : i); };
const items = [{ uuid: U(1), convId: 'c' }];

(async () => {
  try {
    const { w } = load({ items, url: 'https://grok.com/imagine/saved' });
    await sleep(60);
    const d = w.document;
    const P = w.__P;
    w.getOrCreateMossadPillsWrap && w.getOrCreateMossadPillsWrap();
    w.cycleWidgetMenuState();

    const panel = d.getElementById('mossad-panel');
    const txt = panel.textContent;
    ok('1a 3 sections present', txt.includes('СЛАЙД-ШОУ') && txt.includes('СКАЧИВАНИЯ') && txt.includes('ИНТЕРФЕЙС'));
    ok('1b FS & DBL in D-Pad, removed old checkboxes & rewind', !!panel.querySelector('#mossad-cb-universal-fs') && !!panel.querySelector('#mossad-cb-allow-dup') && !panel.querySelector('#mossad-cb-check-history') && !panel.querySelector('#mossad-sel-dbl-pos') && !panel.querySelector('#mossad-cb-holdpost') && !panel.querySelector('#mossad-btn-rewind-bar'));
    ok('1c </> button & inline reset button', panel.querySelector('.mossad-tpl-help-btn').textContent === '</>' && !!panel.querySelector('#mossad-btn-reset-tpl-inline'));
    ok('1d б.сш ↓ List + ■ switches back to Собрать', !!panel.querySelector('#mossad-btn-export-list') && !!panel.querySelector('#mossad-btn-bss-stop'));
    panel.querySelector('#mossad-btn-bss-stop').click();
    ok('1e б.сш ■ resets collection to Собрать', !!panel.querySelector('#mossad-btn-bss-collect') && !w.sessionStorage.getItem('mossad_grok_imagine_collection'));

    panel.querySelector('#mossad-btn-zoom-inc').click();
    const wc = d.getElementById('mossad-widget-container');
    const pw = d.getElementById('mossad-grok-pills-wrap');
    ok('2 sync zoom applies to both widget & pills wrap', wc.style.transform === 'scale(1)' && pw && pw.style.transform.includes('scale(1)'));

    P.openSettingsWindow('cursite');
    const hp = d.getElementById('mossad-hk-modal').querySelector('#mossad-cursite-holdpost');
    ok('3 holdpost in settings cursite tab', !!hp && hp.checked === true);
    hp.click();
    ok('3b cursite holdpost updates config', P.config.deleteHoldpost === false && P.config.deleteAutoconfirm === false);
  } catch (e) {
    console.log('FAIL exception', e.stack);
    res.push(false);
  }
  try { fs.unlinkSync(tmp); } catch (_) {}
  const f = res.filter(x => !x).length;
  console.log(`\n${res.length - f}/${res.length} passed`);
  process.exit(f ? 1 : 0);
})();

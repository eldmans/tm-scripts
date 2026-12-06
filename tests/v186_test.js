// v1.4.70 — Этап 3: Синий треугольник скрытия плашек, вкладко-ориентированный HF-слушатель и P/V Авто-DL фильтр. Run: node v186_test.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(process.env.BUNDLE_SRC || path.join(__dirname, '..', 'mossad.user.js'), 'utf8');
const extra = `window.__P={ config, Settings, triggerDownload, mossadSetWatchPrefixes, MOSSAD_ENGINES: window.MOSSAD_ENGINES };\n`;
const i0 = src.lastIndexOf('} // /mossadMain');
const tmp = path.join(__dirname, '.bundle_v186.js');
fs.writeFileSync(tmp, src.slice(0, i0) + extra + src.slice(i0));
process.env.BUNDLE = tmp;

const { load, sleep } = require('./ss_harness');
const res = [];
const ok = (n, c, i = '') => { res.push(c); console.log(c ? 'PASS' : 'FAIL', n, c ? '' : i); };

(async () => {
  try {
    const { w } = load({ items: [], url: 'https://huggingface.co/spaces/foo/bar' });
    await sleep(60);
    const d = w.document;
    const P = w.__P;
    const btnTri = d.getElementById('mossad-btn-toggle-pills');
    ok('1a toggle pills triangle styled blue', !!btnTri && /93c5fd|38bdf8/i.test(btnTri.style.cssText));
    P.mossadSetWatchPrefixes(['https://huggingface.co/spaces/']);
    await sleep(30);
    w.dispatchEvent(new w.MessageEvent('message', { origin: 'https://foo-bar.hf.space', data: { type: 'MOSSAD_HF_MEDIA', media: { url: '', generating: true, downloaded: false } } }));
    await sleep(30);
    const wp = d.getElementById('mossad-watch-pill');
    ok('1b watch-pill shows ? when generating/empty', !!wp && wp.textContent.includes('?'));
    w.dispatchEvent(new w.MessageEvent('message', { origin: 'https://foo-bar.hf.space', data: { type: 'MOSSAD_HF_MEDIA', media: { url: 'https://foo-bar.hf.space/out.png', generating: false, downloaded: false, type: 'image' } } }));
    await sleep(30);
    ok('1c watch-pill shows Download when new HF output arrives', !!wp && wp.textContent.includes('Download'));
    w.dispatchEvent(new w.MessageEvent('message', { origin: 'https://foo-bar.hf.space', data: { type: 'MOSSAD_HF_MEDIA', media: { url: 'https://foo-bar.hf.space/out.png', generating: false, downloaded: true, type: 'image' } } }));
    await sleep(30);
    ok('1d watch-pill shows green check after tab download', !!wp && wp.textContent.includes('✓'));
  } catch (e) {
    console.log('FAIL exception', e.stack);
    res.push(false);
  }
  try { fs.unlinkSync(tmp); } catch (_) {}
  const f = res.filter(x => !x).length;
  console.log(`\n${res.length - f}/${res.length} passed`);
  process.exit(f ? 1 : 0);
})();

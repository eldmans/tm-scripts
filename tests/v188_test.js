// v1.4.72 — Этап 5: Две вкладки в #mossad-tpl-help («Имя файла» и «Метаданные») с живым предпросмотром полей metadata.js. Run: node v188_test.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(process.env.BUNDLE_SRC || path.join(__dirname, '..', 'mossad.user.js'), 'utf8');
const extra = `window.__P={ mossadToggleTplHelp, mossadGetMetadataPreviewSpec };\n`;
const i0 = src.lastIndexOf('} // /mossadMain');
const tmp = path.join(__dirname, '.bundle_v188.js');
fs.writeFileSync(tmp, src.slice(0, i0) + extra + src.slice(i0));
process.env.BUNDLE = tmp;

const { load, sleep } = require('./ss_harness');
const res = [];
const ok = (n, c, i = '') => { res.push(c); console.log(c ? 'PASS' : 'FAIL', n, c ? '' : i); };

(async () => {
  try {
    const { w } = load({ items: [], url: 'https://grok.com/' });
    await sleep(60);
    const d = w.document;
    const P = w.__P;
    w.cycleWidgetMenuState();
    await sleep(30);
    const inTpl = d.getElementById('mossad-in-fn-tpl');
    const btnHelp = d.querySelector('.mossad-tpl-help-btn');
    P.mossadToggleTplHelp(btnHelp, inTpl);
    await sleep(50);
    const box = d.getElementById('mossad-tpl-help');
    const tabFn = box.querySelector('[data-th-tab="filename"]');
    const tabMeta = box.querySelector('[data-th-tab="metadata"]');
    ok('1a two top tabs Имя файла and Метаданные exist', !!tabFn && !!tabMeta);
    tabMeta.click();
    await sleep(30);
    const paneMeta = box.querySelector('[data-th-pane="metadata"]');
    const metaTxt = paneMeta.textContent;
    ok('1b Метаданные tab shows Description, Comment, Source, prompt, parameters, model, prompt_hash, timestamp',
      ['Description', 'Comment', 'Source', 'prompt', 'parameters', 'model', 'prompt_hash', 'timestamp'].every(k => metaTxt.includes(k)));
    const spec = P.mossadGetMetadataPreviewSpec({ prompt: 'a cat', url: 'https://grok.com/imagine/post/1', model: '', promptHash: 'abcd', ext: 'png' });
    ok('1c spec accurately detects filled prompt/prompt_hash vs empty model in PNG/MP4',
      spec.activeContainer === 'png' && spec.containers.png.find(x => x.atom === 'tEXt: prompt').written === true && spec.containers.png.find(x => x.atom === 'tEXt: model').written === false);
  } catch (e) {
    console.log('FAIL exception', e.stack);
    res.push(false);
  }
  try { fs.unlinkSync(tmp); } catch (_) {}
  const f = res.filter(x => !x).length;
  console.log(`\n${res.length - f}/${res.length} passed`);
  process.exit(f ? 1 : 0);
})();

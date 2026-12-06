// v1.4.71 — Этап 4: Транзакционное окно шаблонов (#mossad-tpl-help), закреплённые красные теги, Undo/Redo, двусторонняя вставка, дубли и автохвост. Run: node v187_test.js
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(process.env.BUNDLE_SRC || path.join(__dirname, '..', 'mossad.user.js'), 'utf8');
const extra = `window.__P={ config, mossadToggleTplHelp, mossadCloseTplHelp, mossadTplInsertText };\n`;
const i0 = src.lastIndexOf('} // /mossadMain');
const tmp = path.join(__dirname, '.bundle_v187.js');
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
    await sleep(30);
    const box = d.getElementById('mossad-tpl-help');
    ok('1a modal opened without close X button, has OK and Cancel', !!box && !box.querySelector('[data-th="close"]') && !!box.querySelector('[data-th="ok"]') && !!box.querySelector('[data-th="cancel"]'));
    ok('1b two-sided insertion helper adds separators on both sides', P.mossadTplInsertText('{id8}', '{domain}', '~', '{account}') === '~{domain}~');
    const edit = box.querySelector('[data-th="tpl-edit"]');
    edit.value = '{id8}~{title}';
    edit.oninput();
    box.querySelector('[data-th="cancel"]').click();
    ok('1c Cancel discards draft changes', inTpl.value === '' && P.config.filenameTemplate === '');
  } catch (e) {
    console.log('FAIL exception', e.stack);
    res.push(false);
  }
  try { fs.unlinkSync(tmp); } catch (_) {}
  const f = res.filter(x => !x).length;
  console.log(`\n${res.length - f}/${res.length} passed`);
  process.exit(f ? 1 : 0);
})();

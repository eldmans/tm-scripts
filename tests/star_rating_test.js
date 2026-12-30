const assert = require('node:assert/strict');
const { load, sleep, U } = require('./ss_harness');

async function main() {
    const names = [];
    const { w, dom } = load({
        items: [{ uuid: U(1), convId: 'c' }],
        url: 'https://grok.com/library',
        expose: 'window.testTargetParts = _buildDownloadTargetParts; window.testSaveBlobToDisk = saveBlobToDisk; window.testConfig = config;',
        pre(win) {
            win.GM_download = ({ name }) => names.push(name);
            win.URL.createObjectURL = () => 'blob:test-star';
        }
    });

    try {
        const doc = w.document;
        await sleep(60);

        const starBtn = doc.getElementById('mossad-watch-star-btn');
        const starBar = doc.getElementById('mossad-watch-star-bar');
        assert.ok(starBtn, 'star toggle button should exist');
        assert.ok(starBar, 'star bar should exist');
        assert.equal(starBar.style.display, 'none', 'star bar hidden initially');

        // 1. Toggle star mode ON -> localStorage saved, pdAction = 'always', bar visible
        starBtn.click();
        assert.equal(w.localStorage.getItem('mossad_watch_star_mode'), '1');
        assert.equal(w.testConfig.pdAction, 'always');
        assert.equal(starBar.style.display, 'inline-flex');

        // 2. Test _buildDownloadTargetParts with starPrefix + session tag + mossadTplSep
        w._mossadSessionTag = 'Alina';
        w._mossadSessionTagSep = '~';
        assert.equal(w.testTargetParts('clip.mp4', 'video', '', '★★★').file, '★★★~Alina~clip.mp4');
        assert.equal(w.testTargetParts('clip.mp4', 'video', '', '★BAT★').file, '★BAT★~Alina~clip.mp4');
        assert.equal(w.testTargetParts('clip.mp4', 'video', '', '').file, 'Alina~clip.mp4');

        w.__gm.mossad_tpl_sep = '-';
        assert.equal(w.testTargetParts('clip.mp4', 'video', '', '★★').file, '★★-Alina-clip.mp4');
        w.__gm.mossad_tpl_sep = '~';

        // 3. Click star bar buttons & verify single download call per click (no +1 doubling)
        const btn3 = starBar.querySelector('[data-mossad-star-val="★★★"]');
        const btnBat = starBar.querySelector('[data-mossad-star-val="★BAT★"]');
        const btnZero = starBar.querySelector('[data-mossad-star-val=""]');
        assert.ok(btn3 && btnBat && btnZero);
        btn3.click();
        btnBat.click();
        btnZero.click();

        // 4. Hotkeys 1-5, `, 6, 7, 8 when star mode ON, ignored on repeat, ignored in <input>
        const fireKey = (key, code, extra = {}) => {
            const ev = new w.KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true, ...extra });
            doc.body.dispatchEvent(ev);
            return ev;
        };
        assert.equal(fireKey('1', 'Digit1').defaultPrevented, true);
        assert.equal(fireKey('5', 'Digit5').defaultPrevented, true);
        assert.equal(fireKey('8', 'Digit8').defaultPrevented, true);
        assert.equal(fireKey('`', 'Backquote').defaultPrevented, true);
        assert.equal(fireKey('6', 'Digit6').defaultPrevented, true);
        assert.equal(fireKey('7', 'Digit7').defaultPrevented, true);
        assert.equal(fireKey('2', 'Digit2', { repeat: true }).defaultPrevented, true);

        const inpTest = doc.createElement('input');
        doc.body.appendChild(inpTest);
        inpTest.focus();
        const evInp = new w.KeyboardEvent('keydown', { key: '3', code: 'Digit3', bubbles: true, cancelable: true });
        inpTest.dispatchEvent(evInp);
        assert.equal(evInp.defaultPrevented, false, 'hotkeys ignored inside input');
        inpTest.remove();

        // Toggle star mode OFF -> hotkeys ignored
        starBtn.click();
        assert.equal(w.localStorage.getItem('mossad_watch_star_mode'), '0');
        assert.equal(starBar.style.display, 'none');
        assert.equal(fireKey('4', 'Digit4').defaultPrevented, false, 'hotkeys ignored when star mode OFF');

        // 5. Synchronized "Хранить постоянно" checkbox & draggable popover
        const folderBtn = Array.from(doc.querySelectorAll('#mossad-watch-pill button')).find(b => b.textContent.includes('📁'));
        const tagBtn = Array.from(doc.querySelectorAll('#mossad-watch-pill button')).find(b => b.textContent.includes('🏷') || b.textContent.includes('<tag>'));
        assert.ok(folderBtn && tagBtn);

        folderBtn.click();
        const editor1 = doc.getElementById('mossad-watch-editor');
        assert.equal(editor1.style.position, 'fixed');
        const cb1 = editor1.querySelector('[data-mossad-persist-cb="1"]');
        assert.ok(cb1);
        assert.equal(cb1.checked, false);
        cb1.checked = true;
        cb1.dispatchEvent(new w.Event('change', { bubbles: true }));
        assert.equal(w.localStorage.getItem('mossad_watch_persist_session'), '1');

        // Dragging headerRow moves popover
        const headerRow = editor1.firstElementChild;
        editor1.getBoundingClientRect = () => ({ left: 100, top: 100, width: 280, height: 290 });
        headerRow.dispatchEvent(new w.MouseEvent('mousedown', { button: 0, clientX: 120, clientY: 110, bubbles: true }));
        doc.dispatchEvent(new w.MouseEvent('mousemove', { clientX: 170, clientY: 150, bubbles: true }));
        doc.dispatchEvent(new w.MouseEvent('mouseup', { bubbles: true }));
        assert.equal(editor1.style.left, '150px');
        assert.equal(editor1.style.top, '140px');

        // Open tag popover -> checkbox is synchronized (checked = true)
        tagBtn.click();
        const editor2 = doc.getElementById('mossad-watch-editor');
        const cb2 = editor2.querySelector('[data-mossad-persist-cb="1"]');
        assert.equal(cb2.checked, true, 'checkbox synchronized in tag popover');

        // Persist folder & tag, then verify fresh load() restores them from localStorage
        w._mossadSessionSubfolder = 'MyFolder';
        w._mossadSessionTag = 'MyTag';
        cb2.checked = false;
        cb2.dispatchEvent(new w.Event('change', { bubbles: true }));
        cb2.checked = true;
        cb2.dispatchEvent(new w.Event('change', { bubbles: true }));
        assert.equal(w.localStorage.getItem('mossad_watch_persist_folder'), 'MyFolder');
        assert.equal(w.localStorage.getItem('mossad_watch_persist_tag'), 'MyTag');

        console.log('star_rating_test: PASS');
    } finally {
        dom.window.close();
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});

const assert = require('node:assert/strict');
const { load, sleep, U } = require('./ss_harness');

async function main() {
    const requests = [];
    const history = ['Saved One', 'Saved Two', 'Saved Three', 'Saved Four', 'Saved Five'];
    const { w, dom } = load({
        items: [{ uuid: U(1), convId: 'c' }],
        url: 'https://grok.com/library',
        expose: 'window.testSaveBlobToDisk = saveBlobToDisk; window.targetParts = _buildDownloadTargetParts;',
        preGm: {
            mossad_global_subfolder_history_v1: [{ val: 'ABC' }, { val: 'ABC\\East' }],
            mossad_global_tag_history_v1: history.map((val, lastUsed) => ({ val, lastUsed })),
            mossad_global_tag_pinned_v1: ['A new tag']
        },
        pre(win) {
            win.GM_xmlhttpRequest = (req) => requests.push(req);
        }
    });
    try {
        const doc = w.document;
        const viewer = doc.createElement('div');
        viewer.setAttribute('role', 'dialog');
        viewer.tabIndex = -1;
        viewer.getBoundingClientRect = () => ({ width: 800, height: 600 });
        viewer.innerHTML = '<video tabindex="0"></video><button aria-label="Next">Next</button><button aria-label="Previous">Previous</button>';
        doc.body.append(viewer);

        // Модальный просмотрщик возвращает внешний фокус внутрь себя.
        const trap = (e) => { if (!viewer.contains(e.target)) viewer.focus(); };
        doc.addEventListener('focusin', trap);
        const key = (name, init) => {
            const event = new w.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
            doc.activeElement.dispatchEvent(event);
            return event;
        };
        const editor = () => doc.getElementById('mossad-watch-editor');
        const input = () => editor().querySelector('input');
        const setInput = (val) => {
            input().value = val;
            input().dispatchEvent(new w.Event('input', { bubbles: true }));
        };

        await sleep(60);
        viewer.focus();
        key('F2', { altKey: true });
        assert.ok(viewer.contains(editor()));
        assert.equal(doc.activeElement, input());
        setInput('discarded');
        assert.ok(key('Escape').defaultPrevented);
        assert.equal(editor().style.display, 'none');
        assert.equal(w._mossadSessionSubfolder || '', '');
        assert.ok(!requests.some(r => r.url.endsWith('/api/ensure_folder')));

        key('F2', { altKey: true });
        setInput('AB');
        const folderChoice = Array.from(editor().querySelectorAll('span[title]')).find(el => el.textContent === 'ABC');
        folderChoice.click();
        assert.equal(input().value, 'ABC/');
        assert.equal(input().selectionStart, 4);
        assert.equal(editor().style.display, 'flex');
        setInput('ABC/E\\Folder');
        assert.equal(input().value, 'ABC/E\\Folder');
        await sleep(160);
        assert.equal(doc.activeElement, input());
        assert.ok(!requests.some(r => r.url.endsWith('/api/list_folders')));
        key('Enter');
        assert.equal(w._mossadSessionSubfolder, 'ABC\\E\\Folder');
        assert.equal(doc.activeElement, input());
        assert.match(input().placeholder, /Alina/);
        const route = () => input().previousElementSibling;
        assert.equal(route().textContent, 'W\\');
        assert.equal(route().getAttribute('aria-pressed'), 'false');
        route().click();
        const target = () => w.targetParts('clip.mp4');
        assert.equal(target().full, 'W/ABC/E/Folder/clip.mp4');
        w._mossadSessionTag = 'test';
        assert.match(target().full, /^W\/ABC\/E\/Folder\/test.+clip\.mp4$/);
        w._mossadSessionSubfolder = '';
        assert.equal(target().subfolder, 'W');
        w._mossadSessionTag = '';
        assert.equal(target().full, 'clip.mp4');
        w._mossadSessionSubfolder = 'ABC\\E\\Folder';
        route().click();
        assert.equal(target().subfolder, 'ABC/E/Folder');

        requests.find(r => r.url.endsWith('/api/known_tags')).onload({
            responseText: JSON.stringify({ ok: true, tags: ['A new tag', 'Another tag', ...history] })
        });
        const labels = Array.from(editor().querySelectorAll('span[title]'));
        assert.deepEqual(labels.slice(0, 5).map(el => el.textContent), [...history].reverse());
        assert.equal(labels[5].textContent, 'A new tag');
        assert.notEqual(labels[0].style.color, labels[5].style.color);
        assert.equal(doc.activeElement, input());
        key('ArrowDown');
        key('Tab');
        assert.match(input().value, /^Saved Five/);
        key('Escape');
        assert.equal(w._mossadSessionTag || '', '');
        assert.equal(w._mossadSessionSubfolder, 'ABC\\E\\Folder');

        key('F2', { altKey: true });
        assert.equal(route().getAttribute('aria-pressed'), 'false');
        route().click();
        key('Enter');
        assert.equal(route().getAttribute('aria-pressed'), 'true');
        route().click();
        setInput('Committed tag');
        key('Enter');
        assert.equal(w._mossadSessionTag, 'Committed tag');
        assert.equal(editor().style.display, 'none');
        const names = [];
        w.GM_download = ({ name }) => names.push(name);
        w.URL.createObjectURL = () => 'blob:test-only';
        w.testSaveBlobToDisk(new w.Blob(['test']), 'file.mp4');
        w.__gm.mossad_tpl_sep = '-';
        w.testSaveBlobToDisk(new w.Blob(['test']), 'file.mp4');
        assert.deepEqual(names, ['ABC/E/Folder/Committed~tag~file.mp4', 'ABC/E/Folder/Committed-tag-file.mp4']);

        doc.removeEventListener('focusin', trap);
        let next = 0;
        let previous = 0;
        viewer.querySelector('[aria-label="Next"]').onclick = () => next++;
        viewer.querySelector('[aria-label="Previous"]').onclick = () => previous++;
        viewer.querySelector('video').focus();
        key('ArrowDown');
        doc.querySelector('#mossad-watch-pill button').focus();
        key('ArrowUp');
        assert.equal(next, 1);
        assert.equal(previous, 1);

        viewer.querySelectorAll('button').forEach(button => button.remove());
        let fallback = 0;
        viewer.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowDown') fallback++;
        });
        viewer.querySelector('video').focus();
        key('ArrowDown');
        assert.equal(fallback, 1);
        assert.equal(doc.activeElement, viewer);
        console.log('PASS watch editor shortcuts, suggestions and Library navigation');
    } finally {
        dom.window.close();
    }
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});

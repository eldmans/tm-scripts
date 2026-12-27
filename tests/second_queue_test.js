const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.join(__dirname, '..', 'src');
const run = (w, file) => w.eval(fs.readFileSync(path.join(root, file), 'utf8'));
const fixture = (url, html = '') => new JSDOM(html, { url, runScripts: 'outside-only' });

async function downloads() {
    const dom = fixture('https://www.redgifs.com/browse', '<title>Fixture title</title>');
    const w = dom.window;
    const roots = { browser: new Set(), system: new Set() };
    const requests = [];
    const names = [];
    const toasts = [];
    const sampleMp4 = new Blob([Buffer.from('000000106674797069736f6d00000000000000086d6f6f76', 'hex')], { type: 'video/mp4' });
    let outputBlob;
    try {
        Object.assign(w, {
            Blob, TextEncoder, rootDomain: 'redgifs.com', hostname: 'www.redgifs.com',
            config: { embedMetadataEnabled: false }, _lastDownloadUrl: '', _lastDownloadTime: 0,
            showToast(message) { toasts.push(message); }, mossadTplSep: () => '~', getRedGifsUserName: () => 'fixture-author',
            getRedGifsTitleFilename: (id) => id, performPostDownloadAction() {},
            GM_download(req) {
                names.push(req.name);
                roots.browser.add(req.name.slice(0, req.name.lastIndexOf('/')));
            },
            GM_xmlhttpRequest(req) {
                requests.push(req);
                if (req.url.endsWith('/api/ensure_folder')) {
                    roots.system.add(JSON.parse(req.data).subfolder);
                    return;
                }
                return req.onload({ status: 200, response: sampleMp4 });
            }
        });
        w.Settings = { setQuiet: (key, value) => { w.config[key] = value; } };
        w.URL.createObjectURL = (blob) => { outputBlob = blob; return 'blob:mock'; };
        for (const file of ['ui/labels.js', 'download/metadata.js', 'download/blob.js', 'download/router.js', 'ui/watch-pill.js']) run(w, file);
        const doc = w.document;
        const editorKey = { key: 'F2', altKey: true };
        assert.ok(w.mossadHandleWatchEditorKey(editorKey, false));
        doc.querySelector('#mossad-watch-editor input').value = 'ABC/E';
        doc.querySelector('#mossad-watch-editor button[type="button"]:not([title])').click();
        assert.equal(w._mossadSessionSubfolder, 'ABC\\E');
        assert.equal(roots.system.size, 0, 'saving the folder must not pre-create it in the bridge root');
        assert.equal(requests.length, 0);

        w._mossadSessionTag = 'Tag';
        const route = doc.querySelector('#mossad-watch-photo-route');
        const media = (type, itemId) => ({ type, itemId, urls: [`https://test.invalid/${itemId}`] });
        w.triggerDownload(true, null, null, media('photo', 'off'));
        route.click();
        assert.equal(route.getAttribute('aria-pressed'), 'true');
        w.triggerDownload(true, null, null, media('photo', 'on'));
        w.triggerDownload(true, null, null, media('video', 'clip'));
        assert.deepEqual(names, ['ABC/E/Tag~off.jpg', '14Pics_HERE/ABC/E/Tag~on.jpg', 'ABC/E/Tag~clip.mp4']);
        assert.deepEqual([...roots.browser], ['ABC/E', '14Pics_HERE/ABC/E']);
        assert.equal(roots.system.size, 0);

        w.config.embedMetadataEnabled = true;
        await new Promise(resolve => w.triggerDownload(true, null, resolve, media('video', 'metadata')));
        assert.equal(names.at(-1), 'ABC/E/Tag~metadata.mp4');
        const bytes = Buffer.from(await outputBlob.arrayBuffer());
        assert.ok(bytes.includes(Buffer.from([0xa9, 0x41, 0x52, 0x54])));
        assert.ok(bytes.includes(Buffer.from('Author: fixture-author')));
        assert.ok(bytes.includes(Buffer.from('https://www.redgifs.com/watch/metadata')));
        assert.ok(bytes.includes(Buffer.from('Fixture title')));
        w._mossadSessionSubfolder = '';
        assert.equal(w._buildDownloadTargetParts('file.jpg', 'photo').full, '14Pics_HERE/Tag~file.jpg');
        let fallbackName;
        w.HTMLAnchorElement.prototype.click = function () { fallbackName = this.download; };
        w.GM_download = (req) => req.onerror({ error: 'mock relative path unsupported' });
        w.saveBlobToDisk(new Blob(['fixture'], { type: 'image/png' }), 'fixture.png');
        assert.equal(fallbackName, 'Tag~fixture.png');
        assert.ok(toasts.some(message => message.includes('без подпапки')));
        assert.equal(roots.system.size, 0);
        route.click();
        assert.equal(route.getAttribute('aria-pressed'), 'false');
    } finally { dom.window.close(); }
}

function sound() {
    const dom = fixture('https://grok.com/library', '<video></video>');
    const w = dom.window;
    try {
        const video = w.document.querySelector('video');
        const timers = [];
        Object.assign(w, { rootDomain: 'grok.com', config: {}, getActiveVideo: () => video,
            setTimeout: (callback) => timers.push(callback), blurActiveInput() {}, showToast() {} });
        run(w, 'engines/grok/sound.js');
        w.showSoundToast = () => {};
        const apply = () => {
            w.grokApplySoundPref(video);
            while (timers.length) timers.shift()();
        };
        w.grokSaveSoundPref({ muted: true, volume: 0.25 });
        apply();
        assert.equal(video.volume, 0.25);
        assert.equal(video.muted, true);
        w.config.grokKeepMute = false;
        video.muted = false;
        video.volume = 1;
        apply();
        assert.equal(video.volume, 0.25);
        assert.equal(video.muted, false);
        w.config.grokKeepVolume = false;
        w.config.grokKeepMute = true;
        video.volume = 0.8;
        apply();
        assert.equal(video.volume, 0.8);
        assert.equal(video.muted, true);
        w.config = { grokKeepSound: false };
        video.muted = false;
        apply();
        assert.equal(video.muted, false);
        w.toggleGrokSound();
        assert.equal(video.muted, true, 'the Scroll Lock action still toggles sound');
    } finally { dom.window.close(); }
}

function defaults() {
    const ids = ['status', 'form', 'save', 'take', 'factory', 'apply-all', 'apply'];
    const dom = fixture('https://grok.com', ids.map(id => `<div id="mossad-def-${id}"></div>`).join(''));
    const w = dom.window;
    try {
        let saved;
        Object.assign(w, {
            rootDomain: 'grok.com', MOSSAD_TPL_HELP_BTN_CSS: '', mossadWireTplHelp() {}, showToast() {},
            GlobalDefaults: {
                read: () => saved, siteHasSavedConfig: () => false, readStamp: () => null,
                effective: () => ({ slideshowDelay: 3 }), sanitize: (values) => values,
                write: (values) => { saved = values; return true; }
            }
        });
        run(w, 'ui/labels.js');
        run(w, 'ui/settings-modal.js');
        w.initGlobalDefaultsTab(w.document);
        const groups = w.document.querySelectorAll('#mossad-def-form fieldset');
        assert.equal(groups.length, 5);
        assert.match(groups[0].querySelector('legend').textContent, /Slideshow/);
        const controls = [...w.document.querySelectorAll('.mossad-def-force')];
        assert.equal(new Set(controls.map(el => el.dataset.k)).size, controls.length);
        w.document.querySelector('#mossad-def-slideshowDelay').value = '4';
        w.document.querySelector('#mossad-def-save').click();
        assert.equal(saved.slideshowDelay, 4);
    } finally { dom.window.close(); }
}

async function main() {
    await downloads();
    console.log('PASS folder editor, photo routing, and RedGifs XHR/MP4 metadata');
    sound();
    console.log('PASS separate volume/mute settings, legacy setting and sound toggle');
    defaults();
    console.log('PASS Defaults sections, labels and save');
}
main().catch(error => { console.error(error); process.exitCode = 1; });

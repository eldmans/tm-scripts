const assert = require('node:assert/strict');
const { load, sleep, U } = require('./ss_harness');

async function main(url) {
    let speech;
    let stopped = 0;
    class LocalSpeech {
        get processLocally() { return this.local; }
        set processLocally(value) { this.local = value; }
        start() { speech = this; }
        stop() { stopped++; this.onend(); }
        abort() { stopped++; }
    }

    const { w, dom } = load({
        items: [{ uuid: U(1), convId: 'c' }],
        url,
        pre(win) { win.SpeechRecognition = LocalSpeech; }
    });
    try {
        await sleep(60);
        const doc = w.document;
        const seen = [];
        w.addEventListener('keydown', (event) => seen.push(event.key), true);
        const key = (name, init = {}, type = 'keydown') => {
            const event = new w.KeyboardEvent(type, { key: name, bubbles: true, cancelable: true, ...init });
            doc.activeElement.dispatchEvent(event);
            return event;
        };
        assert.ok(key('Insert', { ctrlKey: true, shiftKey: true }).defaultPrevented);
        const modal = doc.querySelector('#mossad-hk-modal');
        assert.ok(modal);
        modal.querySelector('#mossad-settings-x').click();
        doc.querySelector('#mossad-btn-todo').click();

        const text = doc.querySelector('#mossad-todo-new-text');
        assert.equal(doc.activeElement, text);
        for (const [name, init] of [['f'], ['p'], ['Tab'], ['v', { ctrlKey: true }], ['Enter', { isComposing: true }]]) {
            assert.equal(key(name, init).defaultPrevented, false);
        }
        assert.deepEqual(seen, []);
        assert.equal(doc.activeElement, text);
        assert.equal(speech, undefined);
        assert.doesNotThrow(() => text.dispatchEvent(new w.Event('paste', { bubbles: true })));
        text.value = 'Задача';
        text.setSelectionRange(text.value.length, text.value.length);
        doc.querySelector('#mossad-todo-mic').click();
        assert.equal(speech.processLocally, true);
        assert.equal(speech.lang, 'ru-RU');
        speech.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'проверена' } }] });
        assert.equal(text.value, 'Задача проверена');
        doc.querySelector('#mossad-todo-mic').click();
        assert.equal(stopped, 1);
        doc.querySelector('#mossad-todo-add').click();
        assert.equal(JSON.parse(w.__gm.mossad_todos)[0].text, 'Задача проверена');
        text.focus();
        key('Escape');
        assert.equal(doc.querySelector('#mossad-hk-modal'), null);
        key('Escape', {}, 'keyup');
        key('f');
        assert.deepEqual(seen, ['f']);
    } finally {
        dom.window.close();
    }
}

(async () => {
    await main('https://grok.com/library');
    await main('https://www.pinterest.com/pin/123456/');
    console.log('PASS TODO keyboard, on-device dictation stub and cross-site settings');
})().catch(error => { console.error(error); process.exitCode = 1; });

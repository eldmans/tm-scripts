const assert = require('node:assert/strict');
const { load, U } = require('./ss_harness');

const { w, T, dom } = load({ items: [{ uuid: U(1), convId: 'test' }] });
try {
    const doc = w.document;
    const key = (name, init = {}) => {
        const event = new w.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
        doc.activeElement.dispatchEvent(event);
        return event;
    };
    const open = () => {
        T.openSettingsWindow('hotkeys');
        return doc.getElementById('mossad-hk-modal');
    };
    const capture = (modal, action) => {
        const button = modal.querySelector(`[data-hk="${action}"] .mossad-hk-key`);
        button.focus();
        button.click();
        assert.equal(w.capturingFor, action);
    };

    let modal = open();
    const download = JSON.stringify(T.config.hk.download);
    capture(modal, 'download');
    modal.querySelector('#mossad-settings-x').click();
    assert.equal(w.capturingFor, null);
    assert.equal(key('F10').defaultPrevented, false);
    assert.equal(JSON.stringify(T.config.hk.download), download);

    modal = open();
    capture(modal, 'download');
    assert.ok(key('Escape').defaultPrevented);
    assert.equal(w.capturingFor, null);
    assert.ok(modal.isConnected);

    capture(modal, 'download');
    capture(modal, 'openTodos');
    key('F10', { code: 'F10', ctrlKey: true, altKey: true, shiftKey: true });
    assert.equal(w.capturingFor, null);
    assert.equal(T.config.hk.openTodos.key, 'F10');
    assert.equal(JSON.stringify(T.config.hk.download), download);

    capture(modal, 'download');
    modal.querySelector('#mossad-settings-tabs [data-tab="todos"]').click();
    assert.equal(modal.dataset.tab, 'todos');
    assert.equal(w.capturingFor, null, 'switching tabs must cancel the hidden recorder');
    const text = modal.querySelector('#mossad-todo-new-text');
    text.focus();
    assert.equal(key('f', { code: 'KeyF' }).defaultPrevented, false);
    assert.equal(JSON.stringify(T.config.hk.download), download);
    console.log('PASS hotkey recording cleanup on close, Escape, new action and tab switch');
} finally {
    dom.window.close();
}

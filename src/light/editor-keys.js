    if (location.origin === 'http://127.0.0.1:5997' && location.pathname === '/connect' && window.top === window.self) {
        GM_registerMenuCommand('Ключ моста · MOSSAD', () => {
            if (location.origin !== 'http://127.0.0.1:5997' || location.pathname !== '/connect') return;
            const key = window.prompt('Вставь ключ из MOSSAD.txt')?.trim();
            if (!key) return;
            if (!/^[a-f0-9]{64}$/.test(key)) return window.alert('Неверный формат ключа');
            GM_setValue('ag_key_v1', key);
            window.alert('MOSSAD подключён. Обнови рабочие вкладки.');
        });
        return;
    }
    // Устанавливается до обработчиков страницы. Остановка распространения
    // сохраняет нативный ввод, IME, вставку и перемещение по Tab.
    let mossadHandleEarlyKey;
    const mossadEditorKeysDown = new Set();
    window.addEventListener('blur', () => mossadEditorKeysDown.clear());
    for (const type of ['keydown', 'keypress', 'keyup']) {
        window.addEventListener(type, (e) => {
            const editor = e.target?.closest?.('#mossad-watch-editor, [data-mossad-todo-editor]');
            const key = e.code || e.key;
            const wasHandled = type === 'keyup' && mossadEditorKeysDown.delete(key);
            const handled = type === 'keydown' && mossadHandleEarlyKey?.(e, editor);
            if (type === 'keydown' && (handled || editor)) mossadEditorKeysDown.add(key);
            if (handled || editor || wasHandled) e.stopImmediatePropagation();
        }, true);
    }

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

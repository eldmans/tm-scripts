    // ============================================
    // GITHUB SYNC
    // ============================================
    function privateMossadStorage(file, value, sha) {
        const key = GM_getValue('ag_key_v1', '');
        if (!key) return Promise.reject(new Error('Подключи MOSSAD через http://127.0.0.1:5997/connect'));
        return new Promise((resolve, reject) => {
            const fail = () => reject(new Error('Не удалось связаться с мостом 5997'));
            GM_xmlhttpRequest({
                method: 'POST', url: 'http://127.0.0.1:5997/api/mossad/storage',
                headers: {'X-AG-Key':key, 'Content-Type':'application/json'},
                anonymous:true, redirect:'error', timeout:60000,
                data:JSON.stringify({file, value, sha}),
                onload: r => {
                    if (r.status < 200 || r.status >= 300) return reject(new Error('HTTP ' + r.status));
                    try { resolve(JSON.parse(r.responseText)); } catch (_) { fail(); }
                },
                onerror:fail, ontimeout:fail
            });
        });
    }

    let _syncTimer = null;
    let _syncStatusEl = null;

    function getSyncStatusEl() {
        if (!_syncStatusEl || !document.body.contains(_syncStatusEl)) {
            _syncStatusEl = document.createElement('div');
            _syncStatusEl.id = 'mossad-sync-status';
            _syncStatusEl.style.cssText = `position:fixed;bottom:8px;right:8px;z-index:9999998;font-size:11px;padding:3px 8px;border-radius:6px;background:rgba(15,15,15,0.85);backdrop-filter:blur(6px);border:1px solid #374151;color:#9ca3af;font-family:system-ui;pointer-events:none;transition:opacity 0.3s;opacity:0;`;
            document.body.appendChild(_syncStatusEl);
        }
        return _syncStatusEl;
    }

    function showSyncStatus(text, color = '#9ca3af', autoHide = false) {
        const el = getSyncStatusEl();
        el.textContent = text;
        el.style.color = color;
        el.style.opacity = '1';
        if (autoHide) setTimeout(() => { el.style.opacity = '0'; }, 3000);
    }

    async function pushConfigToGitHub() {
        const {sha} = await privateMossadStorage("config");
        // Экспортируем конфиг без токена
        const exportCfg = JSON.parse(JSON.stringify(config));
        delete exportCfg.githubToken;
        delete exportCfg.allowedDomains; // v1.3.50: список сайтов живёт в GM `mossad_sites`
        delete exportCfg.pinterestHistory;    // v1.3.51: история пинов — локальная, не синхронизируется
        delete exportCfg.pinterestHistoryIdx;
        delete exportCfg.filenameTemplate; // v1.4.15: шаблон сугубо локальный для каждого сайта! Не перезаписывать другие сайты через общий корень.
        await privateMossadStorage('config', exportCfg, sha);
        return true;
    }

    async function pullConfigFromGitHub() {
        const {value} = await privateMossadStorage('config');
        if (!value) throw new Error('В личном репозитории пока нет настроек');
        for (const k of ['githubToken','pinterestHistory','pinterestHistoryIdx','filenameTemplate','__proto__']) delete value[k];
        Object.assign(config, value);
        normalizeAllHotkeys();
        persistLocalConfig();
        if (window.updateWidgetUI) window.updateWidgetUI();
        return true;
    }

    // Отложенный батч-пуш (v1.4.22: фоновая синхронизация полностью отключена)
    function scheduleSyncPush() {
        return;
    }

    // Проверка при старте (v1.4.22: фоновая синхронизация полностью отключена)
    async function checkAndPullOnStartup() {
        return;
    }

    window.addEventListener('storage', (ev) => {
        if (ev.key !== STORAGE_KEY || window.capturingFor !== null) return;
        try { 
            const nc = JSON.parse(ev.newValue); 
            if (nc) {
                Object.assign(config, nc);
                if (window.updateWidgetUI) window.updateWidgetUI();
            } 
        } catch {}
    });

    function formatHotkey(hk) {
        if (!hk || !hk.key) return '—';
        const parts = [];
        if (hk.meta)  parts.push('Win');
        if (hk.ctrl)  parts.push('Ctrl');
        if (hk.alt)   parts.push('Alt');
        if (hk.shift) parts.push('Shift');
        parts.push(hk.key === '+' ? '«+»' : hk.key);
        return parts.join('+');
    }
    // ── v1.3.43: физическая клавиша (KeyboardEvent.code) для символа — раскладко-независимые хоткеи ──
    // Строки: code, символ US без Shift, с Shift, символ русской раскладки (ЙЦУКЕН) без Shift / с Shift.
    // Раньше (v1.3.37) по e.code сверялись только латинские буквы и цифры, а (v1.3.39) — хоткеи,
    // записанные с полем code. Знаки («/», «.», «;», «[» …) и хоткеи, записанные в русской
    // раскладке до v1.3.39 (key: 'и' без code), в другой раскладке не срабатывали. ANTI_PATTERNS §22.
    const MOSSAD_KEY_LAYOUT = (() => {
        const rows = [
            ['Backquote', '`', '~', 'ё', 'Ё'], ['Minus', '-', '_'], ['Equal', '=', '+'],
            ['BracketLeft', '[', '{', 'х', 'Х'], ['BracketRight', ']', '}', 'ъ', 'Ъ'], ['Backslash', '\\', '|'],
            ['Semicolon', ';', ':', 'ж', 'Ж'], ['Quote', "'", '"', 'э', 'Э'],
            ['Comma', ',', '<', 'б', 'Б'], ['Period', '.', '>', 'ю', 'Ю'], ['Slash', '/', '?'],
            ['Digit1', '1', '!'], ['Digit2', '2', '@'], ['Digit3', '3', '#'], ['Digit4', '4', '$'], ['Digit5', '5', '%'],
            ['Digit6', '6', '^'], ['Digit7', '7', '&'], ['Digit8', '8', '*'], ['Digit9', '9', '('], ['Digit0', '0', ')'],
            ['Space', ' ', ' ']
        ];
        const ru = 'йцукенгшщзфывапролдячсмитьбю';
        const us = 'qwertyuiopasdfghjklzxcvbnm';
        for (let i = 0; i < us.length; i++) rows.push(['Key' + us[i].toUpperCase(), us[i], us[i].toUpperCase(), ru[i], ru[i].toUpperCase()]);
        const charToCode = new Map();
        const codeToUs = new Map();
        const codeToUsShift = new Map();
        // Сначала US (без Shift / с Shift), затем русские буквы — «.» и «,» остаются за US-клавишами
        rows.forEach(([code, u, us2]) => {
            codeToUs.set(code, u);
            if (us2) codeToUsShift.set(code, us2);
            if (!charToCode.has(u)) charToCode.set(u, code);
            if (us2 && !charToCode.has(us2)) charToCode.set(us2, code);
        });
        rows.forEach(([code, , , r, r2]) => {
            if (r && !charToCode.has(r)) charToCode.set(r, code);
            if (r2 && !charToCode.has(r2)) charToCode.set(r2, code);
        });
        // ю/б заняты клавишами Period/Comma; в ряду букв у них свои code — исправляем
        charToCode.set('ю', 'Period'); charToCode.set('Ю', 'Period'); charToCode.set('б', 'Comma'); charToCode.set('Б', 'Comma');
        return { charToCode, codeToUs, codeToUsShift };
    })();

    /** e.code для символа хоткея (или ''): 'b' / 'и' → 'KeyB', '/' → 'Slash', '.' → 'Period'. */
    function mossadCodeForKey(key) {
        if (typeof key !== 'string' || key.length !== 1) return '';
        return MOSSAD_KEY_LAYOUT.charToCode.get(key) || MOSSAD_KEY_LAYOUT.charToCode.get(key.toLowerCase()) || '';
    }

    /** Символ US-раскладки для e.code (shift — с Shift) или ''. */
    function mossadUsKeyForCode(code, shift = false) {
        return (shift && MOSSAD_KEY_LAYOUT.codeToUsShift.get(code)) || MOSSAD_KEY_LAYOUT.codeToUs.get(code) || '';
    }

    function hotkeyMatches(e, hk) {
        if (!hk) return false;
        if (Array.isArray(hk)) return hk.some(k => hotkeyMatches(e, k));
        if (!hk.key) return false;
        let keyMatch = e.key === hk.key || (typeof e.key === 'string' && typeof hk.key === 'string' && e.key.toLowerCase() === hk.key.toLowerCase());
        // «+» на основном ряду (Equal) и на цифровом блоке (NumpadAdd) считаются одной клавишей (v1.3.39).
        const PLUS_CODES = ['Equal', 'NumpadAdd'];
        if (!keyMatch && typeof e.code === 'string' && (hk.key === '+' || PLUS_CODES.includes(hk.code))) {
            keyMatch = PLUS_CODES.includes(e.code);
        } else if (!keyMatch && typeof e.code === 'string' && e.code) {
            // v1.3.39: записанная физическая клавиша (hk.code); v1.3.43: иначе — code, выведенный из символа
            // (буквы US/RU, цифры, знаки). Так Ctrl+B / Ctrl+/ / Alt+R работают в любой раскладке.
            const code = hk.code || mossadCodeForKey(hk.key);
            if (code) keyMatch = e.code === code;
        }
        return keyMatch &&
            !!e.ctrlKey  === !!hk.ctrl &&
            !!e.altKey   === !!hk.alt &&
            !!e.shiftKey === !!hk.shift &&
            (hk.meta === undefined ? true : !!e.metaKey === !!hk.meta);
    }


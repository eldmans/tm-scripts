    // ============================================
    // v1.3.67: ЛЁГКИЙ СЛОЙ — скорость видео на всех сайтах (по образцу расширения Speed Control / VideoSpeed)
    // Список клавиш: строки { a: действие, code, key, ctrl, alt, shift, v: значение }. Сверка по e.code — любая
    // раскладка и CapsLock. В поле ввода не срабатывает. Цель — одно активное видео: под курсором, иначе играющее
    // и самое видимое (не все превью). Значок скорости — сверху по центру видео, без мыши.
    // Загрузка страницы: чтение одного GM-ключа + слушатели keydown / pointermove / ratechange / play (capture).
    // ============================================
    const MOSSAD_SPEED_GM_KEY = 'mossad_speed';
    const MOSSAD_SPEED_LIST_DEFAULT = '0.1,0.2,0.3,0.5,0.7,0.8,0.9,1,1.1,1.2,1.3,1.5,1.7,2,2.5,3,4,5,7.5,10,15,20';
    const MOSSAD_SPEED_ACTIONS = [
        ['badge', 'Показать/скрыть скорость'], ['slower', 'Медленнее'], ['faster', 'Быстрее'],
        ['rewind', 'Перемотка назад'], ['advance', 'Вперёд'], ['lastSlow', 'Замедление ↔ 1×'], ['lastFast', 'Ускорение ↔ 1×'], ['reset', 'Сброс'], ['fav', 'Любимая скорость'],
    ];
    const _spRow = (a, code, key, v) => ({ a, code, key, ctrl: false, alt: false, shift: false, v: v == null ? '' : String(v) });
    // Как на скриншоте владельца (Speed Control отключён — клавиши свободны)
    const MOSSAD_SPEED_ROWS_DEFAULT = [
        _spRow('badge', 'F2', 'F2'), _spRow('slower', 'KeyW', 'w'), _spRow('faster', 'KeyE', 'e'),
        _spRow('rewind', 'KeyZ', 'z', 5), _spRow('advance', 'KeyX', 'x', 5), _spRow('lastSlow', 'KeyQ', 'q'), _spRow('lastFast', 'KeyR', 'r'),
        _spRow('fav', 'KeyG', 'g', 2), _spRow('advance', 'KeyV', 'v', 30), _spRow('rewind', 'KeyC', 'c', 30),
        _spRow('rewind', 'Numpad0', '0', 5), _spRow('advance', 'NumpadDecimal', '.', 5), _spRow('reset', 'Numpad3', '3'),
    ];
    let _spCfg = null;
    function mossadSpeedCfg(fresh) {
        if (_spCfg && !fresh) return _spCfg;
        let o = null;
        try { if (typeof GM_getValue === 'function') o = GM_getValue(MOSSAD_SPEED_GM_KEY, null); } catch (e) {}
        try { if (typeof o === 'string') o = JSON.parse(o); } catch (e) { o = null; }
        o = (o && typeof o === 'object') ? o : {};
        _spCfg = {
            enabled: o.enabled !== false, remember: o.remember !== false, hold: o.hold !== false, audio: !!o.audio,
            badge: ['off', 'always'].includes(o.badge) ? o.badge : 'boosted',
            list: typeof o.list === 'string' && o.list.trim() ? o.list : MOSSAD_SPEED_LIST_DEFAULT,
            rows: Array.isArray(o.rows) ? o.rows.filter(r => r && typeof r === 'object' && r.a) : MOSSAD_SPEED_ROWS_DEFAULT.map(r => Object.assign({}, r)),
        };
        // Старые сохранённые строки: оставить переназначенные клавиши и не занимать их повторно.
        if (Array.isArray(o.rows) && o.rows.length && !o.splitRates) {
            for (const def of MOSSAD_SPEED_ROWS_DEFAULT.filter(r => ['lastSlow', 'lastFast'].includes(r.a))) {
                const existing = _spCfg.rows.find(r => mossadSpeedComboId(r) === mossadSpeedComboId(def));
                if (!existing) _spCfg.rows.push({ ...def });
                else if (existing.code === 'KeyR' && existing.a === 'reset') existing.a = 'lastFast';
            }
        }
        _spCfg.splitRates = true;
        return _spCfg;
    }
    function mossadSpeedSave(patch) {
        const c = Object.assign({}, mossadSpeedCfg(), patch || {});
        _spCfg = c;
        try { if (typeof GM_setValue === 'function') GM_setValue(MOSSAD_SPEED_GM_KEY, JSON.stringify(c)); } catch (e) {}
        return c;
    }
    if (typeof GM_addValueChangeListener === 'function') { try { GM_addValueChangeListener(MOSSAD_SPEED_GM_KEY, () => { _spCfg = null; }); } catch (e) {} }
    function mossadSpeedList() {
        const arr = String(mossadSpeedCfg().list).split(/[,;\s]+/).map(Number).filter(x => isFinite(x) && x > 0 && x <= 100);
        return Array.from(new Set(arr)).sort((a, b) => a - b);
    }
    /** Строка-привязка скорости, совпавшая с нажатием (или null). */
    function mossadSpeedMatch(e) {
        const c = mossadSpeedCfg();
        if (!c.enabled || !e.code) return null;
        return c.rows.find(r => r.code && r.code === e.code && !!r.ctrl === !!e.ctrlKey && !!r.alt === !!e.altKey && !!r.shift === !!e.shiftKey && !e.metaKey) || null;
    }
    /** Коды без модификаторов, занятые скоростью (для пропуска в клавишах похожих пинов Pinterest). */
    function mossadSpeedBusyCodes() {
        const c = mossadSpeedCfg();
        return c.enabled ? c.rows.filter(r => r.code && !r.ctrl && !r.alt).map(r => r.code) : [];
    }

    const _sp = { x: -1, y: -1, rates: {}, timer: null, hint: null, mode: null, badge: null, badgeFor: null, onMove: null };
    function _spEditable(el) {
        if (!el || !el.tagName) return false;
        const t = el.tagName;
        if (t === 'TEXTAREA' || t === 'SELECT') return true;
        if (t === 'INPUT') return !/^(checkbox|radio|button|submit|reset|range|color|file|image)$/i.test(el.type || '');
        return !!(el.isContentEditable || (el.closest && el.closest('[contenteditable=""],[contenteditable="true"],[role="textbox"]')));
    }
    function _spArea(v) {
        const r = v.getBoundingClientRect();
        const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
        return Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
    }
    /** Активное медиа: под курсором → играющее и самое видимое → самое видимое. */
    function mossadSpeedTarget() {
        const audio = mossadSpeedCfg().audio;
        if (_sp.x >= 0 && document.elementsFromPoint) {
            for (const el of document.elementsFromPoint(_sp.x, _sp.y)) {
                if (el.tagName === 'VIDEO' || (audio && el.tagName === 'AUDIO')) return el;
            }
        }
        const all = Array.from(document.querySelectorAll(audio ? 'video, audio' : 'video'));
        if (!all.length) return null;
        const vis = (m) => m.tagName === 'AUDIO' ? 1 : _spArea(m);
        const best = (list) => { let b = null, mx = 0; for (const m of list) { const a = vis(m); if (a > mx) { mx = a; b = m; } } return b; };
        return best(all.filter(m => !m.paused && !m.ended)) || best(all) || (audio ? all.find(m => m.tagName === 'AUDIO') : null);
    }
    function _spFmt(r) { return (Math.round(r * 100) / 100).toString(); }
    function _spGetBadgeMode() {
        if (_sp.mode) return _sp.mode;
        try {
            const v = localStorage.getItem('mossad_speed_badge_mode');
            if (v === 'always' || v === 'off') return v;
            if (v === 'boosted' || v === 'ne1') return 'boosted';
        } catch (e) {}
        return mossadSpeedCfg().badge;
    }
    function _spSetBadgeMode(mode) {
        _sp.mode = mode;
        try { localStorage.setItem('mossad_speed_badge_mode', mode); } catch (e) {}
    }
    function _spBadgeWanted(m) {
        if (!m || m.tagName !== 'VIDEO') return false;
        if (_sp.timer !== null && _sp.badgeFor === m) return true;
        const mode = _spGetBadgeMode();
        return mode === 'always' || (mode === 'boosted' && m.playbackRate > 1);
    }
    function _spFlash(m, mode) {
        const label = { always: 'всегда', boosted: '👁 > 1×', off: 'только при смене' }[mode];
        if (m.tagName !== 'VIDEO') {
            mossadLightToast(_spFmt(m.playbackRate) + '×' + (label ? ' (' + label + ')' : ''));
            return;
        }
        clearTimeout(_sp.timer);
        _sp.badgeFor = m;
        _sp.hint = label;
        _sp.timer = setTimeout(() => {
            _sp.timer = null;
            _sp.hint = null;
            _spPlaceBadge();
        }, _spGetBadgeMode() === 'boosted' && m.playbackRate === 1 ? 3000 : 2000);
        mossadSpeedShowBadge(m);
    }
    function _spPlaceBadge() {
        const b = _sp.badge, m = _sp.badgeFor;
        if (!b || !m) return;
        if (!m.isConnected || !_spBadgeWanted(m)) { _spHideBadge(); return; }
        const r = m.getBoundingClientRect();
        b.textContent = _spFmt(m.playbackRate) + '×';
        if (_sp.hint) {
            const hint = document.createElement('span');
            hint.style.cssText = 'color:#ff7373;font-size:15px;';
            hint.textContent = ' (' + _sp.hint + ')';
            b.appendChild(hint);
        }
        const host = document.fullscreenElement && document.fullscreenElement !== m && document.fullscreenElement.contains(m) ? document.fullscreenElement : (document.body || document.documentElement);
        if (b.parentNode !== host) host.appendChild(b);
        b.style.top = Math.max(0, r.top + 10) + 'px';
        b.style.left = (r.left + r.width / 2) + 'px';
    }
    function _spHideBadge() {
        clearTimeout(_sp.timer);
        _sp.timer = _sp.hint = null;
        if (_sp.badge) _sp.badge.remove();
        _sp.badge = null; _sp.badgeFor = null;
        if (_sp.onMove) { window.removeEventListener('scroll', _sp.onMove, true); window.removeEventListener('resize', _sp.onMove); _sp.onMove = null; }
    }
    function mossadSpeedShowBadge(m) {
        if (!_spBadgeWanted(m)) { _spHideBadge(); return; }
        if (!_sp.badge) {
            const b = document.createElement('div');
            b.id = 'mossad-speed-badge';
            b.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;transform:translateX(-50%);white-space:nowrap;padding:0 6px;border-radius:5px;background:rgba(0,0,0,0.35);' +
                'color:#fff;font:600 18px/18px system-ui,sans-serif;text-shadow:0 1px 3px #000;';
            _sp.badge = b;
            _sp.onMove = () => _spPlaceBadge();
            window.addEventListener('scroll', _sp.onMove, { capture: true, passive: true });
            window.addEventListener('resize', _sp.onMove, { passive: true });
        }
        _sp.badgeFor = m;
        _spPlaceBadge();
    }
    function _spRememberKey() { return 'mossad_speed_rate'; }
    function _spGetLastRate(side = 'any') {
        if (_sp.rates[side]) return _sp.rates[side];
        const fallback = side === 'slow' ? 0.5 : 2;
        try {
            const key = 'mossad_speed_last_rate';
            const r = Number((side !== 'any' && localStorage.getItem(key + '_' + side)) || localStorage.getItem(key));
            if (r >= 0.0625 && r <= 100 && r !== 1 && (side === 'any' || (side === 'slow' ? r < 1 : r > 1))) return r;
        } catch (e) {}
        return fallback;
    }
    function _spSaveLastRate(r) {
        if (!Number.isFinite(r) || r <= 0 || Math.abs(r - 1) <= 1e-6) return;
        const side = r < 1 ? 'slow' : 'fast';
        _sp.rates[side] = _sp.rates.any = r;
        try {
            const old = Number(localStorage.getItem('mossad_speed_last_rate'));
            if (old > 0 && old !== 1) {
                const oldKey = 'mossad_speed_last_rate_' + (old < 1 ? 'slow' : 'fast');
                if (!localStorage.getItem(oldKey)) localStorage.setItem(oldKey, String(old));
            }
            localStorage.setItem('mossad_speed_last_rate_' + side, String(r));
            localStorage.setItem('mossad_speed_last_rate', String(r));
        } catch (e) {}
    }
    /** Поставить скорость (с охраной от сброса сайтом). */
    function mossadSetRate(m, r) {
        _spSaveLastRate(m.playbackRate);
        r = Math.max(0.0625, Math.round(r * 1000) / 1000);
        // Chrome/Edge: максимум 16 (больше — исключение); Firefox пропускает больше
        m._mossadRate = r; // до присваивания: охрана ratechange не должна «вернуть» старое значение
        m._mossadGuardUntil = Date.now() + 2000;
        try { m.playbackRate = r; } catch (e) { r = Math.min(r, 16); m._mossadRate = r; try { m.playbackRate = r; } catch (e2) {} }
        if (mossadSpeedCfg().remember) { try { localStorage.setItem(_spRememberKey(), String(r)); } catch (e) {} }
        _spSaveLastRate(m.playbackRate);
        _spFlash(m);
        return r;
    }
    function mossadSpeedAction(row, m) {
        const list = mossadSpeedList();
        const cur = m.playbackRate || 1;
        const num = parseFloat(row.v);
        switch (row.a) {
            case 'badge': {
                const nextMode = { boosted: 'always', always: 'off', off: 'boosted' }[_spGetBadgeMode()];
                _spSetBadgeMode(nextMode);
                _spFlash(m, nextMode);
                return;
            }
            case 'faster': case 'slower': {
                const up = row.a === 'faster';
                let next;
                if (isFinite(num) && num > 0) next = up ? cur + num : cur - num;
                else next = up ? (list.find(x => x > cur + 1e-6) || list[list.length - 1] || cur) : (list.slice().reverse().find(x => x < cur - 1e-6) || list[0] || cur);
                mossadSetRate(m, next);
                return;
            }
            case 'rewind': case 'advance': {
                const s = isFinite(num) ? num : 5;
                try { m.currentTime = Math.max(0, (m.currentTime || 0) + (row.a === 'advance' ? s : -s)); } catch (e) {}
                return;
            }
            case 'lastSlow': case 'lastFast': {
                const slow = row.a === 'lastSlow';
                const sameSide = slow ? cur < 1 : cur > 1;
                mossadSetRate(m, sameSide ? 1 : _spGetLastRate(slow ? 'slow' : 'fast'));
                return;
            }
            case 'reset':
                mossadSetRate(m, cur === 1 ? _spGetLastRate() : 1);
                return;
            case 'fav': {
                const favRate = (isFinite(num) && num > 0) ? num : 2.0;
                mossadSetRate(m, favRate);
                return;
            }
        }
    }

    let speedAudioContext;
    function playSpeedClick() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        try {
            speedAudioContext ||= new AudioContext();
            const ctx = speedAudioContext;
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            const click = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.012), ctx.sampleRate);
            const samples = click.getChannelData(0);
            for (let i = 0; i < samples.length; i++) {
                samples[i] = (Math.random() * 2 - 1) * 0.045 * (1 - i / samples.length) ** 2;
            }
            const source = ctx.createBufferSource();
            source.buffer = click;
            source.connect(ctx.destination);
            source.start();
        } catch (_) {}
    }

    function _spOnKey(e) {
        if (e.repeat && !/^(faster|slower|rewind|advance)$/.test((mossadSpeedMatch(e) || {}).a || '')) return;
        if (window.capturingFor != null || window.mossadSpeedCapturing) return; // идёт запись клавиши в настройках
        const row = mossadSpeedMatch(e);
        if (!row || _spEditable(document.activeElement) || _spEditable(e.target)) return;
        const m = mossadSpeedTarget();
        if (!m) return; // на странице нет видео — клавиша сайту
        const before = m.playbackRate;
        mossadSpeedAction(row, m);
        if ((row.a === 'lastSlow' || row.a === 'lastFast') && m.playbackRate !== before) playSpeedClick();
    }
    window.addEventListener('keydown', _spOnKey, true);
    window.addEventListener('pointermove', (e) => { _sp.x = e.clientX; _sp.y = e.clientY; }, { capture: true, passive: true });
    // Сайт сбросил скорость: 2 с после нашего изменения — всегда; «Удерживать скорость» — постоянно
    window.addEventListener('ratechange', (e) => {
        const m = e.target;
        if (!m || m._mossadRate == null) { if (m === _sp.badgeFor) _spPlaceBadge(); return; }
        if (Math.abs(m.playbackRate - m._mossadRate) > 1e-6 && (Date.now() < m._mossadGuardUntil || mossadSpeedCfg().hold)) {
            try { m.playbackRate = m._mossadRate; } catch (err) {}
            return;
        }
        if (m === _sp.badgeFor) _spPlaceBadge();
    }, true);
    // «Запоминать скорость»: новое видео начинает с последней скорости; «всегда» — значок на играющем
    window.addEventListener('play', (e) => {
        const m = e.target;
        const c = mossadSpeedCfg();
        if (!c.enabled || !m || (m.tagName !== 'VIDEO' && !(c.audio && m.tagName === 'AUDIO'))) return;
        if (c.remember && m._mossadRate == null) {
            let r = NaN;
            try { r = parseFloat(localStorage.getItem(_spRememberKey())); } catch (err) {}
            if (isFinite(r) && r > 0 && Math.abs(r - (m.playbackRate || 1)) > 1e-6) { m._mossadRate = r; m._mossadGuardUntil = Date.now() + 2000; try { m.playbackRate = r; } catch (err) {} }
        }
        if (_sp.timer === null || _sp.badgeFor === m) mossadSpeedShowBadge(m);
    }, true);

    /** Строки скорости с тем же сочетанием, что binding: [{ label, clear() }]. comboId — функция сравнения (из MOSSAD или своя). */
    function mossadSpeedOwners(binding, comboId, exceptIdx) {
        const id = comboId(binding);
        if (!id) return [];
        const c = mossadSpeedCfg();
        const names = Object.fromEntries(MOSSAD_SPEED_ACTIONS);
        return c.rows.map((r, i) => ({ r, i })).filter(({ r, i }) => i !== exceptIdx && r.code && comboId({ key: r.key, code: r.code, ctrl: r.ctrl, alt: r.alt, shift: r.shift }) === id)
            .map(({ r, i }) => ({ label: '🎬 ' + (names[r.a] || r.a) + (r.v !== '' ? ' ' + r.v : ''), clear: () => {
                const rows = mossadSpeedCfg().rows.slice(); if (rows[i]) rows[i] = Object.assign({}, rows[i], { code: '', key: '' }); mossadSpeedSave({ rows });
            } }));
    }
    /** Своё сравнение сочетаний (когда MOSSAD не загружен): модификаторы + физическая клавиша. */
    function mossadSpeedComboId(b) {
        if (!b || !(b.code || b.key)) return '';
        return [b.ctrl, b.alt, b.shift].map(x => x ? 1 : 0).join('') + '|' + (b.code || String(b.key).toLowerCase());
    }
    // Крючок: mossadMain (на сайтах из списка) кладёт сюда поиск/очистку совпадений среди хоткеев MOSSAD
    let mossadLightHkHook = null;

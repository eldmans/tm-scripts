    // ============================================
    // СИСТЕМА НАСТРОЕК
    // ============================================
    const DEFAULT_CONFIG = {
        slideshowMode: 'auto',
        slideshowOrientation: 'h',
        slideshowLoopMode: 'off',
        loopFeed: false,              // R в D-pad: повторять текущий плейлист (перемотка в начало при конце ленты)
        slideshowDirections: ['up'],  // листание вверх по умолчанию
        // v1.3.36: значения по умолчанию — по эталонной панели владельца (только для доменов без сохранённых настроек)
        videoLoops: 1,                // Видео (↺): 1 круг
        videoAutoAdvanceOnEnd: true,  // v1.4.17: автопереход к след. слайду по окончании видео (onended)
        slideshowDelay: 1,            // Фото: 1 сек
        delayAfterVideo: 1,           // Пауза: 1 сек
        downloadType: 'none',         // не скачивать
        pdAction: 'always',           // v1.4.69: «После скачивания»: none | wait_end (🎬👁🏁 +1) | always (❌⏱ +1) | del (🗑 Grok)
        stopOnTabSwitch: false,       // Tab — выключена
        stopOnBrsrSwitch: false,      // Brsr — выключена
        playInWindowMode: 'popup',    // v1.4.35: 'popup' (плавающее окно с геометрией) | 'tab' (новая вкладка)
        floatOnTabSwitch: false,      // v1.4.35: открывать плавающее окно при переключении на другую вкладку
        floatWinWidth: 854,           // v1.4.35: ширина плавающего окна (px)
        floatWinHeight: 480,          // v1.4.35: высота плавающего окна (px)
        floatWinLeft: 100,            // v1.4.35: левая координата X окна (px)
        floatWinTop: 100,             // v1.4.35: верхняя координата Y окна (px)
        deleteAutoconfirm: true,      // hold post включён (один чекбокс управляет обоими флагами, ANTI_PATTERNS §2)
        deleteHoldpost: true,
        allowDuplicates: false,       // Дубли: качать дубликаты сразу без подтверждения
        checkHistory: true,
        askAccountIfMissing: false,   // v1.4.43: Спрашивать аккаунт при скачивании, если не указан (по умолчанию выкл)
        hfWarnUnsaved: true,          // v1.4.32: Предупреждать перед новой генерацией, если результат ещё не скачан
        hfDownloadInput: false,       // v1.4.33: Разрешить скачивание входных медиа (input) на Hugging Face Spaces
        dblPosition: 'end',           // Пометка дубликата DBL: 'end' (в конце) | 'middle' (в середине)
        dblMarkEnabled: true,         // v1.4.71: автоматически добавлять пометку DBL к дубликатам
        // v1.3.50: allowedDomains убран — список сайтов в GM `mossad_sites` (domain.js, вкладка «🌍 Сайты»)
        githubToken: '',
        githubConfigPath: 'mossad-config.json',
        filenameTemplate: '',            // v1.3.53: пусто = шаблон сайта по умолчанию (getDefaultFilenameTemplate: Grok '{id8}-{domain}~{account}', прочие '{id8}-{domain}')
        filenameTemplateEnabled: true,   // использовать шаблон?
        embedMetadataEnabled: true,      // v1.4.78: вшивать метаданные (URL, промпт, модель) при скачивании на всех сайтах
        filenameTemplatePinned: [],      // v1.4.71: закреплённые красные теги шаблона (нельзя удалить пока не снят lock)
        hfAutoSave: 'off',               // v1.3.70: HF Spaces авто-сохранение: 'off' | 'page' | 'space' | 'always'
        playlistRows: 30,                // v1.3.40: видимых строк списка при открытии / по ⤢
        playlistWidth: 0,                // ширина списка плейлиста в px (0 = авто под ширину меню)
        widgetZoom: 0.9,                 // масштаб виджета (0.9 = 90%)
        closePanelOnOutsideClick: true,  // v1.3.37: сворачивать панель настроек виджета кликом вне MOSSAD
        collectWatchSec: 30,            // v1.3.39: окно досбора ссылок после клика «Собрать» (сек)
        showSoundToast: true,           // v1.3.39: показывать тост «Звук вкл/выкл» (~5 с, × закрывает только текущий)
        debugSlideshow: false,          // v1.3.38: debug-лог источников шагов слайдшоу и шагов удаления (консоль)
        
        // PINTEREST ENGINE CONFIGS
        pinterestMode: 'rand',             // 'rand' | '+1' | '1'..'30' (№ N — N-й похожий пин)
        promptHotkeysOn: true,             // v1.3.72: хоткеи из promptHotkeys работают даже в поле промпта (галочка в «Общих»)
        promptHotkeys: 'download',         // v1.3.72: действия через запятую (id хоткеев), выбор — окно «?»
        grokNoPromptKeys: 'RWEZXGVCF',     // v1.3.79: + F (⛶ развернуть); v1.3.64: Grok — клавиши, которые не кидают в промт (символ = физ. клавиша, {Имя} — именованная); v1.3.67: + клавиши скорости
        grokKeepSound: true, // v1.3.80: BSH — звук/громкость не сбрасываются при смене слайда
        grokKeepVolume: null, // null наследует grokKeepSound
        grokKeepMute: null,
        watchPhotoRoute: false,
        grokQuotaEnabled: true,            // v1.3.87: плашка расхода лимита на Grok
        hfQuotaEnabled: true,              // v1.4.65: плашка расхода ZeroGPU и $ credits на Hugging Face
        hfQuotaDisplayMode: 'rem',         // v1.4.66: режим минут HF: 'rem' (-8м) | 'used' (+32м) | 'ratio' (32/40м)
        hfQuotaBillingIntervalSec: 8,      // v1.4.65: интервал опроса (сек) на вкладке huggingface.co/settings/billing
        hfQuotaApiFallback: true,          // v1.4.65: 1 вкладка читает /api/spaces/zero-gpu/quota, если billing не открыт
        hfQuotaPushToI2Any: true,          // v1.4.65: передавать квоту и $ credits в I2ANY (127.0.0.1:7860)
        grokHistPillEnabled: true,         // v1.3.91: плашка позиции в истории на Grok
        grokPillsCompact: false,           // v1.3.91: компактный вид плашек (по dblclick: только % и только номер)
        grokQuotaSep: ' · ',               // v1.3.87: разделитель между частями плашки
        grokQuotaTimeMode: 'auto',         // v1.3.87: время до сброса: 'auto' | 'both' | 'hours'
        grokQuotaFreeMode: 'auto',         // v1.4.76: отображение на Free-тарифе: 'auto' (только F при 0%) | 'full' | 'tier'
        grokQuotaPos: null,                // v1.3.87: позиция плашки { left, top } (null = по центру вверху)
        watchTagMatchAny: false,           // v1.4.76: поиск в поповере папок/тегов: false = с начала, true = в любой части
        grokCollapsePromptOnNav: true,     // v1.3.89: сворачивать поле промпта при любом листании слайдов
        grokHistoryDwellSec: 5,            // v1.3.89: секунд на слайде для сохранения в историю
        pinterestJumpKeys: 'focus',        // v1.3.59 / v1.4.14: похожий пин по клавише (по умолчанию 'focus')
        relatedNavPreset: 'cycle',         // v1.4.14: пресет навигации по похожим: 'cycle' (1-первый, 4-последний, 2-назад, 3-вперед) | 'digits' (1..10, Shift+1..10, Alt+1..10)
        relatedNavArrows: true,            // v1.4.14: навигация стрелками с живым предпросмотром (видео без звука)
        pinterestDir: 'fwd',               // v1.3.51: малое слайдшоу на Pinterest: 'fwd' — новые пины, 'back' — назад по истории
        pinterestFilterType: 'ratio',      // 'all' | 'ratio' | 'image' | 'video'
        pinterestPhotoPercent: 50,         // 0..100 % (видео = 100 - photo)
        pinterestMaxVideoDuration: 0,      // макс длительность видео в сек (0 = без лимита)
        pinterestAutoFS: false,            // авто разворачивание во весь экран (FS выкл.)
        autoFS: false,                     // универсальный авто Full Screen (FS выкл.)
        grokLibraryFilter: 'all',          // v1.4.68: фильтр Grok Library ('all' | 'video' | 'photo')
        pinterestHistory: [],              // история до 100 посещенных URL
        pinterestHistoryIdx: -1,           // текущий индекс в истории (как в Проводнике)
        
        hk: {
            download:         { key: 'PageDown',   ctrl: false, alt: false, shift: false }, // PageDown — скачать
            upscale:          { key: '+',          ctrl: false, alt: false, shift: true },  // v1.3.39: Shift+«+» (осн. ряд и Num+); Ctrl+PageUp/PageDown в Grok переключают беседы.
                                                                                         // Без поля code: mergeDeep подмешал бы его в старые сохранённые хоткеи.
            deleteVid:        { key: 'Delete',     ctrl: false, alt: false, shift: false },
            sound:            { key: 'ScrollLock', ctrl: false, alt: false, shift: false },
            playPause:        { key: 'Pause',      ctrl: false, alt: false, shift: false },
            help:             { key: 'F1',         ctrl: true,  alt: false, shift: false },
            history:          { key: 'Home',       ctrl: false, alt: false, shift: false },
            slideshowPanel:   { key: 'Insert',     ctrl: true,  alt: false, shift: false }, // Ctrl+Insert — меню
            watchTagCycle:    { key: 'F4',         ctrl: false, alt: false, shift: false }, // v1.4.82: цикл Папка -> Теги -> ОК в плашке-слушателе
            slideshowStart:   { key: 'Insert',     ctrl: false, alt: false, shift: true },  // Shift+Insert — малое слайдшоу (ракета)
            galleryPlayPause: { key: 'Insert',     ctrl: false, alt: false, shift: false }, // Insert — большое слайдшоу (плейлист)
            galleryStop:      { key: '',           ctrl: false, alt: false, shift: false }, // Пусто — стоп большого слайдшоу
            focusWidget:      { key: 'F7',         ctrl: false, alt: false, shift: false },
            snapWidget:       { key: 'F8',         ctrl: false, alt: false, shift: false }, // F8 — привязать к левому верхнему краю
            openTodos:        { key: '',           ctrl: false, alt: false, shift: false }, // v1.3.49: «📝 Тудушки» — пусто по умолчанию
            xvDoubleSize:     { key: 't',          ctrl: false, alt: false, shift: false }, // v1.3.86: XVideos / xv-ru — двойной размер плеера (T)
            expand:           { key: 'f',          ctrl: false, alt: false, shift: false }, // v1.3.79: ⛶ развернуть / полный экран (KeyF: f F а А; Shift не важен)
            grokCycle:        { key: '\\',         ctrl: false, alt: false, shift: false }, // v1.3.61: Grok — промт → фото/видео → длина/соотношение (e.code Backslash)
            nextSlide:        { key: 'ArrowRight', ctrl: false, alt: false, shift: false }, // v1.3.45: одна привязка (резервный Пробел убран)
            prevSlide:        { key: 'ArrowLeft',  ctrl: false, alt: false, shift: false },
            nextGroup:        { key: 'PageDown',   ctrl: false, alt: true,  shift: false }, // Alt+PageDown
            prevGroup:        { key: 'PageUp',     ctrl: false, alt: true,  shift: false }, // Alt+PageUp
            duplicateNext:    { key: ' ',          ctrl: true,  alt: false, shift: false }, // Ctrl+Пробел — открыть в фоне + сдвинуть
            rewind:           { key: 'r',          ctrl: false, alt: true,  shift: false }, // Alt+R — перемотка
            generate:         { key: 'Enter',      ctrl: true,  alt: false, shift: false }, // v1.3.70: Ctrl+Enter — запуск генерации Space / отправка Grok
            grokFirstSlide:   { key: '1',          ctrl: false, alt: true,  shift: false }, // v1.3.91: Alt+1 — Grok: первый слайд диалога
            grokHistBack:     { key: '2',          ctrl: false, alt: true,  shift: false }, // v1.3.91: Alt+2 — Grok: назад по истории слайдов
            grokHistFwd:      { key: '3',          ctrl: false, alt: true,  shift: false }, // v1.3.91: Alt+3 — Grok: вперёд по истории слайдов
            grokLastSlide:    { key: '4',          ctrl: false, alt: true,  shift: false }, // v1.3.91: Alt+4 — Grok: последний слайд диалога
            updateScript:     { key: 'F5',         ctrl: true,  alt: false, shift: true,  meta: false }, // v1.4.22: Ctrl+Shift+F5 — обновить скрипт с GitHub
            playInWindow:     { key: '',           ctrl: false, alt: false, shift: false }, // v1.4.12/v1.4.35: открыть видео в плавающем окне (📺)
            stickyPlayer:     { key: 'V',          ctrl: false, alt: false, shift: true  }, // v1.4.23: Shift+V — закрепить видео в углу (Sticky Player)
        }
    };

    const activeSiteKey = (typeof canonicalDomain !== 'undefined' ? canonicalDomain : rootDomain);
    const SITE_CONFIG_GM_KEY = `mossad_site_${activeSiteKey.replace(/[^a-z0-9]/g, '_')}_config`;

    // v1.4.41: Повтор одного видео (R в верхней панели) — строго per-site + per-container (localStorage), по умолчанию ВКЛ
    const LOOP_SINGLE_LS_KEY = 'mossad_loop_single';
    function mossadGetLoopSingle() {
        try {
            const v = localStorage.getItem(LOOP_SINGLE_LS_KEY);
            if (v === '0' || v === 'false') return false;
            if (v === '1' || v === 'true') return true;
        } catch (e) {}
        return true;
    }
    function mossadSetLoopSingle(enabled) {
        const val = !!enabled;
        try { localStorage.setItem(LOOP_SINGLE_LS_KEY, val ? '1' : '0'); } catch (e) {}
        return val;
    }
    let config = {};
    let siteHasSavedConfig = false; // v1.3.41: есть ли у этого сайта свои сохранённые настройки
    try {
        let gmStored = null;
        if (typeof GM_getValue === 'function') {
            const raw = GM_getValue(SITE_CONFIG_GM_KEY, null);
            if (raw) gmStored = (typeof raw === 'string' ? JSON.parse(raw) : raw);
        }
        const localRaw = localStorage.getItem(STORAGE_KEY);
        const localStored = localRaw ? JSON.parse(localRaw) : null;
        if (gmStored && typeof gmStored === 'object') {
            config = gmStored;
            siteHasSavedConfig = true;
        } else if (localStored && typeof localStored === 'object') {
            config = localStored;
            siteHasSavedConfig = true;
            if (typeof GM_setValue === 'function') {
                try { GM_setValue(SITE_CONFIG_GM_KEY, JSON.stringify(config)); } catch (_) {}
            }
        }
    } catch (e) {}

    // ── v1.3.41: общие «умолчания» для всех сайтов (GM-хранилище Tampermonkey) ──
    // Применяются ТОЛЬКО к сайту без сохранённого конфига (вместо заводских DEFAULT_CONFIG).
    // Сохранённые настройки сайтов не трогаются. Заводские значения — запасной вариант.
    const GLOBAL_DEFAULTS_GM_KEY = 'mossad_global_defaults';
    const GLOBAL_DEFAULT_KEYS = [
        'slideshowDelay', 'videoLoops', 'videoAutoAdvanceOnEnd', 'delayAfterVideo', 'slideshowDirections', 'loopFeed',
        'downloadType', 'pdAction', 'filenameTemplateEnabled', 'embedMetadataEnabled',
        'stopOnTabSwitch', 'stopOnBrsrSwitch', 'playInWindowMode', 'floatOnTabSwitch', 'floatWinWidth', 'floatWinHeight', 'floatWinLeft', 'floatWinTop',
        'deleteAutoconfirm', 'deleteHoldpost', 'allowDuplicates', 'checkHistory', 'askAccountIfMissing', 'hfWarnUnsaved', 'hfDownloadInput', 'dblPosition', 'dblMarkEnabled',
        'autoFS', 'widgetZoom', 'closePanelOnOutsideClick', 'showSoundToast',
        'playlistRows', 'playlistWidth', 'collectWatchSec',
        'grokQuotaEnabled', 'hfQuotaEnabled', 'hfQuotaDisplayMode', 'hfQuotaBillingIntervalSec', 'hfQuotaApiFallback', 'hfQuotaPushToI2Any',
        'grokHistPillEnabled', 'grokPillsCompact', 'grokQuotaSep', 'grokQuotaTimeMode', 'grokQuotaFreeMode', 'watchTagMatchAny',
        'grokCollapsePromptOnNav', 'grokHistoryDwellSec', 'grokLibraryFilter',
        'pinterestMode', 'pinterestFilterType', 'pinterestPhotoPercent', 'pinterestMaxVideoDuration', 'pinterestAutoFS', 'pinterestJumpKeys',
        'relatedNavPreset', 'relatedNavArrows',
    ];
    const GlobalDefaults = {
        KEY: GLOBAL_DEFAULTS_GM_KEY,
        keys: GLOBAL_DEFAULT_KEYS,
        /** Только известные ключи и только значения того же типа, что у заводских (мусор отбрасывается). */
        sanitize(src) {
            const out = {};
            if (!src || typeof src !== 'object') return out;
            for (const k of GLOBAL_DEFAULT_KEYS) {
                if (!(k in src)) continue;
                const f = DEFAULT_CONFIG[k], v = src[k];
                if (Array.isArray(f)) { if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string'); }
                else if (typeof f === 'number') { const n = Number(v); if (isFinite(n)) out[k] = n; }
                else if (typeof v === typeof f) out[k] = v;
            }
            return out;
        },
        read() {
            if (typeof GM_getValue !== 'function') return null;
            try {
                const raw = GM_getValue(GLOBAL_DEFAULTS_GM_KEY, '');
                if (!raw) return null;
                const o = GlobalDefaults.sanitize(typeof raw === 'string' ? JSON.parse(raw) : raw);
                return Object.keys(o).length ? o : null;
            } catch (e) { return null; }
        },
        write(obj) {
            if (typeof GM_setValue !== 'function') return false;
            GM_setValue(GLOBAL_DEFAULTS_GM_KEY, JSON.stringify(GlobalDefaults.sanitize(obj)));
            return true;
        },
        clear() { if (typeof GM_setValue === 'function') GM_setValue(GLOBAL_DEFAULTS_GM_KEY, ''); },
        /** Заводские значения (копия). */
        factory() { return GlobalDefaults.sanitize(JSON.parse(JSON.stringify(DEFAULT_CONFIG))); },
        /** Действующие умолчания: сохранённые поверх заводских. */
        effective() { return Object.assign(GlobalDefaults.factory(), GlobalDefaults.read() || {}); },
        /** Срез текущего конфига сайта. */
        fromConfig(cfg) { return GlobalDefaults.sanitize(JSON.parse(JSON.stringify(cfg || {}))); },
        // ── «Применить во всех контейнерах» ──
        // localStorage у каждого контейнера Firefox (и у каждого сайта) свой, GM-хранилище — общее.
        // Кнопка пишет в GM «штамп» { id, ts, keys }; каждый контейнер при загрузке (и живьём через
        // GM_addValueChangeListener) сравнивает его со своим последним применённым (localStorage) и
        // перезаписывает ТОЛЬКО перечисленные ключи значениями общих умолчаний, затем запоминает штамп.
        APPLY_KEY: 'mossad_global_defaults_apply',
        SEEN_LS_KEY: 'mossad_global_defaults_apply_seen',
        readStamp() {
            if (typeof GM_getValue !== 'function') return null;
            try {
                const raw = GM_getValue('mossad_global_defaults_apply', '');
                const st = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
                return (st && st.id && Array.isArray(st.keys)) ? st : null;
            } catch (e) { return null; }
        },
        writeStamp(keys) {
            if (typeof GM_setValue !== 'function') return null;
            const st = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, ts: Date.now(), keys: keys.filter(k => GLOBAL_DEFAULT_KEYS.includes(k)) };
            GM_setValue('mossad_global_defaults_apply', JSON.stringify(st));
            return st;
        },
        /** Применяет штамп к конфигу этого сайта/контейнера, если он ещё не применён. Возвращает список применённых ключей или null. */
        applyStampIfNew(stamp) {
            const st = stamp || GlobalDefaults.readStamp();
            if (!st) return null;
            let seen = '';
            try { seen = localStorage.getItem('mossad_global_defaults_apply_seen') || ''; } catch (e) {}
            if (seen === st.id) return null;
            const vals = GlobalDefaults.effective();
            const applied = [];
            for (const k of st.keys) {
                if (!(k in vals)) continue;
                config[k] = JSON.parse(JSON.stringify(vals[k]));
                applied.push(k);
            }
            try {
                // Сайт без своего конфига не «сохраняем» насильно: он и так живёт на общих умолчаниях
                // (иначе он перестал бы получать их дальнейшие изменения).
                if (applied.length && GlobalDefaults.siteHasSavedConfig()) persistLocalConfig();
                localStorage.setItem('mossad_global_defaults_apply_seen', st.id);
            } catch (e) {}
            if (applied.length) console.log('[MOSSAD] Общие умолчания применены (штамп ' + st.id + '):', applied.join(', '));
            return applied;
        },
        loadedWithGlobalDefaults: () => !siteHasSavedConfig && !!GlobalDefaults.read(),
        siteHasSavedConfig: () => { try { return !!localStorage.getItem(STORAGE_KEY); } catch (e) { return siteHasSavedConfig; } },
    };

    function mergeDeep(target, source) {
        for (const key of Object.keys(source)) {
            if (source[key] instanceof Object && key in target) {
                Object.assign(source[key], mergeDeep(target[key], source[key]));
            }
        }
        Object.assign(target || {}, source);
        return target;
    }
    {
        const base = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
        if (!siteHasSavedConfig) {
            const gd = GlobalDefaults.read();
            if (gd) Object.assign(base, JSON.parse(JSON.stringify(gd)));
        }
        config = mergeDeep(base, config);
    }

    // v1.3.51: Pinterest — мусорный режим/направление → по умолчанию (режим из старой панели мог быть любым текстом)
    if (!(config.pinterestMode === 'rand' || config.pinterestMode === '+1' || /^\d+$/.test(String(config.pinterestMode)))) config.pinterestMode = 'rand';
    if (/^\d+$/.test(String(config.pinterestMode))) config.pinterestMode = String(Math.min(30, Math.max(1, parseInt(config.pinterestMode, 10))));
    if (config.pinterestDir !== 'back') config.pinterestDir = 'fwd';
    if (!['off', 'focus', 'keys', 'badges', 'shift'].includes(config.pinterestJumpKeys)) config.pinterestJumpKeys = 'off';
    if (!['cycle', 'digits'].includes(config.relatedNavPreset)) config.relatedNavPreset = 'cycle';
    if (typeof config.relatedNavArrows !== 'boolean') config.relatedNavArrows = true;

    // ── GitHub-токен: хранится в общем хранилище Tampermonkey (GM_setValue), а НЕ в localStorage сайта ──
    // v1.3.34: раньше токен лежал в localStorage каждого сайта (`mossad_{domain}_config`) и был
    // доступен любым скриптам страницы. Теперь: один глобальный ключ GM, в localStorage не пишется.
    // В памяти (`config.githubToken`) токен остаётся — sync.js и панель работают как раньше.
    const GITHUB_TOKEN_GM_KEY = 'mossad_github_token';
    const _hasGmStore = (typeof GM_getValue === 'function' && typeof GM_setValue === 'function');

    /** JSON конфига для localStorage — без githubToken (если доступно GM-хранилище). */
    function serializeLocalConfig() {
        const copy = Object.assign({}, config);
        delete copy.allowedDomains; // v1.3.50: старый per-site список сайтов больше не пишется (перенесён в GM)
        if (!_hasGmStore) return JSON.stringify(copy);
        delete copy.githubToken;
        return JSON.stringify(copy);
    }
    function persistLocalConfig() {
        const serialized = serializeLocalConfig();
        try { localStorage.setItem(STORAGE_KEY, serialized); } catch (_) {}
        if (typeof GM_setValue === 'function') {
            try { GM_setValue(SITE_CONFIG_GM_KEY, serialized); } catch (_) {}
        }
    }
    /**
     * v1.3.45: одна привязка на действие. Старый формат — массив слотов [основная, резерв] (или объект
     * после mergeDeep с числовыми ключами '0'/'1'). Берём основную; если она пустая, а резерв задан —
     * резерв становится основной. Возвращает чистый объект {key, code?, ctrl, alt, shift, meta?}.
     */
    function normalizeHotkeyBinding(v) {
        const clean = (h) => {
            const o = { key: (h && typeof h.key === 'string') ? h.key : '', ctrl: !!(h && h.ctrl), alt: !!(h && h.alt), shift: !!(h && h.shift) };
            if (h && h.meta) o.meta = true;
            if (h && typeof h.code === 'string' && h.code) o.code = h.code;
            return o;
        };
        if (!v || typeof v !== 'object') return clean(null);
        const isSlots = Array.isArray(v) || Object.prototype.hasOwnProperty.call(v, '0') || Object.prototype.hasOwnProperty.call(v, '1');
        if (!isSlots) return clean(v);
        const slots = [v[0], v[1]];
        const pick = slots.find(h => h && typeof h === 'object' && h.key);
        return clean(pick || null);
    }
    function isHotkeyBindingClean(v) {
        if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
        return JSON.stringify(v) === JSON.stringify(normalizeHotkeyBinding(v));
    }
    /** Нормализует все config.hk; true — если что-то изменилось (нужно сохранить). */
    function normalizeAllHotkeys() {
        if (!config.hk || typeof config.hk !== 'object') return false;
        let changed = false;
        for (const k of Object.keys(config.hk)) {
            if (!isHotkeyBindingClean(config.hk[k])) {
                config.hk[k] = normalizeHotkeyBinding(config.hk[k]);
                changed = true;
            }
        }
        return changed;
    }
    /** Сохранить токен (из панели настроек): в память + GM. */
    function setGithubToken(token) {
        config.githubToken = (token || '').trim();
        if (_hasGmStore) {
            try { GM_setValue(GITHUB_TOKEN_GM_KEY, config.githubToken); } catch(e) {}
        }
    }
    // Одноразовая миграция: старый токен из localStorage → GM, затем удаляем его из localStorage.
    // Правим именно «сырой» JSON localStorage (а не весь смерженный config), чтобы не изменить
    // проверки «что сохранено пользователем» ниже (RedGifs / Grok шаблоны и направления).
    if (_hasGmStore) {
        try {
            const legacyToken = config.githubToken || '';
            const gmToken = GM_getValue(GITHUB_TOKEN_GM_KEY, '') || '';
            if (legacyToken && !gmToken) GM_setValue(GITHUB_TOKEN_GM_KEY, legacyToken);
            config.githubToken = gmToken || legacyToken;
            const rawCfg = localStorage.getItem(STORAGE_KEY);
            if (rawCfg) {
                const parsedCfg = JSON.parse(rawCfg);
                if (parsedCfg && Object.prototype.hasOwnProperty.call(parsedCfg, 'githubToken')) {
                    delete parsedCfg.githubToken;
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsedCfg));
                }
            }
        } catch(e) {
            console.warn('[MOSSAD] githubToken migration failed:', e);
        }
    }
    // Для RedGifs дефолтное направление сайта — down.
    // v1.3.36: сайтовый шаблон {userName}-{domain[4]} больше не подставляется — для новых доменов
    // действует общий шаблон из DEFAULT_CONFIG (эталон владельца); сохранённый пользователем шаблон не трогаем.
    if (rootDomain.includes('redgifs.com')) {
        let storedHasDir = false;
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed.slideshowDirections) storedHasDir = true;
            }
        } catch(e) {}
        if (!storedHasDir || (config.slideshowDirections && config.slideshowDirections[0] === 'up')) {
            config.slideshowDirections = ['down'];
        }
    }

    // Grok: миграция старого сохранённого шаблона {id8}-{domain}.{ext} → {conv4}-{id4}-{domain}.{ext} (как раньше).
    // v1.3.36: для новых установок сайтовый шаблон больше не подставляется — действует общий
    // шаблон из DEFAULT_CONFIG (эталон владельца).
    if (rootDomain === 'grok.com') {
        if (config.filenameTemplate === '{id8}-{domain}.{ext}') {
            config.filenameTemplate = '{conv4}-{id4}-{domain}.{ext}';
        }
    }

    // Миграция v1.3.23: download -> PageDown, nextSlide -> ArrowRight, prevSlide -> ArrowLeft
    const isOldDlShiftPd = (h) => h && h.key === 'PageDown' && h.shift && !h.ctrl && !h.alt;
    const isOldNextPd = (h) => h && h.key === 'PageDown' && !h.shift && !h.ctrl && !h.alt;
    const isOldPrevPu = (h) => h && h.key === 'PageUp' && !h.shift && !h.ctrl && !h.alt;

    if (Array.isArray(config.hk.download)) {
        if (config.hk.download.some(isOldDlShiftPd)) {
            config.hk.download = config.hk.download.map(h => isOldDlShiftPd(h) ? { key: 'PageDown', ctrl: false, alt: false, shift: false } : h);
        }
    } else if (!config.hk.download || isOldDlShiftPd(config.hk.download)) {
        config.hk.download = { key: 'PageDown', ctrl: false, alt: false, shift: false };
    }

    // Миграция: переносим upscale с PageUp на Ctrl+PageUp во избежание конфликта
    if (config.hk.upscale && config.hk.upscale.key === 'PageUp' && !config.hk.upscale.ctrl && !config.hk.upscale.alt && !config.hk.upscale.shift) {
        config.hk.upscale = { key: 'PageUp', ctrl: true, alt: false, shift: false };
    }

    if (Array.isArray(config.hk.nextSlide)) {
        if (config.hk.nextSlide.some(isOldNextPd)) {
            config.hk.nextSlide = config.hk.nextSlide.map(h => isOldNextPd(h) ? { key: 'ArrowRight', ctrl: false, alt: false, shift: false } : h);
        }
    } else if (!config.hk.nextSlide || isOldNextPd(config.hk.nextSlide)) {
        config.hk.nextSlide = { key: 'ArrowRight', ctrl: false, alt: false, shift: false };
    }

    if (!config.hk.prevSlide || isOldPrevPu(config.hk.prevSlide)) {
        config.hk.prevSlide = { key: 'ArrowLeft', ctrl: false, alt: false, shift: false };
    }

    // Миграция v1.3.14: инициализация nextGroup (Alt+PageDown) и prevGroup (Alt+PageUp)
    if (!config.hk.nextGroup) {
        config.hk.nextGroup = { key: 'PageDown', ctrl: false, alt: true, shift: false };
    }
    if (!config.hk.prevGroup) {
        config.hk.prevGroup = { key: 'PageUp', ctrl: false, alt: true, shift: false };
    }

    // Миграция v1.3.13: разделение малого (Shift+Insert) и большого слайдшоу (Insert)
    if (!config.hk.galleryPlayPause) {
        config.hk.galleryPlayPause = { key: 'Insert', ctrl: false, alt: false, shift: false };
    }
    if (!config.hk.galleryStop) {
        config.hk.galleryStop = { key: '', ctrl: false, alt: false, shift: false };
    }
    if (config.hk.slideshowStart && config.hk.slideshowStart.key === 'Insert' && !config.hk.slideshowStart.ctrl && !config.hk.slideshowStart.alt && !config.hk.slideshowStart.shift) {
        config.hk.slideshowStart = { key: 'Insert', ctrl: false, alt: false, shift: true };
    }


    // Миграция v1.3.24: history (Home) и slideshowPanel (Ctrl+Insert)
    if (!config.hk.history) {
        config.hk.history = { key: 'Home', ctrl: false, alt: false, shift: false };
    }
    if (!config.hk.slideshowPanel) {
        config.hk.slideshowPanel = { key: 'Insert', ctrl: true, alt: false, shift: false };
    }

    // Глобальная синхронизация хоткеев через GM_getValue (общие для всех сайтов)
    if (typeof GM_getValue === 'function') {
        try {
            const gmHk = GM_getValue('mossad_hk_global', null);
            if (gmHk) {
                const parsedHk = JSON.parse(gmHk);
                if (parsedHk && typeof parsedHk === 'object') {
                    config.hk = mergeDeep(config.hk, parsedHk);
                }
            }
        } catch (e) {}
    }
    // v1.3.40: генерация видео 6s / 10s удалена — чистим старые хоткеи (локальные и глобальные, после слияния)
    delete config.hk.videoGen6s;
    delete config.hk.videoGen10s;

    migrateUpscaleDefaultHotkey();

    // v1.3.45: одна привязка на действие — свёртка старых слотов [основная, резерв] в объект
    if (normalizeAllHotkeys()) {
        try { persistLocalConfig(); } catch (e) {}
        if (typeof GM_setValue === 'function') { try { GM_setValue('mossad_hk_global', JSON.stringify(config.hk)); } catch (e) {} }
    }

    // ── v1.3.63: хоткеи «Только для этого сайта» ──
    // GM `mossad_hk_site` = { <rootDomain>: { hk: { действие: привязка }, order: [действия] } }.
    // Действие в hk сайта — «своё» для сайта: его привязка берётся отсюда, иначе — общая (`mossad_hk_global`).
    // В памяти config.hk — ДЕЙСТВУЮЩАЯ таблица (сайт поверх общей), поэтому весь код хоткеев и проверка
    // занятых сочетаний работают без изменений. Общие значения «своих» действий лежат в _hkGlobalShadow
    // и пишутся в mossad_hk_global вместо действующих (mossadHkGlobalTable). ANTI_PATTERNS §42.
    const HK_SITE_GM_KEY = 'mossad_hk_site';
    // Сразу «свои» при первом заходе на сайт (действие есть только на этом сайте)
    const HK_SITE_SEED = {
        'grok.com': ['grokCycle', 'grokFirstSlide', 'grokHistBack', 'grokHistFwd', 'grokLastSlide'],
        'xv-ru.com': ['xvDoubleSize'],
        'xvideos.com': ['xvDoubleSize'],
        'xvideos2.com': ['xvDoubleSize'],
        'xnxx.com': ['xvDoubleSize']
    };
    let _hkGlobalShadow = {};
    function _hkSiteReadAll() {
        let raw = null;
        try { if (typeof GM_getValue === 'function') raw = GM_getValue(HK_SITE_GM_KEY, null); } catch (e) {}
        if (raw == null) { try { raw = localStorage.getItem(HK_SITE_GM_KEY); } catch (e) {} }
        try { const o = typeof raw === 'string' ? JSON.parse(raw) : raw; return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {}; } catch (e) { return {}; }
    }
    function _hkSiteWriteAll(all) {
        const json = JSON.stringify(all);
        try { if (typeof GM_setValue === 'function') GM_setValue(HK_SITE_GM_KEY, json); } catch (e) {}
        try { localStorage.setItem(HK_SITE_GM_KEY, json); } catch (e) {}
    }
    /** Запись этого сайта { hk, order } (копия). */
    function mossadHkSiteEntry() {
        const e = _hkSiteReadAll()[rootDomain];
        return { hk: (e && e.hk && typeof e.hk === 'object') ? e.hk : {}, order: (e && Array.isArray(e.order)) ? e.order.filter(x => typeof x === 'string') : [] };
    }
    function _hkSiteSaveEntry(entry) {
        const all = _hkSiteReadAll();
        all[rootDomain] = { hk: entry.hk, order: entry.order };
        _hkSiteWriteAll(all);
    }
    /** Действия «только для этого сайта». */
    function mossadHkSiteKeys() { return Object.keys(mossadHkSiteEntry().hk); }
    function mossadHkIsSite(k) { return Object.prototype.hasOwnProperty.call(mossadHkSiteEntry().hk, k); }
    /**
     * Наложить привязки сайта на config.hk. Вызывать сразу после слияния с общими (тогда config.hk[k] — общее значение).
     * Первый заход на сайт: запись создаётся из HK_SITE_SEED (привязка = текущая общая).
     */
    function mossadApplySiteHotkeys() {
        if (!config.hk) return;
        const all = _hkSiteReadAll();
        if (!all[rootDomain]) {
            const seed = (HK_SITE_SEED[rootDomain] || []).filter(k => DEFAULT_CONFIG.hk[k]);
            const hk = {};
            seed.forEach(k => { hk[k] = normalizeHotkeyBinding(config.hk[k] || DEFAULT_CONFIG.hk[k]); });
            all[rootDomain] = { hk, order: seed.slice() };
            _hkSiteWriteAll(all);
        }
        const e = all[rootDomain];
        _hkGlobalShadow = {};
        for (const k of Object.keys(e.hk || {})) {
            _hkGlobalShadow[k] = normalizeHotkeyBinding(config.hk[k] || DEFAULT_CONFIG.hk[k]);
            config.hk[k] = normalizeHotkeyBinding(e.hk[k]);
        }
    }
    /** Общая таблица (для mossad_hk_global): у «своих» действий — общее значение, а не сайта. */
    function mossadHkGlobalTable() {
        const out = JSON.parse(JSON.stringify(config.hk || {}));
        for (const k of Object.keys(_hkGlobalShadow)) out[k] = _hkGlobalShadow[k];
        return out;
    }
    /** Записать общие хоткеи и привязки сайта (из действующей config.hk). */
    function mossadHkPersist() {
        if (typeof GM_setValue === 'function' && config.hk) {
            try { GM_setValue('mossad_hk_global', JSON.stringify(mossadHkGlobalTable())); } catch (e) {}
        }
        const keys = Object.keys(_hkGlobalShadow);
        if (!keys.length) return; // «своих» нет — запись сайта не трогаем
        const entry = mossadHkSiteEntry();
        const hk = {};
        keys.forEach(k => { hk[k] = normalizeHotkeyBinding(config.hk[k]); });
        entry.hk = hk;
        entry.order = entry.order.filter(k => hk[k]).concat(keys.filter(k => !entry.order.includes(k)));
        _hkSiteSaveEntry(entry);
    }
    /** Сделать действие «своим» для сайта (on) или общим (off). Привязка: своё ← текущая общая; общее ← общее значение. */
    function mossadHkSetSite(k, on, orderHint) {
        const entry = mossadHkSiteEntry();
        const was = Object.prototype.hasOwnProperty.call(entry.hk, k);
        if (on && !was) {
            _hkGlobalShadow[k] = normalizeHotkeyBinding(config.hk[k]);
            entry.hk[k] = normalizeHotkeyBinding(config.hk[k]);
        } else if (!on && was) {
            config.hk[k] = normalizeHotkeyBinding(Object.prototype.hasOwnProperty.call(_hkGlobalShadow, k) ? _hkGlobalShadow[k] : DEFAULT_CONFIG.hk[k]);
            delete _hkGlobalShadow[k];
            delete entry.hk[k];
        }
        entry.order = Array.isArray(orderHint) ? orderHint.filter(x => entry.hk[x]) : entry.order.filter(x => entry.hk[x]);
        Object.keys(entry.hk).forEach(x => { if (!entry.order.includes(x)) entry.order.push(x); });
        _hkSiteSaveEntry(entry);
        try { persistLocalConfig(); } catch (e) {}
        if (typeof GM_setValue === 'function') { try { GM_setValue('mossad_hk_global', JSON.stringify(mossadHkGlobalTable())); } catch (e) {} }
        mossadDebug('hotkey', on ? 'клавиша только для сайта' : 'клавиша снова общая', { k, site: rootDomain, hk: config.hk[k] });
    }
    function mossadHkSaveSiteOrder(order) {
        const entry = mossadHkSiteEntry();
        entry.order = order.filter(x => entry.hk[x]);
        Object.keys(entry.hk).forEach(x => { if (!entry.order.includes(x)) entry.order.push(x); });
        _hkSiteSaveEntry(entry);
    }
    /** Значение «по умолчанию» из общих умолчаний для «своего» действия — в общую тень, действующее не трогаем. */
    function mossadHkSetGlobalValue(k, v) {
        if (Object.prototype.hasOwnProperty.call(_hkGlobalShadow, k)) { _hkGlobalShadow[k] = normalizeHotkeyBinding(v); return true; }
        return false;
    }
    /**
     * v1.3.68: «Применить на всех сайтах» — действующие клавиши ЭТОГО сайта (общие + «свои») становятся:
     *  • общими (mossad_hk_global), включая общие значения «своих» действий этого сайта (они остаются «своими», значение то же);
     *  • значениями «своих» действий ДРУГИХ сайтов (раздел «Только для этого сайта» там сохраняется, меняется только клавиша).
     * Исключение — действие, работающее только на том сайте (HK_SITE_SEED: grokCycle на grok, pinFullScale на Pinterest),
     * если на этом сайте оно не «родное»: его клавиша там сохраняется; если она совпала с разосланной — очищается
     * (разосланное важнее), об этом сообщается. Умолчания для «Сброс клавиш» не меняются. ANTI_PATTERNS §46.
     * Возврат: { sites, kept: ['домен: действие'], cleared: ['домен: действие'] }.
     */
    function mossadHkPushAllSites(skip) {
        // v1.3.71: skip — действия (закреплённые 🔒), которые НЕ рассылаются: общая клавиша и клавиши других сайтов остаются прежними
        const sk = new Set(skip || []);
        const eff = JSON.parse(JSON.stringify(config.hk || {}));
        const prevGlobal = sk.size ? mossadHkGlobalTable() : null;
        sk.forEach(k => { delete eff[k]; });
        Object.keys(_hkGlobalShadow).forEach(k => { if (!sk.has(k)) _hkGlobalShadow[k] = normalizeHotkeyBinding(eff[k]); });
        const glob = sk.size ? Object.assign({}, eff) : eff;
        sk.forEach(k => { if (prevGlobal && prevGlobal[k]) glob[k] = prevGlobal[k]; });
        if (typeof GM_setValue === 'function') { try { GM_setValue('mossad_hk_global', JSON.stringify(glob)); } catch (e) {} }
        const comboId = (b) => (typeof window.hotkeyComboId === 'function' ? window.hotkeyComboId(b) : (b && b.key ? JSON.stringify(b) : ''));
        const mine = HK_SITE_SEED[rootDomain] || [];
        const all = _hkSiteReadAll();
        const rep = { sites: 0, kept: [], cleared: [] };
        for (const dom of Object.keys(all)) {
            const e = all[dom];
            if (dom === rootDomain || !e || !e.hk || typeof e.hk !== 'object') continue;
            const only = (HK_SITE_SEED[dom] || []).filter(k => !mine.includes(k));
            const keep = [];
            for (const k of Object.keys(e.hk)) {
                if (only.includes(k)) { keep.push(k); continue; }
                if (Object.prototype.hasOwnProperty.call(eff, k)) e.hk[k] = normalizeHotkeyBinding(eff[k]);
            }
            for (const k of keep) {
                const id = comboId(e.hk[k]);
                if (!id) continue;
                const clash = Object.keys(eff).concat(Object.keys(e.hk)).some(a => a !== k && comboId(Object.prototype.hasOwnProperty.call(e.hk, a) ? e.hk[a] : eff[a]) === id);
                if (clash) { e.hk[k] = normalizeHotkeyBinding(null); rep.cleared.push(dom + ': ' + k); }
                else rep.kept.push(dom + ': ' + k);
            }
            rep.sites++;
        }
        all[rootDomain] = { hk: {}, order: mossadHkSiteEntry().order };
        Object.keys(_hkGlobalShadow).forEach(k => { all[rootDomain].hk[k] = normalizeHotkeyBinding(config.hk[k]); });
        _hkSiteWriteAll(all);
        try { persistLocalConfig(); } catch (e) {}
        mossadDebug('hotkey', 'клавиши сайта применены на всех сайтах', rep);
        return rep;
    }
    /**
     * v1.3.71: розовая «Для всех {домен}» — все действующие клавиши становятся «своими» для этого сайта
     * (mossad_hk_site, общее для всех контейнеров): одинаковы на всех страницах домена, правка общих их не меняет.
     * Общие клавиши (mossad_hk_global) и умолчания не меняются. Возврат: сколько действий стало «своими».
     */
    function mossadHkAllToSite(orderHint) {
        const entry = mossadHkSiteEntry();
        let n = 0;
        for (const k of Object.keys(config.hk || {})) {
            if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG.hk, k)) continue;
            if (!Object.prototype.hasOwnProperty.call(_hkGlobalShadow, k)) { _hkGlobalShadow[k] = normalizeHotkeyBinding(config.hk[k]); n++; }
            entry.hk[k] = normalizeHotkeyBinding(config.hk[k]);
        }
        const hint = Array.isArray(orderHint) ? orderHint : [];
        entry.order = hint.filter(x => entry.hk[x]).concat(entry.order.filter(x => entry.hk[x] && !hint.includes(x)));
        Object.keys(entry.hk).forEach(x => { if (!entry.order.includes(x)) entry.order.push(x); });
        _hkSiteSaveEntry(entry);
        try { persistLocalConfig(); } catch (e) {}
        mossadDebug('hotkey', 'все клавиши — только для этого сайта', { site: rootDomain, n });
        return n;
    }
    try { mossadApplySiteHotkeys(); } catch (e) {}

    // v1.3.41: «Применить во всех контейнерах» — штамп из GM, если этот контейнер его ещё не применял
    try { GlobalDefaults.applyStampIfNew(); } catch (e) {}
    // …и живьём для уже открытых вкладок (Tampermonkey: GM_addValueChangeListener)
    if (typeof GM_addValueChangeListener === 'function') {
        try {
            // v1.4.34: Живая синхронизация настроек сайта между iframe (*.hf.space), вкладками и родительским окном
            GM_addValueChangeListener(SITE_CONFIG_GM_KEY, (name, oldVal, newVal) => {
                if (!newVal) return;
                try {
                    const parsed = typeof newVal === 'string' ? JSON.parse(newVal) : newVal;
                    if (parsed && typeof parsed === 'object') {
                        Object.assign(config, parsed);
                        siteHasSavedConfig = true;
                        if (window.updateWidgetUI) window.updateWidgetUI();
                    }
                } catch (_) {}
            });
            GM_addValueChangeListener(GLOBAL_DEFAULTS_GM_KEY, () => {
                // Сайт без своих настроек сразу переходит на новые общие умолчания
                if (GlobalDefaults.siteHasSavedConfig()) return;
                const gd = GlobalDefaults.effective();
                for (const k of Object.keys(gd)) config[k] = JSON.parse(JSON.stringify(gd[k]));
                if (window.updateWidgetUI) window.updateWidgetUI();
            });
            GM_addValueChangeListener('mossad_global_defaults_apply', (name, oldVal, newVal) => {
                let st = null;
                try { st = newVal ? (typeof newVal === 'string' ? JSON.parse(newVal) : newVal) : null; } catch (e) {}
                if (!st || !st.id || !Array.isArray(st.keys)) return;
                const applied = GlobalDefaults.applyStampIfNew(st);
                if (applied && applied.length) {
                    if (window.updateWidgetUI) window.updateWidgetUI();
                    if (typeof showToast === 'function') showToast(`🌐 Общие умолчания применены (${applied.length})`);
                }
            });
        } catch (e) {}
    }

    // Глобальная синхронизация шаблона имени файла через GM_getValue
    // v1.3.53: старый общий шаблон '{id8}-{domain[4]}~{RadugaStud}' ({RadugaStud} — несуществующий тег, задумывался
    // как аккаунт) → пусто = шаблон сайта по умолчанию. Мигрируем: конфиг сайта, GM-шаблон сайта, общие умолчания.
    const OLD_DEFAULT_TPL_V1336 = '{id8}-{domain[4]}~{RadugaStud}';
    // v1.3.56: «После DL: +1» ('up') → «Не СШ +1» ('upns'): во время слайдшоу +1 больше не делается (по умолчанию).
    // Новое «+1 всегда» — отдельное значение 'always' (иначе миграция срабатывала бы снова на каждой загрузке).
    if (config.pdAction === 'up' || config.pdAction === 'upns' || !['none', 'wait_end', 'always', 'del'].includes(config.pdAction)) {
        const wasLegacy = (config.pdAction === 'up' || config.pdAction === 'upns');
        config.pdAction = 'always';
        try { if (wasLegacy && GlobalDefaults.siteHasSavedConfig()) persistLocalConfig(); } catch (e) {}
    }
    if (typeof GM_getValue === 'function') {
        try {
            const rawGd0 = GM_getValue(GLOBAL_DEFAULTS_GM_KEY, '');
            const gd0 = rawGd0 ? (typeof rawGd0 === 'string' ? JSON.parse(rawGd0) : rawGd0) : null;
            if (gd0 && (gd0.pdAction === 'up' || gd0.pdAction === 'upns')) { gd0.pdAction = 'always'; GM_setValue(GLOBAL_DEFAULTS_GM_KEY, JSON.stringify(gd0)); }
        } catch (e) {}
    }
    if (typeof GM_getValue === 'function') {
        let gmTpl = GM_getValue('mossad_tpl_' + activeSiteKey, null);
        if (gmTpl === OLD_DEFAULT_TPL_V1336) {
            gmTpl = '';
            try { GM_setValue('mossad_tpl_' + activeSiteKey, ''); } catch (e) {}
        }
        if (gmTpl && typeof gmTpl === 'string') {
            config.filenameTemplate = gmTpl;
        }
        try {
            const rawGd = GM_getValue(GLOBAL_DEFAULTS_GM_KEY, '');
            const gd = rawGd ? (typeof rawGd === 'string' ? JSON.parse(rawGd) : rawGd) : null;
            if (gd && gd.filenameTemplate === OLD_DEFAULT_TPL_V1336) {
                gd.filenameTemplate = '';
                GM_setValue(GLOBAL_DEFAULTS_GM_KEY, JSON.stringify(gd));
            }
        } catch (e) {}
    }
    if (config.filenameTemplate === OLD_DEFAULT_TPL_V1336) {
        config.filenameTemplate = '';
        try { if (GlobalDefaults.siteHasSavedConfig()) persistLocalConfig(); } catch (e) {}
    }
    if (!config._checkHistGlobalOnV3) {
        config._checkHistGlobalOnV3 = true;
        config.checkHistory = true;
        try { if (typeof persistLocalConfig === 'function') persistLocalConfig(); } catch (e) {}
    }
    // v1.4.24 / v1.4.34: Управление подпапкой сохранения и заметками для текущего домена (Вкладка «Этот сайт»)
    function mossadGetSiteSubfolder(domain = activeSiteKey) {
        try {
            if (typeof GM_getValue === 'function') {
                const v = GM_getValue('mossad_subfolder_' + domain, null);
                if (v != null) return String(v).trim();
            }
        } catch (_) {}
        return (config && config.subfolder) ? String(config.subfolder).trim() : '';
    }

    function mossadSetSiteSubfolder(folder, domain = activeSiteKey) {
        const clean = String(folder || '').trim().replace(/^\/+|\/+$/g, '');
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue('mossad_subfolder_' + domain, clean);
            }
        } catch (_) {}
        if (config) config.subfolder = clean;
        if (typeof Settings !== 'undefined' && Settings.save) Settings.save();
        return clean;
    }

    function mossadGetWatchPrefixes(domain = activeSiteKey) {
        try {
            if (typeof GM_getValue === 'function') {
                const raw = GM_getValue('mossad_watch_prefixes_' + domain, null);
                if (raw) {
                    const arr = (typeof raw === 'string' ? JSON.parse(raw) : raw);
                    if (Array.isArray(arr)) return arr.map(s => String(s || '').trim()).filter(Boolean);
                }
            }
        } catch (_) {}
        return [];
    }

    function mossadSetWatchPrefixes(list, domain = activeSiteKey) {
        const clean = [];
        const seen = new Set();
        for (const item of (Array.isArray(list) ? list : [])) {
            const s = String(item || '').trim();
            if (s && !seen.has(s)) {
                seen.add(s);
                clean.push(s);
            }
        }
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue('mossad_watch_prefixes_' + domain, JSON.stringify(clean));
            }
        } catch (_) {}
        try { window.dispatchEvent(new CustomEvent('mossad:watch-prefixes-changed')); } catch (_) {}
        return clean;
    }

    function mossadDefaultPrefixFromUrl(href = location.href) {
        try {
            const u = new URL(href);
            let p = u.pathname || '/';
            if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
            const idx = p.lastIndexOf('/');
            const basePath = idx > 0 ? p.slice(0, idx + 1) : '/';
            return u.origin + basePath;
        } catch (_) {
            return String(href || '').split('?')[0];
        }
    }

    function mossadMatchWatchPrefix(href = location.href, domain = activeSiteKey) {
        const list = mossadGetWatchPrefixes(domain);
        let best = null;
        for (const p of list) {
            if (href.startsWith(p) && (!best || p.length > best.length)) {
                best = p;
            }
        }
        return best;
    }

    function mossadGetPillsHidden(domain = activeSiteKey) {
        try {
            if (typeof GM_getValue === 'function') {
                const v = GM_getValue('mossad_pills_hidden_' + domain, null);
                if (v !== null && v !== undefined) return v === true || v === 'true';
            }
        } catch (_) {}
        return false;
    }

    function mossadSetPillsHidden(hidden, domain = activeSiteKey) {
        const val = Boolean(hidden);
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue('mossad_pills_hidden_' + domain, val);
            }
        } catch (_) {}
        try { window.dispatchEvent(new CustomEvent('mossad:pills-visibility-changed', { detail: { hidden: val } })); } catch (_) {}
        return val;
    }

    function mossadGetPillsPos(domain = activeSiteKey) {
        try {
            if (typeof GM_getValue === 'function') {
                const raw = GM_getValue('mossad_pills_pos_' + domain, null);
                if (raw) {
                    const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
                    if (p && typeof p.left === 'number' && typeof p.top === 'number') return p;
                }
            }
        } catch (_) {}
        return (config && config.grokQuotaPos && typeof config.grokQuotaPos.left === 'number') ? config.grokQuotaPos : null;
    }

    function mossadSetPillsPos(pos, domain = activeSiteKey) {
        const clean = (pos && typeof pos.left === 'number' && typeof pos.top === 'number')
            ? { left: Math.round(pos.left), top: Math.round(pos.top) }
            : null;
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue('mossad_pills_pos_' + domain, clean ? JSON.stringify(clean) : '');
            }
        } catch (_) {}
        if (config) {
            config.grokQuotaPos = clean;
            if (typeof Settings !== 'undefined' && Settings.save) Settings.save();
        }
        return clean;
    }

    function mossadGetCurrentConvScope() {
        try {
            const u = new URL(location.href);
            const conv = u.searchParams.get('conversation') || u.searchParams.get('conv') || '';
            if (conv) return { type: 'conversation', id: 'conv:' + conv, label: 'conversation ' + conv.slice(0, 8) };
            if (rootDomain === 'grok.com' && typeof grokCurrentConvId === 'function') {
                const postM = u.pathname.match(/\/imagine\/post\/([a-f0-9-]{8,})/i);
                const cid = grokCurrentConvId(postM ? postM[1] : '');
                if (cid) return { type: 'conversation', id: 'conv:' + cid, label: 'conversation ' + cid.slice(0, 8) };
            }
            return { type: 'page', id: 'page:' + u.origin + u.pathname, label: (u.pathname.slice(0, 26) || '/') };
        } catch (_) {
            return { type: 'page', id: 'page:' + location.href.split('?')[0], label: '/' };
        }
    }

    function mossadIsDupCheckSuppressed(domain = activeSiteKey) {
        if (config && config.checkHistory === false) {
            return { reason: 'site', label: `сайта ${domain}` };
        }
        try {
            if (localStorage.getItem('mossad_dup_off_container_v1') === '1') {
                return { reason: 'container', label: 'этого контейнера' };
            }
        } catch (_) {}
        try {
            if (typeof GM_getValue === 'function') {
                const rawScopes = GM_getValue('mossad_dup_off_scopes_' + domain, null);
                if (rawScopes) {
                    const arr = typeof rawScopes === 'string' ? JSON.parse(rawScopes) : rawScopes;
                    const cur = mossadGetCurrentConvScope();
                    if (Array.isArray(arr) && arr.includes(cur.id)) {
                        return { reason: 'scope', label: cur.label };
                    }
                }
                const rawUntil = GM_getValue('mossad_dup_off_until_' + domain, 0);
                const until = Number(rawUntil) || 0;
                if (until > 0) {
                    if (Date.now() < until) {
                        const minsLeft = Math.max(1, Math.ceil((until - Date.now()) / 60000));
                        return { reason: 'timer', label: `ещё ${minsLeft} мин`, until };
                    } else {
                        if (typeof GM_setValue === 'function') GM_setValue('mossad_dup_off_until_' + domain, 0);
                    }
                }
            }
        } catch (_) {}
        return null;
    }

    function mossadDisableDupCheck(mode, minutes = 15, domain = activeSiteKey) {
        if (mode === 'site') {
            if (typeof Settings !== 'undefined' && Settings.set) Settings.set('checkHistory', false);
            const pCb = document.getElementById('mossad-cb-check-history');
            if (pCb) pCb.checked = false;
        } else if (mode === 'container') {
            try { localStorage.setItem('mossad_dup_off_container_v1', '1'); } catch (_) {}
        } else if (mode === 'scope') {
            const cur = mossadGetCurrentConvScope();
            try {
                if (typeof GM_getValue === 'function' && typeof GM_setValue === 'function') {
                    const raw = GM_getValue('mossad_dup_off_scopes_' + domain, null);
                    const arr = (raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : []) || [];
                    if (!arr.includes(cur.id)) arr.push(cur.id);
                    GM_setValue('mossad_dup_off_scopes_' + domain, JSON.stringify(arr.slice(-100)));
                }
            } catch (_) {}
        } else if (mode === 'timer') {
            const mins = Math.max(1, parseInt(minutes, 10) || 15);
            const until = Date.now() + mins * 60000;
            try { if (typeof GM_setValue === 'function') GM_setValue('mossad_dup_off_until_' + domain, until); } catch (_) {}
        }
        try { window.dispatchEvent(new CustomEvent('mossad:check-history-changed')); } catch (_) {}
    }

    function mossadClearDupSuppression(domain = activeSiteKey) {
        try { localStorage.removeItem('mossad_dup_off_container_v1'); } catch (_) {}
        try {
            if (typeof GM_getValue === 'function' && typeof GM_setValue === 'function') {
                GM_setValue('mossad_dup_off_until_' + domain, 0);
                const raw = GM_getValue('mossad_dup_off_scopes_' + domain, null);
                if (raw) {
                    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
                    const cur = mossadGetCurrentConvScope();
                    if (Array.isArray(arr)) {
                        GM_setValue('mossad_dup_off_scopes_' + domain, JSON.stringify(arr.filter(x => x !== cur.id)));
                    }
                }
            }
        } catch (_) {}
        if (config && config.checkHistory === false && typeof Settings !== 'undefined' && Settings.set) {
            Settings.set('checkHistory', true);
            const pCb = document.getElementById('mossad-cb-check-history');
            if (pCb) pCb.checked = true;
        }
        try { window.dispatchEvent(new CustomEvent('mossad:check-history-changed')); } catch (_) {}
    }

    function mossadGetSiteNotes(domain = activeSiteKey) {
        try {
            if (typeof GM_getValue === 'function') {
                return GM_getValue('mossad_site_notes_' + domain, '') || '';
            }
        } catch (_) {}
        return localStorage.getItem('mossad_site_notes_' + domain) || '';
    }

    function mossadSetSiteNotes(notes, domain = activeSiteKey) {
        const text = String(notes || '').trim();
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue('mossad_site_notes_' + domain, text);
            }
        } catch (_) {}
        try {
            localStorage.setItem('mossad_site_notes_' + domain, text);
        } catch (_) {}
        return text;
    }

    const GROK_HOME_DEFAULTS = {
        old: 'https://grok.com/imagine/saved',
        new: 'https://grok.com/library',
    };

    function _mossadNormalizeHomeUrl(rawUrl) {
        const s = String(rawUrl == null ? '' : rawUrl).trim();
        if (!s) return '';
        if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return s;
        if (s.startsWith('/')) return location.origin + s;
        const low = s.toLowerCase();
        const hostLow = (typeof hostname === 'string' ? hostname : location.hostname).toLowerCase();
        const rootLow = (typeof rootDomain === 'string' ? rootDomain : hostLow).toLowerCase();
        if (low.startsWith(hostLow) || low.startsWith(rootLow) || /^[a-z0-9.-]+\.[a-z]{2,}(?:\/|\?|#|$)/i.test(s)) {
            return (location.protocol === 'http:' ? 'http://' : 'https://') + s;
        }
        try {
            return new URL(s, location.origin + '/').href;
        } catch (_) {
            return s;
        }
    }

    function _mossadHomeProfile(profile, domain = activeSiteKey) {
        if (domain !== 'grok.com') return '';
        if (profile === 'old' || profile === 'new') return profile;
        return (typeof grokEffectiveUiMode === 'function' && grokEffectiveUiMode() === 'new') ? 'new' : 'old';
    }

    function _mossadHomeGmKey(profile, domain = activeSiteKey) {
        const p = _mossadHomeProfile(profile, domain);
        return p ? `mossad_site_home_${domain}_${p}` : `mossad_site_home_${domain}`;
    }

    function mossadGetSiteHome(profile = null, domain = activeSiteKey) {
        const p = _mossadHomeProfile(profile, domain);
        const key = _mossadHomeGmKey(p, domain);
        try {
            if (typeof GM_getValue === 'function') {
                const v = GM_getValue(key, null);
                if (v !== null && v !== undefined) return String(v).trim();
            }
        } catch (_) {}
        if (domain === 'grok.com') return GROK_HOME_DEFAULTS[p] || GROK_HOME_DEFAULTS.old;
        return '';
    }

    function mossadSetSiteHome(url, profile = null, domain = activeSiteKey) {
        const p = _mossadHomeProfile(profile, domain);
        const key = _mossadHomeGmKey(p, domain);
        const clean = _mossadNormalizeHomeUrl(url);
        try {
            if (typeof GM_setValue === 'function') GM_setValue(key, clean);
        } catch (_) {}
        try {
            window.dispatchEvent(new CustomEvent('mossad:site-home-changed', { detail: { domain, profile: p || null, url: clean } }));
        } catch (_) {}
        return clean;
    }

    function mossadResetSiteHome(profile = null, domain = activeSiteKey) {
        const p = _mossadHomeProfile(profile, domain);
        const key = _mossadHomeGmKey(p, domain);
        const defVal = domain === 'grok.com' ? (GROK_HOME_DEFAULTS[p] || GROK_HOME_DEFAULTS.old) : '';
        try {
            if (domain === 'grok.com') {
                if (typeof GM_deleteValue === 'function') GM_deleteValue(key);
                else if (typeof GM_setValue === 'function') GM_setValue(key, defVal);
            } else {
                if (typeof GM_deleteValue === 'function') GM_deleteValue(key);
                else if (typeof GM_setValue === 'function') GM_setValue(key, '');
            }
        } catch (_) {}
        try {
            window.dispatchEvent(new CustomEvent('mossad:site-home-changed', { detail: { domain, profile: p || null, url: defVal } }));
        } catch (_) {}
        return defVal;
    }

    function mossadSamePageUrl(a, b) {
        try {
            const ua = new URL(a, location.origin);
            const ub = new URL(b, location.origin);
            const normPath = (path) => (path || '/').replace(/\/+$/, '') || '/';
            if (ua.origin !== ub.origin || normPath(ua.pathname) !== normPath(ub.pathname) || ua.search !== ub.search) {
                return false;
            }
            return !ub.hash || ua.hash === ub.hash;
        } catch (_) {
            return String(a || '').replace(/\/+$/, '') === String(b || '').replace(/\/+$/, '');
        }
    }

    function mossadScrollTopSmooth() {
        try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) {}
        try { if (document.documentElement) document.documentElement.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) {}
        try { if (document.body) document.body.scrollTo({ top: 0, behavior: 'smooth' }); } catch (_) {}
        try {
            document.querySelectorAll('main, [role="main"], [data-scroll-container], div[class*="overflow-y"]').forEach(el => {
                if (el.scrollTop > 0 && typeof el.scrollTo === 'function') el.scrollTo({ top: 0, behavior: 'smooth' });
            });
        } catch (_) {}
    }

    function mossadNavigateHome() {
        if (typeof mossadIsHfHostedIframe === 'function' && mossadIsHfHostedIframe()) {
            try { window.top.postMessage({ type: 'MOSSAD_HF_UI_CMD', cmd: 'home' }, '*'); } catch (_) {}
            return;
        }
        const profile = (activeSiteKey === 'grok.com' && typeof grokEffectiveUiMode === 'function') ? grokEffectiveUiMode() : null;
        const targetUrl = mossadGetSiteHome(profile);

        if (!targetUrl) {
            const saved = mossadSetSiteHome(location.href, profile);
            const shown = saved.length > 64 ? saved.slice(0, 61) + '…' : saved;
            if (typeof showToast === 'function') showToast(`🏠 Домашняя страница сохранена: ${shown}`, false, 4500);
            return;
        }

        if (mossadSamePageUrl(location.href, targetUrl)) {
            mossadScrollTopSmooth();
            if (typeof showToast === 'function') showToast('🔝 В начало домашней страницы');
            return;
        }

        if (typeof showToast === 'function') showToast('🏠 Переход на домашнюю страницу...');

        if (rootDomain === 'grok.com') {
            try {
                const targetObj = new URL(targetUrl, location.origin);
                if (targetObj.origin === location.origin) {
                    const spaLink = Array.from(document.querySelectorAll('a[href]')).find(a => {
                        if (a.closest && a.closest('[id^="mossad"]')) return false;
                        const href = a.getAttribute('href') || '';
                        if (!href || href.startsWith('#')) return false;
                        try {
                            return mossadSamePageUrl(new URL(href, location.origin).href, targetObj.href);
                        } catch (_) {
                            return false;
                        }
                    });
                    if (spaLink) {
                        spaLink.click();
                        setTimeout(() => {
                            if (!mossadSamePageUrl(location.href, targetObj.href)) {
                                window.location.href = targetObj.href;
                            }
                        }, 250);
                        return;
                    }
                }
            } catch (_) {}
        }

        window.location.href = targetUrl;
    }

    window.mossadGetSiteSubfolder = mossadGetSiteSubfolder;
    window.mossadSetSiteSubfolder = mossadSetSiteSubfolder;
    window.mossadGetSiteNotes = mossadGetSiteNotes;
    window.mossadSetSiteNotes = mossadSetSiteNotes;
    window.mossadGetSiteHome = mossadGetSiteHome;
    window.mossadSetSiteHome = mossadSetSiteHome;
    window.mossadResetSiteHome = mossadResetSiteHome;
    window.mossadNavigateHome = mossadNavigateHome;

    /**
     * v1.3.39: старый дефолт «Улучшить» Ctrl+PageUp → Shift+«+» (Ctrl+PageUp/PageDown в Grok переключают
     * беседы). Мигрируем ОДИН раз и только если у пользователя по-прежнему нетронутый старый дефолт
     * (объект или слот-массив [Ctrl+PageUp, пусто]). Флаг в GM — общий для всех сайтов.
     */
    function migrateUpscaleDefaultHotkey() {
        const FLAG = 'mossad_mig_upscale_v1339';
        const hasGm = (typeof GM_getValue === 'function' && typeof GM_setValue === 'function');
        try { if (hasGm && GM_getValue(FLAG, false)) return false; } catch(e) {}
        const isOldDefault = (h) => !!h && h.key === 'PageUp' && !!h.ctrl && !h.alt && !h.shift && !h.meta;
        const cur = config.hk && config.hk.upscale;
        let untouched = false;
        if (Array.isArray(cur)) {
            const filled = cur.filter(h => h && h.key);
            untouched = filled.length === 1 && isOldDefault(filled[0]);
        } else {
            untouched = isOldDefault(cur);
        }
        if (untouched) {
            config.hk.upscale = JSON.parse(JSON.stringify(DEFAULT_CONFIG.hk.upscale));
            try { persistLocalConfig(); } catch(e) {}
            if (hasGm) { try { GM_setValue('mossad_hk_global', JSON.stringify(config.hk)); } catch(e) {} }
            console.log('[MOSSAD] Миграция v1.3.39: хоткей «Улучшить» Ctrl+PageUp → Shift+«+»');
        }
        if (hasGm) { try { GM_setValue(FLAG, true); } catch(e) {} }
        return untouched;
    }

    const Settings = {
        get: () => config,
        save: () => {
            persistLocalConfig();
            mossadHkPersist(); // v1.3.63: общие + «только для этого сайта»
            if (window.updateWidgetUI) window.updateWidgetUI();
            scheduleSyncPush(); // Запускаем батч-синхронизацию
        },
        // Сохранить без ре-рендера UI (для текстовых полей — не сбивает фокус)
        saveQuiet: () => {
            persistLocalConfig();
            mossadHkPersist(); // v1.3.63: общие + «только для этого сайта»
            scheduleSyncPush();
        },
        setQuiet: (key, val) => {
            config[key] = val;
            Settings.saveQuiet();
        },
        set: (key, val) => {
            config[key] = val;
            Settings.save();
        },
    };

    // Функция быстрого глобального сохранения хоткеев для всех сайтов
    window.saveGlobalHotkeys = function(showToastNotice = true) {
        try {
            persistLocalConfig();
            mossadHkPersist();
            if (window.updateWidgetUI) window.updateWidgetUI();
            scheduleSyncPush();
            if (showToastNotice) {
                showToast('✅ Хоткеи сохранены для всех сайтов');
            }
        } catch(e) {
            console.error('[MOSSAD] saveGlobalHotkeys failed:', e);
        }
    };

    // Синхронизация глобальных хоткеев при фокусе вкладки (подхват изменений с других сайтов)
    window.addEventListener('focus', () => {
        if (typeof GM_getValue === 'function' && window.capturingFor === null) {
            try {
                const gmHk = GM_getValue('mossad_hk_global', null);
                if (gmHk) {
                    const parsed = JSON.parse(gmHk);
                    if (parsed && typeof parsed === 'object') {
                        config.hk = mergeDeep(config.hk, parsed);
                        normalizeAllHotkeys();
                        mossadApplySiteHotkeys(); // v1.3.63: «свои» клавиши сайта поверх общих
                        persistLocalConfig();
                    }
                }
                // Подхватываем токен, сохранённый на другом сайте
                config.githubToken = GM_getValue(GITHUB_TOKEN_GM_KEY, '') || '';
                // v1.4.34: Подхват настроек сайта, сохранённых в другой вкладке/фрейме
                const freshSiteCfg = GM_getValue(SITE_CONFIG_GM_KEY, null);
                if (freshSiteCfg) {
                    const parsed = typeof freshSiteCfg === 'string' ? JSON.parse(freshSiteCfg) : freshSiteCfg;
                    if (parsed && typeof parsed === 'object') {
                        Object.assign(config, parsed);
                        siteHasSavedConfig = true;
                    }
                }
            } catch(e) {}
        }
    });


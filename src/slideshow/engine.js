    // ============================================
    // SLIDESHOW LOGIC (AUTO) & SESSION PERSISTENCE
    // ============================================
    // v1.4.4: SESSION_ACTIVE_KEY, SESSION_STATE_KEY, SESSION_PAUSED_KEY, SESSION_NAV_KEY
    // и флаги slideshowActive / slideshowPaused объявлены в src/core/boot.js для защиты от TDZ.

    // Если был автоматический переход на следующий слайд, гарантируем очистку флагов навигации и паузы
    if (sessionStorage.getItem(SESSION_NAV_KEY) === 'true') {
        sessionStorage.removeItem(SESSION_NAV_KEY);
        sessionStorage.removeItem(SESSION_PAUSED_KEY);
    }

    slideshowActive = sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true';
    slideshowPaused = sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true';
    let slideshowTimeoutId = null;
    let downloadTimeoutId = null;
    let countdownSeconds = 0;
    let isCountingDown = false; // Отсчет времени после видео или для фото

    function setSlideshowPaused(val) {
        slideshowPaused = !!val;
        if (slideshowPaused) {
            sessionStorage.setItem(SESSION_PAUSED_KEY, 'true');
        } else {
            sessionStorage.removeItem(SESSION_PAUSED_KEY);
        }
        if (window.updateWidgetUI) window.updateWidgetUI();
    }
    
    // Вспомогательные переменные для циклов
    let currentVideoNode = null;
    let videoInitialDuration = 0;
    let currentLoopCount = 0;
    let accumulatedTime = 0;
    let lastTime = 0;
    let lastRAFTime = 0;
    let rafId = null;
    let _videoReachedEndZone = false; // Видео зашло в финальную зону (последние доли секунды)
    let _endedConsumed = false;       // v1.3.38: событие ended уже засчитано (ended остаётся true до play())
    let _videoDetachedSince = 0;      // v1.3.38: когда отслеживаемый <video> исчез из DOM
    let _lastRebindCheck = 0;         // v1.3.38: троттлинг поиска другого играющего видео
    let _lastCycleVideoSrc = '';      // v1.3.38: src видео предыдущего слайда (не считать старое видео новым)
    let _lastCycleSlideKey = '';
    let _lastDownloadUrl = null;     // защита от повторного скачивания одного файла
    let _lastDownloadTime = 0;
    let _grokLibMismatchSkips = 0;  // защита от бесконечного пропуска при активном фильтре Library

    // v1.3.38: ЕДИНСТВЕННЫЙ отложенный запуск цикла слайда. Раньше цикл запускали независимо
    // тик галереи (setTimeout 300 мс без id), монитор URL (150 мс) и др. — каждый перезапуск
    // обнулял счётчик кругов видео. Теперь все источники идут через requestSlideCycle():
    // новый запрос заменяет предыдущий, cancelSlideTimers() отменяет его (ANTI_PATTERNS §17).
    let _cycleStartTimer = null;

    function requestSlideCycle(delayMs, source) {
        if (_cycleStartTimer) { clearTimeout(_cycleStartTimer); _cycleStartTimer = null; }
        mossadDebug('cycle', 'запрос запуска цикла', { source, delayMs });
        _cycleStartTimer = setTimeout(() => {
            _cycleStartTimer = null;
            if (slideshowActive && !slideshowPaused) scheduleNextSlideCycle(0);
        }, Math.max(0, delayMs || 0));
    }

    function cancelSlideTimers() {
        if (_cycleStartTimer) {
            clearTimeout(_cycleStartTimer);
            _cycleStartTimer = null;
        }
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (slideshowTimeoutId) {
            clearTimeout(slideshowTimeoutId);
            slideshowTimeoutId = null;
        }
        if (downloadTimeoutId) {
            clearTimeout(downloadTimeoutId);
            downloadTimeoutId = null;
        }
        isCountingDown = false;
        countdownSeconds = 0;
        currentLoopCount = 0;
        accumulatedTime = 0;
        lastTime = 0;
        _videoReachedEndZone = false;
        _endedConsumed = false;
        _videoDetachedSince = 0;
        currentVideoNode = null;
        _grokLibMismatchSkips = 0;
    }

    /** Живая длительность видео (videoInitialDuration — только запасной вариант, пока duration ещё NaN). */
    function liveVideoDuration(v) {
        const d = v ? v.duration : NaN;
        return (isFinite(d) && d > 0) ? d : (videoInitialDuration || 0);
    }

    /**
     * v1.3.38: перепривязка счётчика кругов к новому <video> того же слайда (React/HLS перемонтировал плеер)
     * БЕЗ сброса currentLoopCount. Раньше любая смена элемента перезапускала цикл с нуля → 2–4 круга вместо 1.
     */
    function rebindVideoNode(v, source) {
        if (!v) return;
        mossadDebug('loop', 'перепривязка к новому <video> без сброса счётчика', { source, loops: currentLoopCount });
        currentVideoNode = v;
        lastActiveVideo = v;
        if (isFinite(v.duration) && v.duration > 0) videoInitialDuration = v.duration;
        _videoReachedEndZone = false;
        _endedConsumed = !!v.ended;
        _videoDetachedSince = 0;
        lastTime = v.currentTime;
        if (v.paused) { try { v.play().catch(() => {}); } catch(e) {} }
        if (!rafId && slideshowActive && !slideshowPaused && !isCountingDown) {
            rafId = requestAnimationFrame(checkVideoLoops);
        }
    }
    window.cancelSlideTimers = cancelSlideTimers;
    // ============================================================
    // v1.4.41: Универсальный повтор одного видео (кнопка R в верхней панели, вне слайд-шоу)
    // ============================================================
    function mossadSyncVideoLoopState(targetVideo = null) {
        const v = targetVideo || (typeof getActiveVideo === 'function' ? getActiveVideo() : null);
        if (!v || !v.isConnected) return;
        const inSlideshow = !!(
            (typeof slideshowActive !== 'undefined' && slideshowActive) ||
            window._mossadGalleryActive
        );
        if (inSlideshow) {
            if (v._mossadForcedLoop) {
                v.loop = false;
                v._mossadForcedLoop = false;
            }
            return;
        }
        const wantLoop = (typeof mossadGetLoopSingle === 'function') ? mossadGetLoopSingle() : true;
        if (wantLoop) {
            if (!v.loop) v.loop = true;
            v._mossadForcedLoop = true;
            if (v.ended && !v._mossadUserPaused) {
                try { v.currentTime = 0; v.play().catch(() => {}); } catch (e) {}
            }
        } else if (v._mossadForcedLoop) {
            v.loop = false;
            v._mossadForcedLoop = false;
        }
    }
    window.mossadSyncVideoLoopState = mossadSyncVideoLoopState;
    window.grokSyncVideoLoopState = mossadSyncVideoLoopState;

    if (typeof document !== 'undefined') {
        const _mossadLoopSyncEv = (e) => {
            const v = e && e.target;
            if (!v || v.tagName !== 'VIDEO') return;
            if (e.type === 'play' || e.type === 'playing') v._mossadUserPaused = false;
            if (typeof slideshowActive !== 'undefined' && slideshowActive) return;
            if (window._mossadGalleryActive) return;
            mossadSyncVideoLoopState(v);
        };
        document.addEventListener('play', _mossadLoopSyncEv, true);
        document.addEventListener('playing', _mossadLoopSyncEv, true);
        document.addEventListener('loadeddata', _mossadLoopSyncEv, true);
        document.addEventListener('pause', (e) => {
            const v = e && e.target;
            if (!v || v.tagName !== 'VIDEO') return;
            if (!v.ended) v._mossadUserPaused = true;
        }, true);
        document.addEventListener('ended', (e) => {
            const v = e && e.target;
            if (!v || v.tagName !== 'VIDEO') return;
            if (typeof slideshowActive !== 'undefined' && slideshowActive) return;
            if (window._mossadGalleryActive) return;
            if (v._mossadUserPaused) return;
            const wantLoop = (typeof mossadGetLoopSingle === 'function') ? mossadGetLoopSingle() : true;
            if (wantLoop) {
                v.loop = true;
                v._mossadForcedLoop = true;
                try { v.currentTime = 0; v.play().catch(() => {}); } catch (err) {}
            }
        }, true);
    }

    function getActiveVideo() {
        if (rootDomain.includes('redgifs.com') && window.MOSSAD_ENGINES?.redgifs?.getActiveVideo) {
            const rgVid = window.MOSSAD_ENGINES.redgifs.getActiveVideo();
            if (rgVid) return rgVid;
        }

        let videos = Array.from(document.querySelectorAll('video'));
        // v1.3.42: на Grok <video> в кадрах киноплёнки — миниатюры других генераций, не плеер поста
        if (rootDomain === 'grok.com') {
            videos = videos.filter(v => !v.closest(GROK_FILMSTRIP_SEL));
            if (videos.length === 0) return null;
            return grokPickBestVideo(videos); // v1.3.43: UUID поста / играет / видимо (не «первое в DOM»)
        }
        if (videos.length === 0) return null;
        
        // v1.3.51: на Пинтересте — только видео главного пина (closeup), превью «Похожих пинов» не берём.
        // Раньше в список «сцен» входил div[role="main"], а он содержит и сетку похожих.
        if (rootDomain.includes('pinterest.')) return pinterestMainVideo();

        if (videos.length === 1) return videos[0];
        
        let maxVisible = 0;
        let bestVideo = videos[0];
        for (const v of videos) {
            const rect = v.getBoundingClientRect();
            const visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
            const visibleWidth = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
            const visibleArea = visibleHeight * visibleWidth;
            if (visibleArea > maxVisible) {
                maxVisible = visibleArea;
                bestVideo = v;
            }
        }
        return bestVideo;
    }

    // ============================================
    // v1.3.79: ⛶ «Развернуть / полный экран» по клавише (config.hk.expand, по умолчанию F — а/А/f/F в любой раскладке)
    // Один хоткей на все сайты: Grok — кнопка плеера «Expand video»; Pinterest — «Показать в полном масштабе»
    // (то же, что хоткей pinFullScale); остальные — кнопка полного экрана сайта или сам <video>.
    // Если уже полный экран — выход из него (повторное нажатие сворачивает).
    // ============================================
    function _mossadBtnLabel(b) { return [b.getAttribute('aria-label'), b.getAttribute('title')].map(x => x || '').join(' ').toLowerCase(); }
    function _mossadOwnUi(b) { return !!(b.closest && b.closest('[id^="mossad"]')); }
    /** Кнопка «Expand video» плеера Grok (в т.ч. скрытая до наведения: opacity-0). */
    function grokFindExpandButton() {
        const exact = document.querySelector('button[aria-label="Expand video"]');
        if (exact) return exact;
        return Array.from(document.querySelectorAll('button, [role="button"]')).find(b => !_mossadOwnUi(b) &&
            (/expand video|развернуть видео/.test(_mossadBtnLabel(b)) || !!b.querySelector('svg.lucide-expand, g[id="name=expand"]'))) || null;
    }
    /** Кнопка «свернуть» плеера Grok (если сайт развернул видео без настоящего полного экрана). */
    function grokFindCollapseButton() {
        return Array.from(document.querySelectorAll('button, [role="button"]')).find(b => !_mossadOwnUi(b) &&
            (/collapse video|minimi[sz]e video|exit full|close full|свернуть видео|выйти из полно/.test(_mossadBtnLabel(b)) || !!b.querySelector('svg.lucide-shrink, svg.lucide-minimize, g[id="name=collapse"], g[id="name=shrink"]'))) || null;
    }
    /** Совпадение с хоткеем «Развернуть»: буква без модификаторов срабатывает и с Shift (f и F, а и А). */
    function mossadExpandHotkeyMatch(e) {
        const hk = config.hk && config.hk.expand;
        if (!hk || !hk.key) return false;
        if (hotkeyMatches(e, hk)) return true;
        return !hk.ctrl && !hk.alt && !hk.shift && e.shiftKey && hotkeyMatches(e, Object.assign({}, hk, { shift: true }));
    }
    function mossadToggleExpand() {
        const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
        if (fsEl) {
            const ex = document.exitFullscreen || document.webkitExitFullscreen;
            try { const p = ex && ex.call(document); if (p && p.catch) p.catch(() => {}); } catch (e) {}
            return 'exit';
        }
        if (rootDomain.includes('pinterest.') && typeof pinterestFindFullScaleButton === 'function') {
            const b = pinterestFindFullScaleButton();
            if (b) { clickElementFull(b); return 'pinterest'; }
        }
        if (rootDomain === 'grok.com') {
            const b = grokFindExpandButton();
            if (b) { clickElementFull(b); return 'grok'; } // один клик: triggerClick кликает дважды (кнопка-переключатель свернулась бы)
            const c = grokFindCollapseButton();
            if (c) { clickElementFull(c); return 'grok-collapse'; }
        }
        const g = Array.from(document.querySelectorAll('button, [role="button"], [class*="fullscreen"], [aria-label*="fullscreen" i], [aria-label*="полный экран" i]')).find(b => {
            if (_mossadOwnUi(b)) return false;
            const t = _mossadBtnLabel(b);
            return /full\s*-?screen|во весь экран|полноэкранн/.test(t) && !/exit|выйти|выход/.test(t);
        });
        if (g) { clickElementFull(g); return 'button'; }
        const v = (typeof getActiveVideo === 'function' ? getActiveVideo() : null) || document.querySelector('video');
        const rq = v && (v.requestFullscreen || v.webkitRequestFullscreen);
        if (rq) { try { const p = rq.call(v); if (p && p.catch) p.catch(() => {}); } catch (e) {} return 'video'; }
        showToast('⚠️ Нечего разворачивать: нет видео и кнопки полного экрана', true);
        return null;
    }

    // ============================================
    // UNIVERSAL AUTO FULL SCREEN (FS)
    // ============================================
    function triggerUniversalFullScreen() {
        const isEnabled = config.autoFS !== undefined ? config.autoFS : (config.pinterestAutoFS !== undefined ? config.pinterestAutoFS : true);
        if (!isEnabled) return;
        if (document.fullscreenElement) return;

        retryAction((attempt) => {
            if (document.fullscreenElement) return true;

            // 1. Pinterest: "Показать в полном масштабе"
            // v1.3.57: только кнопка ГЛАВНОГО пина и не больше раза на пин (общий поиск с pinterestAutoFullScale;
            // раньше — первая «полном масштабе» во всём документе, в т.ч. у похожих, на каждом шаге)
            if (rootDomain.includes('pinterest.')) {
                const pid = pinterestCurrentPinId();
                if (pid && pid === _pinFsDoneId) return true;
                const btn = pinterestFindFullScaleButton();
                if (btn) {
                    _pinFsDoneId = pid;
                    clickElementFull(btn);
                    return true;
                }
            }

            // 2. Grok: кнопка Full Screen (Expand video / lucide-expand)
            if (rootDomain === 'grok.com') {
                const fsKeywords = ['expand video', 'expand', 'во весь экран', 'полноэкран', 'full screen', 'fullscreen'];
                const openDlg = Array.from(document.querySelectorAll('div[role="dialog"], [aria-modal="true"]'))
                    .reverse().find(d => !d.closest('[id^="mossad"]') && (d.offsetWidth > 0 || d.offsetHeight > 0));
                const searchRoot = openDlg || document;
                const isExpandBtn = (b) => {
                    if (!b || (b.closest && b.closest('[id^="mossad"]'))) return false;
                    if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
                    const aria = (b.getAttribute('aria-label') || '').toLowerCase();
                    const title = (b.getAttribute('title') || '').toLowerCase();
                    if (/sidebar|боков/.test(aria + ' ' + title)) return false;
                    return fsKeywords.some(k => aria.includes(k) || title.includes(k)) || !!b.querySelector('svg.lucide-expand');
                };
                const btn = Array.from(searchRoot.querySelectorAll('button, [role="button"]')).find(isExpandBtn)
                    || (!openDlg ? grokFindExpandButton() : null);
                if (btn && isExpandBtn(btn)) {
                    try { btn.click(); } catch (_) {}
                    return true;
                }
            }

            // 3. Универсальный поиск для остальных сайтов
            const genericBtn = Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
                const aria = (b.getAttribute('aria-label') || '').toLowerCase();
                const title = (b.getAttribute('title') || '').toLowerCase();
                return aria.includes('fullscreen') || aria.includes('full screen') || aria.includes('во весь экран') ||
                       title.includes('fullscreen') || title.includes('full screen') || title.includes('во весь экран');
            });
            if (genericBtn) {
                triggerClick(genericBtn, 'Universal FullScreen');
                return true;
            }

            return false;
        }, [100, 300, 500]);
    }

    let lastUrlForSlideshow = location.href;
    let lastActiveVideo = null;
    let lastLibMediaKey = '';

    function grokLibraryMediaKey() {
        if (rootDomain !== 'grok.com' || typeof isGrokLibraryPage !== 'function' || !isGrokLibraryPage()) return '';
        if (typeof getGrokMedia !== 'function') return '';
        const m = getGrokMedia();
        return m && m.url ? `${m.type}:${m.url}` : '';
    }

    /** Ключ «слайда» для монитора: на Grok — UUID поста (смена query/replaceState того же поста — не новый слайд). */
    function slideKeyOf(url) {
        if (rootDomain === 'grok.com') {
            try {
                const u = grokExtractUuid(new URL(url, location.origin).pathname);
                if (u) return 'grok:' + u.toLowerCase();
            } catch(e) {}
        }
        return url;
    }

    setInterval(() => {
        if (!slideshowActive || _isRewinding) return;
        
        const currentUrl = location.href;
        const urlChanged = currentUrl !== lastUrlForSlideshow;
        const slideChanged = urlChanged && slideKeyOf(currentUrl) !== slideKeyOf(lastUrlForSlideshow);

        const isGrokLib = (rootDomain === 'grok.com' && typeof isGrokLibraryPage === 'function' && isGrokLibraryPage());
        const curLibKey = isGrokLib ? grokLibraryMediaKey() : '';
        const libMediaChanged = isGrokLib && !!curLibKey && curLibKey !== lastLibMediaKey;
        
        let videoChanged = false;
        let currentVideo = lastActiveVideo;
        if (libMediaChanged || urlChanged || !lastActiveVideo || !document.body.contains(lastActiveVideo)) {
            currentVideo = getActiveVideo();
            videoChanged = currentVideo !== lastActiveVideo && (currentVideo !== null || lastActiveVideo !== null);
        }

        if (libMediaChanged) {
            lastLibMediaKey = curLibKey;
            lastUrlForSlideshow = currentUrl;
            lastActiveVideo = currentVideo;
            if (slideshowTimeoutId) { clearTimeout(slideshowTimeoutId); slideshowTimeoutId = null; }
            if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
            isCountingDown = false;
            countdownSeconds = 0;
            mossadPerfSnapshot('slide');
            requestSlideCycle(150, 'library-media-changed');
            return;
        }
        
        if (urlChanged && !slideChanged && !videoChanged) {
            // Тот же пост (например, replaceState с другим query) — не новый слайд
            lastUrlForSlideshow = currentUrl;
            return;
        }

        if (slideChanged || videoChanged || urlChanged) {
            const prevUrlForSlideshow = lastUrlForSlideshow;
            lastUrlForSlideshow = currentUrl;
            lastActiveVideo = currentVideo;

            // v1.3.38: на Grok смена <video> внутри того же поста (React перемонтировал плеер) — НЕ новый слайд:
            // перепривязываемся к новому элементу без сброса счётчика кругов (см. rebindVideoNode).
            if (!slideChanged && videoChanged && rootDomain === 'grok.com' && currentVideoNode && currentVideo && !isCountingDown) {
                rebindVideoNode(currentVideo, 'url-monitor');
                return;
            }

            if (slideshowTimeoutId) { clearTimeout(slideshowTimeoutId); slideshowTimeoutId = null; }
            if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
            // v1.3.55: Pinterest — пин открыли вручную (переход внутри страницы): отменить ожидание похожих
            // старого пина и записать новый в историю; ниже — обычный цикл слайда уже для нового пина.
            if (urlChanged && rootDomain.includes('pinterest.')) pinterestNoteNavigation(currentUrl, prevUrlForSlideshow);

            // Сбрасываем таймер в интерфейсе немедленно!
            isCountingDown = false;
            countdownSeconds = 0;

            if (urlChanged) {
                triggerUniversalFullScreen();
            }

            if (slideChanged) mossadPerfSnapshot('slide');
            requestSlideCycle(150, slideChanged ? 'url-monitor:slide' : 'url-monitor:video');
        }
    }, 250);

    function stopSlideshow() {
        cancelSlideTimers();
        if (typeof pinterestCancelWait === 'function') pinterestCancelWait();
        slideshowActive = false;
        setSlideshowPaused(false);
        isCountingDown = false;
        sessionStorage.removeItem(SESSION_ACTIVE_KEY);
        sessionStorage.removeItem(SESSION_STATE_KEY);
        sessionStorage.removeItem(SESSION_PAUSED_KEY);
        if (rootDomain === 'grok.com') {
            _gSS.removeItem(GALLERY_SS_KEY);
            sessionStorage.removeItem('mossad_gallery_paused');
            window._mossadGalleryActive = false;
            window._mossadGalleryNextFn = null;
            window._mossadGalleryPaused = false;
            const ind = document.getElementById('mossad-gallery-indicator');
            if (ind) ind.remove();
            updateGalleryStatusBtn('idle');
            lastLibMediaKey = '';
        }
        if (typeof mossadSyncVideoLoopState === 'function') mossadSyncVideoLoopState();
        if (window.updateWidgetUI) window.updateWidgetUI();
    }

    function startSlideshow() {
        if (!slideshowActive) {
            // При локальном старте гарантируем, что это НЕ галерейный режим
            if (rootDomain === 'grok.com') {
                window._mossadGalleryActive = false;
                window._mossadGalleryNextFn = null;
                _gSS.removeItem(GALLERY_SS_KEY);
                sessionStorage.removeItem('mossad_gallery_paused');
                const ind = document.getElementById('mossad-gallery-indicator');
                if (ind) ind.remove();
                lastLibMediaKey = grokLibraryMediaKey();
            }
            slideshowActive = true;
            if (typeof mossadSyncVideoLoopState === 'function') mossadSyncVideoLoopState();
            setSlideshowPaused(false);
            sessionStorage.setItem(SESSION_ACTIVE_KEY, 'true');
            sessionStorage.setItem(SESSION_STATE_KEY, 'bar');
            // Закрываем модальное окно настроек горячих клавиш (если открыто)
            // v1.3.45: через общий путь закрытия — с сохранением и снятием слушателей (раньше просто remove())
            if (document.getElementById('mossad-hk-modal')) closeSettingsWindow(true);
            // Сворачиваем большое меню с D-Pad в компактную полоску (bar)
            window.widgetState = 'bar';
            if (window.updateWidgetUI) window.updateWidgetUI();
            scheduleNextSlideCycle(0);
        } else {
            stopSlideshow();
        }
    }

    function triggerNextSlide(source = 'unknown') {
        if (!slideshowActive || slideshowPaused || _isRewinding) {
            mossadDebug('step', 'triggerNextSlide пропущен (неактивно/пауза/перемотка)', { source });
            return;
        }
        mossadDebug('step', 'triggerNextSlide', { source });
        cancelSlideTimers();

        // 1. Большое слайдшоу (по плейлисту коллекции в Grok): НЕ зависит от D-Pad!
        const isBigGrokSs = (rootDomain === 'grok.com') && (() => {
            if (window._mossadGalleryActive) return true;
            try { return !!JSON.parse(_gSS.getItem(GALLERY_SS_KEY) || '{}').active; } catch { return false; }
        })();

        const dirs = config.slideshowDirections;
        const isPinterest = rootDomain.includes('pinterest.');
        const stepHref = location.href;
        if (!isBigGrokSs && !isPinterest && (!dirs || dirs.length === 0)) {
            stopSlideshow();
            return;
        }

        const advanceToNext = () => {
            // Большое слайдшоу (Gallery Slideshow): переходим на следующий URL из собранного плейлиста
            if (isBigGrokSs) {
                if (typeof window._mossadGalleryNextFn === 'function') {
                    window._mossadGalleryNextFn(source);
                    return;
                } else grokGalleryStepNext(source);
                return;
            }

            // v1.3.51: Pinterest — своё направление (▶ вперёд по умолчанию, ◀ назад по истории), не D-pad.
            // Похожих пинов ждёт сам движок (до 15 с), тупик — шаг назад; «конец ленты» и остановки здесь нет.
            // Раньше: D-pad ▲ по умолчанию = «назад по истории» → «начало истории» → через 5 с «конец ленты». ANTI_PATTERNS §30.
            if (isPinterest) {
                // v1.3.55: пока ждали скачивание (до 8 с) пользователь открыл другой пин — монитор URL уже
                // запустил для него цикл слайда; шаг «от старого пина» не делаем (иначе новый пин сразу пролистнётся).
                if (location.href !== stepHref) {
                    mossadDebug('step', 'Pinterest: страница сменилась во время шага — шаг отменён', { from: stepHref, to: location.href });
                    return;
                }
                selectNextPinterestPin(pinterestSlideDir(), { isManual: false, fromSlideshow: true });
                triggerUniversalFullScreen();
                return;
            }

            // Малое слайдшоу управляется D-Pad и петлей R
            const dPadDir = (dirs && dirs.length) ? dirs[0] : 'down';
            const startUrl = location.href;
            const isGrokLib = (rootDomain === 'grok.com' && typeof isGrokLibraryPage === 'function' && isGrokLibraryPage());
            const startMediaKey = isGrokLib ? grokLibraryMediaKey() : '';
            const startFsIdx = (rootDomain === 'grok.com' && typeof grokGetActiveFilmstripIndex === 'function') ? grokGetActiveFilmstripIndex() : -1;
            const startMediaObj = (rootDomain === 'grok.com' && typeof getGrokMedia === 'function') ? getGrokMedia() : null;
            const startGrokUrl = startMediaObj && startMediaObj.url ? startMediaObj.url : '';
            const didAdvance = () => {
                if (location.href !== startUrl) return true;
                if (isGrokLib && grokLibraryMediaKey() !== startMediaKey) return true;
                if (rootDomain === 'grok.com') {
                    const curFsIdx = (typeof grokGetActiveFilmstripIndex === 'function') ? grokGetActiveFilmstripIndex() : -1;
                    if (startFsIdx !== -1 && curFsIdx !== -1 && curFsIdx !== startFsIdx) return true;
                    const curM = (typeof getGrokMedia === 'function') ? getGrokMedia() : null;
                    if (curM && curM.url && startGrokUrl && curM.url !== startGrokUrl) return true;
                }
                return false;
            };

            const sendSlideStep = (withFs = true) => {
                if (typeof performDpadStep === 'function') {
                    performDpadStep(dPadDir, true);
                } else {
                    const key = (typeof getArrowKey === 'function') ? getArrowKey(dPadDir) : 'ArrowDown';
                    if (typeof sendDpadKeyEvent === 'function') {
                        sendDpadKeyEvent(key);
                    } else {
                        document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
                        document.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
                    }
                }
                if (withFs) triggerUniversalFullScreen();
            };

            const libFilterActive = isGrokLib && typeof grokGetLibraryFilter === 'function' && grokGetLibraryFilter() !== 'all';

            // Попытка 1: исходное нажатие (если фокус застрял в плеере на Grok — сразу снимем его перед шагом)
            if (!isGrokLib && rootDomain === 'grok.com' && typeof grokIsFocusTrappedInPlayer === 'function' && grokIsFocusTrappedInPlayer() && typeof grokRecoverFilmstripStep === 'function') {
                grokRecoverFilmstripStep(dPadDir, 'refocus');
            } else {
                sendSlideStep();
            }

            // Проверяем через 1 секунду
            setTimeout(() => {
                if (!slideshowActive || slideshowPaused || _isRewinding) return;
                if (didAdvance()) return; // Успешно перелистнулось с 1-й попытки

                // Попытка 2: не торопимся в конец ленты
                console.log('[MOSSAD] Слайд не сменился — попытка 2...');
                if (!isGrokLib && !libFilterActive && rootDomain === 'grok.com' && typeof grokRecoverFilmstripStep === 'function') {
                    grokRecoverFilmstripStep(dPadDir, 'refocus');
                } else {
                    sendSlideStep(false);
                }

                // Проверяем через 1.5 секунды
                setTimeout(() => {
                    if (!slideshowActive || slideshowPaused || _isRewinding) return;
                    if (didAdvance()) return; // Успешно перелистнулось со 2-й попытки

                    // Попытка 3
                    console.log('[MOSSAD] Слайд не сменился — попытка 3...');
                    if (!isGrokLib && !libFilterActive && rootDomain === 'grok.com' && typeof grokRecoverFilmstripStep === 'function') {
                        const nxtRes = grokRecoverFilmstripStep(dPadDir, 'next');
                        if (nxtRes !== true) sendSlideStep(false);
                    } else {
                        sendSlideStep(false);
                    }

                    // Даем 2 секунды на завершение 3-й попытки перед признанием конца ленты
                    setTimeout(() => {
                        if (!slideshowActive || slideshowPaused || _isRewinding) return;
                        if (didAdvance()) return; // Успешно перелистнулось с 3-й попытки

                        // URL и активный кадр не изменились после всех попыток -> настоящий конец ленты
                        console.warn('[MOSSAD] Достигнут конец ленты (все попытки без смены слайда)');
                        if (config.loopFeed) {
                            showToast('🔄 Конец ленты: повтор плейлиста (R)...');
                            doRewind(() => {
                                if (slideshowActive && !slideshowPaused) {
                                    scheduleNextSlideCycle(0);
                                }
                            });
                        } else {
                            stopSlideshow();
                            showToast('⏹ Слайдшоу остановлено: конец ленты', true);
                        }
                    }, 2000);
                }, 1500);
            }, 1000);
        };

        // Скачивание перед перелистыванием
        if (config.downloadType !== 'none') {
            const hasVideo = getActiveVideo() !== null;
            const typeMatch = !(config.downloadType === 'photo' && hasVideo) && !(config.downloadType === 'video' && !hasVideo);
            if (typeMatch) {
                // 60-секундный guard от повторного скачивания одной страницы/медиа (в /library URL один и тот же, поэтому берём ключ активного медиа)
                const _isLibDl = (rootDomain === 'grok.com' && typeof isGrokLibraryPage === 'function' && isGrokLibraryPage());
                const _libDlMedia = (_isLibDl && typeof getGrokMedia === 'function') ? getGrokMedia() : null;
                const _dlPageUrl = (_libDlMedia && _libDlMedia.url) ? stripUrlQuery(_libDlMedia.url) : normUrlKey(location.href);
                const _dlLastUrl = sessionStorage.getItem('mossad_auto_dl_url');
                const _dlLastTime = parseInt(sessionStorage.getItem('mossad_auto_dl_time') || '0', 10);
                const _dlNow = Date.now();
                const _recentDl = (_dlLastUrl === _dlPageUrl) && (_dlNow - _dlLastTime < 60000);
                if (_recentDl) {
                    const secsAgo = Math.round((_dlNow - _dlLastTime) / 1000);
                    const _h = Array.isArray(config.hk?.download) ? config.hk.download[0] : config.hk?.download;
                    const _dlLabel = _h?.key ? `${_h.ctrl?'Ctrl+':''}${_h.alt?'Alt+':''}${_h.shift?'Shift+':''}${_h.key}` : 'DL';
                    showToast(`⚠️ ${secsAgo}с назад уже скачано. Повтор: ${_dlLabel}`);
                    try { mossadBeep('dup'); } catch (e) {} // v1.3.82
                    advanceToNext();
                    return;
                } else {
                    sessionStorage.setItem('mossad_auto_dl_url', _dlPageUrl);
                    sessionStorage.setItem('mossad_auto_dl_time', String(_dlNow));
                    
                    let advanced = false;
                    const onDownloadComplete = () => {
                        if (advanced) return;
                        advanced = true;
                        mossadSlideshowDlActive = false;
                        if (mossadPdAction() === 'del' && rootDomain === 'grok.com') {
                            setTimeout(() => window.close(), 1000);
                            return;
                        }
                        advanceToNext();
                    };

                    // Страховочный таймаут: если скачивание/сеть задерживается, продолжаем листание через 8с
                    const safetyTimer = setTimeout(() => {
                        console.warn('[MOSSAD] Auto-download wait timeout (8s), advancing slide');
                        onDownloadComplete();
                    }, 8000);

                    mossadSlideshowDlActive = true; // v1.3.56: «+1 всегда» не шагает за слайдшоу (двойной шаг)
                    triggerDownload(false, null, () => {
                        clearTimeout(safetyTimer);
                        onDownloadComplete();
                    });
                    return;
                }
            }
        }

        advanceToNext();
    }

    function getPinMediaType() {
        if (rootDomain.includes('redgifs.com')) return 'video';

        // v1.3.51: Pinterest — сначала факты о ГЛАВНОМ пине (closeup), тип с карточки сетки — только подсказка
        // «ждать плеер». Раньше тип с карточки ('image') сразу запускал фото-таймер даже у видео-пина.
        if (rootDomain.includes('pinterest.')) {
            const pinData = getPinterestMainPinData();
            if (pinData.isFound && (pinData.type === 'video' || pinData.type === 'image')) return pinData.type;
            // v1.3.52: сводка пина из PinResource API (один запрос на пин, кэш): видео/фото известно ещё до плеера
            const pid = pinterestCurrentPinId();
            if (pid) {
                const ci = pinterestCachedPinInfo(pid);
                if (ci === undefined) pinterestFetchPinInfo(pid);
                else if (ci) return ci.isVideo ? 'video' : 'image';
            }
            if (sessionStorage.getItem('mossad_expected_type') === 'video') return 'video';
            if (config.pinterestFilterType === 'video') return 'video';
            return 'unknown';
        }

        const expected = sessionStorage.getItem('mossad_expected_type');
        if (expected === 'video' || expected === 'image') return expected;
        // v1.3.42: сбор Grok пишет тип 'photo' (collect.js) — раньше он не распознавался и тип
        // угадывался по DOM, что на фото давало ложное «видео» и ожидание 6 с.
        if (expected === 'photo') return 'image';

        // Быстрое определение по кнопкам Grok (появляются раньше видео-плеера)
        if (rootDomain === 'grok.com') {
            // v1.3.43: кнопка «Make video» (у фото) — не признак видео
            const allBtns = Array.from(document.querySelectorAll('button, [role="button"], [role="menuitem"]'))
                .filter(el => !/make\s*video/i.test([el.getAttribute('aria-label'), el.getAttribute('title'), el.textContent].map(x => x || '').join(' ')));
            const btnTexts = allBtns.map(el => (el.textContent || '').trim());
            const btnArias = allBtns.map(el => (el.getAttribute('aria-label') || '').toLowerCase());
            // "Удалить изображение" — железное подтверждение что это фото
            if (btnTexts.some(t => t === 'Удалить изображение' || t === 'Delete image')) return 'image';
            // Видео-признаки по кнопкам
            if (
                btnTexts.some(t => t === 'Удалить видео' || t === 'Delete video' || t === 'Продлить' || t === 'Extend') ||
                btnArias.some(a => a.includes('звук') || a.includes('sound') || a.includes('mute') || a.includes('unmute')) ||
                allBtns.some(el => /звук/i.test(el.textContent))
            ) return 'video';
        }

        // Проверяем видеоплееры (duplo-hls-video, story-pin, idea-pin, кнопки звука)
        if (document.querySelector('video, [data-test-id*="video"], [data-test-id*="story-pin"], [data-test-id*="idea-pin"], [data-test-id*="duplo-hls"], button[aria-label*="звук"], button[aria-label*="Sound"], button[aria-label*="Unmute"], .SoundButton')) {
            return 'video';
        }
        if (document.querySelector('meta[property="og:video"], meta[name="og:video"], meta[name="twitter:card"][content="player"]')) {
            return 'video';
        }
        const ldJsonScripts = document.querySelectorAll('script[type="application/ld+json"]');
        for (const s of ldJsonScripts) {
            const txt = s.textContent || '';
            if (txt.includes('VideoObject') || txt.includes('video')) return 'video';
        }

        return 'unknown';
    }

    function scheduleNextSlideCycle(initSec, retryCount = 0) {
        if (!slideshowActive || slideshowPaused) return;
        // Прямой запуск цикла отменяет отложенный (requestSlideCycle), иначе он перезапустил бы счётчик позже
        if (_cycleStartTimer) { clearTimeout(_cycleStartTimer); _cycleStartTimer = null; }
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        if (slideshowTimeoutId) { clearTimeout(slideshowTimeoutId); slideshowTimeoutId = null; }
        
        // v1.3.42: Grok — своё быстрое определение (grokDecideSlideMedia). true — решение принято или
        // запланирована повторная проверка; иначе — элемент <video>, идём в общий путь видео.
        let grokVideo = null;
        if (rootDomain === 'grok.com' && typeof isGrokPostPage === 'function' && isGrokPostPage()) {
            const _pt = performance.now();
            const res = grokDecideSlideMedia(initSec, retryCount);
            mossadPerfStep('grokDecideSlideMedia', _pt);
            if (res === true) return;
            grokVideo = res; // найден свежий <video> просмотрщика — это видео, что бы ни говорил сбор
        } else if (rootDomain === 'grok.com' && typeof isGrokLibraryPage === 'function' && isGrokLibraryPage()) {
            const libMedia = (typeof getGrokMedia === 'function') ? getGrokMedia() : null;
            if (libMedia) {
                lastLibMediaKey = `${libMedia.type}:${libMedia.url}`;
                if (typeof grokLibraryFilterAllowsType === 'function' && !grokLibraryFilterAllowsType(libMedia.type)) {
                    if (_grokLibMismatchSkips < 20) {
                        _grokLibMismatchSkips++;
                        slideshowTimeoutId = setTimeout(() => {
                            if (!slideshowActive || slideshowPaused) return;
                            const dirs = config.slideshowDirections;
                            const dPadDir = (dirs && dirs.length) ? dirs[0] : 'down';
                            if (typeof performDpadStep === 'function') performDpadStep(dPadDir, true);
                        }, 180);
                        return;
                    }
                } else {
                    _grokLibMismatchSkips = 0;
                }
                if (libMedia.type === 'photo') {
                    startPhotoCountdown(initSec, 'grok-library:photo');
                    return;
                }
                if (libMedia.type === 'video') {
                    grokVideo = getActiveVideo();
                }
            } else if (retryCount < 25 && document.querySelector('div[role="dialog"], [aria-modal="true"]')) {
                slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), 150);
                return;
            }
        }

        const detectedType = grokVideo ? 'video' : getPinMediaType();
        const video = grokVideo || getActiveVideo();

        if (detectedType === 'image') {
            // Мгновенный запуск фото-таймера на 0 миллисекунде
            sessionStorage.removeItem('mossad_expected_type');
            countdownSeconds = (initSec > 0) ? initSec : config.slideshowDelay;
            isCountingDown = true;
            runPhotoTimer('photo-timer');
            return;
        }

        if (video) {
            // Во время слайдшоу отключаем принудительный бесконечный loop (R), чтобы видео крутилось ровно config.videoLoops раз и переходило дальше
            if (video._mossadForcedLoop) {
                video.loop = false;
                video._mossadForcedLoop = false;
            }
            if (video.paused) {
                try { video.play().catch(() => {}); } catch(e) {}
            }
            if (isNaN(video.duration) || video.duration === 0) {
                if (retryCount > 40) { // До 8 секунд ожидания параметров видео
                     triggerNextSlide('video-meta-timeout');
                     return;
                }
                slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), 200);
                return;
            }
            // v1.3.38: на Grok сразу после перехода ещё может стоять <video> ПРЕДЫДУЩЕГО поста (тот же src).
            // Ждём смены src (до ~3 с), иначе считали бы круги старого ролика.
            const slideKey = slideKeyOf(location.href);
            const vSrc = video.currentSrc || video.src || '';
            if (rootDomain === 'grok.com' && _lastCycleSlideKey && slideKey !== _lastCycleSlideKey &&
                vSrc && vSrc === _lastCycleVideoSrc && retryCount < 15) {
                slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), 200);
                return;
            }
            _lastCycleSlideKey = slideKey;
            _lastCycleVideoSrc = vSrc;
            sessionStorage.removeItem('mossad_expected_type');
            isCountingDown = false;
            currentVideoNode = video;
            lastActiveVideo = video;
            videoInitialDuration = video.duration;
            currentLoopCount = 0;
            accumulatedTime = 0;
            lastTime = video.currentTime;
            lastRAFTime = performance.now();
            _videoReachedEndZone = false;
            _videoDetachedSince = 0;
            _endedConsumed = false;
            // v1.4.17 / v1.4.37: Прямой слушатель события ended — перезапуск до config.videoLoops или переход на следующий слайд
            if (!video._mossadEndedWired) {
                video._mossadEndedWired = true;
                video.addEventListener('ended', () => {
                    if (!slideshowActive || slideshowPaused) return;
                    if (currentVideoNode !== video) return;
                    mossadDebug('ended', 'видео завершилось (событие onended)');
                    _videoReachedEndZone = true;
                    if (!_endedConsumed) {
                        _endedConsumed = true;
                        currentLoopCount++;
                        if (currentLoopCount >= config.videoLoops) {
                            if (config.videoAutoAdvanceOnEnd !== false) {
                                countdownSeconds = config.delayAfterVideo;
                                if (countdownSeconds > 0) {
                                    isCountingDown = true;
                                    runPhotoTimer('video-onended');
                                } else {
                                    triggerNextSlide('video-onended');
                                }
                            }
                        } else {
                            // Незацикленный плеер (например, /library) и videoLoops > 1 — запускаем следующий круг
                            _endedConsumed = false;
                            _videoReachedEndZone = false;
                            lastTime = 0;
                            try { video.currentTime = 0; video.play().catch(() => {}); } catch (e) {}
                        }
                    }
                });
            }
            if (video.ended) {
                // Ролик уже закончился (не зациклен) — начинаем круг заново, а не засчитываем мгновенно
                try { video.currentTime = 0; video.play().catch(() => {}); } catch(e) {}
            }
            mossadDebug('cycle', 'старт подсчёта кругов видео', { need: config.videoLoops, dur: Math.round(video.duration * 10) / 10 });
            rafId = requestAnimationFrame(checkVideoLoops);
        } else if (rootDomain.includes('pinterest.')) {
            // v1.3.51: Pinterest — картинка и признаки видео только у главного пина (не в сетке похожих).
            // Есть плеер/кнопка звука — ждём <video> до 6 с; карточка сказала «видео» — до 3 с; иначе 0.5 с.
            const mainImg = pinterestMainImage();
            const signs = pinterestHasVideoSigns();
            const cap = signs ? 60 : (detectedType === 'video' ? 30 : 5);
            if (retryCount < cap || (!mainImg && retryCount < 60)) {
                if ((signs || detectedType === 'video') && retryCount > 0 && retryCount % 10 === 0) {
                    showToast(`⏳ Загрузка видео-плеера... (${Math.floor(retryCount / 10)}/${Math.round(cap / 10)}с)`);
                }
                slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), 100);
                return;
            }
            pinterestRememberType('image');
            startPhotoCountdown(initSec, 'pinterest: нет видео у главного пина');
        } else {
            // Если в DOM уже есть главная картинка пина и нет контейнеров видео
            const stage = document.querySelector('div[data-test-id="closeup-stage"], div[data-test-id="pin-closeup"], div[role="main"]');
            const mainImg = stage ? stage.querySelector('img') : null;
            const hasVideoElements = document.querySelector('div[data-test-id="video-player"], div[data-test-id="story-pin-video"], button[aria-label*="звук"], button[aria-label*="Sound"], .SoundButton');

            if (detectedType === 'unknown' && mainImg && !hasVideoElements && retryCount >= 5) {
                // Запуск фото-таймера после 500мс проверки картинки
                sessionStorage.removeItem('mossad_expected_type');
                countdownSeconds = (initSec > 0) ? initSec : config.slideshowDelay;
                isCountingDown = true;
                runPhotoTimer('photo-timer');
                return;
            }

            // Ожидание монтирования <video> (для видео-пинов)
            const isVideoExpected = (detectedType === 'video' || (rootDomain.includes('pinterest.') && config.pinterestFilterType === 'video'));
            const maxWaitAttempts = isVideoExpected ? 60 : 15; // 6 сек для видео, 1.5 сек для остальных

            if (retryCount < maxWaitAttempts) {
                if (isVideoExpected && retryCount % 10 === 0) {
                    showToast(`⏳ Загрузка HLS видео-плеера... (${Math.floor(retryCount / 10)}/6с)`);
                }
                slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), 100);
                return;
            }

            // Фолбэк на фото
            sessionStorage.removeItem('mossad_expected_type');
            countdownSeconds = (initSec > 0) ? initSec : config.slideshowDelay;
            isCountingDown = true;
            runPhotoTimer('photo-timer');
        }
    }

    // ── v1.3.42: определение «видео или фото» на Grok ──
    // Видео: свежий <video> просмотрщика (не кадр киноплёнки, src не от прошлого слайда) — сразу.
    // Фото: нет свежего <video> и нет кнопки mute/unmute плеера (в т.ч. скрытой), страница «устоялась»
    // (readyState complete + URL на целевом посте) и прошло короткое окно с момента прибытия:
    // GROK_PHOTO_GRACE_MS (тип по сбору — фото) или GROK_UNKNOWN_GRACE_MS (тип неизвестен). Опрос — 100 мс.
    // Если ролик смонтируется позже, монитор URL/видео (setInterval 250 мс выше) перезапустит цикл
    // и слайд пойдёт как видео. ANTI_PATTERNS §21.
    const GROK_PHOTO_GRACE_MS   = 450;  // сбор сказал «фото» (нет таймера на карточке)
    const GROK_UNKNOWN_GRACE_MS = 700;  // тип неизвестен
    const GROK_STALE_WAIT_MS    = 3000; // ждать смены старого <video> / «устаканивания» URL не дольше
    const GROK_VIDEO_WAIT_MS    = 6000; // сбор сказал «видео» или есть кнопка звука, а <video> ещё нет
    const GROK_DETECT_POLL_MS   = 100;
    let _grokDetectStartedAt = 0;
    const GROK_STALL_MS      = 1500;  // v1.3.43: время видео не идёт столько — восстанавливаем
    const GROK_STALL_SKIP_MS = 10000; // не помогло — следующий слайд
    let _stallNode = null, _stallCt = -1, _stallSince = 0, _stallLastFix = 0;

    /**
     * v1.3.43: сброс «памяти» прошлых слайдов при повторе (круг слайдшоу / перемотка ленты в начало).
     * Те же посты показываются снова: src «прошлого видео» и lastActiveVideo из прошлого круга не
     * должны влиять на первый слайд нового круга.
     */
    function resetSlideTrackingState(reason) {
        mossadDebug('cycle', 'сброс состояния слайдов (повтор)', { reason });
        _lastCycleSlideKey = '';
        _lastCycleVideoSrc = '';
        lastLibMediaKey = '';
        lastActiveVideo = null;
        _stallNode = null;
        _grokDetectStartedAt = 0;
    }
    window.resetSlideTrackingState = resetSlideTrackingState;

    function startPhotoCountdown(initSec, why) {
        sessionStorage.removeItem('mossad_expected_type');
        countdownSeconds = (initSec > 0) ? initSec : config.slideshowDelay;
        isCountingDown = true;
        mossadDebug('cycle', 'фото: старт таймера', { why, sec: countdownSeconds });
        runPhotoTimer('photo-timer');
    }

    /** true — решение принято/перепроверка запланирована; <video> — продолжить общий путь видео с ним. */
    function grokDecideSlideMedia(initSec, retryCount) {
        const now = Date.now();
        if (retryCount === 0 || !_grokDetectStartedAt) _grokDetectStartedAt = now;
        const slideKey = slideKeyOf(location.href);
        const staleSrc = (_lastCycleSlideKey && slideKey !== _lastCycleSlideKey) ? _lastCycleVideoSrc : '';
        const d = grokDetectSlideMedia(staleSrc);
        const expectedRaw = sessionStorage.getItem('mossad_expected_type');
        const expected = expectedRaw === 'photo' ? 'image' : expectedRaw;
        // Окно отсчитываем от прибытия на пост (его фиксирует grokEndNav), а при загрузке страницы — от начала проверки
        const curUuid = grokExtractUuid(location.pathname);
        const arrived = (typeof _galleryNav !== 'undefined' && _galleryNav.arrivedAt && _galleryNav.arrivedAt <= _grokDetectStartedAt + 50 &&
                         now - _galleryNav.arrivedAt < 15000 && (!_galleryNav.targetUuid || _galleryNav.targetUuid === curUuid))
            ? _galleryNav.arrivedAt : _grokDetectStartedAt;
        const sinceArrival = now - arrived;
        const sinceStart = now - _grokDetectStartedAt;
        const again = () => {
            slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), GROK_DETECT_POLL_MS);
            return true;
        };

        if (d.video) {
            mossadDebug('cycle', 'Grok: видео найдено', { ms: sinceStart, expected });
            return d.video; // общий путь видео (ждёт duration, считает круги)
        }
        if (d.imageBtn) {
            startPhotoCountdown(initSec, 'кнопка «Удалить изображение»');
            return true;
        }
        // v1.3.43: «Make video» есть только у фото. Если сбор сказал «видео» — не верим кнопке
        // (ждём <video>, как ниже); иначе — фото сразу, без окна ожидания.
        if (d.makeVideoBtn && (!d.staleVideo || curImg) && expected !== 'video' && d.settled) {
            startPhotoCountdown(initSec, 'кнопка «Make video»');
            return true;
        }
        const curImg = !!(d.mainImg && curUuid && (d.mainImg.currentSrc || d.mainImg.src || '').toLowerCase().includes(curUuid));
        if (d.staleVideo && !curImg) {
            // На экране ещё ролик прошлого слайда: ждём смены (как в v1.3.38), затем — по признакам.
            // v1.3.43: если уже видна картинка именно этого поста — старый ролик не ждём.
            if (sinceStart < GROK_STALE_WAIT_MS) return again();
            if (expected === 'image' && d.mainImg) { startPhotoCountdown(initSec, 'старое видео не сменилось, сбор: фото'); return true; }
            return d.staleVideo; // как раньше: принимаем ролик как видео этого слайда
        }
        if (expected === 'video' || d.soundBtn) {
            // Плеер монтируется: ждём <video>. Сбор «видео» — до 6 с (HLS бывает медленным);
            // одна кнопка звука без подтверждения сбором — до 3 с.
            const cap = expected === 'video' ? GROK_VIDEO_WAIT_MS : GROK_STALE_WAIT_MS;
            if (sinceStart < cap) {
                if (expected === 'video' && retryCount > 0 && retryCount % 10 === 0) {
                    showToast(`⏳ Загрузка видео-плеера... (${Math.floor(sinceStart / 1000)}/${cap / 1000}с)`);
                }
                return again();
            }
            mossadDebug('cycle', 'Grok: видео так и не появилось — считаем фото', { ms: sinceStart, expected, soundBtn: !!d.soundBtn });
            startPhotoCountdown(initSec, 'нет <video> за ' + cap + ' мс');
            return true;
        }
        // Нет ни видео, ни кнопки звука → фото, как только страница устоялась и прошло окно
        const grace = expected === 'image' ? GROK_PHOTO_GRACE_MS : GROK_UNKNOWN_GRACE_MS;
        if (!d.settled && sinceStart < GROK_STALE_WAIT_MS) return again();
        if (!d.mainImg && sinceStart < GROK_UNKNOWN_GRACE_MS * 2) return again(); // картинка ещё не отрисовалась
        if (sinceArrival < grace || sinceStart < 100) return again();
        mossadDebug('cycle', 'Grok: фото определено', { ms: sinceStart, sinceArrival, expected, img: !!d.mainImg });
        startPhotoCountdown(initSec, 'нет <video> и кнопки звука');
        return true;
    }

    function checkVideoLoops(timeNow) {
        rafId = null;
        if (!slideshowActive || slideshowPaused) return;
        if (!currentVideoNode || !document.body.contains(currentVideoNode)) {
            // v1.3.38: элемент перемонтирован — пробуем перепривязаться к новому <video> без сброса счётчика
            const replacement = getActiveVideo();
            if (currentVideoNode && replacement && replacement !== currentVideoNode) {
                rebindVideoNode(replacement, 'detached');
                if (!rafId) rafId = requestAnimationFrame(checkVideoLoops);
                return;
            }
            if (!_videoDetachedSince) _videoDetachedSince = timeNow || performance.now();
            if ((timeNow || performance.now()) - _videoDetachedSince < 2000) {
                rafId = requestAnimationFrame(checkVideoLoops);
                return;
            }
            mossadDebug('cycle', 'видео исчезло >2с — перезапуск цикла');
            scheduleNextSlideCycle(0); // Видео исчезло надолго, перезапуск логики
            return;
        }
        _videoDetachedSince = 0;

        // v1.3.43: «замёрзшее» видео на Grok (время не идёт > GROK_STALL_MS — на паузе не по воле
        // пользователя или без данных). После повтора круга Grok держал в DOM старый элемент того же
        // поста; счётчик кругов смотрел на него, таймер стоял на 1 с. Порядок восстановления:
        // перепривязка к лучшему <video>; если другого нет и ролик НЕ на паузе (застрял) — play(),
        // через GROK_STALL_SKIP_MS — следующий слайд. На паузе без другого ролика — ждём (пауза пользователя).
        if (rootDomain === 'grok.com') {
            const nowS = timeNow || performance.now();
            const ctS = currentVideoNode.currentTime;
            if (_stallNode !== currentVideoNode || Math.abs(ctS - _stallCt) > 0.01) {
                _stallNode = currentVideoNode; _stallCt = ctS; _stallSince = nowS; _stallLastFix = 0;
            } else if (!currentVideoNode._mossadUserPaused && nowS - _stallSince > GROK_STALL_MS && nowS - _stallLastFix > 700) {
                _stallLastFix = nowS;
                const act = getActiveVideo();
                if (act && act !== currentVideoNode) {
                    mossadDebug('loop', 'видео стоит — перепривязка к другому <video>', { ms: Math.round(nowS - _stallSince), paused: currentVideoNode.paused });
                    rebindVideoNode(act, 'stall');
                    if (!rafId) rafId = requestAnimationFrame(checkVideoLoops);
                    return;
                }
                // На паузе и другого видео нет — это, скорее всего, пауза пользователя (клик по ролику): ждём, как раньше
                if (currentVideoNode.paused) { /* ждём */ }
                else if (nowS - _stallSince > GROK_STALL_SKIP_MS) {
                    mossadDebug('loop', 'видео стоит слишком долго — следующий слайд', { ms: Math.round(nowS - _stallSince) });
                    _stallNode = null;
                    triggerNextSlide('video-stall');
                    return;
                }
                else {
                    mossadDebug('loop', 'видео стоит (не на паузе) — play()', { ms: Math.round(nowS - _stallSince) });
                    try { currentVideoNode.play().catch(() => {}); } catch (e) {}
                }
            }
        }

        // Если видео на паузе: либо пользователь поставил паузу (ждём), либо мы следим не за тем элементом.
        // ВАЖНО (v1.4.17): в HTML5 Video при завершении ролика (ended === true) браузер автоматически
        // выставляет paused = true! Проверка паузы не должна блокировать завершение ролика.
        if (currentVideoNode.paused && !currentVideoNode.ended) {
            const now = timeNow || performance.now();
            if (rootDomain === 'grok.com' && now - _lastRebindCheck > 500) {
                _lastRebindCheck = now;
                const act = getActiveVideo();
                if (act && act !== currentVideoNode && !act.paused) {
                    rebindVideoNode(act, 'paused-other-playing');
                    if (rafId) return; // rebind уже запланировал следующий кадр
                }
            }
            lastRAFTime = timeNow;
            rafId = requestAnimationFrame(checkVideoLoops);
            return;
        }

        const ct = currentVideoNode.currentTime;
        const effDuration = liveVideoDuration(currentVideoNode);

        if (effDuration <= 0) {
            rafId = requestAnimationFrame(checkVideoLoops);
            return;
        }

        const isEnded = !!currentVideoNode.ended;
        if (!isEnded) _endedConsumed = false;

        // Финальная зона ролика (последние 0.45с либо нативное событие ended)
        const isAtEnd = isEnded || (ct >= Math.max(0.5, effDuration - 0.45));
        if (isAtEnd) {
            _videoReachedEndZone = true;
        }

        // Завершение одного цикла/круга видео
        let loopCompleted = false;
        if (isEnded && !_endedConsumed) {
            loopCompleted = true;
            _endedConsumed = true; // ended остаётся true до следующего play() — засчитываем один раз
        } else if (!isEnded && _videoReachedEndZone && ct < 1.0 && ct < lastTime) {
            // Видео было в финальной зоне и зациклилось на начало (время реально «откатилось» на этом же
            // элементе; v1.3.38: без ct < lastTime короткие ролики <1.45 с засчитывали круг прямо в финальной зоне)
            loopCompleted = true;
        } else if (rootDomain.includes('pinterest.') && config.pinterestMaxVideoDuration > 0 && ct >= config.pinterestMaxVideoDuration) {
            // Pinterest лимит длительности
            loopCompleted = true;
        }

        if (loopCompleted) {
            currentLoopCount++;
            _videoReachedEndZone = false;
            lastTime = ct;
            mossadDebug('loop', `круг видео ${currentLoopCount}/${config.videoLoops}`, { ended: isEnded });
            if (currentLoopCount >= config.videoLoops) {
                // Все круги завершены: запускаем паузу после видео
                countdownSeconds = config.delayAfterVideo;
                mossadDebug('loop', 'все круги видео завершены', { loops: currentLoopCount, need: config.videoLoops });
                if (countdownSeconds > 0) {
                    isCountingDown = true;
                    runPhotoTimer('video-loops-done');
                } else {
                    triggerNextSlide('video-loops-done');
                }
                return;
            }
            if (isEnded) {
                // Незацикленный ролик: запускаем следующий круг сами
                try { currentVideoNode.currentTime = 0; currentVideoNode.play().catch(() => {}); } catch(e) {}
            }
        }

        lastTime = ct;
        lastRAFTime = timeNow;
        rafId = requestAnimationFrame(checkVideoLoops);
    }

    function runPhotoTimer(reason = 'photo-timer') {
        if (!slideshowActive || slideshowPaused) return;
        if (countdownSeconds <= 0) {
            isCountingDown = false;
            triggerNextSlide(reason);
            return;
        }
        slideshowTimeoutId = setTimeout(() => {
            countdownSeconds--;
            runPhotoTimer(reason);
        }, 1000);
    }

    // ============================================
    // TAB SWITCH & BROWSER FOCUS LISTENERS (Tab / Brsr)
    // ============================================
    let _pausedByTab = false;
    let _pausedByBrsr = false;

    function pauseAllSlideshows(reason) {
        if (window._mossadNavigating ||
            sessionStorage.getItem('mossad_navigating_group') === 'true' ||
            sessionStorage.getItem(SESSION_NAV_KEY) === 'true') {
            return; // Не ставить на паузу при автоматическом переходе между группами / слайдами
        }
        let anyPaused = false;
        if (slideshowActive && !slideshowPaused) {
            slideshowPaused = true;
            cancelSlideTimers();
            anyPaused = true;
        }
        if (window._mossadGalleryActive && !window._mossadGalleryPaused) {
            window._mossadGalleryPaused = true;
            updateGalleryStatusBtn('paused');
            anyPaused = true;
        }
        if (anyPaused) {
            if (reason === 'tab') _pausedByTab = true;
            if (reason === 'brsr') _pausedByBrsr = true;
            if (window.updateWidgetUI) window.updateWidgetUI();
        }
    }

    function resumeAllSlideshows(reason) {
        if (reason === 'tab' && _pausedByTab) {
            _pausedByTab = false;
            if (_pausedByBrsr) return;
        } else if (reason === 'brsr' && _pausedByBrsr) {
            _pausedByBrsr = false;
            if (_pausedByTab) return;
        } else {
            return;
        }

        // Если пауза была установлена пользователем вручную — не снимаем
        const manualPaused = sessionStorage.getItem('mossad_gallery_paused') === 'true' || sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true';
        if (manualPaused) return;

        if (slideshowActive) {
            slideshowPaused = false;
            requestSlideCycle(0, 'resume:' + reason);
        }
        if (window._mossadGalleryActive) {
            window._mossadGalleryPaused = false;
            sessionStorage.removeItem('mossad_gallery_paused');
            updateGalleryStatusBtn('playing');
            requestSlideCycle(0, 'resume:' + reason);
        }
        if (window.updateWidgetUI) window.updateWidgetUI();
    }

    window.addEventListener('beforeunload', () => {
        window._mossadNavigating = true;
    });
    window.addEventListener('pagehide', () => {
        window._mossadNavigating = true;
    });

    document.addEventListener('visibilitychange', () => {
        if (!config.stopOnTabSwitch) return;
        if (document.hidden) {
            pauseAllSlideshows('tab');
        } else {
            resumeAllSlideshows('tab');
        }
    });

    window.addEventListener('blur', () => {
        if (!config.stopOnBrsrSwitch) return;
        pauseAllSlideshows('brsr');
    });

    window.addEventListener('focus', () => {
        if (!config.stopOnBrsrSwitch) return;
        resumeAllSlideshows('brsr');
    });


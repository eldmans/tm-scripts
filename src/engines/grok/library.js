    // ============================================================
    // GROK ENGINE: Library Video Badges (Duration / ▶) & 3-Mode Filter
    // ============================================================

    const GROK_LIB_FILTER_MODES = ['all', 'video', 'photo'];
    const GROK_LIB_NON_MEDIA_PATH_RE = /^\/library\/(?:files|docs|documents|chat|chats|conversations|projects)(?:\/|$)/i;
    const GROK_LIB_NON_MEDIA_TAB_RE = /^(?:files|файлы|documents|документы|chats|чаты|projects|проекты)$/i;
    const _grokFilmstripDurCache = new Map();
    let _grokLibFilterTimer = null;
    let _grokLibScanTimer = null;
    let _grokLibObserver = null;
    let _grokLibSkipTimer = null;
    let _grokLibIsApplying = false;

    function _grokHasOpenViewer() {
        const dlgs = document.querySelectorAll('div[role="dialog"], [aria-modal="true"]');
        for (const d of dlgs) {
            if (!d.isConnected || (d.closest && d.closest('[id^="mossad"]'))) continue;
            try {
                const st = getComputedStyle(d);
                if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) continue;
                const r = d.getBoundingClientRect();
                if (r.width > 50 && r.height > 50) return d;
            } catch (_) {}
        }
        return null;
    }

    /** Проверка: открыт ли раздел Library или его медиа-подстраницы (но не Files/Chats). */
    function isGrokLibraryMediaView() {
        if (rootDomain !== 'grok.com') return false;
        const p = location.pathname || '';
        if (!/^\/library(?:\/|$)/.test(p)) return false;
        if (GROK_LIB_NON_MEDIA_PATH_RE.test(p)) return false;
        try {
            const activeTabs = document.querySelectorAll('[role="tab"][aria-selected="true"], [data-state="active"], a[aria-current="page"]');
            for (const el of activeTabs) {
                if (el.closest && el.closest('[id^="mossad"]')) continue;
                const txt = (el.textContent || '').trim();
                if (txt && GROK_LIB_NON_MEDIA_TAB_RE.test(txt)) return false;
            }
        } catch (_) {}
        return true;
    }
    window.isGrokLibraryMediaView = isGrokLibraryMediaView;

    function grokGetLibraryFilter() {
        const v = (typeof config !== 'undefined' && config && config.grokLibraryFilter) || 'all';
        return GROK_LIB_FILTER_MODES.includes(v) ? v : 'all';
    }
    window.grokGetLibraryFilter = grokGetLibraryFilter;

    function grokLibraryFilterAllowsType(mediaType) {
        const f = grokGetLibraryFilter();
        if (f === 'all') return true;
        if (!mediaType) return true;
        return f === mediaType;
    }
    window.grokLibraryFilterAllowsType = grokLibraryFilterAllowsType;

    function grokFormatLibDuration(sec) {
        if (!isFinite(sec) || sec <= 0) return '';
        const total = Math.round(sec);
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        return `${m}:${String(s).padStart(2, '0')}`;
    }

    function _grokEnsureLibraryStyles() {
        if (document.getElementById('mossad-lib-filter-style')) return;
        const st = document.createElement('style');
        st.id = 'mossad-lib-filter-style';
        st.textContent = `[data-mossad-lib-hidden="1"] { display: none !important; }`;
        (document.head || document.documentElement).appendChild(st);
    }

    function _grokIsValidLibImg(img) {
        if (!img || !img.isConnected) return false;
        if (img.closest && img.closest('[id^="mossad"]')) return false;
        const src = (img.currentSrc || img.getAttribute('src') || '').toLowerCase();
        if (!src) return false;
        if (src.includes('avatar') || src.includes('profile') || src.includes('pfp') || src.includes('icon') || src.includes('logo') || src.includes('favicon') || src.endsWith('.svg')) {
            return false;
        }
        const w = img.naturalWidth || img.width || 0;
        const h = img.naturalHeight || img.height || 0;
        if (w > 0 && h > 0 && (w < 44 || h < 44)) return false;
        return (w >= 44 && h >= 44) || /assets\.grok\.com|imagine-public|share-images|\/generated\/|blob:|data:image\//.test(src);
    }

    function _grokCountDistinctMedia(el) {
        if (!el || !el.querySelectorAll) return 0;
        const vids = el.querySelectorAll('video').length;
        let validImgs = 0;
        el.querySelectorAll('img').forEach(im => { if (_grokIsValidLibImg(im)) validImgs++; });
        // Если у одной видео-карточки есть и poster <img>, и <video>, считаем это 1 карточкой, только если не несколько <video>/<img>
        if (vids === 1 && validImgs <= 1) return 1;
        return vids + validImgs;
    }

    function _grokIsLargeOrFixedViewer(el) {
        if (!el || !el.getBoundingClientRect) return false;
        try {
            const st = getComputedStyle(el);
            if (st.position === 'fixed') return true;
            const r = el.getBoundingClientRect();
            if (r.width > window.innerWidth * 0.55 && r.height > window.innerHeight * 0.55) return true;
        } catch (_) {}
        return false;
    }

    function _grokFindLibraryCard(mediaEl) {
        if (!mediaEl || !mediaEl.isConnected) return null;
        if (mediaEl.closest && mediaEl.closest('[id^="mossad"], div[role="dialog"], [aria-modal="true"], ' + GROK_FILMSTRIP_SEL)) return null;
        if (_grokIsLargeOrFixedViewer(mediaEl)) return null;

        const explicit = mediaEl.closest ? mediaEl.closest('[role="listitem"], [data-masonry-key], [data-index]') : null;
        if (explicit && !explicit.closest('[id^="mossad"], div[role="dialog"], [aria-modal="true"]') && !_grokIsLargeOrFixedViewer(explicit) && _grokCountDistinctMedia(explicit) <= 1) {
            return explicit;
        }

        let cur = mediaEl.parentElement;
        let best = mediaEl.parentElement;
        for (let depth = 0; depth < 6 && cur && cur !== document.body && cur !== document.documentElement; depth++) {
            const tag = cur.tagName;
            if (tag === 'MAIN' || cur.getAttribute('role') === 'main' || cur.getAttribute('role') === 'list' || cur.getAttribute('role') === 'grid' || cur.getAttribute('role') === 'dialog' || cur.getAttribute('aria-modal') === 'true') {
                break;
            }
            if (_grokIsLargeOrFixedViewer(cur)) break;
            const cnt = _grokCountDistinctMedia(cur);
            if (cnt > 1) break;
            if (cnt === 1) best = cur;
            cur = cur.parentElement;
        }
        if (!best || best === document.body || best === document.documentElement || best.tagName === 'MAIN' || best.getAttribute('role') === 'main' || _grokIsLargeOrFixedViewer(best)) {
            return null;
        }
        return best;
    }

    function _grokFilmstripKeyForEl(el) {
        if (!el) return '';
        const media = el.querySelector && el.querySelector('video, img, source');
        const src = media ? (media.currentSrc || media.src || media.getAttribute('src') || '') : '';
        const u = (typeof grokExtractUuid === 'function' ? grokExtractUuid(src || (el.getAttribute('aria-label') || '') || (el.dataset && (el.dataset.id || el.dataset.uuid)) || '') : '');
        if (u) return u;
        return src ? stripUrlQuery(src) : '';
    }

    function _grokLearnFilmstripDurFromActive() {
        try {
            if (typeof grokGetFilmstripItems !== 'function' || typeof getActiveVideo !== 'function') return;
            const items = grokGetFilmstripItems();
            if (!items.length) return;
            const av = getActiveVideo();
            if (!av) return;
            if (!av.dataset.mossadFsDurHook) {
                av.dataset.mossadFsDurHook = '1';
                av.addEventListener('loadedmetadata', () => grokScheduleLibraryScan(60), { once: true });
                av.addEventListener('durationchange', () => grokScheduleLibraryScan(60), { once: true });
            }
            if (!isFinite(av.duration) || av.duration <= 0) return;
            const dur = grokFormatLibDuration(av.duration);
            if (!dur) return;
            const idx = typeof grokGetActiveFilmstripIndex === 'function' ? grokGetActiveFilmstripIndex() : -1;
            const activeItem = idx >= 0 ? items[idx] : null;
            if (activeItem) {
                activeItem.dataset.mossadDur = dur;
                const k = _grokFilmstripKeyForEl(activeItem) || (typeof grokExtractUuid === 'function' ? grokExtractUuid(location.pathname) : '');
                if (k) _grokFilmstripDurCache.set(k, dur);
            }
        } catch (_) {}
    }

    function _grokExtractCardVideoDuration(card) {
        if (!card) return '';
        if (card.dataset && card.dataset.mossadDur) return card.dataset.mossadDur;
        const k = _grokFilmstripKeyForEl(card);
        if (k && _grokFilmstripDurCache.has(k)) return _grokFilmstripDurCache.get(k);
        const vids = card.querySelectorAll('video');
        for (const v of vids) {
            if (isFinite(v.duration) && v.duration > 0) {
                const dur = grokFormatLibDuration(v.duration);
                if (dur) {
                    if (card.dataset) card.dataset.mossadDur = dur;
                    if (k) _grokFilmstripDurCache.set(k, dur);
                    return dur;
                }
            }
            if (!v.dataset.mossadDurHook) {
                v.dataset.mossadDurHook = '1';
                v.addEventListener('loadedmetadata', () => grokScheduleLibraryScan(50), { once: true });
                v.addEventListener('durationchange', () => grokScheduleLibraryScan(50), { once: true });
            }
        }
        const candidates = card.querySelectorAll('span.tabular-nums, time, [aria-label]');
        for (const el of candidates) {
            if (el.closest && el.closest('[data-mossad-lib-badge="1"]')) continue;
            const txt = (el.textContent || '').trim();
            const m = txt.match(/^\d{1,2}:\d{2}(?::\d{2})?$/);
            if (m) return m[0];
            const aria = (el.getAttribute('aria-label') || '').trim();
            const ma = aria.match(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/);
            if (ma) return ma[1];
        }
        return '';
    }

    function _grokFilmstripHasNativePlayIcon(el) {
        if (!el || !el.querySelectorAll) return false;
        const svgs = el.querySelectorAll('svg');
        for (const s of svgs) {
            if (s.closest && s.closest('[data-mossad-lib-badge="1"]')) continue;
            const p = s.querySelector('path, polygon');
            if (!p) continue;
            const d = (p.getAttribute('d') || '').toLowerCase();
            const aria = (el.getAttribute('aria-label') || '').toLowerCase();
            if (aria.includes('video') || aria.includes('видео') || p.tagName === 'POLYGON' || /^m\s*[0-9.,\s]+l/i.test(d)) {
                return true;
            }
        }
        return false;
    }

    function grokClassifyLibraryCard(card) {
        if (!card || !card.querySelector) return null;
        if (card.dataset && card.dataset.mossadDur) return 'video';
        const k = _grokFilmstripKeyForEl(card);
        if (k && _grokFilmstripDurCache.has(k)) return 'video';
        if (card.querySelector('video, source[type^="video"]')) return 'video';
        const imgs = Array.from(card.querySelectorAll('img')).filter(_grokIsValidLibImg);
        if (imgs.some(im => /\.(?:mp4|webm|mov)|generated_video/i.test(im.currentSrc || im.src || ''))) return 'video';
        if (card.querySelector('span.tabular-nums')) {
            const txt = (card.querySelector('span.tabular-nums').textContent || '').trim();
            if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(txt)) return 'video';
        }
        const isFilmstrip = Boolean((card.matches && card.matches(GROK_FILMSTRIP_SEL)) || (card.closest && card.closest(GROK_FILMSTRIP_SEL)));
        if (isFilmstrip) {
            const aria = (card.getAttribute('aria-label') || '').toLowerCase();
            if (aria.includes('video') || aria.includes('видео') || _grokFilmstripHasNativePlayIcon(card)) return 'video';
        }
        if (imgs.length > 0) return 'photo';
        return null;
    }

    function _grokUpdateCardBadge(card, type) {
        const existing = card.querySelector('[data-mossad-lib-badge="1"]');
        const isFilmstrip = Boolean((card.matches && card.matches(GROK_FILMSTRIP_SEL)) || (card.closest && card.closest(GROK_FILMSTRIP_SEL)));
        const isMainViewer = !!(card.closest && card.closest('div[role="dialog"], [aria-modal="true"]') && !isFilmstrip);
        if (type !== 'video' || isMainViewer) {
            if (existing) existing.remove();
            return;
        }

        // Если нативной плашки длительности уже нет в карточке или хотим нашу единую в правом нижнем углу:
        const dur = _grokExtractCardVideoDuration(card);
        if (!dur && isFilmstrip && _grokFilmstripHasNativePlayIcon(card)) {
            if (existing) existing.remove();
            return;
        }
        const nextState = dur ? (`dur:${dur}`) : (isFilmstrip ? 'play:fs' : 'play:card');
        if (existing && existing.dataset && existing.dataset.mossadBadgeState === nextState) {
            return;
        }
        try {
            if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
        } catch (_) {
            if (!card.style.position) card.style.position = 'relative';
        }

        const badge = existing || document.createElement('div');
        badge.setAttribute('data-mossad-lib-badge', '1');
        badge.className = 'mossad-lib-badge';
        badge.dataset.mossadBadgeState = nextState;

        if (dur) {
            badge.textContent = dur;
            badge.style.cssText = isFilmstrip ? [
                'position:absolute',
                'right:3px',
                'bottom:3px',
                'padding:1px 4px',
                'border-radius:4px',
                'background:rgba(15,23,42,0.82)',
                'color:#ffffff',
                'font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
                'font-weight:700',
                'font-size:calc(10px * var(--mossad-ui-zoom, 1))',
                'line-height:1.1',
                'letter-spacing:0.01em',
                'box-shadow:0 1px 4px rgba(0,0,0,0.45)',
                'pointer-events:none',
                'z-index:5',
                'user-select:none'
            ].join(';') : [
                'position:absolute',
                'right:6px',
                'bottom:6px',
                'padding:2px 6px',
                'border-radius:6px',
                'background:rgba(15,23,42,0.78)',
                'color:#ffffff',
                'font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
                'font-weight:700',
                'font-size:calc(13px * var(--mossad-ui-zoom, 1))',
                'line-height:1.15',
                'letter-spacing:0.02em',
                'box-shadow:0 2px 6px rgba(0,0,0,0.45)',
                'pointer-events:none',
                'z-index:5',
                'user-select:none'
            ].join(';');
        } else {
            const sz = isFilmstrip ? '16px' : '26px';
            const off = isFilmstrip ? '3px' : '6px';
            badge.innerHTML = '<svg viewBox="0 0 24 24" style="width:58%;height:58%;fill:currentColor;margin-left:8%;" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
            badge.style.cssText = [
                'position:absolute',
                `right:${off}`,
                `bottom:${off}`,
                `width:calc(${sz} * var(--mossad-ui-zoom, 1))`,
                `height:calc(${sz} * var(--mossad-ui-zoom, 1))`,
                'border-radius:9999px',
                'background:rgba(15,23,42,0.58)',
                'border:1px solid rgba(255,255,255,0.38)',
                'color:rgba(255,255,255,0.92)',
                'display:flex',
                'align-items:center',
                'justify-content:center',
                'box-shadow:0 2px 6px rgba(0,0,0,0.4)',
                'pointer-events:none',
                'z-index:5',
                'user-select:none'
            ].join(';');
        }

        if (!existing) card.appendChild(badge);
    }

    function _grokCollectLibraryCardEntries() {
        const seen = new Set();
        const entries = [];
        const nodes = document.querySelectorAll('video, img');
        for (const el of nodes) {
            if (el.closest && el.closest('[id^="mossad"]')) continue;
            if (el.tagName === 'IMG' && !_grokIsValidLibImg(el)) continue;
            const card = _grokFindLibraryCard(el);
            if (!card || seen.has(card)) continue;
            seen.add(card);
            const type = grokClassifyLibraryCard(card);
            if (type) entries.push({ card, type });
        }
        return entries;
    }

    function grokApplyLibraryFilterAndBadges() {
        if (rootDomain !== 'grok.com' || _grokLibIsApplying) return;
        _grokLibIsApplying = true;
        try {
            _grokLearnFilmstripDurFromActive();
            const inMediaView = isGrokLibraryMediaView();
            const fsItems = (typeof grokGetFilmstripItems === 'function') ? grokGetFilmstripItems() : [];
            const fsSet = new Set(fsItems);

            if (!inMediaView) {
                document.querySelectorAll('[data-mossad-lib-hidden="1"]').forEach(el => {
                    el.removeAttribute('data-mossad-lib-hidden');
                    if (el.dataset) delete el.dataset.mossadLibHidden;
                });
                document.querySelectorAll('[data-mossad-lib-badge="1"]').forEach(el => {
                    if (!el.closest || !el.closest(GROK_FILMSTRIP_SEL)) el.remove();
                });
                for (const fsEl of fsItems) {
                    if (fsEl.closest && fsEl.closest('[id^="mossad"]')) continue;
                    const ftype = grokClassifyLibraryCard(fsEl);
                    _grokUpdateCardBadge(fsEl, ftype);
                }
                return;
            }

            _grokEnsureLibraryStyles();
            const mode = grokGetLibraryFilter();
            const entries = _grokCollectLibraryCardEntries();
            const openViewer = _grokHasOpenViewer();
            for (const { card, type } of entries) {
                _grokUpdateCardBadge(card, type);
                const show = (mode === 'all') || (mode === type);
                const wasHidden = card.getAttribute('data-mossad-lib-hidden') === '1';
                if (show) {
                    if (wasHidden) {
                        card.removeAttribute('data-mossad-lib-hidden');
                        if (card.dataset) delete card.dataset.mossadLibHidden;
                    }
                } else {
                    if (!wasHidden) {
                        card.setAttribute('data-mossad-lib-hidden', '1');
                        if (card.dataset) card.dataset.mossadLibHidden = '1';
                    }
                    card.querySelectorAll('video').forEach(v => {
                        if (!v.paused) { try { v.pause(); } catch (_) {} }
                    });
                }
            }
            if (openViewer) {
                document.querySelectorAll('video').forEach(v => {
                    if (!v.isConnected || v.paused) return;
                    if (v.closest && (v.closest('div[role="dialog"], [aria-modal="true"]') || v.closest('[id^="mossad"]'))) return;
                    try { v.pause(); } catch (_) {}
                });
            }
            for (const fsEl of fsItems) {
                if (fsEl.closest && fsEl.closest('[id^="mossad"]')) continue;
                if (entries.some(e => e.card === fsEl) || !fsSet.has(fsEl)) continue;
                const ftype = grokClassifyLibraryCard(fsEl);
                _grokUpdateCardBadge(fsEl, ftype);
            }
        } finally {
            try { if (_grokLibObserver && _grokLibObserver.takeRecords) _grokLibObserver.takeRecords(); } catch (_) {}
            _grokLibIsApplying = false;
        }
    }
    window.grokApplyLibraryFilterAndBadges = grokApplyLibraryFilterAndBadges;

    function grokScheduleLibraryScan(delayMs = 120) {
        if (rootDomain !== 'grok.com') return;
        if (_grokLibScanTimer) clearTimeout(_grokLibScanTimer);
        _grokLibScanTimer = setTimeout(() => {
            _grokLibScanTimer = null;
            grokApplyLibraryFilterAndBadges();
        }, delayMs);
    }

    function grokScheduleLibraryFilterApply(delayMs = 500) {
        if (_grokLibFilterTimer) clearTimeout(_grokLibFilterTimer);
        _grokLibFilterTimer = setTimeout(() => {
            _grokLibFilterTimer = null;
            grokApplyLibraryFilterAndBadges();
        }, delayMs);
    }
    window.grokScheduleLibraryFilterApply = grokScheduleLibraryFilterApply;

    function grokSetLibraryFilter(mode, applyDelayMs = 500) {
        const next = GROK_LIB_FILTER_MODES.includes(mode) ? mode : 'all';
        if (typeof config !== 'undefined' && config) {
            config.grokLibraryFilter = next;
            if (typeof Settings !== 'undefined' && Settings.saveQuiet) Settings.saveQuiet();
        }
        grokScheduleLibraryFilterApply(applyDelayMs);
        return next;
    }
    window.grokSetLibraryFilter = grokSetLibraryFilter;

    function _grokFindActiveLibraryEntryIndex(entries) {
        const activeMedia = (typeof getGrokMedia === 'function') ? getGrokMedia() : null;
        const activeUrl = activeMedia && activeMedia.url ? stripUrlQuery(activeMedia.url) : '';
        const activeUuid = (activeUrl && typeof grokExtractUuid === 'function') ? grokExtractUuid(activeUrl) : '';
        for (let i = 0; i < entries.length; i++) {
            const c = entries[i].card;
            if (c.getAttribute('aria-current') === 'true' || c.getAttribute('aria-selected') === 'true' || c.getAttribute('data-active') === 'true') {
                return i;
            }
            if (activeUrl) {
                const mediaEls = c.querySelectorAll('video, source, img, a[href]');
                for (const m of mediaEls) {
                    const u = m.currentSrc || m.src || m.getAttribute('src') || m.getAttribute('href') || '';
                    if (!u) continue;
                    if (activeUuid && typeof grokExtractUuid === 'function' && grokExtractUuid(u) === activeUuid) return i;
                    if (stripUrlQuery(u) === activeUrl) return i;
                }
            }
        }
        return -1;
    }

    function _grokAutoSkipHiddenLibrarySlide(dir, prevMediaKey, attempt = 1) {
        if (_grokLibSkipTimer) { clearTimeout(_grokLibSkipTimer); _grokLibSkipTimer = null; }
        if (attempt > 25 || !isGrokLibraryMediaView()) return;
        const mode = grokGetLibraryFilter();
        if (mode === 'all') return;
        _grokLibSkipTimer = setTimeout(() => {
            _grokLibSkipTimer = null;
            if (!isGrokLibraryMediaView()) return;
            const curMedia = (typeof getGrokMedia === 'function') ? getGrokMedia() : null;
            if (!curMedia || !curMedia.url) return;
            const curKey = `${curMedia.type}:${curMedia.url}`;
            if (curMedia.type && curMedia.type !== mode) {
                if (attempt > 2 && curKey === prevMediaKey) return; // упёрлись в край ленты
                const navBtn = (typeof findGrokNavButton === 'function') ? findGrokNavButton(dir) : null;
                if (navBtn) {
                    try { navBtn.click(); } catch (_) {}
                } else if (typeof sendDpadKeyEvent === 'function' && typeof getArrowKey === 'function') {
                    sendDpadKeyEvent(getArrowKey(dir));
                }
                _grokAutoSkipHiddenLibrarySlide(dir, curKey, attempt + 1);
            }
        }, 180);
    }

    function grokLibraryHandleViewerArrow(e) {
        if (!isGrokLibraryMediaView()) return false;
        const dir = e.key === 'ArrowDown' ? 'down' : 'up';
        const viewer = _grokHasOpenViewer();
        const nav = findGrokNavButton(dir, viewer || document);
        if (!nav && !viewer?.querySelector('video, img')) return false;

        if (grokGetLibraryFilter() !== 'all') return grokLibraryStepFiltered(dir, false);
        if (nav) {
            nav.click();
            return true;
        }

        const active = document.activeElement;
        if (viewer.contains(active) && !active.matches('input[type="range"]') && !grokIsFocusTrappedInPlayer()) return false;
        if (grokStepFilmstrip(dir === 'down', viewer)) return true;

        if (!viewer.hasAttribute('tabindex')) viewer.tabIndex = -1;
        viewer.focus({ preventScroll: true });
        const keyCode = e.key === 'ArrowDown' ? 40 : 38;
        const step = new KeyboardEvent('keydown', {
            key: e.key, code: e.key, keyCode, which: keyCode,
            bubbles: true, cancelable: true, composed: true, repeat: e.repeat
        });
        step.__mossadLibraryArrow = true;
        viewer.dispatchEvent(step);
        return true;
    }

    function grokLibraryStepFiltered(dir = 'down', isSlideshow = false) {
        if (!isGrokLibraryMediaView()) return false;
        const mode = grokGetLibraryFilter();
        const isFwd = (dir === 'down' || dir === 'right');
        const openViewer = _grokHasOpenViewer();
        const viewerNavBtn = (typeof findGrokNavButton === 'function') ? findGrokNavButton(dir, openViewer || document) : null;

        // Если открыт модальный просмотрщик — не кликаем по фоновым карточкам под оверлеем Radix (ломает pointer-events).
        if (mode !== 'all' && !openViewer && !viewerNavBtn) {
            grokApplyLibraryFilterAndBadges();
            const visibleEntries = _grokCollectLibraryCardEntries().filter(e => e.type === mode && e.card.getAttribute('data-mossad-lib-hidden') !== '1');
            let activeIdx = _grokFindActiveLibraryEntryIndex(visibleEntries);
            if (activeIdx === -1 && isSlideshow && visibleEntries.length > 0) {
                activeIdx = isFwd ? -1 : visibleEntries.length;
            }
            if (visibleEntries.length > 0 && (activeIdx !== -1 || isSlideshow)) {
                let nextIdx = isFwd ? activeIdx + 1 : activeIdx - 1;
                if (isSlideshow && typeof config !== 'undefined' && config && config.loopFeed) {
                    if (nextIdx >= visibleEntries.length) nextIdx = 0;
                    if (nextIdx < 0) nextIdx = visibleEntries.length - 1;
                }
                if (nextIdx >= 0 && nextIdx < visibleEntries.length) {
                    const targetCard = visibleEntries[nextIdx].card;
                    const clickTarget = targetCard.querySelector('a[href]') || targetCard.querySelector('video, img') || targetCard;
                    try { if (targetCard.scrollIntoView) targetCard.scrollIntoView({ block: 'nearest' }); } catch (_) {}
                    try { clickTarget.click(); } catch (_) {}
                    return true;
                }
                return false;
            }
        }

        const prevMedia = (typeof getGrokMedia === 'function') ? getGrokMedia() : null;
        const prevKey = prevMedia && prevMedia.url ? `${prevMedia.type}:${prevMedia.url}` : '';
        if (viewerNavBtn) {
            try { viewerNavBtn.click(); } catch (_) {}
        } else if (typeof sendDpadKeyEvent === 'function' && typeof getArrowKey === 'function') {
            sendDpadKeyEvent(getArrowKey(dir));
        }
        if (mode !== 'all') {
            _grokAutoSkipHiddenLibrarySlide(dir, prevKey, 1);
        }
        return true;
    }
    window.grokLibraryStepFiltered = grokLibraryStepFiltered;

    function _grokIsOwnMutationNode(node) {
        if (!node || node.nodeType !== 1) return false;
        if (node.id && node.id.startsWith('mossad')) return true;
        if (node.getAttribute && node.getAttribute('data-mossad-lib-badge') === '1') return true;
        return !!(node.closest && node.closest('[id^="mossad"], [data-mossad-lib-badge="1"]'));
    }

    if (rootDomain === 'grok.com' && typeof document !== 'undefined') {
        const initLibObserver = () => {
            if (_grokLibObserver) return;
            const target = document.body || document.documentElement;
            if (!target || typeof MutationObserver !== 'function') return;
            _grokLibObserver = new MutationObserver((mutations) => {
                if (_grokLibIsApplying) return;
                const hasFs = (typeof grokGetFilmstripItems === 'function') && grokGetFilmstripItems().length > 0;
                if (!isGrokLibraryMediaView() && !hasFs) return;
                for (const m of mutations) {
                    if (_grokIsOwnMutationNode(m.target)) continue;
                    const added = m.addedNodes ? Array.from(m.addedNodes) : [];
                    const removed = m.removedNodes ? Array.from(m.removedNodes) : [];
                    if ((added.length || removed.length) && added.every(_grokIsOwnMutationNode) && removed.every(_grokIsOwnMutationNode)) {
                        continue;
                    }
                    grokScheduleLibraryScan(140);
                    break;
                }
            });
            _grokLibObserver.observe(target, { childList: true, subtree: true });
            grokScheduleLibraryScan(200);
        };
        if (document.body) initLibObserver();
        else document.addEventListener('DOMContentLoaded', initLibObserver, { once: true });
        window.addEventListener('popstate', () => grokScheduleLibraryScan(150));
    }

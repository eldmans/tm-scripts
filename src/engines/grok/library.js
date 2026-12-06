    // ============================================================
    // GROK ENGINE: Library Video Badges (Duration / ▶) & 3-Mode Filter
    // ============================================================

    const GROK_LIB_FILTER_MODES = ['all', 'video', 'photo'];
    const GROK_LIB_NON_MEDIA_PATH_RE = /^\/library\/(?:files|docs|documents|chat|chats|conversations|projects)(?:\/|$)/i;
    const GROK_LIB_NON_MEDIA_TAB_RE = /^(?:files|файлы|documents|документы|chats|чаты|projects|проекты)$/i;
    let _grokLibFilterTimer = null;
    let _grokLibScanTimer = null;
    let _grokLibObserver = null;
    let _grokLibSkipTimer = null;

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

    function _grokFindLibraryCard(mediaEl) {
        if (!mediaEl || !mediaEl.isConnected) return null;
        if (mediaEl.closest && mediaEl.closest('[id^="mossad"]')) return null;

        // Если внутри открытого диалога/просмотрщика: игнорируем основной крупный плеер/фото без соседних миниатюр
        const dlg = mediaEl.closest ? mediaEl.closest('div[role="dialog"], [aria-modal="true"]') : null;
        if (dlg) {
            const rect = mediaEl.getBoundingClientRect ? mediaEl.getBoundingClientRect() : { width: 0, height: 0 };
            const isFilmstrip = !!(mediaEl.closest && mediaEl.closest(GROK_FILMSTRIP_SEL));
            if (!isFilmstrip && rect.width > 300 && rect.height > 300) {
                return null;
            }
        }

        const explicit = mediaEl.closest ? mediaEl.closest('[role="listitem"], [data-masonry-key], [data-index], [data-filmstrip-item="true"]') : null;
        if (explicit && !explicit.closest('[id^="mossad"]') && _grokCountDistinctMedia(explicit) <= 1) {
            return explicit;
        }

        let cur = mediaEl.parentElement;
        let best = mediaEl.parentElement;
        for (let depth = 0; depth < 6 && cur && cur !== document.body && cur !== document.documentElement; depth++) {
            const tag = cur.tagName;
            if (tag === 'MAIN' || cur.getAttribute('role') === 'main' || cur.getAttribute('role') === 'list' || cur.getAttribute('role') === 'grid') {
                break;
            }
            const cnt = _grokCountDistinctMedia(cur);
            if (cnt > 1) break;
            if (cnt === 1) best = cur;
            cur = cur.parentElement;
        }
        return best;
    }

    function _grokExtractCardVideoDuration(card) {
        if (!card) return '';
        const vids = card.querySelectorAll('video');
        for (const v of vids) {
            if (isFinite(v.duration) && v.duration > 0) {
                return grokFormatLibDuration(v.duration);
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

    function grokClassifyLibraryCard(card) {
        if (!card || !card.querySelector) return null;
        if (card.querySelector('video, source[type^="video"]')) return 'video';
        const imgs = Array.from(card.querySelectorAll('img')).filter(_grokIsValidLibImg);
        if (imgs.some(im => /\.(?:mp4|webm|mov)(?:[?#]|$)/i.test(im.currentSrc || im.src || ''))) return 'video';
        if (card.querySelector('span.tabular-nums')) {
            const txt = (card.querySelector('span.tabular-nums').textContent || '').trim();
            if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(txt)) return 'video';
        }
        if (imgs.length > 0) return 'photo';
        return null;
    }

    function _grokUpdateCardBadge(card, type) {
        const existing = card.querySelector('[data-mossad-lib-badge="1"]');
        const isMainViewer = !!(card.closest && card.closest('div[role="dialog"], [aria-modal="true"]') && !card.closest(GROK_FILMSTRIP_SEL));
        if (type !== 'video' || isMainViewer) {
            if (existing) existing.remove();
            return;
        }

        // Если нативной плашки длительности уже нет в карточке или хотим нашу единую в правом нижнем углу:
        const dur = _grokExtractCardVideoDuration(card);
        try {
            if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
        } catch (_) {
            if (!card.style.position) card.style.position = 'relative';
        }

        const badge = existing || document.createElement('div');
        badge.setAttribute('data-mossad-lib-badge', '1');
        badge.className = 'mossad-lib-badge';

        if (dur) {
            badge.textContent = dur;
            badge.style.cssText = [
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
            badge.innerHTML = '<svg viewBox="0 0 24 24" style="width:58%;height:58%;fill:currentColor;margin-left:8%;" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
            badge.style.cssText = [
                'position:absolute',
                'right:6px',
                'bottom:6px',
                'width:calc(26px * var(--mossad-ui-zoom, 1))',
                'height:calc(26px * var(--mossad-ui-zoom, 1))',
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
        if (rootDomain !== 'grok.com') return;
        const inMediaView = isGrokLibraryMediaView();
        if (!inMediaView) {
            document.querySelectorAll('[data-mossad-lib-hidden="1"]').forEach(el => {
                el.removeAttribute('data-mossad-lib-hidden');
                if (el.dataset) delete el.dataset.mossadLibHidden;
            });
            document.querySelectorAll('[data-mossad-lib-badge="1"]').forEach(el => el.remove());
            return;
        }

        _grokEnsureLibraryStyles();
        const mode = grokGetLibraryFilter();
        const entries = _grokCollectLibraryCardEntries();
        for (const { card, type } of entries) {
            _grokUpdateCardBadge(card, type);
            const show = (mode === 'all') || (mode === type);
            if (show) {
                card.removeAttribute('data-mossad-lib-hidden');
                if (card.dataset) delete card.dataset.mossadLibHidden;
            } else {
                card.setAttribute('data-mossad-lib-hidden', '1');
                if (card.dataset) card.dataset.mossadLibHidden = '1';
            }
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
        for (let i = 0; i < entries.length; i++) {
            const c = entries[i].card;
            if (c.getAttribute('aria-current') === 'true' || c.getAttribute('aria-selected') === 'true' || c.getAttribute('data-active') === 'true') {
                return i;
            }
            if (activeUrl) {
                const mediaEls = c.querySelectorAll('video, source, img, a[href]');
                for (const m of mediaEls) {
                    const u = m.currentSrc || m.src || m.getAttribute('src') || m.getAttribute('href') || '';
                    if (u && stripUrlQuery(u) === activeUrl) return i;
                }
            }
        }
        return -1;
    }

    function _grokAutoSkipHiddenLibrarySlide(dir, prevMediaKey, attempt = 1) {
        if (_grokLibSkipTimer) { clearTimeout(_grokLibSkipTimer); _grokLibSkipTimer = null; }
        if (attempt > 12 || !isGrokLibraryMediaView()) return;
        const mode = grokGetLibraryFilter();
        if (mode === 'all') return;
        _grokLibSkipTimer = setTimeout(() => {
            _grokLibSkipTimer = null;
            if (!isGrokLibraryMediaView()) return;
            const curMedia = (typeof getGrokMedia === 'function') ? getGrokMedia() : null;
            if (!curMedia || !curMedia.url) return;
            const curKey = `${curMedia.type}:${curMedia.url}`;
            if (curMedia.type && curMedia.type !== mode) {
                if (attempt > 1 && curKey === prevMediaKey) return; // упёрлись в край ленты
                const navBtn = (typeof findGrokNavButton === 'function') ? findGrokNavButton(dir) : null;
                if (navBtn && typeof triggerClick === 'function') triggerClick(navBtn, `Grok Library Filter Skip (${dir})`);
                else if (typeof sendDpadKeyEvent === 'function' && typeof getArrowKey === 'function') sendDpadKeyEvent(getArrowKey(dir));
                _grokAutoSkipHiddenLibrarySlide(dir, curKey, attempt + 1);
            }
        }, 180);
    }

    function grokLibraryStepFiltered(dir = 'down', isSlideshow = false) {
        if (!isGrokLibraryMediaView()) return false;
        const mode = grokGetLibraryFilter();
        const isFwd = (dir === 'down' || dir === 'right');

        if (mode !== 'all') {
            grokApplyLibraryFilterAndBadges();
            const visibleEntries = _grokCollectLibraryCardEntries().filter(e => e.type === mode && e.card.getAttribute('data-mossad-lib-hidden') !== '1');
            const activeIdx = _grokFindActiveLibraryEntryIndex(visibleEntries);
            if (activeIdx !== -1 && visibleEntries.length > 0) {
                let nextIdx = isFwd ? activeIdx + 1 : activeIdx - 1;
                if (isSlideshow && typeof config !== 'undefined' && config && config.loopFeed) {
                    if (nextIdx >= visibleEntries.length) nextIdx = 0;
                    if (nextIdx < 0) nextIdx = visibleEntries.length - 1;
                }
                if (nextIdx >= 0 && nextIdx < visibleEntries.length) {
                    const targetCard = visibleEntries[nextIdx].card;
                    const clickTarget = targetCard.querySelector('a[href], button, [role="button"]') || targetCard;
                    if (typeof triggerClick === 'function') triggerClick(clickTarget, `Grok Library Filtered (${dir})`);
                    else clickTarget.click();
                    return true;
                }
                return false;
            }
        }

        const prevMedia = (typeof getGrokMedia === 'function') ? getGrokMedia() : null;
        const prevKey = prevMedia && prevMedia.url ? `${prevMedia.type}:${prevMedia.url}` : '';
        const navBtn = (typeof findGrokNavButton === 'function') ? findGrokNavButton(dir) : null;
        if (navBtn && typeof triggerClick === 'function') {
            triggerClick(navBtn, `Grok Library Nav (${dir})`);
        } else if (typeof sendDpadKeyEvent === 'function' && typeof getArrowKey === 'function') {
            sendDpadKeyEvent(getArrowKey(dir));
        }
        if (mode !== 'all') {
            _grokAutoSkipHiddenLibrarySlide(dir, prevKey, 1);
        }
        return true;
    }
    window.grokLibraryStepFiltered = grokLibraryStepFiltered;

    if (rootDomain === 'grok.com' && typeof document !== 'undefined') {
        const initLibObserver = () => {
            if (_grokLibObserver) return;
            const target = document.body || document.documentElement;
            if (!target || typeof MutationObserver !== 'function') return;
            _grokLibObserver = new MutationObserver((mutations) => {
                if (!isGrokLibraryMediaView()) return;
                for (const m of mutations) {
                    if (m.target && m.target.closest && m.target.closest('[id^="mossad"]')) continue;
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

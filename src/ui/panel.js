    // ============================================
    // WIDGET UI
    // ============================================
    window.widgetState = sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true'
        ? (sessionStorage.getItem(SESSION_STATE_KEY) || 'bar')
        : 'hidden';

    function formatTime(secs) {
        if (isNaN(secs)) return '--:--';
        const h = Math.floor(secs / 3600);
        const m = Math.floor((secs % 3600) / 60);
        const s = Math.floor(secs % 60);
        if (h > 0) return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }

    function initWidget() {
        let hudRow, panel;
        const container = document.createElement('div');
        container.id = 'mossad-widget-container';

        let savedPos = null;
        try {
            savedPos = JSON.parse(localStorage.getItem('mossad_widget_pos'));
        } catch(e) {}

        const defTop = isGrokSavedPage() ? '72px' : '20px';
        const initTop = (savedPos && savedPos.top) ? savedPos.top : defTop;
        const initLeft = (savedPos && savedPos.left) ? savedPos.left : null;
        const initRight = (savedPos && savedPos.right && savedPos.right !== 'auto') ? savedPos.right : null;

        container.style.cssText = `
            position: fixed;
            top: ${initTop};
            ${initRight ? `right: ${initRight}; left: auto;` : initLeft ? `left: ${initLeft}; right: auto;` : 'right: 20px;'}
            z-index: 999998;
            font-family: system-ui, -apple-system, sans-serif; color: #e5e7eb; user-select: none;
            display: flex; flex-direction: column; gap: 4px; pointer-events: none;
            width: fit-content; max-width: calc(100vw - 40px); box-sizing: border-box; align-items: stretch;
        `;

        window.applyWidgetZoom = function() {
            const z = (typeof config !== 'undefined' && config.widgetZoom) ? config.widgetZoom : 1.0;
            container.style.transform = `scale(${z})`;
            const isRight = container.style.right && container.style.right !== 'auto';
            container.style.transformOrigin = isRight ? 'top right' : 'top left';
            try { document.documentElement.style.setProperty('--mossad-ui-zoom', String(z)); } catch (_) {}
            const pillsWrap = document.getElementById('mossad-grok-pills-wrap');
            if (pillsWrap) {
                if (pillsWrap.style.left === '50%') {
                    pillsWrap.style.transform = `translateX(-50%) scale(${z})`;
                    pillsWrap.style.transformOrigin = 'top center';
                } else {
                    pillsWrap.style.transform = `scale(${z})`;
                    pillsWrap.style.transformOrigin = 'top left';
                }
            }
        };
        window.applyWidgetZoom();

        window.snapWidgetToCorner = function() {
            const vw = Math.max(240, window.innerWidth || document.documentElement.clientWidth || 1024);
            const vh = Math.max(200, window.innerHeight || document.documentElement.clientHeight || 768);
            const pad = 8;
            let nextTop = pad;

            if (typeof mossadSetPillsPos === 'function') mossadSetPillsPos(null);
            const pillsWrap = document.getElementById('mossad-grok-pills-wrap');
            if (pillsWrap && pillsWrap.style.display !== 'none') {
                pillsWrap.style.maxWidth = `${vw - pad * 2}px`;
                pillsWrap.style.right = 'auto';
                if (vw < 640) {
                    pillsWrap.style.left = `${pad}px`;
                    pillsWrap.style.top = `${nextTop}px`;
                    pillsWrap.style.transform = 'none';
                    pillsWrap.style.transformOrigin = 'top left';
                    pillsWrap.style.flexWrap = 'wrap';
                } else {
                    pillsWrap.style.left = '50%';
                    pillsWrap.style.top = `${nextTop}px`;
                    pillsWrap.style.transform = 'translateX(-50%)';
                    pillsWrap.style.transformOrigin = 'top center';
                }
                const pr = pillsWrap.getBoundingClientRect();
                if (pr.width > vw - pad * 2 || pr.left < pad || pr.right > vw - pad) {
                    pillsWrap.style.left = `${pad}px`;
                    pillsWrap.style.transform = 'none';
                    pillsWrap.style.transformOrigin = 'top left';
                    pillsWrap.style.flexWrap = 'wrap';
                }
                nextTop = Math.min(vh - 60, Math.round(pillsWrap.getBoundingClientRect().bottom + 6));
            }

            const topVal = Math.max(nextTop, isGrokSavedPage() ? 72 : 12);
            const clampedTop = Math.min(Math.max(pad, topVal), Math.max(pad, vh - 60));
            container.style.left = `${pad}px`;
            container.style.top = `${clampedTop}px`;
            container.style.right = 'auto';
            container.style.maxWidth = `${vw - pad * 2}px`;
            try {
                localStorage.setItem('mossad_widget_pos', JSON.stringify({ left: `${pad}px`, top: `${clampedTop}px`, right: 'auto' }));
            } catch(err) {}

            let stackTop = Math.min(vh - 48, Math.round(container.getBoundingClientRect().bottom + 6) || (clampedTop + 44));
            ['mossad-grok-quota-pill', 'mossad-watch-pill', 'mossad-playlist-panel'].forEach(id => {
                const el = document.getElementById(id);
                if (!el || el.style.display === 'none') return;
                el.style.right = 'auto';
                el.style.maxWidth = `${vw - pad * 2}px`;
                const r = el.getBoundingClientRect();
                const outOfBounds = r.right > vw - pad || r.left < pad || r.bottom > vh - pad || r.top < pad || vw < 640;
                if (outOfBounds) {
                    const useTop = Math.min(Math.max(pad, stackTop), Math.max(pad, vh - Math.min(r.height || 36, vh - pad * 2) - pad));
                    el.style.left = `${pad}px`;
                    el.style.top = `${useTop}px`;
                    el.style.transform = 'none';
                    stackTop = Math.min(vh - 40, useTop + (r.height || 36) + 6);
                }
            });

            if (typeof window.applyWidgetZoom === 'function') window.applyWidgetZoom();
            showToast('📍 Widgets aligned to window (F8)');
        };

        window.makeWidgetDraggable = function(handleEl) {
            if (!handleEl) return;
            handleEl.style.cursor = 'grab';
            handleEl.addEventListener('mousedown', (e) => {
                if (e.target.closest('button, input, select, label, a')) return;
                e.preventDefault();
                handleEl.style.cursor = 'grabbing';
                const rect = container.getBoundingClientRect();
                const shiftX = e.clientX - rect.left;
                const shiftY = e.clientY - rect.top;

                function onMouseMove(moveEvent) {
                    let newLeft = moveEvent.clientX - shiftX;
                    let newTop = moveEvent.clientY - shiftY;
                    newLeft = Math.max(0, Math.min(window.innerWidth - rect.width, newLeft));
                    newTop = Math.max(0, Math.min(window.innerHeight - rect.height, newTop));
                    container.style.left = newLeft + 'px';
                    container.style.top = newTop + 'px';
                    container.style.right = 'auto';
                }

                function onMouseUp() {
                    handleEl.style.cursor = 'grab';
                    document.removeEventListener('mousemove', onMouseMove);
                    document.removeEventListener('mouseup', onMouseUp);
                    try {
                        localStorage.setItem('mossad_widget_pos', JSON.stringify({
                            left: container.style.left,
                            top: container.style.top
                        }));
                    } catch(err) {}
                }

                document.addEventListener('mousemove', onMouseMove);
                document.addEventListener('mouseup', onMouseUp);
            });
        };

        // TOP BAR
        const topBar = document.createElement('div');
        topBar.id = 'mossad-top-bar';
        topBar.style.cssText = `
            background: rgba(20, 20, 20, 0.7); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 12px; padding: 5px 8px;
            display: flex; align-items: center; gap: 6px; box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            transition: all 0.3s ease; cursor: grab; pointer-events: auto; width: 100%; box-sizing: border-box;
        `;
        window.makeWidgetDraggable(topBar);
        
        // Кнопка скрытия/показа овалов (квота, счётчик и слушатель): ◀ / ▶
        let _pillsHidden = (typeof mossadGetPillsHidden === 'function')
            ? mossadGetPillsHidden()
            : (sessionStorage.getItem('mossad_grok_pills_hidden') === 'true');
        const btnTogglePills = document.createElement('button');
        btnTogglePills.id = 'mossad-btn-toggle-pills';
        btnTogglePills.textContent = _pillsHidden ? '▶' : '◀';
        btnTogglePills.title = 'Скрыть / показать верхние плашки (квота, история, слушатель)';
        const syncTogglePillsStyle = (hover = false) => {
            btnTogglePills.textContent = _pillsHidden ? '▶' : '◀';
            btnTogglePills.style.cssText = `background: ${_pillsHidden ? 'rgba(37,99,235,0.34)' : 'rgba(30,58,138,0.28)'}; border: 1px solid ${hover || _pillsHidden ? 'rgba(56,189,248,0.75)' : 'rgba(147,197,253,0.45)'}; border-radius: 9999px; color: ${hover ? '#38bdf8' : '#93c5fd'}; cursor: pointer; font-size: 10px; width: 20px; height: 20px; padding: 0; display: inline-flex; align-items: center; justify-content: center; flex: none; line-height: 1; transition: all 0.2s;`;
        };
        syncTogglePillsStyle(false);
        btnTogglePills.onmouseenter = () => syncTogglePillsStyle(true);
        btnTogglePills.onmouseleave = () => syncTogglePillsStyle(false);
        window.mossadShowPillsIfHidden = function() {
            const hfActive = (typeof isHfQuotaHost === 'function' && isHfQuotaHost()) && (!config || config.hfQuotaEnabled !== false);
            if (typeof config !== 'undefined' && config && config.checkHistory === false && rootDomain !== 'grok.com' && !hfActive) return;
            if (!_pillsHidden) return;
            _pillsHidden = false;
            if (typeof mossadSetPillsHidden === 'function') mossadSetPillsHidden(false);
            else sessionStorage.setItem('mossad_grok_pills_hidden', 'false');
            syncTogglePillsStyle(false);
            const cbWVis = panel ? panel.querySelector('#mossad-cb-widgets-vis') : null;
            if (cbWVis) cbWVis.checked = true;
            if (typeof window.checkMossadPillsWrapVisibility === 'function') {
                window.checkMossadPillsWrapVisibility();
            } else {
                const wrap = document.getElementById('mossad-grok-pills-wrap');
                if (wrap) wrap.style.display = 'inline-flex';
            }
        };

        btnTogglePills.onclick = (e) => {
            if (e && e.stopPropagation) e.stopPropagation();
            _pillsHidden = !_pillsHidden;
            if (typeof mossadSetPillsHidden === 'function') mossadSetPillsHidden(_pillsHidden);
            else sessionStorage.setItem('mossad_grok_pills_hidden', _pillsHidden ? 'true' : 'false');
            syncTogglePillsStyle(false);
            const cbWVis = panel ? panel.querySelector('#mossad-cb-widgets-vis') : null;
            if (cbWVis) cbWVis.checked = !_pillsHidden;
            if (typeof window.checkMossadPillsWrapVisibility === 'function') {
                window.checkMossadPillsWrapVisibility();
            } else {
                const wrap = document.getElementById('mossad-grok-pills-wrap');
                if (wrap) wrap.style.display = _pillsHidden ? 'none' : 'inline-flex';
            }
            if (window.applyWidgetZoom) window.applyWidgetZoom();
            showToast(_pillsHidden ? 'Верхние плашки скрыты (слушатель остановлен)' : 'Верхние плашки показаны');
        };

        const timerEl = document.createElement('div');
        timerEl.id = 'mossad-timer';
        timerEl.style.cssText = `font-family: monospace; font-size: 12px; min-width: 80px; width: auto; white-space: nowrap; text-align: center; color: #9ca3af; padding: 0 2px;`;

        // v1.4.41: Кнопка «R» (повтор одного видео вне слайд-шоу, per-site + per-container, по умолчанию ВКЛ)
        const btnLoopSingle = document.createElement('button');
        btnLoopSingle.id = 'mossad-btn-loop-single';
        mossadLabelEl(btnLoopSingle, 'loopSingle');
        btnLoopSingle.style.cssText = `
            display: inline-flex; align-items: center; justify-content: center;
            cursor: pointer; border-radius: 6px; padding: 4px 8px; min-width: 24px;
            font-weight: 700; font-size: 12px; line-height: 1; transition: all 0.2s ease; text-align: center;
        `;
        const updateLoopSingleBtn = () => {
            const on = (typeof mossadGetLoopSingle === 'function') ? mossadGetLoopSingle() : true;
            const photoOnly = (rootDomain === 'grok.com' && typeof grokGetLibraryFilter === 'function' && grokGetLibraryFilter() === 'photo');
            if (photoOnly) {
                btnLoopSingle.style.background = '#111827';
                btnLoopSingle.style.border = '1px solid rgba(255, 255, 255, 0.05)';
                btnLoopSingle.style.color = '#4b5563';
                btnLoopSingle.style.opacity = '0.38';
                btnLoopSingle.title = 'Повтор видео (R) неактивен: включён фильтр «Только фото» (видео скрыты)';
                return;
            }
            btnLoopSingle.style.opacity = '1';
            btnLoopSingle.style.background = on ? 'rgba(16, 185, 129, 0.2)' : '#1f2937';
            btnLoopSingle.style.border = on ? '1px solid #10b981' : '1px solid rgba(255, 255, 255, 0.08)';
            btnLoopSingle.style.color = on ? '#10b981' : '#6b7280';
            btnLoopSingle.title = on
                ? 'Повтор видео (R): ВКЛ — видео всегда повторяется по кругу (кроме слайд-шоу). Клик — выключить\nЗначение уникально для этого сайта и контейнера'
                : 'Повтор видео (R): ВЫКЛ — видео не зацикливается принудительно. Клик — включить\nЗначение уникально для этого сайта и контейнера';
        };
        updateLoopSingleBtn();
        btnLoopSingle.onclick = (e) => {
            e.stopPropagation();
            const cur = (typeof mossadGetLoopSingle === 'function') ? mossadGetLoopSingle() : true;
            const nextVal = (typeof mossadSetLoopSingle === 'function') ? mossadSetLoopSingle(!cur) : !cur;
            if (typeof mossadSyncVideoLoopState === 'function') mossadSyncVideoLoopState();
            updateLoopSingleBtn();
            showToast(nextVal ? '🔁 Повтор видео (R): ВКЛ' : '➡️ Повтор видео (R): ВЫКЛ');
        };

        // v1.4.68: Фильтр Grok Library в верхней полосе (сразу за R): 👁 Всё → перечёркнутый 📷 (Только видео) → 📷 (Только фото)
        let btnLibFilter = null;
        const updateLibFilterBtn = () => {
            if (!btnLibFilter) return;
            const mode = (typeof grokGetLibraryFilter === 'function') ? grokGetLibraryFilter() : ((config && config.grokLibraryFilter) || 'all');
            if (mode === 'video') {
                btnLibFilter.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" style="display:block;" aria-hidden="true"><path fill="currentColor" d="M9 4 7.5 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3.5L15 4H9zm3 4.5A4.5 4.5 0 1 1 7.5 13 4.5 4.5 0 0 1 12 8.5z"/><line x1="3" y1="21" x2="21" y2="3" stroke="#ef4444" stroke-width="2.6" stroke-linecap="round"/></svg>';
                btnLibFilter.style.background = 'rgba(56, 189, 248, 0.2)';
                btnLibFilter.style.border = '1px solid #38bdf8';
                btnLibFilter.style.color = '#7dd3fc';
                btnLibFilter.title = 'Фильтр Library: Только видео (фото скрыты). Клик — только фото';
            } else if (mode === 'photo') {
                btnLibFilter.textContent = '📷';
                btnLibFilter.style.background = 'rgba(244, 114, 182, 0.2)';
                btnLibFilter.style.border = '1px solid #f472b6';
                btnLibFilter.style.color = '#f9a8d4';
                btnLibFilter.title = 'Фильтр Library: Только фото (видео скрыты). Клик — показывать всё';
            } else {
                btnLibFilter.textContent = '👁';
                btnLibFilter.style.background = '#1f2937';
                btnLibFilter.style.border = '1px solid rgba(255, 255, 255, 0.08)';
                btnLibFilter.style.color = '#d1d5db';
                btnLibFilter.title = 'Фильтр Library: Показывать всё. Клик — только видео';
            }
            updateLoopSingleBtn();
        };
        if (rootDomain === 'grok.com') {
            btnLibFilter = document.createElement('button');
            btnLibFilter.id = 'mossad-btn-lib-filter';
            btnLibFilter.type = 'button';
            btnLibFilter.style.cssText = `
                display: inline-flex; align-items: center; justify-content: center;
                cursor: pointer; border-radius: 6px; padding: 3px 7px; min-width: 26px; height: 24px;
                font-weight: 700; font-size: 12px; line-height: 1; transition: all 0.2s ease; box-sizing: border-box;
            `;
            updateLibFilterBtn();
            btnLibFilter.onclick = (e) => {
                e.stopPropagation();
                const order = ['all', 'video', 'photo'];
                const cur = (typeof grokGetLibraryFilter === 'function') ? grokGetLibraryFilter() : ((config && config.grokLibraryFilter) || 'all');
                const next = order[(order.indexOf(cur) + 1) % order.length];
                if (typeof grokSetLibraryFilter === 'function') {
                    grokSetLibraryFilter(next, 500);
                } else if (config) {
                    config.grokLibraryFilter = next;
                }
                updateLibFilterBtn();
                const toastMap = {
                    all: '👁 Library: показывать всё',
                    video: '🎬 Library: только видео (фото скрываются)',
                    photo: '📷 Library: только фото (видео скрываются)'
                };
                showToast(toastMap[next]);
            };
        }

        // Кнопка Пуск/Пауза (Play ▶ / Pause ❚❚)
        const btnStart = document.createElement('button');
        btnStart.id = 'mossad-btn-start';
        btnStart.textContent = '▶';
        btnStart.title = 'Старт слайдшоу (Insert)';
        btnStart.style.cssText = `
            cursor: pointer; border: none; border-radius: 6px; padding: 4px 11px; min-width: 36px;
            font-weight: 700; font-size: 13px; transition: all 0.2s ease;
            background: #1f2937; color: #e5e7eb; text-align: center;
        `;
        btnStart.onclick = () => {
            const isAnyActive = !!(slideshowActive || window._mossadGalleryActive);
            if (isAnyActive) {
                if (window._mossadGalleryActive && typeof toggleGalleryPause === 'function') {
                    toggleGalleryPause();
                } else if (typeof setSlideshowPaused === 'function') {
                    setSlideshowPaused(!slideshowPaused);
                } else {
                    stopSlideshow();
                }
            } else {
                let hasBssCol = false;
                if (rootDomain === 'grok.com' && typeof GALLERY_COLLECTION_KEY !== 'undefined') {
                    try {
                        const rawC = sessionStorage.getItem(GALLERY_COLLECTION_KEY);
                        hasBssCol = !!(rawC && (JSON.parse(rawC).items || []).length > 0);
                    } catch (_) {}
                }
                if (hasBssCol && typeof grokStartGallerySlideshow === 'function') {
                    grokStartGallerySlideshow();
                } else {
                    startSlideshow();
                }
            }
        };

        // Кнопка переключения настроек ▼ (по центру: справа от ракеты, слева от обновления)
        const btnTogglePanel = document.createElement('button');
        btnTogglePanel.id = 'mossad-btn-toggle-panel';
        mossadLabelEl(btnTogglePanel, 'togglePanel');
        btnTogglePanel.title = 'Меню настроек';
        btnTogglePanel.style.cssText = `background: transparent; border: none; color: #9ca3af; cursor: pointer; font-size: 12px; padding: 2px 6px; line-height: 1; transition: transform 0.2s, color 0.2s; margin: 0;`;
        btnTogglePanel.onmouseenter = () => { btnTogglePanel.style.color = '#fff'; };
        btnTogglePanel.onmouseleave = () => { btnTogglePanel.style.color = '#9ca3af'; };
        btnTogglePanel.onclick = () => {
            window.widgetState = window.widgetState === 'panel' ? 'bar' : 'panel';
            window.updateWidgetUI();
        };

        // Кнопка обновления скрипта (v1.3.97):
        // Серый = актуально (опрос раз в минуту)
        // Зелёный = турбо-опрос (каждые 7 с, вкл/выкл по ПКМ). При релизе авто-открывает вкладку установки!
        // Синий = доступно обновление (клик — обновить)
        const btnUpdate = document.createElement('button');
        mossadLabelEl(btnUpdate, 'update');
        btnUpdate.style.cssText = `background: #18202f; border: 1px solid rgba(255,255,255,0.06); border-radius: 6px; color: #64748b; opacity: 0.55; cursor: pointer; font-size: 13px; padding: 4px 10px; min-width: 32px; transition: all 0.3s ease; text-align: center;`;

        let _turboUpdateCheck = false;
        let _updateAvailable = false;
        let _turboTimeoutId = null;
        let _updateBlinkTimer = null;
        let _updateCheckInProgress = false;
        let _progressiveStep = 0;
        // Проверка каждые 10 секунд в течение 1 минуты (6 попыток)
        const PROGRESSIVE_DELAYS = [10000, 10000, 10000, 10000, 10000, 10000];

        function stopTurboMode(notify = false) {
            _turboUpdateCheck = false;
            _progressiveStep = 0;
            if (_turboTimeoutId) {
                clearTimeout(_turboTimeoutId);
                _turboTimeoutId = null;
            }
            if (!_updateAvailable) {
                setUpdateBtnState('idle');
                try { window.dispatchEvent(new CustomEvent('mossad:update-state-changed', { detail: { state: 'idle' } })); } catch (_) {}
            }
            if (notify) {
                showToast('⚪ Новой версии не найдено (1 мин).');
            }
        }

        function scheduleNextProgressiveCheck() {
            if (!_turboUpdateCheck) return;
            if (_progressiveStep >= PROGRESSIVE_DELAYS.length) {
                stopTurboMode(true);
                return;
            }
            const delay = PROGRESSIVE_DELAYS[_progressiveStep];
            const sec = Math.round(delay / 1000);
            _turboTimeoutId = setTimeout(() => {
                if (!_turboUpdateCheck) return;
                checkRemoteVersion((hasUpdate) => {
                    if (!hasUpdate && _turboUpdateCheck) {
                        _progressiveStep++;
                        scheduleNextProgressiveCheck();
                    }
                });
            }, delay);
            showToast(`⏳ Ждём релиз на GitHub (проверка через ${sec}с, шаг ${_progressiveStep + 1}/${PROGRESSIVE_DELAYS.length})...`);
        }

        function startTurboMode() {
            if (_turboUpdateCheck) {
                stopTurboMode(false);
            }
            _updateAvailable = false;
            _turboUpdateCheck = true;
            _progressiveStep = 0;
            setUpdateBtnState('turbo');
            try { window.dispatchEvent(new CustomEvent('mossad:update-state-changed', { detail: { state: 'turbo' } })); } catch (_) {}
            showToast('⏳ Проверяем обновление каждые 10 сек (1 мин)...');
            checkRemoteVersion((hasUpdate) => {
                if (!hasUpdate && _turboUpdateCheck) {
                    scheduleNextProgressiveCheck();
                }
            });
        }

        function openUpdateTab() {
            const updateUrl = 'https://raw.githubusercontent.com/eldmans/tm-scripts/grok/mossad.user.js?t=' + Date.now();
            if (typeof GM_openInTab === 'function') {
                try {
                    GM_openInTab(updateUrl, { active: true, insert: true });
                    return;
                } catch (e) {}
            }
            window.open(updateUrl, '_blank');
        }

        window.mossadOpenUpdateTab = openUpdateTab;
        window.mossadGetUpdateTurboActive = () => _updateAvailable;

        window.mossadCheckOrWaitUpdate = function() {
            showToast('🔍 Проверяем обновления на GitHub...');
            checkRemoteVersion((hasUpdate) => {
                if (hasUpdate) {
                    showToast('🚀 Найдено обновление! Открываем установку в новой вкладке...');
                    openUpdateTab();
                } else {
                    showToast('ℹ️ Новой версии на GitHub пока нет. Включаем режим ожидания...');
                    startTurboMode();
                }
            });
        };

        btnUpdate.onclick = () => {
            if (_turboUpdateCheck) stopTurboMode(false);
            showToast('🚀 Открываем обновление скрипта в новой вкладке...');
            openUpdateTab();
        };

        btnUpdate.oncontextmenu = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (_turboUpdateCheck) {
                stopTurboMode(false);
                showToast('⚪ Ожидание обновления отменено.');
            } else {
                startTurboMode();
            }
        };

        function setUpdateBtnState(state) {
            if (!btnUpdate || !btnUpdate.isConnected) return;
            if (_updateBlinkTimer) { clearInterval(_updateBlinkTimer); _updateBlinkTimer = null; }
            if (state === 'available') {
                let on = true;
                const paint = () => {
                    btnUpdate.style.background = on ? 'rgba(239,68,68,0.35)' : 'rgba(56,189,248,0.35)';
                    btnUpdate.style.color = '#ffffff';
                    btnUpdate.style.border = on ? '1px solid #ef4444' : '1px solid #38bdf8';
                    btnUpdate.style.boxShadow = on ? '0 0 12px rgba(239,68,68,0.75)' : '0 0 12px rgba(56,189,248,0.75)';
                    btnUpdate.style.opacity = '1';
                    btnUpdate.style.filter = 'none';
                    btnUpdate.style.transform = 'none';
                    on = !on;
                };
                paint();
                _updateBlinkTimer = setInterval(paint, 380);
                btnUpdate.title = '🎉 Доступна новая версия! Клик — установить';
            } else if (state === 'turbo') {
                btnUpdate.style.background = '#111827';
                btnUpdate.style.color = '#6b7280';
                btnUpdate.style.border = '1px solid rgba(255, 255, 255, 0.05)';
                btnUpdate.style.boxShadow = 'inset 0 2px 5px rgba(0, 0, 0, 0.75)';
                btnUpdate.style.opacity = '0.45';
                btnUpdate.style.filter = 'grayscale(0.85)';
                btnUpdate.style.transform = 'translateY(1px)';
                btnUpdate.title = '⏳ Проверка обновления каждые 10с (1 мин). ПКМ — отменить';
            } else {
                btnUpdate.style.background = '#18202f';
                btnUpdate.style.color = '#64748b';
                btnUpdate.style.border = '1px solid rgba(255, 255, 255, 0.06)';
                btnUpdate.style.boxShadow = 'none';
                btnUpdate.style.opacity = '0.55';
                btnUpdate.style.filter = 'none';
                btnUpdate.style.transform = 'none';
                btnUpdate.title = `MOSSAD v${SCRIPT_VERSION}\nЛКМ — сразу обновить (в новой вкладке)\nПКМ / Ctrl+Shift+F5 — искать релиз (каждые 10с, 1 мин)`;
            }
        }
        setUpdateBtnState('idle');

        function isNewerVersion(remote, local) {
            if (!remote || !local) return false;
            const r = String(remote).trim().split('.').map(n => parseInt(n, 10) || 0);
            const l = String(local).trim().split('.').map(n => parseInt(n, 10) || 0);
            for (let i = 0; i < Math.max(r.length, l.length); i++) {
                const rv = r[i] || 0;
                const lv = l[i] || 0;
                if (rv > lv) return true;
                if (rv < lv) return false;
            }
            return false;
        }

        function checkRemoteVersion(callback) {
            if (_updateCheckInProgress) return;
            _updateCheckInProgress = true;

            const now = Date.now();
            const url = 'https://raw.githubusercontent.com/eldmans/tm-scripts/grok/src/banner.js?t=' + now;
            const onText = (txt) => {
                _updateCheckInProgress = false;
                const m = txt && txt.match(/\/\/\s*@version\s+([0-9.]+)/i);
                let hasUpdate = false;
                if (m && m[1]) {
                    const remoteVer = m[1].trim();
                    hasUpdate = isNewerVersion(remoteVer, SCRIPT_VERSION);
                    if (hasUpdate) {
                        _updateAvailable = true;
                        stopTurboMode(false);
                        setUpdateBtnState('available');
                        try { window.dispatchEvent(new CustomEvent('mossad:update-state-changed', { detail: { state: 'available', version: remoteVer } })); } catch (_) {}
                        try { if (typeof mossadBeep === 'function') mossadBeep('done'); } catch (_) {}
                        showToast(`🎉 Найдена v${remoteVer}! Нажмите мигающую кнопку для установки`, false, 6000);
                    }
                }
                if (typeof callback === 'function') callback(hasUpdate);
            };

            if (typeof GM_xmlhttpRequest === 'function') {
                try {
                    GM_xmlhttpRequest({
                        method: 'GET',
                        url: url,
                        timeout: 5000,
                        onload: (res) => onText(res.responseText),
                        onerror: () => { _updateCheckInProgress = false; if (typeof callback === 'function') callback(false); },
                        ontimeout: () => { _updateCheckInProgress = false; if (typeof callback === 'function') callback(false); }
                    });
                    return;
                } catch(e) {}
            }
            fetch(url, { cache: 'no-store' })
                .then(r => r.text())
                .then(onText)
                .catch(() => { _updateCheckInProgress = false; if (typeof callback === 'function') callback(false); });
        }

        // «2DO» тудушки (шире на 30%)
        const btnTodo = document.createElement('button');
        btnTodo.id = 'mossad-btn-todo';
        mossadLabelEl(btnTodo, 'todoBtn');
        btnTodo.title = 'Тудушки — задачи для ассистента (текст + фото)';
        btnTodo.style.cssText = `background: #1f2937; border: none; border-radius: 6px; color: #fbbf24; cursor: pointer; font-size: 11px; font-weight: 700; padding: 4px 9px; min-width: 32px; text-align: center;`;
        btnTodo.onclick = (e) => { e.stopPropagation(); toggleSettingsWindow('todos'); };

        // Универсальный крестик в самом правом краю (закрывает всё открытое: настройки, плейлист, виджет)
        // ВАЖНО: на плашки квоты и истории не распространяется!
        const btnClose = document.createElement('button');
        btnClose.id = 'mossad-btn-close';
        mossadLabelEl(btnClose, 'hideWidget');
        btnClose.title = 'Закрыть всё / скрыть виджет';
        btnClose.style.cssText = `background: transparent; border: none; color: #6b7280; cursor: pointer; font-size: 13px; padding: 0 4px; line-height: 1; transition: color 0.2s; margin-left: auto;`;
        btnClose.onmouseenter = () => { btnClose.style.color = '#f87171'; };
        btnClose.onmouseleave = () => { btnClose.style.color = '#6b7280'; };
        btnClose.onclick = () => {
            if (typeof closeSettingsWindow === 'function') {
                try { closeSettingsWindow(true); } catch(e) {}
            }
            const pl = document.getElementById('mossad-playlist-panel');
            if (pl && pl.style.display !== 'none') {
                pl.style.display = 'none';
                sessionStorage.removeItem('mossad_playlist_open');
            }
            if (window.widgetState === 'panel') {
                window.widgetState = 'bar';
                window.updateWidgetUI();
                return;
            }
            window.widgetState = 'hidden';
            window.updateWidgetUI();
        };

        // Новый порядок: таймер | 🚀 | 📺 | ▼ | 🔄 | 📝 | ... [авто-отступ] ... | ✕
        // v1.4.12: кнопка «📺 Play in Window» — открыть видео в отдельной вкладке
        const btnPlayWin = document.createElement('button');
        btnPlayWin.id = 'mossad-btn-play-win';
        btnPlayWin.textContent = '📺';
        btnPlayWin.title = '📺 Воспроизвести видео в отдельном окне без интерфейса сайта (хоткей playInWindow в настройках)';
        btnPlayWin.style.cssText = `background: #1f2937; border: none; border-radius: 6px; color: #e5e7eb; cursor: pointer; font-size: 11px; font-weight: 700; padding: 4px 7px; transition: background 0.2s;`;
        btnPlayWin.onmouseenter = () => { btnPlayWin.style.background = '#374151'; };
        btnPlayWin.onmouseleave = () => { btnPlayWin.style.background = '#1f2937'; };
        btnPlayWin.onclick = (e) => { e.stopPropagation(); if (typeof mossadPlayInWindow === 'function') mossadPlayInWindow(); };

        const isAiTop = (window.MOSSAD_ENGINES?.huggingface?.isSupported() || rootDomain.includes('huggingface') || rootDomain.includes('hf.space') || rootDomain.includes('civitai'));
        let topHfAutoSel = null;
        if (isAiTop) {
            topHfAutoSel = document.createElement('select');
            topHfAutoSel.id = 'mossad-topbar-hf-autosave';
            topHfAutoSel.title = 'HF Авто-DL (автосохранение после генерации)';
            topHfAutoSel.style.cssText = 'background:#1f2937; border:1px solid #374151; color:#38bdf8; border-radius:6px; padding:2px 4px; font-size:11px; font-weight:700; cursor:pointer; max-width:92px;';
            const ic = (typeof L === 'function') ? L('hfTopAutoDl') : '🤖';
            topHfAutoSel.innerHTML = `
                <option value="off" ${config.hfAutoSave === 'off' ? 'selected' : ''}>${ic} Выкл</option>
                <option value="page" ${config.hfAutoSave === 'page' ? 'selected' : ''}>${ic} Стр</option>
                <option value="space" ${config.hfAutoSave === 'space' ? 'selected' : ''}>${ic} Space</option>
                <option value="always" ${config.hfAutoSave === 'always' ? 'selected' : ''}>${ic} Все</option>
            `;
            topHfAutoSel.addEventListener('mousedown', (e) => e.stopPropagation());
            topHfAutoSel.onchange = (e) => {
                const val = e.target.value;
                Settings.set('hfAutoSave', val);
                if (val === 'space') {
                    if (window.MOSSAD_ENGINES?.huggingface?.setSpaceAutoSave) {
                        window.MOSSAD_ENGINES.huggingface.setSpaceAutoSave(true);
                    } else if (window.MOSSAD_ENGINES?.huggingface?.getSpaceMetadata) {
                        const meta = window.MOSSAD_ENGINES.huggingface.getSpaceMetadata();
                        if (meta && meta.space) localStorage.setItem(`mossad_hf_autosave_${meta.space}`, 'true');
                    }
                }
                const panelSel = document.getElementById('mossad-sel-hf-autosave');
                if (panelSel) panelSel.value = val;
                showToast(`🤖 HF Авто-DL: ${val === 'off' ? 'ВЫКЛ' : val}`);
            };
        }

        // На Grok прямое открытие видео в отдельной вкладке заблокировано сервером — не захламляем панель
        // Эргономика (8.2): переносим ▼/▲ в крайнее правое положение (правее ✕)
        if (rootDomain === 'grok.com') {
            topBar.append(btnTogglePills, timerEl, btnLoopSingle, btnLibFilter, btnStart, btnUpdate, btnTodo, btnClose, btnTogglePanel);
        } else if (topHfAutoSel) {
            topBar.append(btnTogglePills, timerEl, topHfAutoSel, btnStart, btnPlayWin, btnUpdate, btnTodo, btnClose, btnTogglePanel);
        } else {
            topBar.append(btnTogglePills, timerEl, btnLoopSingle, btnStart, btnPlayWin, btnUpdate, btnTodo, btnClose, btnTogglePanel);
        }
        // ── HUD СЛАЙД-ШОУ (v1.3.93): компактная плашка настроек активного показа ──
        // Появляется ТОЛЬКО когда слайд-шоу запущено. Исчезает при остановке.
        hudRow = document.createElement('div');
        hudRow.id = 'mossad-slideshow-hud';
        hudRow.style.cssText = `
            background: rgba(20, 20, 20, 0.85); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 12px; padding: 4px 8px;
            display: none; align-items: center; gap: 6px; box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            font-family: system-ui, -apple-system, sans-serif; font-size: 11px; font-weight: 700;
            pointer-events: auto; width: 100%; box-sizing: border-box; color: #e5e7eb; user-select: none;
        `;

        // 1. Кнопка скачивания: яркая/тусклая, переключение на лету
        let _lastActiveDownloadType = (config.downloadType && config.downloadType !== 'none') ? config.downloadType : 'video';
        const btnHudDL = document.createElement('button');
        btnHudDL.id = 'mossad-hud-dl';
        btnHudDL.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; cursor: pointer; padding: 3px 6px; font-size: 12px; font-weight: 700; transition: all 0.2s;`;
        btnHudDL.onclick = (e) => {
            e.stopPropagation();
            if (config.downloadType !== 'none') {
                _lastActiveDownloadType = config.downloadType;
                config.downloadType = 'none';
                showToast('⭳ Скачивание: ВЫКЛ');
            } else {
                config.downloadType = _lastActiveDownloadType || 'video';
                showToast(`⭳ Скачивание: ${config.downloadType}`);
            }
            Settings.save();
            if (window.MOSSAD_ENGINES?.huggingface?.syncConfig) window.MOSSAD_ENGINES.huggingface.syncConfig();
            window.updateSlideshowHud();
        };

        // 2. Стрелка направления
        const hudArrow = document.createElement('span');
        hudArrow.id = 'mossad-hud-arrow';
        hudArrow.style.cssText = `font-size: 12px; color: #60a5fa; padding: 0 2px;`;

        // 3. Зацикленная стрелка перемотки (Alt+R) сразу за стрелкой направления
        const btnHudRewind = document.createElement('button');
        btnHudRewind.id = 'mossad-hud-rewind';
        btnHudRewind.textContent = '⟲';
        btnHudRewind.title = 'Перемотка в обратную сторону (Alt+R)';
        btnHudRewind.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; color: #a78bfa; cursor: pointer; padding: 3px 6px; font-size: 12px; font-weight: 700; transition: all 0.2s;`;
        btnHudRewind.onclick = (e) => {
            e.stopPropagation();
            if (rootDomain === 'grok.com' && typeof grokStepFilmstrip === 'function') {
                grokStepFilmstrip(false);
            } else if (typeof triggerRewind === 'function') {
                triggerRewind();
            } else if (typeof prevSlide === 'function') {
                prevSlide();
            }
            showToast('⟲ Шаг назад (Alt+R)');
        };

        // 4. Повтор (Loop / R)
        const btnHudLoop = document.createElement('button');
        btnHudLoop.id = 'mossad-hud-loop';
        btnHudLoop.textContent = 'R';
        btnHudLoop.title = 'Повтор ленты (Loop, R)';
        btnHudLoop.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; cursor: pointer; padding: 3px 6px; font-size: 11px; font-weight: 700; transition: all 0.2s;`;
        btnHudLoop.onclick = (e) => {
            e.stopPropagation();
            config.loopFeed = !config.loopFeed;
            Settings.save();
            showToast(config.loopFeed ? '🔁 Повтор (Loop): ВКЛ' : '➡️ Повтор (Loop): ВЫКЛ');
            window.updateSlideshowHud();
        };

        // 5. Видео (круги): клик сбрасывает в 1, повторный — возвращает прежнее
        let _savedVideoLoops = (config.videoLoops && config.videoLoops > 1) ? config.videoLoops : 3;
        const btnHudVideo = document.createElement('button');
        btnHudVideo.id = 'mossad-hud-video';
        btnHudVideo.title = 'Video loops (click: 1 ↔ saved)';
        btnHudVideo.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; color: #38bdf8; cursor: pointer; padding: 3px 6px; font-size: 11px; font-weight: 700; transition: all 0.2s;`;
        btnHudVideo.onclick = (e) => {
            e.stopPropagation();
            const cur = Math.max(1, parseInt(config.videoLoops, 10) || 1);
            if (cur !== 1) {
                _savedVideoLoops = cur;
                config.videoLoops = 1;
                showToast('🎬 Video loops: 1↻');
            } else {
                config.videoLoops = _savedVideoLoops || 3;
                showToast(`🎬 Video loops: ${config.videoLoops}↻`);
            }
            Settings.save();
            if (typeof mossadSyncVideoLoopState === 'function') mossadSyncVideoLoopState();
            const inLoops = panel && panel.querySelector('#mossad-in-loops');
            if (inLoops) inLoops.value = String(config.videoLoops);
            if (window.MOSSAD_ENGINES?.huggingface?.syncConfig) window.MOSSAD_ENGINES.huggingface.syncConfig();
            window.updateSlideshowHud();
        };

        // 6. Фото (секунды): клик сбрасывает в 1, повторный — возвращает прежнее
        let _savedPhotoSec = (config.slideshowDelay && config.slideshowDelay !== 1) ? config.slideshowDelay : 3;
        const btnHudPhoto = document.createElement('button');
        btnHudPhoto.id = 'mossad-hud-photo';
        btnHudPhoto.title = 'Photo duration, sec (click: 1s ↔ saved)';
        btnHudPhoto.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; color: #f472b6; cursor: pointer; padding: 3px 6px; font-size: 11px; font-weight: 700; transition: all 0.2s;`;
        btnHudPhoto.onclick = (e) => {
            e.stopPropagation();
            const cur = (config.slideshowDelay !== undefined && isFinite(config.slideshowDelay)) ? config.slideshowDelay : 3;
            if (cur !== 1) {
                _savedPhotoSec = cur || 3;
                config.slideshowDelay = 1;
                showToast('🖼 Photo: 1s');
            } else {
                config.slideshowDelay = (_savedPhotoSec !== undefined && _savedPhotoSec !== 1) ? _savedPhotoSec : 3;
                showToast(`🖼 Photo: ${config.slideshowDelay}s`);
            }
            Settings.save();
            const inPdelay = panel && panel.querySelector('#mossad-in-pdelay');
            if (inPdelay) inPdelay.value = String(config.slideshowDelay);
            if (window.MOSSAD_ENGINES?.huggingface?.syncConfig) window.MOSSAD_ENGINES.huggingface.syncConfig();
            window.updateSlideshowHud();
        };

        // 7. Пауза после видео (секунды): клик сбрасывает в 1, повторный — возвращает прежнее
        let _savedPauseSec = (config.delayAfterVideo && config.delayAfterVideo !== 1) ? config.delayAfterVideo : 2;
        const btnHudPause = document.createElement('button');
        btnHudPause.id = 'mossad-hud-pause';
        btnHudPause.title = 'Pause after video, sec (click: 1s ↔ saved)';
        btnHudPause.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; color: #fbbf24; cursor: pointer; padding: 3px 6px; font-size: 11px; font-weight: 700; transition: all 0.2s;`;
        btnHudPause.onclick = (e) => {
            e.stopPropagation();
            const cur = (config.delayAfterVideo !== undefined && isFinite(config.delayAfterVideo)) ? config.delayAfterVideo : 2;
            if (cur !== 1) {
                _savedPauseSec = cur || 2;
                config.delayAfterVideo = 1;
                showToast('⏸ Pause: 1s');
            } else {
                config.delayAfterVideo = (_savedPauseSec !== undefined && _savedPauseSec !== 1) ? _savedPauseSec : 2;
                showToast(`⏸ Pause: ${config.delayAfterVideo}s`);
            }
            Settings.save();
            const inVdelay = panel && panel.querySelector('#mossad-in-vdelay');
            if (inVdelay) inVdelay.value = String(config.delayAfterVideo);
            if (window.MOSSAD_ENGINES?.huggingface?.syncConfig) window.MOSSAD_ENGINES.huggingface.syncConfig();
            window.updateSlideshowHud();
        };

        hudRow.append(btnHudDL, hudArrow, btnHudRewind, btnHudLoop, btnHudVideo, btnHudPhoto, btnHudPause);

        window.updateSlideshowHud = () => {
            const isRunning = !!(slideshowActive || window._mossadGalleryActive || (sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true'));
            if (!isRunning) {
                hudRow.style.display = 'none';
                return;
            }
            hudRow.style.display = 'inline-flex';

            // 1. Скачивание
            const isDLActive = config.downloadType && config.downloadType !== 'none';
            btnHudDL.textContent = '⭳';
            btnHudDL.style.color = isDLActive ? '#10b981' : '#6b7280';
            btnHudDL.style.borderColor = isDLActive ? 'rgba(16,185,129,0.5)' : 'rgba(255,255,255,0.1)';
            btnHudDL.title = isDLActive ? `Скачивание: ${config.downloadType} (клик — выключить)` : 'Скачивание выключено (клик — включить)';

            // 2. Стрелка направления
            const dir = (config.slideshowDirections && config.slideshowDirections[0]) || 'down';
            const arrows = { down: '↓', up: '↑', right: '→', left: '←' };
            hudArrow.textContent = arrows[dir] || '↓';
            hudArrow.title = `Направление слайд-шоу: ${dir}`;

            // 4. Повтор R
            btnHudLoop.style.color = config.loopFeed ? '#3b82f6' : '#6b7280';
            btnHudLoop.style.borderColor = config.loopFeed ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.1)';

            // 5. Видео (круги)
            const vLoops = Math.max(1, parseInt(config.videoLoops, 10) || 1);
            btnHudVideo.textContent = `🎬 ${vLoops}↻`;
            btnHudVideo.style.borderColor = (vLoops === 1) ? '#38bdf8' : 'rgba(255,255,255,0.1)';

            // 6. Фото (секунды)
            const pSec = (config.slideshowDelay !== undefined && isFinite(config.slideshowDelay)) ? config.slideshowDelay : 3;
            btnHudPhoto.textContent = `🖼 ${pSec}s`;
            btnHudPhoto.style.borderColor = (pSec === 1) ? '#f472b6' : 'rgba(255,255,255,0.1)';

            // 7. Пауза после видео (секунды)
            const vPause = (config.delayAfterVideo !== undefined && isFinite(config.delayAfterVideo)) ? config.delayAfterVideo : 2;
            btnHudPause.textContent = `⏸ ${vPause}s`;
            btnHudPause.style.borderColor = (vPause === 1) ? '#fbbf24' : 'rgba(255,255,255,0.1)';
        };


        // SETTINGS PANEL
        panel = document.createElement('div');
        panel.id = 'mossad-panel';
        panel.style.cssText = `
            background: rgba(20, 20, 20, 0.85); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 12px; padding: 12px;
            display: none; flex-direction: column; gap: 10px; box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            font-size: 12px; transition: opacity 0.2s ease, transform 0.2s ease; opacity: 0; pointer-events: auto; transform: translateY(-10px);
            width: 100%; box-sizing: border-box;
        `;

        /** v1.3.51: подсветка сегмента переключателя (активный — синий, жирный, с рамкой). */
        const mossadPaintSeg = (el, on) => {
            el.classList.toggle('mossad-seg-on', !!on);
            el.setAttribute('aria-pressed', on ? 'true' : 'false');
            el.style.background = on ? '#2563eb' : '#1f2937';
            el.style.color = on ? '#fff' : '#9ca3af';
            el.style.fontWeight = on ? '700' : '400';
            el.style.boxShadow = on ? 'inset 0 0 0 1px #93c5fd' : 'none';
        };

        const renderPanel = () => {
            const dirs = config.slideshowDirections || [];
            const isPinterest = rootDomain.includes('pinterest.');
            const isRatio = (config.pinterestFilterType || 'ratio') === 'ratio';
            const isHf = (window.MOSSAD_ENGINES?.huggingface?.isSupported() || rootDomain.includes('huggingface') || rootDomain.includes('hf.space'));
            const isGrok = rootDomain === 'grok.com';

            let _bssCount = 0;
            let _bssActive = false;
            if (isGrok) {
                try {
                    const rawC = typeof GALLERY_COLLECTION_KEY !== 'undefined' ? sessionStorage.getItem(GALLERY_COLLECTION_KEY) : null;
                    if (rawC) _bssCount = (JSON.parse(rawC).items || []).length;
                    const rawS = typeof GALLERY_SS_KEY !== 'undefined' ? sessionStorage.getItem(GALLERY_SS_KEY) : null;
                    if (rawS) _bssActive = !!JSON.parse(rawS).active && (!!window._mossadGalleryActive || sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true');
                } catch (_) {}
            }
            const hasBss = _bssCount > 0 || _bssActive;

            const pOn = config.downloadType === 'photo' || config.downloadType === 'all';
            const vOn = config.downloadType === 'video' || config.downloadType === 'all';
            const dlGroup = `<div id="mossad-dl-toggle-group" style="display:inline-flex; align-items:center; gap:3px; background:#111827; padding:2px 4px; border-radius:6px; border:1px solid #374151; flex-shrink:0;">
                <button type="button" id="mossad-btn-dl-photo" title="Download photos (P)" style="position:relative; background:${pOn ? 'rgba(244,114,182,0.2)' : 'transparent'}; border:${pOn ? '1px solid #f472b6' : '1px solid transparent'}; border-radius:4px; cursor:pointer; font-size:12px; padding:2px 7px 1px 5px; opacity:${pOn ? '1' : '0.45'}; transition:all 0.2s;">📷<span style="position:absolute; top:-2px; right:1px; font-size:8px; font-weight:800; color:#f9a8d4; opacity:0.75; pointer-events:none;">P</span></button>
                <button type="button" id="mossad-btn-dl-video" title="Download videos (V)" style="position:relative; background:${vOn ? 'rgba(56,189,248,0.2)' : 'transparent'}; border:${vOn ? '1px solid #38bdf8' : '1px solid transparent'}; border-radius:4px; cursor:pointer; font-size:12px; padding:2px 7px 1px 5px; opacity:${vOn ? '1' : '0.45'}; transition:all 0.2s;">🎬<span style="position:absolute; top:-2px; right:1px; font-size:8px; font-weight:800; color:#7dd3fc; opacity:0.75; pointer-events:none;">V</span></button>
            </div>`;
            const curPd = mossadPdAction();

            panel.innerHTML = `
                ${!isHf ? `
                <div style="display:flex; flex-direction:column; gap:5px;">
                  <div style="font-size:10px; font-weight:800; letter-spacing:0.06em; color:#60a5fa; text-transform:uppercase;">SLIDESHOW</div>
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                    ${isPinterest ? `
                    <div style="display: flex; flex-direction: column; gap: 6px; background: rgba(255,255,255,0.03); padding: 6px; border-radius: 8px; border: 1px solid #374151; flex: 1;">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <span style="font-weight: bold; color: #60a5fa;">📌 Pinterest Режим</span>
                            <label title="Авто «Показать в полном масштабе»: на каждом новом пине (слайдшоу, стрелки, ручной переход) скрипт ждёт до 8 с кнопку главного пина и жмёт её один раз" style="display:flex; align-items:center; gap:3px; cursor:pointer; font-size:11px;">
                                <input id="mossad-cb-fs" type="checkbox" style="accent-color:#3b82f6;" ${config.pinterestAutoFS ? 'checked' : ''}> <span data-mossad-label="pinAutoFS">${LH('pinAutoFS')}</span>
                            </label>
                        </div>
                        <div style="display: flex; gap: 4px; align-items: center; flex-wrap: wrap;">
                            <span style="color:#9ca3af;" title="Какой из похожих пинов открыть следующим" data-mossad-label="pinModeLabel">${LH('pinModeLabel')}</span>
                            <div role="group" style="display:inline-flex; border:1px solid #4b5563; border-radius:5px; overflow:hidden;">
                                <button class="mossad-pmode" data-mode="rand" title="rand — случайный из первых 30 похожих пинов" style="border:none; border-right:1px solid #4b5563; padding:2px 7px; cursor:pointer; font-size:11px;" data-mossad-label="pinRand">${LH('pinRand')}</button>
                                <button class="mossad-pmode" data-mode="+1" title="+1 — по очереди: 1-й, 2-й, 3-й… похожий пин (счёт продолжается от пина к пину, по кругу до 30)" style="border:none; border-right:1px solid #4b5563; padding:2px 7px; cursor:pointer; font-size:11px;" data-mossad-label="pinPlus1">${LH('pinPlus1')}</button>
                                <span class="mossad-pmode" data-mode="n" title="№ N — всегда N-й похожий пин (1–30). Клик по полю включает этот режим" style="display:inline-flex; align-items:center; gap:2px; padding:0 4px; cursor:pointer; font-size:11px;"><span data-mossad-label="pinNum">${LH('pinNum')}</span><input id="mossad-in-pmode-n" type="number" min="1" max="30" value="${pinterestModeIsNumber(config.pinterestMode) ? config.pinterestMode : '3'}" style="width:32px; background:#111827; border:1px solid #4b5563; color:#fff; border-radius:3px; text-align:center; font-size:11px;"></span>
                            </div>
                            <div role="group" title="Направление слайдшоу: ▶ вперёд — новые пины; ◀ назад — по истории (в начале истории — дальше вперёд)" style="display:inline-flex; border:1px solid #4b5563; border-radius:5px; overflow:hidden; margin-left:auto;">
                                <button class="mossad-pdir" data-dir="back" title="◀ Слайдшоу назад по истории" style="border:none; border-right:1px solid #4b5563; padding:2px 6px; cursor:pointer; font-size:11px;" data-mossad-label="pinDirBack">${LH('pinDirBack')}</button>
                                <button class="mossad-pdir" data-dir="fwd" title="▶ Слайдшоу вперёд по новым пинам" style="border:none; padding:2px 6px; cursor:pointer; font-size:11px;" data-mossad-label="pinDirFwd">${LH('pinDirFwd')}</button>
                            </div>
                        </div>
                        <div style="display: flex; justify-content: space-between; align-items: center;" title="Похожий пин клавишей 1..9, 0, Q..P, A..L, Z..M (по клавиатуре, в любой раскладке; занятые хоткеями MOSSAD пропускаются). «Фокус» — только выделить пин (как Tab), открыть — Пробел/Enter. «Переход» — сразу открыть. «…номера по Shift» — номера видны, пока зажат Shift или включён CapsLock">
                            <span style="color:#9ca3af;" data-mossad-label="pinJumpLabel">${LH('pinJumpLabel')}</span>
                            <select id="mossad-sel-pjump" style="background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; padding:2px; font-size:11px;"><option value="off" ${pinterestJumpMode() === 'off' ? 'selected' : ''} data-mossad-label="pinJumpOff">${LH('pinJumpOff')}</option><option value="focus" ${pinterestJumpMode() === 'focus' ? 'selected' : ''} data-mossad-label="pinJumpFocus">${LH('pinJumpFocus')}</option><option value="keys" ${pinterestJumpMode() === 'keys' ? 'selected' : ''} data-mossad-label="pinJumpKeys">${LH('pinJumpKeys')}</option><option value="badges" ${pinterestJumpMode() === 'badges' ? 'selected' : ''} data-mossad-label="pinJumpBadges">${LH('pinJumpBadges')}</option><option value="shift" ${pinterestJumpMode() === 'shift' ? 'selected' : ''} data-mossad-label="pinJumpShift">${LH('pinJumpShift')}</option></select>
                        </div>
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <span style="color:#9ca3af;">Тип:</span>
                            <select id="mossad-sel-ptype" style="background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; padding:2px; font-size:11px;">
                                <option value="ratio" ${config.pinterestFilterType === 'ratio' ? 'selected' : ''}>Пропорция %</option>
                                <option value="all" ${config.pinterestFilterType === 'all' ? 'selected' : ''}>Все</option>
                                <option value="image" ${config.pinterestFilterType === 'image' ? 'selected' : ''}>Только Фото</option>
                                <option value="video" ${config.pinterestFilterType === 'video' ? 'selected' : ''}>Только Видео</option>
                            </select>
                        </div>
                        ${isRatio ? `
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 4px;">
                            <label style="display:flex; align-items:center; gap:2px;" title="Не монетка и не строгое чередование: серии бывают, но чем длиннее серия фото, тем вероятнее видео (и наоборот); доля за ~20 последних пинов тянется к заданной. 50/50: после 3 фото подряд ≈80% видео">🖼 Фото %: <input id="mossad-in-photo-pct" type="number" min="0" max="100" value="${config.pinterestPhotoPercent ?? 50}" style="width:36px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center; font-size:11px;"></label>
                            <label style="display:flex; align-items:center; gap:2px;">🎬 Видео %: <input id="mossad-in-video-pct" type="number" min="0" max="100" value="${100 - (config.pinterestPhotoPercent ?? 50)}" style="width:36px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center; font-size:11px;"></label>
                        </div>
                        ` : ''}
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <label title="Макс. длительность видео в секундах (0 = без лимита)" style="display:flex; justify-content:space-between; align-items:center; width:100%;">
                                Макс. видео (сек): <input id="mossad-in-vmax" type="number" min="0" max="999" value="${config.pinterestMaxVideoDuration || 0}" style="width:40px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center; font-size:11px;">
                            </label>
                        </div>
                    </div>
                    ` : `
                    <div style="display: grid; grid-template-columns: auto 24px auto; grid-template-rows: 24px 24px 24px; gap: 2px 4px; align-items: center; justify-items: center; flex-shrink: 0;">
                        <div></div>
                        <button class="mossad-dpad" data-dir="up" title="Step Up" style="background: ${dirs.includes('up') ? '#10b981' : '#1f2937'}; border: 1px solid #374151; color: #fff; width:24px; height:24px; border-radius:4px; cursor:pointer; font-size:11px; padding:0; display:flex; align-items:center; justify-content:center;" data-mossad-label="dpadUp">${LH('dpadUp')}</button>
                        <div></div>
                        <button class="mossad-dpad" data-dir="left" title="Step Left" style="background: ${dirs.includes('left') ? '#10b981' : '#1f2937'}; border: 1px solid #374151; color: #fff; width:24px; height:24px; border-radius:4px; cursor:pointer; font-size:11px; padding:0; display:flex; align-items:center; justify-content:center;" data-mossad-label="dpadLeft">${LH('dpadLeft')}</button>
                        <button id="mossad-dpad-loop" title="Loop feed (R): wrap to start at feed end" style="background: ${config.loopFeed ? '#10b981' : '#1f2937'}; border: 1px solid ${config.loopFeed ? '#059669' : '#374151'}; color: ${config.loopFeed ? '#fff' : '#9ca3af'}; width:24px; height:24px; border-radius:4px; cursor:pointer; font-weight:bold; font-size:12px; padding:0; display:flex; align-items:center; justify-content:center; transition:all 0.2s;" data-mossad-label="dpadLoop">${LH('dpadLoop')}</button>
                        <button class="mossad-dpad" data-dir="right" title="Step Right" style="background: ${dirs.includes('right') ? '#10b981' : '#1f2937'}; border: 1px solid #374151; color: #fff; width:24px; height:24px; border-radius:4px; cursor:pointer; font-size:11px; padding:0; display:flex; align-items:center; justify-content:center;" data-mossad-label="dpadRight">${LH('dpadRight')}</button>
                        <label title="Fullscreen during slideshow (F)" style="display:inline-flex; align-items:center; gap:2px; cursor:pointer; font-size:10px; font-weight:700; color:#d1d5db; white-space:nowrap;">
                            <input id="mossad-cb-universal-fs" type="checkbox" style="accent-color:#3b82f6; margin:0;" ${(config.autoFS !== undefined ? config.autoFS : config.pinterestAutoFS) ? 'checked' : ''}>
                            <span><u>F</u>S</span>
                        </label>
                        <button class="mossad-dpad" data-dir="down" title="Step Down" style="background: ${dirs.includes('down') ? '#10b981' : '#1f2937'}; border: 1px solid #374151; color: #fff; width:24px; height:24px; border-radius:4px; cursor:pointer; font-size:11px; padding:0; display:flex; align-items:center; justify-content:center;" data-mossad-label="dpadDown">${LH('dpadDown')}</button>
                        <label title="DBL: Allow downloading duplicates during slideshow with DBL tag without skipping (D)" style="display:inline-flex; align-items:center; gap:2px; cursor:pointer; font-size:10px; font-weight:700; color:#d1d5db; white-space:nowrap;">
                            <input id="mossad-cb-allow-dup" type="checkbox" style="accent-color:#3b82f6; margin:0;" ${config.allowDuplicates ? 'checked' : ''}>
                            <span><u>D</u>BL</span>
                        </label>
                    </div>
                    `}
                    <div style="display:flex; flex-direction:column; align-items:flex-start; justify-content:center; gap:4px; white-space:nowrap;">
                        <label title="Video loops (key 1: cycle 1→5)" style="display:flex; justify-content:space-between; align-items:center; gap:4px; width:100px;">
                            <span><u>1</u>. Video ↻</span> <input id="mossad-in-loops" type="number" min="1" max="100" value="${config.videoLoops}" style="width:34px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center;">
                        </label>
                        <label title="Photo duration, sec (key 2: +2, cycle 1→15)" style="display:flex; justify-content:space-between; align-items:center; gap:4px; width:100px;">
                            <span><u>2</u>. Photo s</span> <input id="mossad-in-pdelay" type="number" min="0" max="999" value="${config.slideshowDelay}" style="width:34px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center;">
                        </label>
                        <label title="Pause after video, sec (key 3: +2, cycle 1→15)" style="display:flex; justify-content:space-between; align-items:center; gap:4px; width:100px;">
                            <span><u>3</u>. Pause s</span> <input id="mossad-in-vdelay" type="number" min="0" max="999" value="${config.delayAfterVideo}" style="width:34px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center;">
                        </label>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; justify-content:space-between; align-self:stretch; gap:6px; flex:1; min-width:0;">
                        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
                            <span style="font-size:11px; color:#9ca3af; text-align:right; line-height:1.15;">Pause when inactive:</span>
                            <div style="display:flex; align-items:center; gap:10px; font-size:12px;">
                                <label title="Pause slideshow when switching browser tab (T)" style="display:inline-flex; align-items:center; gap:4px; cursor:pointer;"><input id="mossad-cb-tab" type="checkbox" style="accent-color:#3b82f6; margin:0;" ${config.stopOnTabSwitch ? 'checked' : ''}> <span><u>T</u>ab</span></label>
                                <label title="Pause slideshow when browser loses focus (B)" style="display:inline-flex; align-items:center; gap:4px; cursor:pointer;"><input id="mossad-cb-brsr" type="checkbox" style="accent-color:#3b82f6; margin:0;" ${config.stopOnBrsrSwitch ? 'checked' : ''}> <span><u>B</u>rowser</span></label>
                            </div>
                        </div>
                        ${isGrok ? `
                        <div style="display:flex; align-items:center; gap:5px; margin-top:auto;">
                            ${!hasBss ? `
                            <button id="mossad-btn-bss-collect" type="button" style="background:#1f2937; border:1px solid #374151; border-radius:4px; padding:3px 9px; color:#93c5fd; cursor:pointer; font-weight:bold; font-size:11px; white-space:nowrap;" title="Collect links for Large Slideshow (L)"><u>L</u>arge slideshow</button>
                            ` : `
                            <span style="font-size:11px; color:#93c5fd; font-weight:700; white-space:nowrap;"><u>L</u>arge slideshow</span>
                            <button id="mossad-btn-export-list" type="button" style="background:#1f2937; border:1px solid #374151; border-radius:4px; padding:2px 7px; color:#fbbf24; cursor:pointer; font-weight:bold; font-size:11px;" title="Download collected links list (.txt)" data-mossad-label="exportList">${LH('exportList')}</button>
                            <button id="mossad-btn-bss-stop" type="button" style="background:#7f1d1d; border:1px solid #ef4444; border-radius:4px; padding:2px 7px; color:#fecaca; cursor:pointer; font-weight:bold; font-size:11px;" title="Stop Large Slideshow and clear collected list (L)">■</button>
                            `}
                        </div>
                        ` : ''}
                    </div>
                  </div>
                </div>
                <div style="border-top: 1px solid #374151; margin: 2px 0;"></div>
                ` : ''}

                <div style="display:flex; flex-direction:column; gap:5px;">
                  <div style="font-size:10px; font-weight:800; letter-spacing:0.06em; color:#34d399; text-transform:uppercase;">DOWNLOADS</div>
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                    ${dlGroup}
                    ${isHf ? `
                    <div style="flex:1; display:flex; align-items:center; justify-content:center; gap:5px; min-width:0;">
                        <span style="font-size:10px; color:#cbd5e1; white-space:nowrap;" title="Auto-save generated Hugging Face Space outputs">🤖 HF Auto-DL:</span>
                        <select id="mossad-sel-hf-autosave" style="background:#1f2937; border:1px solid #374151; color:#38bdf8; border-radius:4px; padding:2px 4px; font-size:11px; max-width:120px;">
                            <option value="off" ${config.hfAutoSave === 'off' ? 'selected' : ''} title="Do not auto-save">Off</option>
                            <option value="page" ${config.hfAutoSave === 'page' ? 'selected' : ''} title="Auto-save on this page only">This page</option>
                            <option value="space" ${config.hfAutoSave === 'space' ? 'selected' : ''} title="Auto-save for this Space">This Space</option>
                            <option value="always" ${config.hfAutoSave === 'always' ? 'selected' : ''} title="Auto-save on all Spaces">All Spaces</option>
                        </select>
                    </div>
                    ` : `
                    <div style="flex:1; display:flex; align-items:center; justify-content:center; gap:5px;" title="Action after download (key A)">
                        <span style="text-align:right; line-height:1.05; font-size:10px; color:#9ca3af;"><u>A</u>fter<br>download</span>
                        <select id="mossad-sel-pd" style="background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; padding:2px 4px; font-size:11px;" title="Action after download (key A)">
                            <option value="none" ${curPd === 'none' ? 'selected' : ''} title="Do nothing after download" data-mossad-label="pdNone">${LH('pdNone')}</option>
                            <option value="wait_end" ${curPd === 'wait_end' ? 'selected' : ''} title="Watch video to the end, then step +1 in slideshow direction" data-mossad-label="pdWaitEnd">${LH('pdWaitEnd')}</option>
                            <option value="always" ${curPd === 'always' ? 'selected' : ''} title="Do not wait, step +1 immediately after download" data-mossad-label="pdUpAlways">${LH('pdUpAlways')}</option>
                            ${isGrok ? `<option value="del" ${curPd === 'del' ? 'selected' : ''} title="Move post to Trash after download (Grok only)" data-mossad-label="pdDel">${LH('pdDel')}</option>`
                              : (curPd === 'del' ? `<option value="del" selected disabled title="Grok only">${LH('pdDel')} (Grok only)</option>` : '')}
                        </select>
                    </div>
                    `}
                    <span style="font-size:11px; color:#9ca3af; white-space:nowrap;" title="Total successful downloads on this site">Downloads: <b id="mossad-txt-site-dl-count" style="color:#38bdf8;">${typeof mossadGetSiteDlCount === 'function' ? mossadGetSiteDlCount() : 0}</b></span>
                  </div>
                  <div style="display: flex; align-items: center; gap: 6px;">
                    <label title="Use custom filename template on download" style="display:flex; align-items:center; gap:4px; white-space:nowrap; cursor:pointer;">
                        <input id="mossad-cb-fn-tpl" type="checkbox" style="accent-color:#3b82f6;" ${config.filenameTemplateEnabled ? 'checked' : ''}> <span>File name</span>
                    </label>
                    <div style="position:relative; flex:1; min-width:0; display:flex;">
                        <input id="mossad-in-fn-tpl" type="text" placeholder="${getDefaultFilenameTemplate()}" value="${(config.filenameTemplate || '').replace(/"/g, '&quot;')}"
                            title="Filename template: {id8} {conv4} {domain} {domainfull} {account} {username} {desc} {title} {date} {time} {ext} {n} {oldname} — F2: focus / tags"
                            style="width:100%; min-width:0; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; padding:2px 24px 2px 5px; font-size:11px;">
                        <button id="mossad-btn-tpl-f2" type="button" title="F2 — focus filename field (press F2 again — open tags)" style="position:absolute; top:-6px; right:3px; background:rgba(31,41,55,0.92); border:1px solid #4b5563; color:#93c5fd; border-radius:3px; padding:0 3px; font-size:9px; font-weight:700; line-height:1.2; cursor:pointer; opacity:0.85;" data-mossad-label="tplF2Btn">${LH('tplF2Btn')}</button>
                    </div>
                    <button class="mossad-tpl-help-btn" data-for="mossad-in-fn-tpl" title="Filename tags & live preview" style="background:#1f2937; border:1px solid #4b5563; color:#fbbf24; border-radius:4px; padding:2px 6px; cursor:pointer; font-size:10px; font-weight:700; font-family:monospace; flex:none;" data-mossad-label="tplTagsBtn">${LH('tplTagsBtn')}</button>
                    <button id="mossad-btn-reset-tpl-inline" type="button" title="Reset filename template to default for ${rootDomain}" style="background:#1f2937; border:1px solid #374151; color:#f87171; border-radius:4px; padding:2px 6px; cursor:pointer; font-size:11px; flex:none;">↺</button>
                  </div>
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                    <label title="Embed metadata (Source URL, prompt, model) into downloaded PNG / JPEG / WebP / MP4 files" style="display:flex; align-items:center; gap:4px; white-space:nowrap; cursor:pointer; font-size:11px; color:#e5e7eb;">
                        <input id="mossad-cb-embed-meta" type="checkbox" style="accent-color:#10b981;" ${config.embedMetadataEnabled !== false ? 'checked' : ''}>
                        <span>Metadata</span>
                    </label>
                    <span id="mossad-txt-meta-status" style="flex:1; min-width:0; font-size:10px; color:${config.embedMetadataEnabled !== false ? '#6ee7b7' : '#6b7280'}; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${config.embedMetadataEnabled !== false ? ((isGrok || isHf) ? 'Prompt + URL' : 'Source URL') : 'off'}</span>
                    <button class="mossad-tpl-help-btn" data-for="mossad-in-fn-tpl" data-tab="metadata" type="button" title="View metadata fields & live preview for current page" style="background:#1f2937; border:1px solid #4b5563; color:#6ee7b7; border-radius:4px; padding:2px 6px; cursor:pointer; font-size:10px; font-weight:700; flex:none;">👁 Meta</button>
                  </div>
                  ${isHf ? `
                  <label title="Warn before generating if previous output has not been downloaded yet" style="display:flex; align-items:center; gap:5px; font-size:11px; color:#e5e7eb; cursor:pointer;"><input id="mossad-cb-hf-warn-unsaved" type="checkbox" style="accent-color:#f59e0b;" ${config.hfWarnUnsaved !== false ? 'checked' : ''}> Protect unsaved</label>
                  ` : ''}
                </div>

                <div style="border-top: 1px solid #374151; margin: 2px 0;"></div>

                <div style="display:flex; flex-direction:column; gap:5px;">
                  <div style="font-size:10px; font-weight:800; letter-spacing:0.06em; color:#a78bfa; text-transform:uppercase;">INTERFACE</div>
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                    <div style="display:flex; align-items:center; gap:2px; background:#1f2937; border:1px solid #374151; border-radius:4px; padding:1px 4px;" title="Sync zoom for panel and floating widgets">
                        <span style="font-size:10px; color:#9ca3af;">🔍</span>
                        <button id="mossad-btn-zoom-dec" style="background:transparent; border:none; color:#e5e7eb; cursor:pointer; font-weight:bold; font-size:12px; padding:0 2px;" title="Zoom out" data-mossad-label="zoomDec">${LH('zoomDec')}</button>
                        <span id="mossad-zoom-val" style="font-size:10px; color:#60a5fa; cursor:pointer; min-width:28px; text-align:center;" title="Click to reset zoom to 100%">${Math.round((config.widgetZoom || 1) * 100)}%</span>
                        <button id="mossad-btn-zoom-inc" style="background:transparent; border:none; color:#e5e7eb; cursor:pointer; font-weight:bold; font-size:12px; padding:0 2px;" title="Zoom in" data-mossad-label="zoomInc">${LH('zoomInc')}</button>
                    </div>
                    ${isGrok ? `
                    <div style="display:flex; align-items:center; gap:5px; font-size:11px;">
                        <span style="color:#9ca3af;" title="Grok UI mode for this container">UI:</span>
                        <div role="group" style="display:inline-flex; border:1px solid #374151; border-radius:5px; overflow:hidden;">
                            <button type="button" class="mossad-grok-ui-btn" data-mode="auto" title="Auto — automatically detects mode (Old: /imagine/saved, New: /library)" style="border:none; border-right:1px solid #374151; padding:2px 7px; cursor:pointer; font-size:10px;">Auto</button>
                            <button type="button" class="mossad-grok-ui-btn" data-mode="old" title="Old — library at /imagine/saved, classic slideshow" style="border:none; border-right:1px solid #374151; padding:2px 7px; cursor:pointer; font-size:10px;">Old</button>
                            <button type="button" class="mossad-grok-ui-btn" data-mode="new" title="New — library at /library" style="border:none; padding:2px 7px; cursor:pointer; font-size:10px;">New</button>
                        </div>
                    </div>
                    ` : ''}
                  </div>
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; font-size:11px;">
                    <button id="mossad-panel-account-btn" type="button" style="background:#1f2937; border:1px solid #374151; border-radius:4px; color:#93c5fd; padding:2px 7px; cursor:pointer; font-size:10px; max-width:190px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${(typeof mossadGetAccount === 'function' && mossadGetAccount()) ? `Container account ({account}): ${mossadGetAccount()} (click to change)` : 'Set container account ({account})'}">${(typeof mossadGetAccount === 'function' && mossadGetAccount()) ? `👤 ${mossadGetAccount().length > 20 ? mossadGetAccount().slice(0, 19) + '…' : mossadGetAccount()}` : '👤 Set account'}</button>
                    <label title="Show or hide top floating widgets bar (quota, history, listener)" style="display:inline-flex; align-items:center; gap:4px; color:#d1d5db; cursor:pointer;">
                        <input id="mossad-cb-widgets-vis" type="checkbox" style="accent-color:#38bdf8; margin:0;" ${!_pillsHidden ? 'checked' : ''}>
                        <span>Widgets</span>
                    </label>
                  </div>
                </div>

                <div style="border-top: 1px solid #374151; margin: 2px 0;"></div>
                <div style="display:flex; gap:6px;">
                    <button id="mossad-btn-hk" style="flex:1; background:#374151; border:1px solid #4b5563; border-radius:4px; padding:6px 12px; color:#60a5fa; cursor:pointer; font-weight:bold; font-size:13px; transition:all 0.2s; display:flex; align-items:center; justify-content:center; gap:6px;" title="Open Settings (Ctrl+F1)"><span>⚙</span> <span>Settings</span></button>
                    <button id="mossad-btn-wiz" style="flex:1; background:#1e3a8a; border:1px solid #3b82f6; border-radius:4px; padding:6px 12px; color:#93c5fd; cursor:pointer; font-weight:bold; font-size:12px; transition:all 0.2s; display:flex; align-items:center; justify-content:center; gap:5px;" title="Setup Wizard for ${rootDomain} (M)">🪄 <span data-mossad-label="masterBtn">${LH('masterBtn').replace(/^M/, '<u>M</u>')}</span></button>
                </div>
            `;
            
            // Listeners for panel
            panel.querySelectorAll('.mossad-dpad').forEach(btn => {
                btn.onclick = () => Settings.set('slideshowDirections', [btn.dataset.dir]);
            });
            const btnLoop = panel.querySelector('#mossad-dpad-loop');
            if (btnLoop) {
                btnLoop.onclick = () => {
                    const nextVal = !config.loopFeed;
                    Settings.set('loopFeed', nextVal);
                    showToast(nextVal ? '🔁 Повтор плейлиста включен (R)' : '➡️ Повтор плейлиста выключен');
                    window.updateWidgetUI();
                };
            }
            const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

            if (isPinterest) {
                // v1.3.51: сегменты [rand][+1][№ N] и [◀][▶] — активный подсвечен; сохраняем тихо (без перерисовки,
                // фокус в поле не теряется). Раньше выбранный «№» ничем не выделялся. ANTI_PATTERNS §30.
                const paintPinterestSegs = () => {
                    panel.querySelectorAll('.mossad-pmode').forEach(el => {
                        const m = el.dataset.mode;
                        const on = m === 'n' ? pinterestModeIsNumber(config.pinterestMode) : config.pinterestMode === m;
                        mossadPaintSeg(el, on);
                    });
                    panel.querySelectorAll('.mossad-pdir').forEach(el => mossadPaintSeg(el, (config.pinterestDir === 'back' ? 'back' : 'fwd') === el.dataset.dir));
                };
                const inN = panel.querySelector('#mossad-in-pmode-n');
                const numVal = () => String(Math.min(30, Math.max(1, parseInt(inN && inN.value, 10) || 1)));
                panel.querySelectorAll('.mossad-pmode').forEach(el => {
                    el.onclick = () => {
                        const m = el.dataset.mode === 'n' ? numVal() : el.dataset.mode;
                        if (config.pinterestMode !== m) Settings.setQuiet('pinterestMode', m);
                        paintPinterestSegs();
                    };
                });
                if (inN) {
                    inN.oninput = debounce(() => {
                        Settings.setQuiet('pinterestMode', numVal());
                        paintPinterestSegs();
                    }, 300);
                }
                const selPJump = panel.querySelector('#mossad-sel-pjump');
                if (selPJump) selPJump.onchange = (e) => { Settings.setQuiet('pinterestJumpKeys', e.target.value); pinterestJumpApply(); };
                panel.querySelectorAll('.mossad-pdir').forEach(el => {
                    el.onclick = () => {
                        Settings.setQuiet('pinterestDir', el.dataset.dir === 'back' ? 'back' : 'fwd');
                        paintPinterestSegs();
                    };
                });
                paintPinterestSegs();
                const selPType = panel.querySelector('#mossad-sel-ptype');
                if (selPType) {
                    selPType.onchange = (e) => Settings.set('pinterestFilterType', e.target.value);
                }
                const inPhotoPct = panel.querySelector('#mossad-in-photo-pct');
                const inVideoPct = panel.querySelector('#mossad-in-video-pct');
                if (inPhotoPct && inVideoPct) {
                    inPhotoPct.oninput = debounce((e) => {
                        let pVal = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0));
                        inVideoPct.value = 100 - pVal;
                        Settings.set('pinterestPhotoPercent', pVal);
                    }, 300);
                    inVideoPct.oninput = debounce((e) => {
                        let vVal = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0));
                        let pVal = 100 - vVal;
                        inPhotoPct.value = pVal;
                        Settings.set('pinterestPhotoPercent', pVal);
                    }, 300);
                }
                const inVMax = panel.querySelector('#mossad-in-vmax');
                if (inVMax) {
                    inVMax.oninput = debounce((e) => {
                        Settings.set('pinterestMaxVideoDuration', Math.max(0, parseInt(e.target.value, 10) || 0));
                    }, 300);
                }
                const cbFS = panel.querySelector('#mossad-cb-fs');
                if (cbFS) {
                    cbFS.onchange = (e) => Settings.set('pinterestAutoFS', e.target.checked);
                }
            }
            // Инпуты таймеров (Видео круги, Фото задержка, Пауза после видео) доступны ВСЕГДА
            // v1.3.41: 0 с — допустимое значение (раньше «0 || 3» / «0 || 2» превращало 0 в 3 / 2 с, а для фото min был 1).
            // Пустое/некорректное поле — значение не меняется.
            const numOr = (v, fallback) => { const n = parseFloat(v); return isFinite(n) ? n : fallback; };
            const inLoops = panel.querySelector('#mossad-in-loops');
            if (inLoops) inLoops.oninput = debounce((e) => {
                Settings.set('videoLoops', Math.max(1, Math.round(numOr(e.target.value, config.videoLoops))));
                if (typeof mossadSyncVideoLoopState === 'function') mossadSyncVideoLoopState();
            }, 300);
            const inPdelay = panel.querySelector('#mossad-in-pdelay');
            if (inPdelay) inPdelay.oninput = debounce((e) => Settings.set('slideshowDelay', Math.max(0, numOr(e.target.value, config.slideshowDelay))), 300);
            const inVdelay = panel.querySelector('#mossad-in-vdelay');
            if (inVdelay) inVdelay.oninput = debounce((e) => Settings.set('delayAfterVideo', Math.max(0, numOr(e.target.value, config.delayAfterVideo))), 300);
            const btnDlPhoto = panel.querySelector('#mossad-btn-dl-photo');
            const btnDlVideo = panel.querySelector('#mossad-btn-dl-video');
            const updateDlButtonsUI = () => {
                const dt = config.downloadType || 'video';
                const hasPhoto = dt === 'photo' || dt === 'all';
                const hasVideo = dt === 'video' || dt === 'all';
                if (btnDlPhoto) {
                    btnDlPhoto.style.background = hasPhoto ? 'rgba(244,114,182,0.2)' : 'transparent';
                    btnDlPhoto.style.border = hasPhoto ? '1px solid #f472b6' : '1px solid transparent';
                    btnDlPhoto.style.boxShadow = hasPhoto ? '0 0 6px rgba(244,114,182,0.35)' : 'none';
                    btnDlPhoto.style.opacity = hasPhoto ? '1' : '0.45';
                }
                if (btnDlVideo) {
                    btnDlVideo.style.background = hasVideo ? 'rgba(56,189,248,0.2)' : 'transparent';
                    btnDlVideo.style.border = hasVideo ? '1px solid #38bdf8' : '1px solid transparent';
                    btnDlVideo.style.boxShadow = hasVideo ? '0 0 6px rgba(56,189,248,0.35)' : 'none';
                    btnDlVideo.style.opacity = hasVideo ? '1' : '0.45';
                }
            };
            if (btnDlPhoto) {
                btnDlPhoto.onclick = () => {
                    const dt = config.downloadType || 'video';
                    let next = 'none';
                    if (dt === 'all') next = 'video';
                    else if (dt === 'photo') next = 'none';
                    else if (dt === 'video') next = 'all';
                    else next = 'photo';
                    Settings.set('downloadType', next);
                    if (window.MOSSAD_ENGINES?.huggingface?.syncConfig) window.MOSSAD_ENGINES.huggingface.syncConfig();
                    updateDlButtonsUI();
                    if (typeof window.updateSlideshowHud === 'function') window.updateSlideshowHud();
                    showToast(`📷 Скачивание фото: ${next === 'photo' || next === 'all' ? 'ВКЛ' : 'ВЫКЛ'}`);
                };
            }
            if (btnDlVideo) {
                btnDlVideo.onclick = () => {
                    const dt = config.downloadType || 'video';
                    let next = 'none';
                    if (dt === 'all') next = 'photo';
                    else if (dt === 'video') next = 'none';
                    else if (dt === 'photo') next = 'all';
                    else next = 'video';
                    Settings.set('downloadType', next);
                    if (window.MOSSAD_ENGINES?.huggingface?.syncConfig) window.MOSSAD_ENGINES.huggingface.syncConfig();
                    updateDlButtonsUI();
                    if (typeof window.updateSlideshowHud === 'function') window.updateSlideshowHud();
                    showToast(`🎬 Скачивание видео: ${next === 'video' || next === 'all' ? 'ВКЛ' : 'ВЫКЛ'}`);
                };
            }
            const selPd = panel.querySelector('#mossad-sel-pd');
            if (selPd) selPd.onchange = (e) => Settings.set('pdAction', e.target.value);
            const selHfAutoSave = panel.querySelector('#mossad-sel-hf-autosave');
            if (selHfAutoSave) {
                selHfAutoSave.onchange = (e) => {
                    const val = e.target.value;
                    Settings.set('hfAutoSave', val);
                    if (window.MOSSAD_ENGINES?.huggingface?.syncConfig) window.MOSSAD_ENGINES.huggingface.syncConfig();
                    if (val === 'space') {
                        if (window.MOSSAD_ENGINES?.huggingface?.setSpaceAutoSave) {
                            window.MOSSAD_ENGINES.huggingface.setSpaceAutoSave(true);
                        } else if (window.MOSSAD_ENGINES?.huggingface) {
                            const meta = window.MOSSAD_ENGINES.huggingface.getSpaceMetadata();
                            localStorage.setItem(`mossad_hf_autosave_${meta.space}`, 'true');
                        }
                    }
                    if (topHfAutoSel) topHfAutoSel.value = val;
                    showToast(`🤖 HF Автосохранение: ${selHfAutoSave.options[selHfAutoSave.selectedIndex].text}`);
                };
            }
            panel.querySelector('#mossad-cb-fn-tpl').onchange = (e) => Settings.set('filenameTemplateEnabled', e.target.checked);
            const cbEmbedMeta = panel.querySelector('#mossad-cb-embed-meta');
            const txtMetaStatus = panel.querySelector('#mossad-txt-meta-status');
            if (cbEmbedMeta) {
                cbEmbedMeta.onchange = (e) => {
                    const on = e.target.checked;
                    Settings.set('embedMetadataEnabled', on);
                    if (txtMetaStatus) {
                        txtMetaStatus.textContent = on ? ((isGrok || isHf) ? 'Prompt + URL' : 'Source URL') : 'off';
                        txtMetaStatus.style.color = on ? '#6ee7b7' : '#6b7280';
                    }
                    showToast(on ? '🏷 Сохранение метаданных: ВКЛ' : '🏷 Сохранение метаданных: ВЫКЛ');
                };
            }
            const fnTplInput = panel.querySelector('#mossad-in-fn-tpl');
            const btnTplF2 = panel.querySelector('#mossad-btn-tpl-f2');
            if (btnTplF2 && fnTplInput) {
                btnTplF2.onclick = (e) => {
                    e.stopPropagation();
                    if (document.activeElement === fnTplInput) {
                        const hb = panel.querySelector('.mossad-tpl-help-btn');
                        if (hb) hb.click();
                    } else {
                        fnTplInput.focus();
                        fnTplInput.select();
                    }
                };
            }
            const _saveFnTpl = (e) => mossadSaveSiteTemplate(e.target.value); // v1.3.53: обновляет и 💾 GM-шаблон сайта
            mossadWireTplHelp(panel);
            fnTplInput.onblur   = _saveFnTpl;  // сохранить при потере фокуса (Tab / клик)
            fnTplInput.onchange = _saveFnTpl;  // сохранить при Enter

            const btnResetTplInline = panel.querySelector('#mossad-btn-reset-tpl-inline');
            if (btnResetTplInline) {
                btnResetTplInline.onclick = () => {
                    if (typeof GM_deleteValue === 'function') {
                        try { GM_deleteValue('mossad_tpl_' + rootDomain); } catch (_) {}
                    }
                    fnTplInput.value = '';
                    Settings.set('filenameTemplate', '');
                    showToast(`↺ Шаблон для ${rootDomain} сброшен к стандартному`);
                };
            }
            const btnBssCollect = panel.querySelector('#mossad-btn-bss-collect');
            if (btnBssCollect) {
                btnBssCollect.onclick = () => {
                    if (typeof isGrokSavedPage === 'function' && isGrokSavedPage() && typeof grokSaveCollection === 'function') {
                        grokSaveCollection(document.getElementById('mossad-gallery-collect'));
                        renderPanel();
                    } else if (typeof grokNavigateToSaved === 'function') {
                        grokNavigateToSaved();
                    } else {
                        showToast('📂 Откройте страницу Saved для сбора коллекции', true);
                    }
                };
            }
            const btnBssStop = panel.querySelector('#mossad-btn-bss-stop');
            if (btnBssStop) {
                btnBssStop.onclick = () => {
                    try { if (typeof grokStopGallerySlideshow === 'function') grokStopGallerySlideshow(); } catch (_) {}
                    try { if (typeof stopSlideshow === 'function') stopSlideshow(); } catch (_) {}
                    try {
                        if (typeof GALLERY_COLLECTION_KEY !== 'undefined') sessionStorage.removeItem(GALLERY_COLLECTION_KEY);
                        if (typeof GALLERY_COLLECT_ACTIVE_KEY !== 'undefined') sessionStorage.removeItem(GALLERY_COLLECT_ACTIVE_KEY);
                    } catch (_) {}
                    const barCol = document.getElementById('mossad-gallery-collect');
                    if (barCol) {
                        if (typeof mossadLabelEl === 'function') mossadLabelEl(barCol, 'collect');
                        barCol.dataset.collectedCount = '0';
                        barCol.style.background = '#1f2937';
                        barCol.style.color = '#e5e7eb';
                    }
                    const pl = document.getElementById('mossad-playlist-panel');
                    if (pl) pl.remove();
                    if (window.updateWidgetUI) window.updateWidgetUI();
                    showToast('■ Большое слайдшоу остановлено, список сброшен');
                };
            }
            const cbWidgetsVis = panel.querySelector('#mossad-cb-widgets-vis');
            if (cbWidgetsVis) {
                cbWidgetsVis.onchange = (e) => {
                    const wantHidden = !e.target.checked;
                    if (wantHidden !== _pillsHidden) {
                        btnTogglePills.click();
                    }
                };
            }

            const btnExportList = panel.querySelector('#mossad-btn-export-list');
            if (btnExportList) {
                btnExportList.onclick = () => {
                    if (typeof grokDownloadCollection === 'function') {
                        grokDownloadCollection();
                    } else {
                        showToast('⚠️ Экспорт списка доступен на Grok', true);
                    }
                };
            }

            const btnZoomDec = panel.querySelector('#mossad-btn-zoom-dec');
            const btnZoomInc = panel.querySelector('#mossad-btn-zoom-inc');
            const lblZoomVal = panel.querySelector('#mossad-zoom-val');
            if (btnZoomDec && btnZoomInc && lblZoomVal) {
                btnZoomDec.onclick = () => {
                    const cur = config.widgetZoom || 1.0;
                    const nxt = Math.max(0.6, Math.round((cur - 0.1) * 10) / 10);
                    config.widgetZoom = nxt;
                    Settings.save();
                    lblZoomVal.textContent = `${Math.round(nxt * 100)}%`;
                    if (window.applyWidgetZoom) window.applyWidgetZoom();
                };
                btnZoomInc.onclick = () => {
                    const cur = config.widgetZoom || 1.0;
                    const nxt = Math.min(1.8, Math.round((cur + 0.1) * 10) / 10);
                    config.widgetZoom = nxt;
                    Settings.save();
                    lblZoomVal.textContent = `${Math.round(nxt * 100)}%`;
                    if (window.applyWidgetZoom) window.applyWidgetZoom();
                };
                lblZoomVal.onclick = () => {
                    config.widgetZoom = 1.0;
                    Settings.save();
                    lblZoomVal.textContent = '100%';
                    if (window.applyWidgetZoom) window.applyWidgetZoom();
                };
            }
            const cbTab = panel.querySelector('#mossad-cb-tab');
            if (cbTab) cbTab.onchange = (e) => Settings.set('stopOnTabSwitch', e.target.checked);
            const cbBrsr = panel.querySelector('#mossad-cb-brsr');
            if (cbBrsr) cbBrsr.onchange = (e) => Settings.set('stopOnBrsrSwitch', e.target.checked);
            const cbCheckHist = panel.querySelector('#mossad-cb-check-history');
            if (cbCheckHist) {
                cbCheckHist.onchange = (e) => {
                    Settings.set('checkHistory', e.target.checked);
                    if (e.target.checked && typeof window.mossadLoadHistoryCache === 'function') window.mossadLoadHistoryCache();
                    try { window.dispatchEvent(new CustomEvent('mossad:check-history-changed')); } catch (_) {}
                    showToast(e.target.checked ? '✅ Проверка истории (дедупликация): ВКЛ' : '🚫 Проверка истории: ВЫКЛ (качать всё)');
                };
            }
            const cbHfWarn = panel.querySelector('#mossad-cb-hf-warn-unsaved');
            if (cbHfWarn) {
                cbHfWarn.onchange = (e) => {
                    Settings.set('hfWarnUnsaved', e.target.checked);
                    showToast(e.target.checked ? '🛡 Защита нескачанного: ВКЛ' : '⚡ Защита нескачанного: ВЫКЛ (без пауз)');
                };
            }
            const cbUniFS = panel.querySelector('#mossad-cb-universal-fs');
            if (cbUniFS) {
                cbUniFS.onchange = (e) => {
                    Settings.set('autoFS', e.target.checked);
                    Settings.set('pinterestAutoFS', e.target.checked);
                };
            }
            const cbAllowDup = panel.querySelector('#mossad-cb-allow-dup');
            if (cbAllowDup) {
                cbAllowDup.onchange = (e) => Settings.set('allowDuplicates', e.target.checked);
            }
            const selDblPos = panel.querySelector('#mossad-sel-dbl-pos');
            if (selDblPos) {
                selDblPos.onchange = (e) => {
                    Settings.set('dblPosition', e.target.value);
                    showToast(`DBL пометка: ${e.target.value === 'middle' ? 'В середине' : 'В конце'}`);
                };
            }
            if (rootDomain === 'grok.com') {
                const cbHold = panel.querySelector('#mossad-cb-holdpost');
                if (cbHold) {
                    cbHold.onchange = (e) => {
                        Settings.set('deleteHoldpost', e.target.checked);
                        Settings.set('deleteAutoconfirm', e.target.checked);
                    };
                }
                panel.querySelectorAll('.mossad-grok-ui-btn').forEach(btn => {
                    btn.onclick = () => {
                        if (typeof grokSetUiMode === 'function') {
                            const m = grokSetUiMode(btn.dataset.mode);
                            showToast(`🤖 Grok UI: ${m === 'auto' ? `Auto (${grokEffectiveUiMode()})` : m.toUpperCase()}`);
                        }
                    };
                });
                if (typeof grokRefreshUiModeBadges === 'function') grokRefreshUiModeBadges();
            }
            const btnPanelAcc = panel.querySelector('#mossad-panel-account-btn');
            if (btnPanelAcc) {
                btnPanelAcc.onclick = () => {
                    if (typeof mossadOpenAccountPromptModal === 'function') mossadOpenAccountPromptModal({ force: true });
                };
            }
            const inPlW = panel.querySelector('#mossad-in-playlist-w');
            if (inPlW) {
                inPlW.oninput = debounce((e) => {
                    const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                    Settings.set('playlistWidth', val);
                    if (val > 0) {
                        localStorage.setItem('mossad_playlist_width', String(val));
                    } else {
                        localStorage.removeItem('mossad_playlist_width');
                    }
                    const pl = document.getElementById('mossad-playlist-panel');
                    if (pl) {
                        pl.style.width = val > 0 ? (val + 'px') : '100%';
                    }
                }, 300);
            }
            const btnImportDb = panel.querySelector('#mossad-btn-import-db');
            const fileDbInput = panel.querySelector('#mossad-file-db');
            if (btnImportDb && fileDbInput) {
                btnImportDb.onclick = () => fileDbInput.click();
                btnImportDb.oncontextmenu = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (typeof syncHashesWithGitHub === 'function') {
                        syncHashesWithGitHub();
                    }
                };
                fileDbInput.onchange = (e) => {
                    const file = e.target.files && e.target.files[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = async (evt) => {
                        try {
                            const data = JSON.parse(evt.target.result);
                            {
                                const count = await importDownloadHistory(data);
                                showToast(`✅ Импортировано ${count} записей в базу хешей!`);
                            }
                        } catch (err) {
                            showToast('❌ Ошибка чтения JSON файла базы', true);
                        }
                    };
                    reader.readAsText(file, 'utf-8');
                };
            }
            panel.querySelector('#mossad-btn-hk').onclick = () => {
                openSettingsWindow(); // v1.3.45: последняя открытая вкладка (раньше всегда «Общие»)
            };
            const btnWiz = panel.querySelector('#mossad-btn-wiz');
            if (btnWiz) {
                btnWiz.onclick = () => { if (typeof mossadOpenSiteWizard === 'function') mossadOpenSiteWizard(hostname); };
            }
            const btnResetCfg = panel.querySelector('#mossad-btn-reset-cfg');
            if (btnResetCfg) {
                btnResetCfg.onclick = () => {
                    if (!confirm('Сбросить все настройки и горячие клавиши по умолчанию?')) return;
                    localStorage.removeItem(STORAGE_KEY);
                    localStorage.removeItem('mossad_playlist_width');
                    const pinnedHk = {};
                    try { getHotkeyPinned().forEach(k => { if (config.hk && config.hk[k]) pinnedHk[k] = JSON.parse(JSON.stringify(config.hk[k])); }); } catch (e) {}
                    Object.assign(config, JSON.parse(JSON.stringify(DEFAULT_CONFIG)));
                    try { Object.keys(config.hk).forEach(k => { config.hk[k] = hotkeyDefaultFor(k); }); } catch (e) {}
                    Object.assign(config.hk, pinnedHk);
                    const gd = GlobalDefaults.read();
                    if (gd) Object.assign(config, JSON.parse(JSON.stringify(gd)));
                    saveConfigToStorage();
                    location.reload();
                };
            }
        };

        container.append(topBar, hudRow, panel);
        const targetParent = document.body || document.documentElement;
        if (targetParent) {
            targetParent.appendChild(container);
        } else {
            window.addEventListener('DOMContentLoaded', () => {
                const b = document.body || document.documentElement;
                if (b && !container.isConnected) b.appendChild(container);
            });
        }

        // Actions (btnStart.onclick handles start/pause toggle)

        window.mossadSetScriptPaused = function(paused) {
            window._mossadPaused = Boolean(paused);
            if (window._mossadPaused) {
                try { if (typeof slideshowActive !== 'undefined' && slideshowActive && typeof pauseSlideshow === 'function') pauseSlideshow(); } catch (_) {}
            }
            topBar.style.opacity = window._mossadPaused ? '0.6' : '1';
            try { window.dispatchEvent(new CustomEvent('mossad:script-paused-changed', { detail: { paused: window._mossadPaused } })); } catch (_) {}
            showToast(window._mossadPaused ? '⏸ Работа MOSSAD приостановлена (Shift + показ меню — возобновить)' : '▶ Работа MOSSAD возобновлена');
        };

        window.cycleWidgetMenuState = () => {
            // 3-позиционная логика по Ctrl+Insert: bar -> panel -> hidden -> panel
            if (window.widgetState === 'hidden' || window.widgetState === 'bar') {
                window.widgetState = 'panel';
            } else {
                window.widgetState = 'hidden';
            }
            sessionStorage.setItem(SESSION_STATE_KEY, window.widgetState);
            window.updateWidgetUI();
        };

        window.updateWidgetUI = () => {
            const galleryRow = document.getElementById('mossad-gallery-row');
            const playlistPanel = document.getElementById('mossad-playlist-panel');

            sessionStorage.setItem(SESSION_STATE_KEY, window.widgetState);

            if (window.widgetState === 'hidden') {
                container.style.display = 'none';
                container.style.pointerEvents = 'none';
                topBar.style.display = 'none';
                panel.style.display = 'none';
                panel.style.pointerEvents = 'none';
                if (galleryRow) galleryRow.style.display = 'none';
                if (playlistPanel) playlistPanel.style.display = 'none';
            } else if (window.widgetState === 'bar') {
                container.style.display = 'flex';
                container.style.pointerEvents = 'none';
                topBar.style.display = 'flex';
                topBar.style.pointerEvents = 'auto';
                panel.style.display = 'none';
                panel.style.pointerEvents = 'none';
                panel.style.opacity = '0';
                if (galleryRow) {
                    const isRowOpen = sessionStorage.getItem('mossad_gallery_row_visible') === 'true';
                    galleryRow.style.display = isRowOpen ? 'flex' : 'none';
                    galleryRow.style.pointerEvents = isRowOpen ? 'auto' : 'none';
                }
                if (playlistPanel) {
                    playlistPanel.style.display = 'flex'; // v1.3.77: было 'block' — тело списка теряло предел и прокрутку
                    playlistPanel.style.pointerEvents = 'auto';
                    if (typeof grokApplyPlaylistAutoHeight === 'function') grokApplyPlaylistAutoHeight(playlistPanel);
                }
                btnTogglePanel.style.transform = 'rotate(0deg)';
                btnTogglePanel.style.color = '#9ca3af';
            } else if (window.widgetState === 'panel') {
                container.style.display = 'flex';
                container.style.pointerEvents = 'none';
                topBar.style.display = 'flex';
                topBar.style.pointerEvents = 'auto';
                if (galleryRow) {
                    const isRowOpen = sessionStorage.getItem('mossad_gallery_row_visible') === 'true';
                    galleryRow.style.display = isRowOpen ? 'flex' : 'none';
                    galleryRow.style.pointerEvents = isRowOpen ? 'auto' : 'none';
                }
                if (playlistPanel) {
                    playlistPanel.style.display = 'flex'; // v1.3.77: было 'block' — тело списка теряло предел и прокрутку
                    playlistPanel.style.pointerEvents = 'auto';
                    if (typeof grokApplyPlaylistAutoHeight === 'function') grokApplyPlaylistAutoHeight(playlistPanel);
                }
                renderPanel(); // re-render to reflect settings
                panel.style.display = 'flex';
                panel.style.pointerEvents = 'auto';
                panel.style.opacity = '1';
                panel.style.transform = 'translateY(0)';
                btnTogglePanel.style.transform = 'rotate(180deg)';
                btnTogglePanel.style.color = '#3b82f6';
            }
            
            const isAnyActive = !!(slideshowActive || window._mossadGalleryActive);
            if (isAnyActive) {
                btnStart.textContent = '❚❚';
                btnStart.title = 'Пауза слайдшоу (Insert)';
                btnStart.style.background = '#3b82f6'; // Bright blue
                btnStart.style.color = '#ffffff';
                btnStart.style.boxShadow = '0 0 10px rgba(59,130,246,0.6)';
            } else {
                btnStart.textContent = '▶';
                btnStart.title = 'Старт слайдшоу (Insert)';
                btnStart.style.background = '#1f2937'; // Gray
                btnStart.style.color = '#e5e7eb';
                btnStart.style.boxShadow = 'none';
            }
            if (typeof updateLoopSingleBtn === 'function') updateLoopSingleBtn();
            if (typeof updateLibFilterBtn === 'function') updateLibFilterBtn();
            if (typeof window.applyWidgetZoom === 'function') window.applyWidgetZoom();
            if (typeof window.updateSlideshowHud === 'function') {
                window.updateSlideshowHud();
            }
        };

        window.updateWidgetUI();

        // ── v1.3.37: сворачивание панели настроек кликом вне MOSSAD ──
        // Только реальные клики пользователя (isTrusted), только в состоянии 'panel' → 'bar'.
        // Игнорируются: клики по любым элементам MOSSAD (виджет, модалка F1, плейлист, тосты, уведомления —
        // всё с id="mossad-…"), а также клики, начатые внутри MOSSAD (перетаскивание виджета,
        // ресайз плейлиста, выделение текста в полях — mouseup снаружи не закрывает панель).
        // Клик не перехватывается: страница получает его как обычно.
        const isInsideMossad = (el) => !!(el && el.closest && el.closest('[id^="mossad-"]'));
        let _pointerDownInside = false;
        document.addEventListener('pointerdown', (e) => {
            _pointerDownInside = isInsideMossad(e.target);
        }, true);
        document.addEventListener('click', (e) => {
            const downInside = _pointerDownInside;
            _pointerDownInside = false;
            if (!e.isTrusted || config.closePanelOnOutsideClick === false) return;
            if (window.widgetState !== 'panel') return;
            if (downInside || isInsideMossad(e.target)) return;
            if (document.getElementById('mossad-hk-modal')) return; // открыта модалка F1
            window.widgetState = 'bar';
            window.updateWidgetUI();
        }, true);

        // Горячие клавиши при открытом главном меню (widgetState === 'panel')
        window.addEventListener('keydown', (e) => {
            if (window._mossadPaused) return;
            if (window.widgetState !== 'panel' || panel.style.display === 'none') return;
            if (document.getElementById('mossad-hk-modal')) return;

            const fnTpl = panel.querySelector('#mossad-in-fn-tpl');
            if (e.key === 'F2' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
                if (fnTpl && document.activeElement === fnTpl) {
                    const hb = panel.querySelector('.mossad-tpl-help-btn');
                    if (hb) hb.click();
                } else if (fnTpl) {
                    fnTpl.focus();
                    fnTpl.select();
                }
                return;
            }

            const ae = document.activeElement;
            if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
            if (e.ctrlKey || e.altKey || e.metaKey) return;

            const consume = () => {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
            };

            const arrowDirMap = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
            if (arrowDirMap[e.key]) {
                const dirBtn = panel.querySelector(`.mossad-dpad[data-dir="${arrowDirMap[e.key]}"]`);
                if (dirBtn) {
                    consume();
                    dirBtn.click();
                }
                return;
            }

            const code = e.code || '';
            const cycleSelect = (selEl) => {
                if (!selEl || !selEl.options || !selEl.options.length) return false;
                const opts = Array.from(selEl.options).filter(o => !o.disabled);
                if (!opts.length) return false;
                const curIdx = opts.findIndex(o => o.value === selEl.value);
                const next = opts[(curIdx + 1) % opts.length];
                selEl.value = next.value;
                selEl.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            };
            const cycleNumberInput = (inp, seq) => {
                if (!inp) return false;
                const cur = parseInt(inp.value, 10);
                const idx = seq.indexOf(cur);
                const nextVal = idx !== -1 ? seq[(idx + 1) % seq.length] : seq[0];
                inp.value = String(nextVal);
                inp.dispatchEvent(new Event('input', { bubbles: true }));
                inp.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            };

            if (code === 'Equal' || code === 'NumpadAdd' || e.key === '+') {
                const b = panel.querySelector('#mossad-btn-zoom-inc');
                if (b) { consume(); b.click(); }
                return;
            }
            if (code === 'Minus' || code === 'NumpadSubtract' || e.key === '-') {
                const b = panel.querySelector('#mossad-btn-zoom-dec');
                if (b) { consume(); b.click(); }
                return;
            }
            if (code === 'Digit1' || code === 'Numpad1') {
                if (cycleNumberInput(panel.querySelector('#mossad-in-loops'), [1, 2, 3, 4, 5])) consume();
                return;
            }
            if (code === 'Digit2' || code === 'Numpad2') {
                if (cycleNumberInput(panel.querySelector('#mossad-in-pdelay'), [1, 3, 5, 7, 9, 11, 13, 15])) consume();
                return;
            }
            if (code === 'Digit3' || code === 'Numpad3') {
                if (cycleNumberInput(panel.querySelector('#mossad-in-vdelay'), [1, 3, 5, 7, 9, 11, 13, 15])) consume();
                return;
            }

            const clickMap = {
                KeyR: '#mossad-dpad-loop',
                KeyP: '#mossad-btn-dl-photo',
                KeyV: '#mossad-btn-dl-video',
                KeyD: '#mossad-cb-allow-dup',
                KeyT: '#mossad-cb-tab',
                KeyB: '#mossad-cb-brsr',
                KeyF: '#mossad-cb-universal-fs',
                KeyM: '#mossad-btn-wiz'
            };
            if (clickMap[code]) {
                const target = panel.querySelector(clickMap[code]);
                if (target) { consume(); target.click(); }
                return;
            }
            if (code === 'KeyL') {
                const target = panel.querySelector('#mossad-btn-bss-collect') || panel.querySelector('#mossad-btn-bss-stop');
                if (target) { consume(); target.click(); }
                return;
            }
            if (code === 'KeyA') {
                if (cycleSelect(panel.querySelector('#mossad-sel-pd'))) consume();
                return;
            }
        }, true);

        // Tracker Time
        setInterval(() => {
            if (window.widgetState === 'hidden') return;
            // v1.3.38: во время слайдшоу показываем то видео, по которому реально считаются круги
            const tracked = (slideshowActive && currentVideoNode && currentVideoNode.isConnected) ? currentVideoNode : null;
            const video = tracked || getActiveVideo();
            if (slideshowActive) {
                timerEl.style.color = '#3b82f6';
                if (isCountingDown) {
                    timerEl.textContent = countdownSeconds + 'с';
                } else if (video && !isNaN(video.duration)) {
                    const loopsTxt = (tracked && config.videoLoops > 1) ? ` ↺${Math.min(currentLoopCount + 1, config.videoLoops)}/${config.videoLoops}` : '';
                    timerEl.textContent = `${formatTime(video.currentTime)}/${formatTime(video.duration)}${loopsTxt}`;
                } else {
                    timerEl.textContent = '⏳...';
                }
            } else {
                if (video && !isNaN(video.duration)) {
                    timerEl.textContent = `${formatTime(video.currentTime)}/${formatTime(video.duration)}`;
                } else {
                    timerEl.textContent = '--:--';
                }
                timerEl.style.color = '#9ca3af';
                if (video && !window._mossadGalleryActive && typeof mossadSyncVideoLoopState === 'function') {
                    mossadSyncVideoLoopState(video);
                }
            }
        }, 500);
    }

    function safeInitWidget() {
        try {
            initWidget();
        } catch (err) {
            console.error('[MOSSAD] initWidget error:', err);
        }
        try {
            initGrokGalleryBar();
        } catch (err) {
            console.error('[MOSSAD] initGrokGalleryBar error:', err);
        }
        try {
            grokGallerySlideshowTick();
        } catch (err) {
            console.error('[MOSSAD] grokGallerySlideshowTick error:', err);
        }
    }

    if (window.top === window.self) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', safeInitWidget);
        } else {
            safeInitWidget();
        }
    }

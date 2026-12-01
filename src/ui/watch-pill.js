    // ============================================================
    // FLOATING WATCH PILL (внутри общего контейнера #mossad-grok-pills-wrap)
    // ============================================================
    (() => {
        let _pillEl = null;
        let _toggleBtn = null;
        let _statusEl = null;
        let _infoCardEl = null;

        let _lastHref = '';
        let _lastMediaUrl = '';
        let _checkToken = 0;
        let _currentState = 'off'; // 'off' | 'loading' | 'new' | 'downloaded'
        let _currentRecord = null;
        let _matchedPrefix = null;
        let _infoOpen = false;
        let _pollTimer = null;

        function isCheckHistoryEnabled() {
            return !(typeof config !== 'undefined' && config && config.checkHistory === false);
        }

        function isPillsHidden() {
            if (!isCheckHistoryEnabled()) return true;
            if (typeof mossadGetPillsHidden === 'function') return mossadGetPillsHidden();
            return sessionStorage.getItem('mossad_grok_pills_hidden') === 'true';
        }

        function syncPollTimer() {
            const active = isCheckHistoryEnabled() && !isPillsHidden();
            if (active && !_pollTimer) {
                _pollTimer = setInterval(() => evaluateWatchState(false), 800);
            } else if (!active && _pollTimer) {
                clearInterval(_pollTimer);
                _pollTimer = null;
            }
        }

        function resolveCurrentMediaUrl() {
            try {
                if (rootDomain === 'grok.com' && typeof getGrokMedia === 'function') {
                    const gm = getGrokMedia();
                    if (gm && gm.url) return { url: gm.url, postUrl: location.href, type: gm.type || 'photo' };
                }
                if (typeof findMediaForDownload === 'function') {
                    const m = findMediaForDownload();
                    if (m && m.urls && m.urls.length) {
                        return { url: m.urls[0], postUrl: m.postUrl || location.href, type: m.type || null };
                    }
                }
            } catch (_) {}
            return null;
        }

        function renderPill() {
            if (!_pillEl) return;
            if (!_matchedPrefix) {
                _currentState = 'off';
                _currentRecord = null;
                _infoOpen = false;
                _toggleBtn.textContent = '+';
                _toggleBtn.title = 'Включить слушатель хэша для: ' + (typeof mossadDefaultPrefixFromUrl === 'function' ? mossadDefaultPrefixFromUrl() : location.href);
                _toggleBtn.style.color = '#93c5fd';
                _statusEl.style.display = 'none';
                _infoCardEl.style.display = 'none';
                return;
            }

            _toggleBtn.textContent = '−';
            _toggleBtn.title = 'Убрать слушатель с: ' + _matchedPrefix;
            _toggleBtn.style.color = '#f87171';
            _statusEl.style.display = 'inline-flex';

            if (_currentState === 'loading') {
                _statusEl.innerHTML = '<span style="color:#fbbf24; font-weight:700; font-size:12px;" title="Вычисляется хэш...">?</span>';
                _statusEl.style.cursor = 'default';
                _infoCardEl.style.display = 'none';
            } else if (_currentState === 'downloaded') {
                _statusEl.innerHTML = '<span style="color:#10b981; font-weight:800; font-size:14px; line-height:1;" title="Уже скачивался (клик — дата и имя файла)">✓</span>';
                _statusEl.style.cursor = 'pointer';
                if (_infoOpen && _currentRecord) {
                    const dt = _currentRecord.date || 'дата неизвестна';
                    const fn = _currentRecord.filename || 'unknown';
                    _infoCardEl.textContent = '';
                    const d1 = document.createElement('div');
                    d1.style.cssText = 'color:#9ca3af; font-size:10px;';
                    d1.textContent = dt;
                    const d2 = document.createElement('div');
                    d2.style.cssText = 'color:#f3f4f6; font-weight:600; font-size:11px; word-break:break-all; margin-top:2px;';
                    d2.textContent = fn;
                    _infoCardEl.appendChild(d1);
                    _infoCardEl.appendChild(d2);
                    _infoCardEl.style.display = 'block';
                } else {
                    _infoCardEl.style.display = 'none';
                }
            } else {
                _infoOpen = false;
                _infoCardEl.style.display = 'none';
                const delTitle = (_currentRecord && _currentRecord.deletedOnDisk)
                    ? `Скачивался ранее (${_currentRecord.date || ''}), но удалён с диска — клик скачает заново`
                    : 'Файл ещё не скачивался — клик скачает';
                _statusEl.innerHTML = `<span style="background:linear-gradient(135deg,#2563eb,#0ea5e9); color:#ffffff; font-weight:700; font-size:11px; padding:2px 7px; border-radius:9999px; box-shadow:0 0 8px rgba(37,99,235,0.55); display:inline-flex; align-items:center; gap:3px;" title="${delTitle}">↓ Download</span>`;
                _statusEl.style.cursor = 'pointer';
            }
        }

        async function evaluateWatchState(force = false) {
            if (typeof mossadMatchWatchPrefix !== 'function') return;
            // Если общий виджет скрыт треугольничком — ничего не делаем и не сверяем
            if (isPillsHidden()) return;

            const href = location.href;
            const matched = mossadMatchWatchPrefix(href);
            _matchedPrefix = matched;

            if (!matched) {
                _lastHref = href;
                _lastMediaUrl = '';
                renderPill();
                return;
            }

            const media = resolveCurrentMediaUrl();
            const mediaUrl = media ? media.url : '';
            if (!force && href === _lastHref && mediaUrl === _lastMediaUrl) return;

            _lastHref = href;
            _lastMediaUrl = mediaUrl;
            const myToken = ++_checkToken;

            _currentState = 'loading';
            _currentRecord = null;
            _infoOpen = false;
            renderPill();

            if (!mediaUrl || typeof checkFileInHistory !== 'function') {
                return;
            }

            try {
                const rec = await checkFileInHistory(null, mediaUrl, media.postUrl || href, media.type || null);
                if (myToken !== _checkToken || isPillsHidden()) return;
                if (rec && !rec.deletedOnDisk) {
                    _currentState = 'downloaded';
                    _currentRecord = rec;
                } else {
                    _currentState = 'new';
                    _currentRecord = rec || null;
                }
                renderPill();
            } catch (_) {
                if (myToken !== _checkToken) return;
                _currentState = 'loading';
                renderPill();
            }
        }

        function mountWatchPill() {
            if (_pillEl && _pillEl.isConnected) return;
            const wrap = (typeof window.getOrCreateMossadPillsWrap === 'function')
                ? window.getOrCreateMossadPillsWrap()
                : document.body;
            if (!wrap) return;

            _pillEl = document.createElement('div');
            _pillEl.id = 'mossad-watch-pill';
            _pillEl.style.cssText = [
                'position:relative',
                'display:inline-flex',
                'align-items:center',
                'gap:5px',
                'padding:3px 9px',
                'background:rgba(17,24,39,0.88)',
                'backdrop-filter:blur(12px)',
                '-webkit-backdrop-filter:blur(12px)',
                'border:1px solid rgba(75,85,99,0.65)',
                'border-radius:9999px',
                'box-shadow:0 4px 16px rgba(0,0,0,0.5)',
                'font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
                'user-select:none'
            ].join(';');

            _toggleBtn = document.createElement('button');
            _toggleBtn.type = 'button';
            _toggleBtn.style.cssText = 'background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.16); border-radius:9999px; width:20px; height:20px; padding:0; cursor:pointer; font-size:14px; font-weight:800; line-height:1; display:inline-flex; align-items:center; justify-content:center;';
            _toggleBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
            _toggleBtn.onclick = (e) => {
                e.stopPropagation();
                if (_matchedPrefix) {
                    const cur = mossadGetWatchPrefixes().filter(p => p !== _matchedPrefix);
                    mossadSetWatchPrefixes(cur);
                    showToast('👁 Слушатель убран: ' + _matchedPrefix);
                } else {
                    const def = mossadDefaultPrefixFromUrl(location.href);
                    const cur = mossadGetWatchPrefixes();
                    cur.push(def);
                    mossadSetWatchPrefixes(cur);
                    showToast('👁 Слушатель включён: ' + def);
                }
                evaluateWatchState(true);
            };

            _statusEl = document.createElement('span');
            _statusEl.style.cssText = 'display:none; align-items:center;';
            _statusEl.addEventListener('pointerdown', (e) => e.stopPropagation());
            _statusEl.onclick = (e) => {
                e.stopPropagation();
                if (_currentState === 'downloaded' && _currentRecord) {
                    _infoOpen = !_infoOpen;
                    renderPill();
                } else if (_currentState === 'new' && typeof triggerDownload === 'function') {
                    triggerDownload();
                }
            };

            _infoCardEl = document.createElement('div');
            _infoCardEl.title = 'Клик — открыть папку и скопировать имя файла';
            _infoCardEl.style.cssText = [
                'display:none',
                'position:absolute',
                'top:calc(100% + 6px)',
                'right:0',
                'min-width:210px',
                'max-width:340px',
                'background:rgba(15,23,42,0.96)',
                'border:1px solid rgba(16,185,129,0.45)',
                'border-radius:8px',
                'padding:7px 10px',
                'box-shadow:0 10px 25px rgba(0,0,0,0.6)',
                'cursor:pointer',
                'z-index:2147483646'
            ].join(';');
            _infoCardEl.addEventListener('pointerdown', (e) => e.stopPropagation());
            _infoCardEl.onclick = (e) => {
                e.stopPropagation();
                if (_currentRecord && typeof revealFileViaBridge === 'function') {
                    revealFileViaBridge(_currentRecord);
                }
            };

            _pillEl.appendChild(_toggleBtn);
            _pillEl.appendChild(_statusEl);
            _pillEl.appendChild(_infoCardEl);
            wrap.appendChild(_pillEl);

            const applyCheckHistoryVisibility = () => {
                const enabled = isCheckHistoryEnabled();
                _pillEl.style.display = enabled ? 'inline-flex' : 'none';
                if (typeof window.checkMossadPillsWrapVisibility === 'function') {
                    window.checkMossadPillsWrapVisibility();
                }
                syncPollTimer();
                if (enabled) evaluateWatchState(true);
            };
            applyCheckHistoryVisibility();

            window.addEventListener('popstate', () => setTimeout(() => evaluateWatchState(true), 250));
            window.addEventListener('hashchange', () => setTimeout(() => evaluateWatchState(true), 250));
            window.addEventListener('mossad:watch-prefixes-changed', () => evaluateWatchState(true));
            window.addEventListener('mossad:history-updated', () => evaluateWatchState(true));
            window.addEventListener('mossad:pills-visibility-changed', (ev) => {
                syncPollTimer();
                if (!ev || !ev.detail || !ev.detail.hidden) evaluateWatchState(true);
            });
            window.addEventListener('mossad:check-history-changed', applyCheckHistoryVisibility);
        }

        if (document.body) mountWatchPill();
        else document.addEventListener('DOMContentLoaded', mountWatchPill, { once: true });
    })();

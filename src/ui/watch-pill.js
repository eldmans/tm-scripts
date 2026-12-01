    // ============================================================
    // FLOATING WATCH PILL (URL-prefix media hash listener)
    // ============================================================
    (() => {
        const PILL_POS_KEY = 'mossad_watch_pill_pos';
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

        function loadPillPos() {
            try {
                const raw = localStorage.getItem(PILL_POS_KEY) || (typeof GM_getValue === 'function' ? GM_getValue(PILL_POS_KEY, null) : null);
                if (raw) {
                    const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
                    if (p && typeof p.left === 'number' && typeof p.top === 'number') return p;
                }
            } catch (_) {}
            return null;
        }

        function savePillPos(left, top) {
            const data = JSON.stringify({ left: Math.round(left), top: Math.round(top) });
            try { localStorage.setItem(PILL_POS_KEY, data); } catch (_) {}
            try { if (typeof GM_setValue === 'function') GM_setValue(PILL_POS_KEY, data); } catch (_) {}
        }

        function getDefaultTopCenterPos() {
            const pillsWrap = document.getElementById('mossad-grok-pills-wrap');
            if (pillsWrap && pillsWrap.offsetParent !== null) {
                const r = pillsWrap.getBoundingClientRect();
                if (r.width > 0) {
                    const left = Math.min((window.innerWidth || 1024) - 140, Math.round(r.right + 8));
                    const top = Math.max(4, Math.round(r.top));
                    return { left, top };
                }
            }
            const vw = window.innerWidth || 1024;
            return { left: Math.min(vw - 140, Math.round(vw / 2 + 80)), top: 10 };
        }

        window.snapWatchPillToTopCenter = function() {
            if (!_pillEl) return;
            const pos = getDefaultTopCenterPos();
            _pillEl.style.left = pos.left + 'px';
            _pillEl.style.top = pos.top + 'px';
            savePillPos(pos.left, pos.top);
        };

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
                _statusEl.innerHTML = '<span style="background:linear-gradient(135deg,#2563eb,#0ea5e9); color:#ffffff; font-weight:700; font-size:11px; padding:2px 7px; border-radius:6px; box-shadow:0 0 8px rgba(37,99,235,0.55); display:inline-flex; align-items:center; gap:3px;" title="Файл ещё не скачивался — клик скачает">↓ Download</span>';
                _statusEl.style.cursor = 'pointer';
            }
        }

        async function evaluateWatchState(force = false) {
            if (typeof mossadMatchWatchPrefix !== 'function') return;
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
                if (myToken !== _checkToken) return;
                if (rec) {
                    _currentState = 'downloaded';
                    _currentRecord = rec;
                } else {
                    _currentState = 'new';
                    _currentRecord = null;
                }
                renderPill();
            } catch (_) {
                if (myToken !== _checkToken) return;
                _currentState = 'loading';
                renderPill();
            }
        }

        function mountWatchPill() {
            if (_pillEl || !document.body) return;

            _pillEl = document.createElement('div');
            _pillEl.id = 'mossad-watch-pill';
            _pillEl.style.cssText = [
                'position:fixed',
                'z-index:2147483645',
                'display:inline-flex',
                'align-items:center',
                'gap:6px',
                'background:rgba(17,24,39,0.86)',
                'backdrop-filter:blur(10px)',
                '-webkit-backdrop-filter:blur(10px)',
                'border:1px solid rgba(255,255,255,0.14)',
                'border-radius:10px',
                'padding:3px 8px',
                'box-shadow:0 6px 20px rgba(0,0,0,0.45)',
                'font-family:system-ui,-apple-system,sans-serif',
                'user-select:none',
                'cursor:grab'
            ].join(';');

            const saved = loadPillPos();
            const pos = saved || getDefaultTopCenterPos();
            _pillEl.style.left = pos.left + 'px';
            _pillEl.style.top = pos.top + 'px';

            _toggleBtn = document.createElement('button');
            _toggleBtn.type = 'button';
            _toggleBtn.style.cssText = 'background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.16); border-radius:6px; width:20px; height:20px; padding:0; cursor:pointer; font-size:14px; font-weight:800; line-height:1; display:inline-flex; align-items:center; justify-content:center;';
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
                'left:0',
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
            _infoCardEl.onclick = (e) => {
                e.stopPropagation();
                if (_currentRecord && typeof revealFileViaBridge === 'function') {
                    revealFileViaBridge(_currentRecord);
                }
            };

            _pillEl.appendChild(_toggleBtn);
            _pillEl.appendChild(_statusEl);
            _pillEl.appendChild(_infoCardEl);
            document.body.appendChild(_pillEl);

            // Перетаскивание
            _pillEl.addEventListener('mousedown', (e) => {
                if (e.target.closest('button') || _infoCardEl.contains(e.target)) return;
                const startX = e.clientX;
                const startY = e.clientY;
                const rect = _pillEl.getBoundingClientRect();
                const shiftX = startX - rect.left;
                const shiftY = startY - rect.top;
                let moved = false;

                const onMove = (me) => {
                    if (!moved && (Math.abs(me.clientX - startX) > 4 || Math.abs(me.clientY - startY) > 4)) {
                        moved = true;
                        _pillEl.style.cursor = 'grabbing';
                    }
                    if (!moved) return;
                    const vw = window.innerWidth || 1024;
                    const vh = window.innerHeight || 768;
                    const nx = Math.max(4, Math.min(vw - rect.width - 4, me.clientX - shiftX));
                    const ny = Math.max(4, Math.min(vh - rect.height - 4, me.clientY - shiftY));
                    _pillEl.style.left = nx + 'px';
                    _pillEl.style.top = ny + 'px';
                };
                const onUp = () => {
                    _pillEl.style.cursor = 'grab';
                    document.removeEventListener('mousemove', onMove);
                    document.removeEventListener('mouseup', onUp);
                    if (moved) {
                        const r = _pillEl.getBoundingClientRect();
                        savePillPos(r.left, r.top);
                    }
                };
                document.addEventListener('mousemove', onMove);
                document.addEventListener('mouseup', onUp);
            });

            evaluateWatchState(true);
            window.addEventListener('popstate', () => setTimeout(() => evaluateWatchState(true), 250));
            window.addEventListener('hashchange', () => setTimeout(() => evaluateWatchState(true), 250));
            window.addEventListener('mossad:watch-prefixes-changed', () => evaluateWatchState(true));
            window.addEventListener('mossad:history-updated', () => evaluateWatchState(true));
            setInterval(() => evaluateWatchState(false), 800);
        }

        if (document.body) mountWatchPill();
        else document.addEventListener('DOMContentLoaded', mountWatchPill, { once: true });
    })();

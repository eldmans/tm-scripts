    // ============================================================
    // FLOATING WATCH PILL (внутри общего контейнера #mossad-grok-pills-wrap)
    // ============================================================
    (() => {
        let _pillEl = null;
        let _toggleBtn = null;
        let _statusEl = null;
        let _deepCheckBtn = null;
        let _folderBtn = null;
        let _tagBtn = null;
        let _infoCardEl = null;
        let _deepCardEl = null;
        let _editPopoverEl = null;
        let _editMode = null; // 'folder' | 'tag' | null
        let _activePopoverSaveFn = null;
        let _deepBusy = false;

        const _WP_RU_EN_FROM = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`йцукенгшщзхъфывапролджэячсмитьбюё";
        const _WP_RU_EN_TO   = "йцукенгшщзхъфывапролджэячсмитьбюёqwertyuiop[]asdfghjkl;'zxcvbnm,.`";
        function _wpFlipLayout(s) {
            return String(s || '').toLowerCase().split('').map(ch => {
                const i = _WP_RU_EN_FROM.indexOf(ch);
                return i !== -1 ? _WP_RU_EN_TO[i] : ch;
            }).join('');
        }
        function _wpNormWinFolder(v) {
            return String(v || '').replace(/\//g, '\\').replace(/\\{2,}/g, '\\');
        }
        function _wpGetTagSep() {
            const raw = (typeof mossadTplSep === 'function') ? mossadTplSep() : '~';
            return (raw && String(raw).length) ? String(raw) : '~';
        }
        function _wpEscapeRe(s) {
            return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }
        function _wpNormTagInput(raw, keepTrailing = true) {
            const sep = _wpGetTagSep();
            const escSep = _wpEscapeRe(sep);
            // Пробел, _, ~ и сам sep — все становятся единым разделителем sep
            let s = String(raw || '').replace(/[\s_~]+/g, sep);
            if (sep !== '~' && sep !== '_' && sep !== ' ') {
                s = s.replace(new RegExp(`(?:${escSep})+`, 'g'), sep);
            } else {
                s = s.replace(new RegExp(`(?:${escSep}){2,}`, 'g'), sep);
            }
            // Никогда не ставим разделитель перед первым тегом
            s = s.replace(new RegExp(`^(?:${escSep})+`), '');
            if (!keepTrailing) {
                s = s.replace(new RegExp(`(?:${escSep})+$`), '');
            }
            return s;
        }
        function _wpSplitActiveTag(raw) {
            const sep = _wpGetTagSep();
            const norm = _wpNormTagInput(raw, true);
            const idx = norm.lastIndexOf(sep);
            if (idx === -1) return { prefix: '', query: norm, sep };
            return {
                prefix: norm.slice(0, idx + sep.length),
                query: norm.slice(idx + sep.length),
                sep
            };
        }

        let _lastHref = '';
        let _lastMediaUrl = '';
        let _lastHfStateKey = '';
        let _hfDupConfirmUntil = 0;
        let _hfDupConfirmTimer = null;
        let _checkToken = 0;
        let _currentState = 'off'; // 'off' | 'loading' | 'new' | 'downloaded'
        let _currentRecord = null;
        let _matchedPrefix = null;
        let _infoOpen = false;
        let _pollTimer = null;

        function isHuggingFaceHost() {
            return hostname.includes('huggingface.co') || hostname.includes('hf.space');
        }

        function isCheckHistoryEnabled() {
            return !(typeof config !== 'undefined' && config && config.checkHistory === false);
        }

        function isPillsHidden() {
            if (!isCheckHistoryEnabled()) return true;
            if (typeof mossadGetPillsHidden === 'function') return mossadGetPillsHidden();
            return sessionStorage.getItem('mossad_grok_pills_hidden') === 'true';
        }

        function syncPollTimer() {
            const active = isCheckHistoryEnabled() && !isPillsHidden() && !window._mossadPaused;
            if (active && !_pollTimer) {
                _pollTimer = setInterval(() => evaluateWatchState(false), 800);
            } else if (!active && _pollTimer) {
                clearInterval(_pollTimer);
                _pollTimer = null;
            }
        }

        async function resolveCurrentMediaUrl() {
            try {
                if (rootDomain === 'grok.com' && typeof getGrokMedia === 'function') {
                    const gm = getGrokMedia();
                    if (gm && gm.url) return { url: gm.url, postUrl: location.href, type: gm.type || 'photo' };
                }
                if (rootDomain.includes('pinterest.') && typeof pinterestResolveMedia === 'function') {
                    const pm = await pinterestResolveMedia();
                    if (pm && pm.urls && pm.urls.length) {
                        return { url: pm.urls[0], postUrl: pm.postUrl || location.href, type: pm.type || null };
                    }
                    return null;
                }
                if (isHuggingFaceHost() && window.MOSSAD_ENGINES?.huggingface) {
                    const hf = window.MOSSAD_ENGINES.huggingface;
                    if (window.top === window.self && hostname.includes('huggingface.co') && hf.getIframeMediaState) {
                        const im = hf.getIframeMediaState();
                        if (im) return im;
                        hf.pingIframeMedia?.();
                        return null;
                    }
                    if (hf.isGradioGenerating && hf.isGradioGenerating()) {
                        return { url: '', postUrl: location.href, type: null, downloaded: false, generating: true, contentHash: '', sig: '' };
                    }
                    const hm = hf.findMedia ? hf.findMedia({ allowInput: false }) : null;
                    if (hm && hm.urls && hm.urls.length) {
                        return {
                            url: hm.urls[0],
                            postUrl: hm.postUrl || location.href,
                            type: hm.type || null,
                            downloaded: Boolean(hf.isMediaDownloaded && hf.isMediaDownloaded(hm)),
                            generating: false,
                            contentHash: hf.getMediaContentHash ? (hf.getMediaContentHash(hm) || '') : '',
                            sig: hf.getMediaSignature ? (hf.getMediaSignature(hm) || '') : ''
                        };
                    }
                    return { url: '', postUrl: location.href, type: null, downloaded: false, generating: false, contentHash: '', sig: '' };
                }
                if (typeof findMediaForDownload === 'function') {
                    const m = findMediaForDownload();
                    if (m && m.urls && m.urls.length) {
                        return { url: m.urls[0], postUrl: m.postUrl || location.href, type: m.type || null };
                    }
                }
                if (window.top === window.self && hostname.includes('huggingface.co') && window.MOSSAD_ENGINES?.huggingface?.getIframeMediaState) {
                    const im = window.MOSSAD_ENGINES.huggingface.getIframeMediaState();
                    if (im && im.url) return im;
                    window.MOSSAD_ENGINES.huggingface.pingIframeMedia?.();
                }
            } catch (_) {}
            return null;
        }

        function syncSessionButtons() {
            if (!_folderBtn || !_tagBtn) return;
            const show = Boolean(_matchedPrefix);
            _folderBtn.style.display = show ? 'inline-flex' : 'none';
            _tagBtn.style.display = show ? 'inline-flex' : 'none';
            if (_deepCheckBtn) _deepCheckBtn.style.display = show ? 'inline-flex' : 'none';
            if (!show && _editPopoverEl) {
                _editPopoverEl.style.display = 'none';
                _editMode = null;
            }
            if (!show && _deepCardEl) {
                _deepCardEl.style.display = 'none';
            }
            const sub = (typeof window._mossadSessionSubfolder === 'string') ? _wpNormWinFolder(window._mossadSessionSubfolder).trim() : '';
            const defFolderLbl = (typeof L === 'function' ? L('watchFolder') : '') || '📁…';
            _folderBtn.textContent = sub ? `📁 ${sub.length > 14 ? sub.slice(0, 13) + '…' : sub}` : defFolderLbl;
            _folderBtn.style.borderColor = sub ? '#38bdf8' : 'rgba(255,255,255,0.18)';
            _folderBtn.style.color = sub ? '#7dd3fc' : '#cbd5e1';
            _folderBtn.title = sub ? `Подпапка вкладки (до F5): ${sub} — клик изменить` : 'Задать подпапку для этой вкладки (до перезагрузки)';

            const rawTag = (typeof window._mossadSessionTag === 'string') ? window._mossadSessionTag.trim() : '';
            const renderedTag = (rawTag && typeof window.mossadRenderSessionTag === 'function')
                ? window.mossadRenderSessionTag(rawTag).trim()
                : rawTag;
            const tagDisplay = renderedTag || rawTag;
            const defTagLbl = (typeof L === 'function' ? L('watchTag') : '') || '<tag>';
            _tagBtn.textContent = tagDisplay ? `🏷 ${tagDisplay.length > 14 ? tagDisplay.slice(0, 13) + '…' : tagDisplay}` : defTagLbl;
            _tagBtn.style.borderColor = rawTag ? '#a78bfa' : 'rgba(255,255,255,0.18)';
            _tagBtn.style.color = rawTag ? '#ddd6fe' : '#cbd5e1';
            _tagBtn.title = rawTag ? `Тег вкладки (до F5): ${tagDisplay} — клик изменить` : 'Задать временный тег имени файла (до перезагрузки)';
        }

        function renderDownloadedInfoCard() {
            if (!_infoCardEl || !_currentRecord) return;
            const rec = _currentRecord;
            const dt = rec.date || 'дата неизвестна';
            const fn = rec.path || rec.filename || 'unknown';
            _infoCardEl.textContent = '';

            const d1 = document.createElement('div');
            d1.style.cssText = 'color:#9ca3af; font-size:10px; margin-bottom:3px;';
            d1.textContent = dt;

            const fileRow = document.createElement('div');
            fileRow.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:6px;';

            const fnEl = document.createElement('span');
            fnEl.style.cssText = 'flex:1; min-width:0; color:#6b7280; font-weight:600; font-size:11px; word-break:break-all; cursor:default;';
            fnEl.textContent = fn;
            fnEl.title = 'Поиск файла на диске по хэшу...';

            const dirBtn = document.createElement('button');
            dirBtn.type = 'button';
            dirBtn.textContent = '📂';
            dirBtn.disabled = true;
            dirBtn.title = 'Поиск папки...';
            dirBtn.style.cssText = 'background:#1f2937; border:1px solid #374151; border-radius:4px; color:#93c5fd; padding:2px 5px; font-size:12px; line-height:1; opacity:0.35; cursor:default; flex:none;';

            fileRow.appendChild(fnEl);
            fileRow.appendChild(dirBtn);
            _infoCardEl.appendChild(d1);
            _infoCardEl.appendChild(fileRow);

            // Разделитель и блок «Отключить поиск дублей»
            const sep = document.createElement('div');
            sep.style.cssText = 'border-top:1px solid #374151; margin:6px 0;';
            _infoCardEl.appendChild(sep);

            const dupBox = document.createElement('div');
            dupBox.style.cssText = 'display:flex; flex-direction:column; gap:4px;';
            const scope = (typeof mossadGetCurrentConvScope === 'function') ? mossadGetCurrentConvScope() : { type: 'page', label: '/' };

            const rowSel = document.createElement('div');
            rowSel.style.cssText = 'display:flex; gap:4px; align-items:center;';

            const sel = document.createElement('select');
            sel.style.cssText = 'flex:1; min-width:0; background:#1f2937; border:1px solid #374151; color:#e5e7eb; border-radius:4px; padding:2px 4px; font-size:10px;';
            sel.innerHTML = `
                <option value="scope">Для этого ${scope.label}</option>
                <option value="container">Для этого контейнера</option>
                <option value="site">Для сайта ${rootDomain}</option>
                <option value="timer">На время (мин):</option>
            `;

            const minInp = document.createElement('input');
            minInp.type = 'number';
            minInp.min = '1';
            minInp.max = '1440';
            minInp.value = '15';
            minInp.style.cssText = 'display:none; width:42px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; padding:2px 4px; font-size:10px; text-align:center;';

            sel.onchange = () => {
                minInp.style.display = sel.value === 'timer' ? 'inline-block' : 'none';
            };

            const btnOff = document.createElement('button');
            btnOff.type = 'button';
            btnOff.textContent = 'Отключить дубли';
            btnOff.style.cssText = 'background:#7f1d1d; border:1px solid #ef4444; color:#fecaca; border-radius:4px; padding:2px 6px; font-size:10px; font-weight:700; cursor:pointer; white-space:nowrap;';
            btnOff.onclick = (e) => {
                e.stopPropagation();
                if (typeof mossadDisableDupCheck === 'function') {
                    mossadDisableDupCheck(sel.value, parseInt(minInp.value, 10) || 15);
                    _infoOpen = false;
                    _infoCardEl.style.display = 'none';
                    const msgMap = {
                        scope: `🚫 Дубли отключены для ${scope.label}`,
                        container: '🚫 Дубли отключены для этого контейнера',
                        site: `🚫 Дубли отключены для сайта ${rootDomain}`,
                        timer: `⏱ Дубли отключены на ${parseInt(minInp.value, 10) || 15} мин`
                    };
                    showToast(msgMap[sel.value] || '🚫 Поиск дублей отключён');
                }
            };

            const btnDlNow = document.createElement('button');
            btnDlNow.type = 'button';
            btnDlNow.textContent = '↓ Скачать';
            btnDlNow.title = 'Скачать этот файл повторно прямо сейчас (обходя проверку дублей)';
            btnDlNow.style.cssText = 'background:linear-gradient(135deg,#2563eb,#0ea5e9); border:1px solid #38bdf8; color:#ffffff; border-radius:4px; padding:2px 7px; font-size:10px; font-weight:700; cursor:pointer; white-space:nowrap;';
            btnDlNow.onclick = (e) => {
                e.stopPropagation();
                const recSnap = _currentRecord;
                _infoOpen = false;
                _infoCardEl.style.display = 'none';
                if (typeof triggerDownload === 'function') {
                    triggerDownload(true, recSnap);
                }
            };

            rowSel.appendChild(sel);
            rowSel.appendChild(minInp);
            rowSel.appendChild(btnOff);
            rowSel.appendChild(btnDlNow);
            dupBox.appendChild(rowSel);
            _infoCardEl.appendChild(dupBox);

            // Поиск реального файла на диске по хэшу (без имени!)
            const markNotFound = () => {
                fnEl.style.color = '#6b7280';
                fnEl.title = 'Файл не найден на диске по хэшу (клик — скопировать имя)';
                fnEl.style.cursor = 'pointer';
                fnEl.onclick = (e) => {
                    e.stopPropagation();
                    try { if (navigator.clipboard) navigator.clipboard.writeText(fn).catch(() => {}); } catch (_) {}
                    showToast('📋 Имя скопировано (на диске не найден)');
                };
                dirBtn.disabled = true;
                dirBtn.style.opacity = '0.35';
                dirBtn.style.cursor = 'default';
                dirBtn.title = 'Файл на диске не найден';
            };

            if (typeof checkMediaOnBridge === 'function' && (rec.hash || rec.diskHash)) {
                checkMediaOnBridge({
                    hash: rec.hash || '',
                    diskHash: rec.diskHash || '',
                    size: rec.size || 0,
                    diskSize: rec.diskSize || 0,
                    filename: '',
                    mediaType: rec.type || ''
                }).then(hit => {
                    if (!_infoOpen || _currentRecord !== rec) return;
                    if (hit && hit.path && !hit.deletedOnDisk) {
                        const actualPath = hit.path;
                        fnEl.style.color = '#38bdf8';
                        fnEl.style.cursor = 'pointer';
                        fnEl.style.textDecoration = 'underline';
                        fnEl.title = `Открыть файл: ${actualPath}`;
                        fnEl.onclick = (e) => {
                            e.stopPropagation();
                            if (typeof openFileNativeViaBridge === 'function') {
                                openFileNativeViaBridge({ ...rec, path: actualPath });
                            }
                        };
                        dirBtn.disabled = false;
                        dirBtn.style.opacity = '1';
                        dirBtn.style.cursor = 'pointer';
                        dirBtn.style.borderColor = '#38bdf8';
                        dirBtn.title = `Открыть текущую папку: ${actualPath}`;
                        dirBtn.onclick = (e) => {
                            e.stopPropagation();
                            if (typeof revealFileViaBridge === 'function') {
                                revealFileViaBridge({ ...rec, path: actualPath });
                            }
                        };
                    } else {
                        markNotFound();
                    }
                }).catch(markNotFound);
            } else {
                markNotFound();
            }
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
                syncSessionButtons();
                return;
            }

            _toggleBtn.textContent = '−';
            _toggleBtn.title = 'Убрать слушатель с: ' + _matchedPrefix;
            _toggleBtn.style.color = '#f87171';
            _statusEl.style.display = 'inline-flex';

            if (_currentState === 'loading') {
                const loadTitle = (_currentRecord && _currentRecord.hfGenerating)
                    ? 'Идёт генерация…'
                    : (_currentRecord && _currentRecord.hfEmpty)
                        ? 'Выход пуст — ожидается результат генерации'
                        : 'Вычисляется хэш...';
                _statusEl.innerHTML = `<span style="color:#fbbf24; font-weight:700; font-size:12px;" title="${loadTitle}">?</span>`;
                _statusEl.style.cursor = 'default';
                _infoCardEl.style.display = 'none';
            } else if (_currentState === 'downloaded') {
                if (_currentRecord && _currentRecord.hfTabOnly && Date.now() < _hfDupConfirmUntil) {
                    _statusEl.innerHTML = '<span style="background:rgba(217,119,6,0.28); border:1px solid #f59e0b; color:#fde68a; font-weight:700; font-size:10px; padding:1px 6px; border-radius:9999px; display:inline-flex; align-items:center; gap:3px;" title="Уже скачан в этой вкладке — нажмите ещё раз для повторного скачивания">✓ ⚠️ Качать?</span>';
                } else {
                    const okTitle = (_currentRecord && _currentRecord.hfTabOnly)
                        ? 'Результат уже скачан в этой вкладке (клик — скачать повторно с предупреждением)'
                        : 'Уже скачивался (клик — дата и имя файла)';
                    _statusEl.innerHTML = `<span style="color:#10b981; font-weight:800; font-size:14px; line-height:1;" title="${okTitle}">✓</span>`;
                }
                _statusEl.style.cursor = 'pointer';
                if (_infoOpen && _currentRecord) {
                    if (_editPopoverEl) {
                        _editPopoverEl.style.display = 'none';
                        _editMode = null;
                    }
                    renderDownloadedInfoCard();
                    _infoCardEl.style.display = 'block';
                } else {
                    _infoCardEl.style.display = 'none';
                }
            } else {
                _infoOpen = false;
                _infoCardEl.style.display = 'none';
                const sup = (typeof mossadIsDupCheckSuppressed === 'function') ? mossadIsDupCheckSuppressed() : null;
                const delTitle = sup
                    ? `Поиск дублей отключён (${sup.label}) — клик скачает сразу`
                    : (_currentRecord && _currentRecord.deletedOnDisk)
                        ? `Скачивался ранее (${_currentRecord.date || ''}), но удалён с диска — клик скачает заново`
                        : 'Файл ещё не скачивался — клик скачает';
                const dlLbl = (typeof LH === 'function' ? LH('watchDownload') : '') || '↓ Download';
                _statusEl.innerHTML = `<span style="background:linear-gradient(135deg,#2563eb,#0ea5e9); color:#ffffff; font-weight:700; font-size:11px; padding:2px 7px; border-radius:9999px; box-shadow:0 0 8px rgba(37,99,235,0.55); display:inline-flex; align-items:center; gap:3px;" title="${delTitle}">${dlLbl}</span>`;
                _statusEl.style.cursor = 'pointer';
            }
            syncSessionButtons();
        }

        async function evaluateWatchState(force = false) {
            if (typeof mossadMatchWatchPrefix !== 'function') return;
            // Если общий виджет скрыт треугольничком или скрипт на паузе — ничего не делаем и не сверяем
            if (isPillsHidden() || window._mossadPaused) return;

            const href = location.href;
            const matched = mossadMatchWatchPrefix(href);
            _matchedPrefix = matched;

            if (!matched) {
                _lastHref = href;
                _lastMediaUrl = '';
                renderPill();
                return;
            }

            const media = await resolveCurrentMediaUrl();
            if (isPillsHidden() || window._mossadPaused) return;
            const isHf = isHuggingFaceHost();
            const mediaUrl = media ? (media.url || '') : '';
            const hfStateKey = isHf
                ? (media ? `${mediaUrl}|${media.generating ? 1 : 0}|${media.downloaded ? 1 : 0}|${media.contentHash || ''}|${media.sig || ''}` : 'empty')
                : '';

            if (isHf) {
                if (!force && href === _lastHref && hfStateKey === _lastHfStateKey) return;
                _lastHref = href;
                _lastMediaUrl = mediaUrl;
                _lastHfStateKey = hfStateKey;
                _checkToken++;
                _infoOpen = false;
                if (!media || media.generating || !mediaUrl) {
                    _hfDupConfirmUntil = 0;
                    _currentState = 'loading';
                    _currentRecord = (media && media.generating) ? { hfGenerating: true } : { hfEmpty: true };
                } else if (media.downloaded) {
                    _currentState = 'downloaded';
                    _currentRecord = {
                        filename: (mediaUrl.split('/').pop() || 'hf_output').split('?')[0],
                        url: mediaUrl,
                        postUrl: media.postUrl || href,
                        date: 'в этой вкладке',
                        hfTabOnly: true,
                        type: media.type || 'image'
                    };
                } else {
                    _hfDupConfirmUntil = 0;
                    _currentState = 'new';
                    _currentRecord = null;
                }
                renderPill();
                return;
            }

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
                'order:100',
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
                    if (_currentRecord.hfTabOnly) {
                        if (Date.now() < _hfDupConfirmUntil) {
                            _hfDupConfirmUntil = 0;
                            if (_hfDupConfirmTimer) { clearTimeout(_hfDupConfirmTimer); _hfDupConfirmTimer = null; }
                            renderPill();
                            if (typeof triggerDownload === 'function') triggerDownload(true);
                        } else {
                            _hfDupConfirmUntil = Date.now() + 4500;
                            renderPill();
                            if (typeof showToast === 'function') {
                                showToast('⚠️ Этот результат уже скачан в этой вкладке — нажмите ещё раз для повторного скачивания', false, 4000);
                            }
                            if (_hfDupConfirmTimer) clearTimeout(_hfDupConfirmTimer);
                            _hfDupConfirmTimer = setTimeout(() => {
                                _hfDupConfirmUntil = 0;
                                renderPill();
                            }, 4600);
                        }
                        return;
                    }
                    _infoOpen = !_infoOpen;
                    renderPill();
                } else if (_currentState === 'new' && typeof triggerDownload === 'function') {
                    triggerDownload();
                }
            };

            _infoCardEl = document.createElement('div');
            _infoCardEl.style.cssText = [
                'display:none',
                'position:absolute',
                'top:calc(100% + 6px)',
                'right:0',
                'min-width:250px',
                'max-width:360px',
                'background:rgba(15,23,42,0.97)',
                'border:1px solid rgba(16,185,129,0.45)',
                'border-radius:8px',
                'padding:8px 10px',
                'box-shadow:0 10px 25px rgba(0,0,0,0.65)',
                'z-index:2147483646'
            ].join(';');
            _infoCardEl.addEventListener('pointerdown', (e) => e.stopPropagation());

            _pillEl.appendChild(_toggleBtn);
            _pillEl.appendChild(_statusEl);

            // Кнопка глубокой проверки дублей на диске (по визуальному pHash, игнорируя метаданные)
            _deepCheckBtn = document.createElement('button');
            _deepCheckBtn.type = 'button';
            _deepCheckBtn.textContent = '🔎';
            _deepCheckBtn.title = 'Глубокая проверка на диске (по визуальному индексу, игнорируя метаданные)';
            _deepCheckBtn.style.cssText = 'display:none; align-items:center; justify-content:center; background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.18); border-radius:9999px; width:21px; height:21px; padding:0; cursor:pointer; font-size:11px; line-height:1; color:#cbd5e1;';
            _deepCheckBtn.addEventListener('pointerdown', (e) => e.stopPropagation());

            _deepCardEl = document.createElement('div');
            _deepCardEl.style.cssText = [
                'display:none',
                'position:absolute',
                'top:calc(100% + 6px)',
                'right:0',
                'min-width:290px',
                'max-width:440px',
                'max-height:360px',
                'overflow-y:auto',
                'background:rgba(15,23,42,0.98)',
                'border:1px solid rgba(56,189,248,0.55)',
                'border-radius:8px',
                'padding:8px 10px',
                'box-shadow:0 12px 28px rgba(0,0,0,0.7)',
                'z-index:2147483647',
                'color:#e5e7eb',
                'font-size:11px'
            ].join(';');
            _deepCardEl.addEventListener('pointerdown', (e) => e.stopPropagation());

            const _arrayBufferToBase64 = (buf) => {
                const bytes = new Uint8Array(buf);
                let bin = '';
                const step = 0x8000;
                for (let i = 0; i < bytes.length; i += step) {
                    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
                }
                return btoa(bin);
            };

            const _fetchUrlAsBase64 = (url) => new Promise((resolve) => {
                if (!url) { resolve(''); return; }
                if (typeof GM_xmlhttpRequest === 'function' && !url.startsWith('blob:') && !url.startsWith('data:')) {
                    GM_xmlhttpRequest({
                        method: 'GET',
                        url,
                        responseType: 'arraybuffer',
                        timeout: 25000,
                        onload: (res) => {
                            try {
                                if (res.response && res.response.byteLength > 0) {
                                    resolve(_arrayBufferToBase64(res.response));
                                    return;
                                }
                            } catch (_) {}
                            resolve('');
                        },
                        onerror: () => resolve(''),
                        ontimeout: () => resolve('')
                    });
                    return;
                }
                fetch(url).then(r => r.arrayBuffer()).then(buf => resolve(_arrayBufferToBase64(buf))).catch(() => resolve(''));
            });

            const _captureVisibleVideoFrameB64 = () => {
                try {
                    const vids = Array.from(document.querySelectorAll('video')).filter(v => v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0);
                    vids.sort((a, b) => {
                        const ra = a.getBoundingClientRect();
                        const rb = b.getBoundingClientRect();
                        return (rb.width * rb.height) - (ra.width * ra.height);
                    });
                    const v = vids[0];
                    if (!v) return '';
                    const c = document.createElement('canvas');
                    const maxDim = 512;
                    const scale = Math.min(1, maxDim / Math.max(v.videoWidth, v.videoHeight));
                    c.width = Math.max(32, Math.round(v.videoWidth * scale));
                    c.height = Math.max(32, Math.round(v.videoHeight * scale));
                    const ctx = c.getContext('2d');
                    ctx.drawImage(v, 0, 0, c.width, c.height);
                    return c.toDataURL('image/jpeg', 0.88);
                } catch (_) {
                    return '';
                }
            };

            const runDeepDiskCheck = async () => {
                if (_deepBusy) return;
                if (_deepCardEl.style.display === 'block' && !_deepBusy) {
                    _deepCardEl.style.display = 'none';
                    return;
                }
                _infoOpen = false;
                _infoCardEl.style.display = 'none';
                if (_editPopoverEl) { _editPopoverEl.style.display = 'none'; _editMode = null; }

                _deepBusy = true;
                _deepCheckBtn.textContent = '⏳';
                _deepCardEl.style.display = 'block';
                _deepCardEl.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;"><b style="color:#93c5fd;">🔎 Глубокая проверка на диске</b><button type="button" id="mossad-deep-close" style="background:transparent;border:none;color:#9ca3af;cursor:pointer;font-size:13px;">×</button></div><div style="color:#fbbf24;">Читаю медиа и сверяю с умным индексом (Downloads + медиатека)…</div>';
                const cBtn0 = _deepCardEl.querySelector('#mossad-deep-close');
                if (cBtn0) cBtn0.onclick = () => { _deepCardEl.style.display = 'none'; };

                try {
                    const media = await resolveCurrentMediaUrl();
                    if (!media || !media.url) {
                        _deepCardEl.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;"><b style="color:#f87171;">🔎 Медиа на странице не найдено</b><button type="button" id="mossad-deep-close" style="background:transparent;border:none;color:#9ca3af;cursor:pointer;font-size:13px;">×</button></div>';
                        const cb = _deepCardEl.querySelector('#mossad-deep-close');
                        if (cb) cb.onclick = () => { _deepCardEl.style.display = 'none'; };
                        return;
                    }
                    const isVideo = media.type === 'video' || /\.(mp4|webm|mov|mkv)(\?|$)/i.test(media.url);
                    const payload = {
                        media_type: isVideo ? 'video' : 'photo',
                        max_hamming: isVideo ? 10 : 8
                    };
                    if (_currentRecord && _currentRecord.hash) payload.hash = _currentRecord.hash;
                    if (!payload.hash && typeof resolveMediaMeta === 'function') {
                        try {
                            const mm = await resolveMediaMeta(media.url);
                            if (mm && mm.hash) {
                                payload.hash = mm.hash;
                                if (mm.size) payload.size = mm.size;
                            }
                        } catch (_) {}
                    }
                    if (isVideo) {
                        const frameB64 = _captureVisibleVideoFrameB64();
                        if (frameB64) payload.frame_b64 = frameB64;
                        else payload.data_b64 = await _fetchUrlAsBase64(media.url);
                    } else {
                        payload.data_b64 = await _fetchUrlAsBase64(media.url);
                    }
                    if (!payload.data_b64 && !payload.frame_b64 && !payload.hash) {
                        throw new Error('Не удалось получить байты/кадр файла для проверки');
                    }

                    const resData = await new Promise((resolve, reject) => {
                        if (typeof GM_xmlhttpRequest !== 'function') {
                            reject(new Error('GM_xmlhttpRequest недоступен'));
                            return;
                        }
                        GM_xmlhttpRequest({
                            method: 'POST',
                            url: 'http://127.0.0.1:5998/api/deep_check',
                            headers: { 'Content-Type': 'application/json' },
                            data: JSON.stringify(payload),
                            timeout: 180000,
                            onload: (res) => {
                                try {
                                    resolve(JSON.parse(res.responseText || '{}'));
                                } catch (e) {
                                    reject(new Error('Некорректный ответ моста 5998'));
                                }
                            },
                            onerror: () => reject(new Error('Мост 5998 не запущен (запустите tools/START_REVEAL_SERVER.bat)')),
                            ontimeout: () => reject(new Error('Таймаут глубокой проверки'))
                        });
                    });

                    _deepCardEl.innerHTML = '';
                    const hdr = document.createElement('div');
                    hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;';
                    const hTitle = document.createElement('b');
                    hTitle.style.color = resData.found ? '#34d399' : '#93c5fd';
                    hTitle.textContent = resData.found
                        ? `✅ Найдено совпадений: ${resData.matches.length}`
                        : '🆕 На диске совпадений не найдено';
                    const hClose = document.createElement('button');
                    hClose.type = 'button';
                    hClose.textContent = '×';
                    hClose.style.cssText = 'background:transparent;border:none;color:#9ca3af;cursor:pointer;font-size:14px;padding:0 2px;';
                    hClose.onclick = () => { _deepCardEl.style.display = 'none'; };
                    hdr.appendChild(hTitle);
                    hdr.appendChild(hClose);
                    _deepCardEl.appendChild(hdr);

                    const metaEl = document.createElement('div');
                    metaEl.style.cssText = 'color:#9ca3af;font-size:10px;margin-bottom:6px;';
                    metaEl.textContent = `Проверено: ${resData.total_checked || 0} файлов · ${resData.elapsed_ms || 0} мс` +
                        (resData.scanned_new ? ` (проиндексировано новых: ${resData.scanned_new})` : ' (индекс актуален)');
                    _deepCardEl.appendChild(metaEl);

                    if (Array.isArray(resData.matches) && resData.matches.length) {
                        resData.matches.forEach((m) => {
                            const item = document.createElement('div');
                            item.style.cssText = 'padding:5px 6px;margin-bottom:4px;background:rgba(255,255,255,0.04);border:1px solid rgba(75,85,99,0.5);border-radius:6px;display:flex;flex-direction:column;gap:3px;';

                            const topRow = document.createElement('div');
                            topRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;';

                            const badge = document.createElement('span');
                            const isExact = m.match_type === 'exact';
                            badge.style.cssText = `font-size:10px;font-weight:700;padding:1px 5px;border-radius:4px;${isExact ? 'background:rgba(16,185,129,0.22);color:#34d399;border:1px solid rgba(16,185,129,0.5);' : 'background:rgba(245,158,11,0.22);color:#fbbf24;border:1px solid rgba(245,158,11,0.5);'}`;
                            badge.textContent = isExact ? '100% точный' : `${m.similarity}% визуал (d=${m.hamming})`;

                            const btns = document.createElement('div');
                            btns.style.cssText = 'display:flex;gap:4px;';
                            const openBtn = document.createElement('button');
                            openBtn.type = 'button';
                            openBtn.textContent = '▶';
                            openBtn.title = 'Открыть файл';
                            openBtn.style.cssText = 'background:#1f2937;border:1px solid #38bdf8;border-radius:4px;color:#7dd3fc;padding:1px 6px;cursor:pointer;font-size:10px;';
                            openBtn.onclick = (ev) => {
                                ev.stopPropagation();
                                if (typeof openFileNativeViaBridge === 'function') openFileNativeViaBridge({ path: m.path });
                            };
                            const dirBtn = document.createElement('button');
                            dirBtn.type = 'button';
                            dirBtn.textContent = '📂';
                            dirBtn.title = 'Показать в Проводнике';
                            dirBtn.style.cssText = 'background:#1f2937;border:1px solid #38bdf8;border-radius:4px;color:#93c5fd;padding:1px 5px;cursor:pointer;font-size:11px;';
                            dirBtn.onclick = (ev) => {
                                ev.stopPropagation();
                                if (typeof revealFileViaBridge === 'function') revealFileViaBridge({ path: m.path });
                            };
                            btns.appendChild(openBtn);
                            btns.appendChild(dirBtn);
                            topRow.appendChild(badge);
                            topRow.appendChild(btns);

                            const pathEl = document.createElement('div');
                            pathEl.style.cssText = 'color:#38bdf8;font-size:10px;word-break:break-all;cursor:pointer;';
                            pathEl.textContent = m.path;
                            pathEl.title = 'Клик — скопировать путь';
                            pathEl.onclick = (ev) => {
                                ev.stopPropagation();
                                try { if (navigator.clipboard) navigator.clipboard.writeText(m.path).catch(() => {}); } catch (_) {}
                                showToast('📋 Путь скопирован');
                            };

                            item.appendChild(topRow);
                            item.appendChild(pathEl);
                            _deepCardEl.appendChild(item);
                        });
                    }
                } catch (err) {
                    _deepCardEl.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;"><b style="color:#f87171;">🔎 Ошибка проверки</b><button type="button" id="mossad-deep-close" style="background:transparent;border:none;color:#9ca3af;cursor:pointer;font-size:13px;">×</button></div><div style="color:#fca5a5;">${String(err && err.message || err)}</div>`;
                    const cb = _deepCardEl.querySelector('#mossad-deep-close');
                    if (cb) cb.onclick = () => { _deepCardEl.style.display = 'none'; };
                } finally {
                    _deepBusy = false;
                    _deepCheckBtn.textContent = '🔎';
                }
            };
            _deepCheckBtn.onclick = (e) => { e.stopPropagation(); runDeepDiskCheck(); };
            _pillEl.appendChild(_deepCheckBtn);

            // Временная кнопка диагностики фокуса стрелок на Grok (1-й клик — старт записи, 2-й — стоп и копировать лог)
            if (rootDomain === 'grok.com') {
                const diagBtn = document.createElement('button');
                diagBtn.type = 'button';
                diagBtn.textContent = '🧪';
                diagBtn.title = 'Диагностика фокуса стрелок Grok: 1-й клик — начать запись, 2-й — остановить и скопировать лог';
                diagBtn.style.cssText = 'display:inline-flex; align-items:center; justify-content:center; background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.18); border-radius:9999px; width:21px; height:21px; padding:0; cursor:pointer; font-size:11px; line-height:1; color:#cbd5e1;';
                diagBtn.addEventListener('pointerdown', (e) => e.stopPropagation());

                let _diagOn = false;
                let _diagEvents = [];
                let _diagStart = 0;
                const _descEl = (el) => {
                    if (!el) return 'null';
                    if (el === window) return 'window';
                    if (el === document) return 'document';
                    const tag = (el.tagName || '').toLowerCase();
                    const id = el.id ? `#${el.id}` : '';
                    const role = el.getAttribute && el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : '';
                    const aria = el.getAttribute && el.getAttribute('aria-label') ? `[aria="${el.getAttribute('aria-label').slice(0, 28)}"]` : '';
                    const tab = el.getAttribute && el.getAttribute('tabindex') != null ? `[tab=${el.getAttribute('tabindex')}]` : '';
                    const cls = (typeof el.className === 'string' && el.className.trim()) ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
                    return `${tag}${id}${role}${aria}${tab}${cls}`.slice(0, 110);
                };
                const _diagPush = (type, extra = {}) => {
                    if (!_diagOn || _diagEvents.length > 160) return;
                    _diagEvents.push({
                        t: Date.now() - _diagStart,
                        type,
                        ae: _descEl(document.activeElement),
                        href: location.pathname.slice(0, 60),
                        hasDialog: !!document.querySelector('div[role="dialog"], [aria-modal="true"]'),
                        ...extra
                    });
                };
                const _onFocusIn = (e) => _diagPush('focusin', { target: _descEl(e.target) });
                const _onFocusOut = (e) => _diagPush('focusout', { target: _descEl(e.target), to: _descEl(e.relatedTarget) });
                const _onPtr = (e) => {
                    if (e.target === diagBtn) return;
                    _diagPush('pointerdown', { target: _descEl(e.target), inMossad: !!(e.target && e.target.closest && e.target.closest('[id^="mossad"]')) });
                };
                const _onKeyCap = (e) => {
                    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key)) return;
                    const beforeHref = location.href;
                    _diagPush('keydown_cap', { key: e.key, target: _descEl(e.target), defPrev: e.defaultPrevented });
                    setTimeout(() => {
                        _diagPush('keydown_after', { key: e.key, defPrev: e.defaultPrevented, hrefChanged: location.href !== beforeHref });
                    }, 120);
                };

                diagBtn.onclick = (e) => {
                    e.stopPropagation();
                    if (!_diagOn) {
                        _diagOn = true;
                        _diagEvents = [];
                        _diagStart = Date.now();
                        _diagPush('start', {
                            focusableInDialog: Array.from(document.querySelectorAll('div[role="dialog"] [tabindex], [aria-modal="true"] [tabindex]')).slice(0, 8).map(_descEl)
                        });
                        window.addEventListener('focusin', _onFocusIn, true);
                        window.addEventListener('focusout', _onFocusOut, true);
                        window.addEventListener('pointerdown', _onPtr, true);
                        window.addEventListener('keydown', _onKeyCap, true);
                        diagBtn.textContent = '🔴';
                        diagBtn.style.borderColor = '#ef4444';
                        showToast('🧪 Запись фокуса начата: полистай ↑↓, кликни по расширению, снова нажми ↑↓, затем 🔴', false, 4500);
                    } else {
                        _diagOn = false;
                        window.removeEventListener('focusin', _onFocusIn, true);
                        window.removeEventListener('focusout', _onFocusOut, true);
                        window.removeEventListener('pointerdown', _onPtr, true);
                        window.removeEventListener('keydown', _onKeyCap, true);
                        diagBtn.textContent = '🧪';
                        diagBtn.style.borderColor = 'rgba(255,255,255,0.18)';
                        const report = JSON.stringify({ v: '1.4.82', url: location.href, events: _diagEvents }, null, 2);
                        try { navigator.clipboard.writeText(report).catch(() => {}); } catch (_) {}
                        console.log('[MOSSAD FOCUS DIAG]', report);
                        showToast(`📋 Диагностика скопирована (${_diagEvents.length} событий) — вставь в чат`, false, 4000);
                    }
                };
                _pillEl.appendChild(diagBtn);
            }

            const mkMiniBtn = () => {
                const b = document.createElement('button');
                b.type = 'button';
                b.style.cssText = 'display:none; align-items:center; background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.18); border-radius:9999px; padding:2px 7px; cursor:pointer; font-size:11px; font-weight:600; line-height:1.2; max-width:130px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
                b.addEventListener('pointerdown', (e) => e.stopPropagation());
                return b;
            };
            _folderBtn = mkMiniBtn();
            _tagBtn = mkMiniBtn();

            _editPopoverEl = document.createElement('div');
            _editPopoverEl.style.cssText = [
                'display:none',
                'flex-direction:column',
                'position:absolute',
                'top:calc(100% + 6px)',
                'right:0',
                'width:280px',
                'height:290px',
                'min-width:230px',
                'min-height:140px',
                'max-width:92vw',
                'max-height:80vh',
                'background:rgba(15,23,42,0.97)',
                'border:1px solid rgba(56,189,248,0.45)',
                'border-radius:8px',
                'padding:8px 10px 22px 10px',
                'box-shadow:0 10px 25px rgba(0,0,0,0.65)',
                'z-index:2147483647',
                'color:#e5e7eb',
                'font-size:11px',
                'box-sizing:border-box',
                'overflow:hidden'
            ].join(';');
            _editPopoverEl.addEventListener('pointerdown', (e) => e.stopPropagation());
            // Изолируем ввод в поповере от глобальных хоткеев сайта и MOSSAD (в т.ч. Space и стрелок)
            _editPopoverEl.addEventListener('keydown', (e) => { e.stopPropagation(); }, false);
            _editPopoverEl.addEventListener('keyup', (e) => { e.stopPropagation(); }, false);
            _editPopoverEl.addEventListener('keypress', (e) => { e.stopPropagation(); }, false);

            const GM_HIST_KEYS = {
                folder: 'mossad_global_subfolder_history_v1',
                tag: 'mossad_global_tag_history_v1'
            };
            const GM_PIN_KEYS = {
                folder: 'mossad_global_subfolder_pinned_v1',
                tag: 'mossad_global_tag_pinned_v1'
            };
            const GM_KNOWN_TAGS_KEY = 'mossad_known_tags_cache_v1';

            const loadGlobalList = (modeKey) => {
                try {
                    const k = GM_HIST_KEYS[modeKey];
                    const raw = (typeof GM_getValue === 'function') ? GM_getValue(k, null) : localStorage.getItem(k);
                    const arr = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : [];
                    if (!Array.isArray(arr)) return [];
                    return arr
                        .filter(x => x && typeof x.val === 'string' && x.val.trim())
                        .map(x => ({
                            ...x,
                            val: modeKey === 'folder' ? _wpNormWinFolder(x.val).replace(/^\\+|\\+$/g, '') : x.val.trim()
                        }))
                        .filter(x => x.val);
                } catch (_) { return []; }
            };
            const saveGlobalList = (modeKey, arr) => {
                try {
                    const k = GM_HIST_KEYS[modeKey];
                    const json = JSON.stringify(arr.slice(0, 120));
                    if (typeof GM_setValue === 'function') GM_setValue(k, json);
                    else localStorage.setItem(k, json);
                } catch (_) {}
            };
            const loadPinnedList = (modeKey) => {
                try {
                    const k = GM_PIN_KEYS[modeKey];
                    const raw = (typeof GM_getValue === 'function') ? GM_getValue(k, null) : localStorage.getItem(k);
                    const arr = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : [];
                    if (!Array.isArray(arr)) return [];
                    return arr
                        .filter(x => typeof x === 'string' && x.trim())
                        .map(x => modeKey === 'folder' ? _wpNormWinFolder(x).replace(/^\\+|\\+$/g, '') : x.trim())
                        .filter(Boolean);
                } catch (_) { return []; }
            };
            const savePinnedList = (modeKey, arr) => {
                try {
                    const k = GM_PIN_KEYS[modeKey];
                    const json = JSON.stringify(arr.slice(0, 60));
                    if (typeof GM_setValue === 'function') GM_setValue(k, json);
                    else localStorage.setItem(k, json);
                } catch (_) {}
            };
            const togglePinItem = (modeKey, val) => {
                const v = modeKey === 'folder' ? _wpNormWinFolder(val).replace(/^\\+|\\+$/g, '') : String(val || '').trim();
                if (!v) return;
                const list = loadPinnedList(modeKey);
                const idx = list.findIndex(x => x.toLowerCase() === v.toLowerCase());
                if (idx !== -1) {
                    list.splice(idx, 1);
                } else {
                    // Становится самым последним закреплённым в верхнем блоке
                    list.push(v);
                }
                savePinnedList(modeKey, list);
            };
            const recordGlobalItem = (modeKey, val) => {
                const v = modeKey === 'folder' ? _wpNormWinFolder(val).replace(/^\\+|\\+$/g, '') : String(val || '').trim();
                if (!v) return;
                const list = loadGlobalList(modeKey);
                const idx = list.findIndex(x => x.val.toLowerCase() === v.toLowerCase());
                if (idx !== -1) {
                    list[idx].val = v;
                    list[idx].count = (list[idx].count || 1) + 1;
                    list[idx].lastUsed = Date.now();
                } else {
                    list.push({ val: v, count: 1, lastUsed: Date.now() });
                }
                saveGlobalList(modeKey, list);
            };
            const removeGlobalItem = (modeKey, val) => {
                const vLow = String(val || '').toLowerCase();
                const list = loadGlobalList(modeKey).filter(x => x.val.toLowerCase() !== vLow);
                saveGlobalList(modeKey, list);
                const pins = loadPinnedList(modeKey).filter(x => x.toLowerCase() !== vLow);
                savePinnedList(modeKey, pins);
            };

            const loadCachedKnownTags = () => {
                try {
                    const raw = (typeof GM_getValue === 'function') ? GM_getValue(GM_KNOWN_TAGS_KEY, null) : localStorage.getItem(GM_KNOWN_TAGS_KEY);
                    const arr = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : [];
                    return Array.isArray(arr) ? arr.filter(x => typeof x === 'string' && x.trim()) : [];
                } catch (_) { return []; }
            };
            const fetchKnownTagsFromBridge = (onUpdate) => {
                if (typeof GM_xmlhttpRequest !== 'function') return;
                GM_xmlhttpRequest({
                    method: 'GET',
                    url: 'http://127.0.0.1:5998/api/known_tags',
                    timeout: 2500,
                    onload: (res) => {
                        try {
                            const data = JSON.parse(res.responseText || '{}');
                            if (data && data.ok && Array.isArray(data.tags)) {
                                const json = JSON.stringify(data.tags);
                                if (typeof GM_setValue === 'function') GM_setValue(GM_KNOWN_TAGS_KEY, json);
                                else localStorage.setItem(GM_KNOWN_TAGS_KEY, json);
                                if (onUpdate) onUpdate(data.tags);
                            }
                        } catch (_) {}
                    }
                });
            };
            const _diskFoldersCache = {};
            const fetchDiskFoldersFromBridge = (prefix, onUpdate) => {
                const normPref = _wpNormWinFolder(prefix).replace(/^\\+/, '');
                const base = normPref.endsWith('\\')
                    ? normPref.replace(/\\+$/, '')
                    : (normPref.includes('\\') ? normPref.slice(0, normPref.lastIndexOf('\\')) : '');
                if (Object.prototype.hasOwnProperty.call(_diskFoldersCache, base)) {
                    onUpdate(_diskFoldersCache[base], base);
                    return;
                }
                if (typeof GM_xmlhttpRequest !== 'function') return;
                GM_xmlhttpRequest({
                    method: 'POST',
                    url: 'http://127.0.0.1:5998/api/list_folders',
                    headers: { 'Content-Type': 'application/json' },
                    data: JSON.stringify({ prefix: base ? (base + '\\') : '' }),
                    timeout: 2000,
                    onload: (res) => {
                        try {
                            const data = JSON.parse(res.responseText || '{}');
                            if (data && data.ok && Array.isArray(data.folders)) {
                                _diskFoldersCache[base] = data.folders;
                                onUpdate(data.folders, base);
                            }
                        } catch (_) {}
                    }
                });
            };

            const _itemMatchesQuery = (val, rawQ, matchAny, isFolder) => {
                const q = String(rawQ || '').trim().toLowerCase();
                if (!q) return true;
                const qFlip = _wpFlipLayout(q);
                const v = String(val || '').toLowerCase();

                const checkOne = (needle) => {
                    if (!needle) return true;
                    if (matchAny) return v.includes(needle);
                    if (v.startsWith(needle)) return true;
                    if (isFolder) {
                        // Если пользователь ввёл путь с '\', сравниваем начало всего пути,
                        // а если ввёл просто слово без '\' — также начало имени самой подпапки
                        if (!needle.includes('\\')) {
                            const lastSeg = v.includes('\\') ? v.slice(v.lastIndexOf('\\') + 1) : v;
                            if (lastSeg.startsWith(needle)) return true;
                        }
                    } else {
                        // Начало любого слова внутри тега (через пробел, _ или -)
                        const parts = v.split(/[\s_\-]+/);
                        if (parts.some(p => p.startsWith(needle))) return true;
                    }
                    return false;
                };
                return checkOne(q) || (qFlip !== q && checkOne(qFlip));
            };

            const openEditPopover = async (mode) => {
                if (_editMode === mode && _editPopoverEl.style.display === 'flex') {
                    _editPopoverEl.style.display = 'none';
                    _editMode = null;
                    return;
                }
                _editMode = mode;
                _infoOpen = false;
                _infoCardEl.style.display = 'none';
                if (_deepCardEl) _deepCardEl.style.display = 'none';
                const isFolder = mode === 'folder';
                const curVal = isFolder
                    ? _wpNormWinFolder((typeof window._mossadSessionSubfolder === 'string') ? window._mossadSessionSubfolder : '')
                    : ((typeof window._mossadSessionTag === 'string') ? window._mossadSessionTag : '');

                _editPopoverEl.innerHTML = '';

                // Заголовок + компактный переключатель режима поиска (вкл/выкл без подписи, только tooltip)
                const headerRow = document.createElement('div');
                headerRow.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:5px;';
                const titleEl = document.createElement('div');
                titleEl.style.cssText = 'font-weight:700; color:#93c5fd;';
                titleEl.textContent = isFolder ? '📁 Подпапка для этой вкладки (до F5):' : '🏷 Временный тег файла (до F5):';

                const matchToggle = document.createElement('button');
                matchToggle.type = 'button';
                const paintMatchToggle = () => {
                    const any = !!(typeof config !== 'undefined' && config && config.watchTagMatchAny);
                    matchToggle.title = any
                        ? 'Поиск: в любой части слова (клик — с начала)'
                        : 'Поиск: с начала слова (клик — в любой части)';
                    matchToggle.style.cssText = `position:relative; width:28px; height:15px; border-radius:9999px; border:1px solid ${any ? '#38bdf8' : '#4b5563'}; background:${any ? 'rgba(56,189,248,0.35)' : 'rgba(55,65,81,0.75)'}; cursor:pointer; padding:0; flex:none; transition:background 0.15s, border-color 0.15s;`;
                    matchToggle.innerHTML = `<span style="position:absolute; top:1px; left:${any ? '13px' : '1px'}; width:11px; height:11px; border-radius:9999px; background:${any ? '#7dd3fc' : '#9ca3af'}; transition:left 0.15s;"></span>`;
                };
                paintMatchToggle();
                headerRow.appendChild(titleEl);
                headerRow.appendChild(matchToggle);

                const row = document.createElement('div');
                row.style.cssText = 'display:flex; gap:4px; align-items:center;';
                const inp = document.createElement('input');
                inp.type = 'text';
                inp.value = curVal;
                inp.placeholder = isFolder ? 'Например: Folder\\Sub' : 'Например: Alina';
                inp.style.cssText = 'flex:1; min-width:0; background:#1f2937; border:1px solid #374151; border-radius:4px; color:#fff; padding:4px 6px; font-size:11px;';

                const saveVal = () => {
                    _activePopoverSaveFn = null;
                    const v = inp.value.trim();
                    if (!isFolder) {
                        const normTags = _wpNormTagInput(v, false);
                        const sep = _wpGetTagSep();
                        window._mossadSessionTag = normTags;
                        if (normTags) {
                            normTags.split(sep).map(t => t.trim()).filter(Boolean).forEach(t => recordGlobalItem('tag', t));
                        }
                        _editPopoverEl.style.display = 'none';
                        _editMode = null;
                        syncSessionButtons();
                        showToast(normTags ? `🏷 Тег вкладки: ${normTags}` : '🏷 Тег вкладки сброшен');
                        return;
                    }
                    if (!v) {
                        window._mossadSessionSubfolder = '';
                        _editPopoverEl.style.display = 'none';
                        _editMode = null;
                        syncSessionButtons();
                        showToast('📁 Подпапка вкладки сброшена');
                        return;
                    }
                    const normWin = _wpNormWinFolder(v).replace(/^\\+|\\+$/g, '');
                    const normSlash = normWin.replace(/\\/g, '/');
                    if (!normWin || normWin.includes(':') || normSlash.split('/').includes('..') || /[<>:"|?*]/.test(normSlash)) {
                        showToast('❌ Недопустимая подпапка (укажите путь внутри «Загрузок» без диска и <>:"|?*)', true, 4000);
                        return;
                    }
                    const applyFolder = (msg) => {
                        window._mossadSessionSubfolder = normWin;
                        recordGlobalItem('folder', normWin);
                        // Сбрасываем кэш родительской папки, чтобы новая подпапка сразу появилась
                        const parentBase = normWin.includes('\\') ? normWin.slice(0, normWin.lastIndexOf('\\')) : '';
                        delete _diskFoldersCache[parentBase];
                        _editPopoverEl.style.display = 'none';
                        _editMode = null;
                        syncSessionButtons();
                        showToast(msg);
                    };
                    if (typeof GM_xmlhttpRequest === 'function') {
                        GM_xmlhttpRequest({
                            method: 'POST',
                            url: 'http://127.0.0.1:5998/api/ensure_folder',
                            headers: { 'Content-Type': 'application/json' },
                            data: JSON.stringify({ subfolder: normSlash }),
                            timeout: 1200,
                            onload: (res) => {
                                try {
                                    const data = JSON.parse(res.responseText || '{}');
                                    if (data.ok) {
                                        applyFolder(data.created ? `📁 Папка создана: ${normWin}` : `📁 Подпапка: ${normWin}`);
                                    } else {
                                        showToast('❌ Не удалось создать папку: ' + (data.error || 'ошибка'), true, 4000);
                                    }
                                    return;
                                } catch (_) {}
                                applyFolder(`📁 Подпапка: ${normWin}`);
                            },
                            onerror: () => applyFolder(`📁 Подпапка: ${normWin} (создастся при скачивании)`),
                            ontimeout: () => applyFolder(`📁 Подпапка: ${normWin} (создастся при скачивании)`)
                        });
                    } else {
                        applyFolder(`📁 Подпапка: ${normWin}`);
                    }
                };

                _activePopoverSaveFn = saveVal;
                const btnOk = document.createElement('button');
                btnOk.type = 'button';
                btnOk.textContent = 'OK';
                btnOk.style.cssText = 'background:#2563eb; border:none; color:#fff; border-radius:4px; padding:4px 8px; cursor:pointer; font-weight:700; font-size:11px;';
                btnOk.onclick = saveVal;

                const btnClr = document.createElement('button');
                btnClr.type = 'button';
                btnClr.textContent = '×';
                btnClr.title = 'Очистить';
                btnClr.style.cssText = 'background:#7f1d1d; border:none; color:#fecaca; border-radius:4px; padding:4px 7px; cursor:pointer; font-weight:700; font-size:11px;';
                btnClr.onclick = () => { inp.value = ''; saveVal(); };

                row.appendChild(inp);
                if (isFolder && typeof window.showDirectoryPicker === 'function') {
                    const btnPick = document.createElement('button');
                    btnPick.type = 'button';
                    btnPick.textContent = '📂';
                    btnPick.title = 'Выбрать папку';
                    btnPick.style.cssText = 'background:#1f2937; border:1px solid #4b5563; color:#fde047; border-radius:4px; padding:3px 6px; cursor:pointer; font-size:11px;';
                    btnPick.onclick = async () => {
                        try {
                            const h = await window.showDirectoryPicker();
                            if (h && h.name) {
                                inp.value = _wpNormWinFolder(h.name);
                                inp.focus();
                                renderHistoryList();
                            }
                        } catch (_) {}
                    };
                    row.appendChild(btnPick);
                }
                row.appendChild(btnOk);
                row.appendChild(btnClr);

                _editPopoverEl.appendChild(headerRow);
                _editPopoverEl.appendChild(row);

                // Список: Закреплённые (в порядке закрепления) -> разделитель -> Недавние из истории (по lastUsed DESC) -> Остальные (алфавитно)
                const listBox = document.createElement('div');
                listBox.style.cssText = 'margin-top:6px; flex:1 1 auto; min-height:60px; overflow-y:auto; display:flex; flex-direction:column; gap:2px;';

                let knownTags = isFolder ? [] : loadCachedKnownTags();
                let currentDiskFolders = [];
                let visibleRows = []; // [{ val, el }]
                let activeIdx = -1;

                const highlightActive = () => {
                    visibleRows.forEach((entry, idx) => {
                        const isAct = idx === activeIdx;
                        entry.el.style.background = isAct ? 'rgba(56,189,248,0.26)' : 'rgba(255,255,255,0.03)';
                        entry.el.style.boxShadow = isAct ? 'inset 2px 0 0 #38bdf8' : 'none';
                        if (isAct) {
                            try { entry.el.scrollIntoView({ block: 'nearest' }); } catch (_) {}
                        }
                    });
                };

                const renderHistoryList = () => {
                    listBox.innerHTML = '';
                    visibleRows = [];
                    const rawQ = isFolder ? inp.value : _wpSplitActiveTag(inp.value).query;
                    const matchAny = !!(typeof config !== 'undefined' && config && config.watchTagMatchAny);
                    const pinnedArr = loadPinnedList(mode);
                    const pinnedSetLower = new Set(pinnedArr.map(x => x.toLowerCase()));
                    const historyArr = loadGlobalList(mode);
                    const historyMapLower = new Map();
                    historyArr.forEach(it => historyMapLower.set(it.val.toLowerCase(), it));

                    // 1. Закреплённые (строго в порядке закрепления: новый закреплённый — последний)
                    const pinnedItems = pinnedArr
                        .filter(val => _itemMatchesQuery(val, rawQ, matchAny, isFolder))
                        .map(val => {
                            const h = historyMapLower.get(val.toLowerCase());
                            return { val, count: h ? h.count : 0, isHistory: Boolean(h), isDisk: false, isPinned: true };
                        });

                    // 2. Остальные (история + дисковые подпапки / известные имена):
                    // Сначала использованные из истории — строго по последнему использованию (самые свежие вверху!),
                    // затем неиспользованные дисковые папки / известные имена — по алфавиту.
                    const restMap = new Map();
                    historyArr.forEach(it => {
                        const k = it.val.toLowerCase();
                        if (!pinnedSetLower.has(k)) {
                            restMap.set(k, { val: it.val, count: it.count || 1, lastUsed: Number(it.lastUsed) || 0, isHistory: true, isDisk: false, isPinned: false });
                        }
                    });
                    if (isFolder) {
                        currentDiskFolders.forEach(fVal => {
                            const normF = _wpNormWinFolder(fVal).replace(/^\\+|\\+$/g, '');
                            const k = normF.toLowerCase();
                            if (!normF || pinnedSetLower.has(k)) return;
                            if (restMap.has(k)) {
                                restMap.get(k).isDisk = true;
                            } else {
                                restMap.set(k, { val: normF, count: 0, lastUsed: 0, isHistory: false, isDisk: true, isPinned: false });
                            }
                        });
                    } else {
                        knownTags.forEach(tVal => {
                            const k = tVal.toLowerCase();
                            if (!tVal || pinnedSetLower.has(k)) return;
                            if (!restMap.has(k)) {
                                restMap.set(k, { val: tVal, count: 0, lastUsed: 0, isHistory: false, isDisk: false, isKnown: true, isPinned: false });
                            }
                        });
                    }

                    const restItems = Array.from(restMap.values())
                        .filter(it => _itemMatchesQuery(it.val, rawQ, matchAny, isFolder))
                        .sort((a, b) => {
                            if (a.isHistory !== b.isHistory) return a.isHistory ? -1 : 1;
                            if (a.isHistory && b.isHistory) {
                                const diff = (b.lastUsed || 0) - (a.lastUsed || 0);
                                if (diff !== 0) return diff;
                            }
                            return a.val.localeCompare(b.val, undefined, { sensitivity: 'base', numeric: true });
                        });

                    if (!pinnedItems.length && !restItems.length) {
                        listBox.style.display = 'none';
                        activeIdx = -1;
                        return;
                    }
                    listBox.style.display = 'flex';

                    const appendItemRow = (item) => {
                        const r = document.createElement('div');
                        r.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:4px; padding:3px 5px; border-radius:4px; cursor:pointer; background:rgba(255,255,255,0.03);';
                        const rowIdx = visibleRows.length;
                        visibleRows.push({ val: item.val, el: r });

                        r.onmouseenter = () => { activeIdx = rowIdx; highlightActive(); };

                        const lbl = document.createElement('span');
                        const lblColor = item.isPinned ? '#fde68a' : (item.isDisk && !item.isHistory ? '#7dd3fc' : (item.isKnown ? '#cbd5e1' : '#e5e7eb'));
                        lbl.style.cssText = `flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:11px; color:${lblColor};`;
                        lbl.textContent = (isFolder && item.isDisk && !item.isHistory ? '📂 ' : '') + item.val;
                        lbl.title = item.isHistory
                            ? `${item.val} (использований: ${item.count || 1})`
                            : (item.isDisk ? `${item.val} (папка на диске)` : `${item.val} (известное имя)`);

                        const actions = document.createElement('div');
                        actions.style.cssText = 'display:inline-flex; align-items:center; gap:2px; flex:none;';

                        // Для папок: кнопка «провалиться внутрь» (дописать \)
                        if (isFolder) {
                            const diveBtn = document.createElement('button');
                            diveBtn.type = 'button';
                            diveBtn.textContent = '↳';
                            diveBtn.title = 'Открыть подпапки внутри этой папки (Tab)';
                            diveBtn.style.cssText = 'background:transparent; border:none; color:#60a5fa; cursor:pointer; font-size:11px; padding:0 3px; line-height:1; opacity:0.75;';
                            diveBtn.onclick = (ev) => {
                                ev.stopPropagation();
                                inp.value = item.val + '\\';
                                inp.focus();
                                activeIdx = -1;
                                fetchDiskFoldersFromBridge(inp.value, (folders) => {
                                    currentDiskFolders = folders;
                                    renderHistoryList();
                                });
                                renderHistoryList();
                            };
                            actions.appendChild(diveBtn);
                        }

                        // Для тегов: кнопка «+» (добавить тег + разделитель и продолжить ввод следующего)
                        if (!isFolder) {
                            const addNextBtn = document.createElement('button');
                            addNextBtn.type = 'button';
                            addNextBtn.textContent = '+';
                            addNextBtn.title = `Вставить и продолжить ввод следующего тега через "${_wpGetTagSep()}" (Tab)`;
                            addNextBtn.style.cssText = 'background:transparent; border:none; color:#34d399; cursor:pointer; font-size:12px; font-weight:700; padding:0 3px; line-height:1; opacity:0.8;';
                            addNextBtn.onclick = (ev) => {
                                ev.stopPropagation();
                                const { prefix, sep } = _wpSplitActiveTag(inp.value);
                                inp.value = prefix + item.val + sep;
                                inp.focus();
                                activeIdx = -1;
                                renderHistoryList();
                            };
                            actions.appendChild(addNextBtn);
                        }

                        // Кнопка закрепления (слева от крестика)
                        const pinBtn = document.createElement('button');
                        pinBtn.type = 'button';
                        pinBtn.textContent = '📌';
                        pinBtn.title = item.isPinned ? 'Открепить' : 'Закрепить вверху';
                        pinBtn.style.cssText = `background:transparent; border:none; cursor:pointer; font-size:10px; padding:0 2px; line-height:1; opacity:${item.isPinned ? '1' : '0.35'}; filter:${item.isPinned ? 'none' : 'grayscale(1)'};`;
                        pinBtn.onclick = (ev) => {
                            ev.stopPropagation();
                            togglePinItem(mode, item.val);
                            renderHistoryList();
                            inp.focus();
                        };
                        actions.appendChild(pinBtn);

                        // Крестик удаления (для элементов истории или закреплённых)
                        if (item.isHistory || item.isPinned) {
                            const del = document.createElement('button');
                            del.type = 'button';
                            del.textContent = '×';
                            del.title = 'Удалить из списка';
                            del.style.cssText = 'background:transparent; border:none; color:#6b7280; cursor:pointer; font-size:12px; padding:0 3px; line-height:1;';
                            del.onclick = (ev) => {
                                ev.stopPropagation();
                                removeGlobalItem(mode, item.val);
                                renderHistoryList();
                                inp.focus();
                            };
                            actions.appendChild(del);
                        }

                        r.onclick = () => {
                            if (isFolder) {
                                inp.value = item.val;
                            } else {
                                const { prefix } = _wpSplitActiveTag(inp.value);
                                inp.value = prefix + item.val;
                            }
                            saveVal();
                        };
                        r.appendChild(lbl);
                        r.appendChild(actions);
                        listBox.appendChild(r);
                    };

                    pinnedItems.forEach(it => appendItemRow(it));
                    if (pinnedItems.length > 0 && restItems.length > 0) {
                        const sep = document.createElement('div');
                        sep.style.cssText = 'border-top:1px solid #38bdf8; margin:3px 0; opacity:0.55;';
                        listBox.appendChild(sep);
                    }
                    restItems.forEach(it => appendItemRow(it));

                    if (activeIdx >= visibleRows.length) activeIdx = visibleRows.length - 1;
                    highlightActive();
                };

                matchToggle.onclick = (e) => {
                    e.stopPropagation();
                    if (typeof config !== 'undefined' && config) {
                        config.watchTagMatchAny = !config.watchTagMatchAny;
                        if (typeof Settings !== 'undefined' && Settings.save) Settings.save();
                    }
                    paintMatchToggle();
                    activeIdx = -1;
                    renderHistoryList();
                    inp.focus();
                };

                let _folderFetchTimer = null;
                inp.oninput = () => {
                    if (isFolder && inp.value.includes('/')) {
                        const pos = inp.selectionStart;
                        inp.value = _wpNormWinFolder(inp.value);
                        try { if (pos != null) inp.setSelectionRange(pos, pos); } catch (_) {}
                    } else if (!isFolder) {
                        const norm = _wpNormTagInput(inp.value, true);
                        if (norm !== inp.value) {
                            const pos = inp.selectionStart;
                            const diff = inp.value.length - norm.length;
                            inp.value = norm;
                            try { if (pos != null) inp.setSelectionRange(Math.max(0, pos - diff), Math.max(0, pos - diff)); } catch (_) {}
                        }
                    }
                    activeIdx = -1;
                    renderHistoryList();
                    if (isFolder) {
                        if (_folderFetchTimer) clearTimeout(_folderFetchTimer);
                        _folderFetchTimer = setTimeout(() => {
                            fetchDiskFoldersFromBridge(inp.value, (folders) => {
                                currentDiskFolders = folders;
                                renderHistoryList();
                            });
                        }, 120);
                    }
                };

                inp.onkeydown = (ke) => {
                    ke.stopPropagation();
                    if (ke.key === 'ArrowDown') {
                        if (!visibleRows.length) return;
                        ke.preventDefault();
                        ke.stopImmediatePropagation();
                        activeIdx = (activeIdx + 1) % visibleRows.length;
                        highlightActive();
                    } else if (ke.key === 'ArrowUp') {
                        if (!visibleRows.length) return;
                        ke.preventDefault();
                        ke.stopImmediatePropagation();
                        activeIdx = activeIdx <= 0 ? (visibleRows.length - 1) : (activeIdx - 1);
                        highlightActive();
                    } else if (ke.key === 'Tab' && activeIdx >= 0 && visibleRows[activeIdx]) {
                        ke.preventDefault();
                        ke.stopImmediatePropagation();
                        if (isFolder) {
                            inp.value = visibleRows[activeIdx].val + '\\';
                            activeIdx = -1;
                            fetchDiskFoldersFromBridge(inp.value, (folders) => {
                                currentDiskFolders = folders;
                                renderHistoryList();
                            });
                            renderHistoryList();
                        } else {
                            const { prefix, sep } = _wpSplitActiveTag(inp.value);
                            inp.value = prefix + visibleRows[activeIdx].val + sep;
                            activeIdx = -1;
                            renderHistoryList();
                        }
                    } else if (ke.key === 'Enter') {
                        ke.preventDefault();
                        ke.stopImmediatePropagation();
                        if (activeIdx >= 0 && visibleRows[activeIdx]) {
                            if (isFolder) {
                                inp.value = visibleRows[activeIdx].val;
                            } else {
                                const { prefix } = _wpSplitActiveTag(inp.value);
                                inp.value = prefix + visibleRows[activeIdx].val;
                            }
                        }
                        saveVal();
                    } else if (ke.key === 'Escape') {
                        ke.preventDefault();
                        ke.stopImmediatePropagation();
                        _editPopoverEl.style.display = 'none';
                        _editMode = null;
                    }
                };

                renderHistoryList();
                _editPopoverEl.appendChild(listBox);

                // Подключаем ресайз за любой край/угол + кнопки S (сайт) и A (все сайты) из win.js
                if (typeof mossadWinAttach === 'function') {
                    mossadWinAttach(_editPopoverEl, isFolder ? 'watchpop_folder' : 'watchpop_tag', { resize: true, move: false });
                }

                // Подтягиваем реальные подпапки с диска или известные имена из моста 5998
                if (isFolder) {
                    fetchDiskFoldersFromBridge(inp.value, (folders) => {
                        if (_editMode === 'folder' && _editPopoverEl.style.display === 'flex') {
                            currentDiskFolders = folders;
                            renderHistoryList();
                        }
                    });
                } else {
                    fetchKnownTagsFromBridge((tags) => {
                        knownTags = tags;
                        if (_editMode === 'tag' && _editPopoverEl.style.display === 'flex') {
                            renderHistoryList();
                        }
                    });
                }

                _editPopoverEl.style.display = 'flex';
                setTimeout(() => { inp.focus(); inp.select(); }, 10);

                if (isFolder && navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
                    try {
                        const clip = (await navigator.clipboard.readText() || '').trim();
                        if (clip && !clip.includes('\n') && clip.length <= 160 && _wpNormWinFolder(clip) !== inp.value.trim()) {
                            const clipHint = document.createElement('div');
                            clipHint.style.cssText = 'margin-top:6px; padding-top:5px; border-top:1px solid #374151; display:flex; align-items:center; justify-content:space-between; gap:6px;';
                            const clipTxt = document.createElement('span');
                            clipTxt.style.cssText = 'color:#9ca3af; font-size:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
                            clipTxt.textContent = clip;
                            clipTxt.title = clip;
                            const btnUse = document.createElement('button');
                            btnUse.type = 'button';
                            btnUse.textContent = '📋 Вставить';
                            btnUse.style.cssText = 'background:#1f2937; border:1px solid #38bdf8; color:#7dd3fc; border-radius:4px; padding:2px 6px; cursor:pointer; font-size:10px; flex:none;';
                            btnUse.onclick = () => {
                                inp.value = _wpNormWinFolder(clip);
                                inp.focus();
                                renderHistoryList();
                            };
                            clipHint.appendChild(clipTxt);
                            clipHint.appendChild(btnUse);
                            _editPopoverEl.appendChild(clipHint);
                        }
                    } catch (_) {}
                }
            };

            _folderBtn.onclick = (e) => { e.stopPropagation(); openEditPopover('folder'); };
            _tagBtn.onclick = (e) => { e.stopPropagation(); openEditPopover('tag'); };

            // v1.4.82: Цикл по хоткею config.hk.watchTagCycle (F4 по умолчанию):
            // Закрыт -> Папка (mirrors) -> сохранить папку + открыть Теги -> сохранить теги + закрыть
            window.mossadCycleWatchTagPopover = () => {
                if (!_editPopoverEl) return;
                const isOpen = _editPopoverEl.style.display === 'flex';
                if (!isOpen || !_editMode) {
                    openEditPopover('folder');
                } else if (_editMode === 'folder') {
                    if (typeof _activePopoverSaveFn === 'function') _activePopoverSaveFn();
                    setTimeout(() => openEditPopover('tag'), 20);
                } else if (_editMode === 'tag') {
                    if (typeof _activePopoverSaveFn === 'function') _activePopoverSaveFn();
                }
            };

            _pillEl.appendChild(_folderBtn);
            _pillEl.appendChild(_tagBtn);
            _pillEl.appendChild(_infoCardEl);
            _pillEl.appendChild(_deepCardEl);
            _pillEl.appendChild(_editPopoverEl);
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
            window.addEventListener('mossad:hf-iframe-media', () => evaluateWatchState(false));
            window.addEventListener('mossad:pills-visibility-changed', (ev) => {
                syncPollTimer();
                if (!ev || !ev.detail || !ev.detail.hidden) evaluateWatchState(true);
            });
            window.addEventListener('mossad:check-history-changed', applyCheckHistoryVisibility);
            window.addEventListener('mossad:script-paused-changed', (ev) => {
                syncPollTimer();
                if (!ev || !ev.detail || !ev.detail.paused) evaluateWatchState(true);
            });
        }

        if (window.top === window.self) {
            if (document.body) mountWatchPill();
            else document.addEventListener('DOMContentLoaded', mountWatchPill, { once: true });
        }
    })();

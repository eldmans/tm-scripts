    // ============================================================
    // FLOATING WATCH PILL (внутри общего контейнера #mossad-grok-pills-wrap)
    // ============================================================
    (() => {
        let _pillEl = null;
        let _toggleBtn = null;
        let _statusEl = null;
        let _folderBtn = null;
        let _tagBtn = null;
        let _infoCardEl = null;
        let _editPopoverEl = null;
        let _editMode = null; // 'folder' | 'tag' | null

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
            if (!show && _editPopoverEl) {
                _editPopoverEl.style.display = 'none';
                _editMode = null;
            }
            const sub = (typeof window._mossadSessionSubfolder === 'string') ? window._mossadSessionSubfolder.trim() : '';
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

            rowSel.appendChild(sel);
            rowSel.appendChild(minInp);
            rowSel.appendChild(btnOff);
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
                'position:absolute',
                'top:calc(100% + 6px)',
                'right:0',
                'min-width:240px',
                'max-width:340px',
                'background:rgba(15,23,42,0.97)',
                'border:1px solid rgba(56,189,248,0.45)',
                'border-radius:8px',
                'padding:8px 10px',
                'box-shadow:0 10px 25px rgba(0,0,0,0.65)',
                'z-index:2147483647',
                'color:#e5e7eb',
                'font-size:11px'
            ].join(';');
            _editPopoverEl.addEventListener('pointerdown', (e) => e.stopPropagation());

            const GM_HIST_KEYS = {
                folder: 'mossad_global_subfolder_history_v1',
                tag: 'mossad_global_tag_history_v1'
            };
            const loadGlobalList = (modeKey) => {
                try {
                    const k = GM_HIST_KEYS[modeKey];
                    const raw = (typeof GM_getValue === 'function') ? GM_getValue(k, null) : localStorage.getItem(k);
                    const arr = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : [];
                    return Array.isArray(arr) ? arr.filter(x => x && typeof x.val === 'string' && x.val.trim()) : [];
                } catch (_) { return []; }
            };
            const saveGlobalList = (modeKey, arr) => {
                try {
                    const k = GM_HIST_KEYS[modeKey];
                    const json = JSON.stringify(arr.slice(0, 60));
                    if (typeof GM_setValue === 'function') GM_setValue(k, json);
                    else localStorage.setItem(k, json);
                } catch (_) {}
            };
            const recordGlobalItem = (modeKey, val) => {
                const v = String(val || '').trim();
                if (!v) return;
                const list = loadGlobalList(modeKey);
                const idx = list.findIndex(x => x.val === v);
                if (idx !== -1) {
                    list[idx].count = (list[idx].count || 1) + 1;
                    list[idx].lastUsed = Date.now();
                } else {
                    list.push({ val: v, count: 1, lastUsed: Date.now() });
                }
                saveGlobalList(modeKey, list);
            };
            const removeGlobalItem = (modeKey, val) => {
                const list = loadGlobalList(modeKey).filter(x => x.val !== val);
                saveGlobalList(modeKey, list);
            };
            const splitSortedHistory = (list) => {
                const byFreq = list.slice().sort((a, b) => (b.count || 0) - (a.count || 0) || (b.lastUsed || 0) - (a.lastUsed || 0));
                const top = byFreq.slice(0, 3);
                const topSet = new Set(top.map(x => x.val));
                const rest = list.filter(x => !topSet.has(x.val)).sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0));
                return { top, rest };
            };

            const openEditPopover = async (mode) => {
                if (_editMode === mode && _editPopoverEl.style.display === 'block') {
                    _editPopoverEl.style.display = 'none';
                    _editMode = null;
                    return;
                }
                _editMode = mode;
                _infoOpen = false;
                _infoCardEl.style.display = 'none';
                const isFolder = mode === 'folder';
                const curVal = isFolder
                    ? ((typeof window._mossadSessionSubfolder === 'string') ? window._mossadSessionSubfolder : '')
                    : ((typeof window._mossadSessionTag === 'string') ? window._mossadSessionTag : '');

                _editPopoverEl.innerHTML = '';
                const titleEl = document.createElement('div');
                titleEl.style.cssText = 'font-weight:700; color:#93c5fd; margin-bottom:5px;';
                titleEl.textContent = isFolder ? '📁 Подпапка для этой вкладки (до F5):' : '🏷 Временный тег файла (до F5):';

                const row = document.createElement('div');
                row.style.cssText = 'display:flex; gap:4px; align-items:center;';
                const inp = document.createElement('input');
                inp.type = 'text';
                inp.value = curVal;
                inp.placeholder = isFolder ? 'Например: Folder/Sub' : 'Например: best_v1';
                inp.style.cssText = 'flex:1; min-width:0; background:#1f2937; border:1px solid #374151; border-radius:4px; color:#fff; padding:4px 6px; font-size:11px;';

                const saveVal = () => {
                    const v = inp.value.trim();
                    if (!isFolder) {
                        window._mossadSessionTag = v;
                        if (v) recordGlobalItem('tag', v);
                        _editPopoverEl.style.display = 'none';
                        _editMode = null;
                        syncSessionButtons();
                        showToast(v ? `🏷 Тег вкладки: ${v}` : '🏷 Тег вкладки сброшен');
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
                    const norm = v.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
                    if (!norm || norm.includes(':') || norm.split('/').includes('..') || /[<>:"|?*]/.test(norm)) {
                        showToast('❌ Недопустимая подпапка (укажите путь внутри «Загрузок» без диска и <>:"|?*)', true, 4000);
                        return;
                    }
                    const applyFolder = (msg) => {
                        window._mossadSessionSubfolder = norm;
                        recordGlobalItem('folder', norm);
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
                            data: JSON.stringify({ subfolder: norm }),
                            timeout: 1200,
                            onload: (res) => {
                                try {
                                    const data = JSON.parse(res.responseText || '{}');
                                    if (data.ok) {
                                        applyFolder(data.created ? `📁 Папка создана: ${norm}` : `📁 Подпапка: ${norm}`);
                                    } else {
                                        showToast('❌ Не удалось создать папку: ' + (data.error || 'ошибка'), true, 4000);
                                    }
                                    return;
                                } catch (_) {}
                                applyFolder(`📁 Подпапка: ${norm}`);
                            },
                            onerror: () => applyFolder(`📁 Подпапка: ${norm} (создастся при скачивании)`),
                            ontimeout: () => applyFolder(`📁 Подпапка: ${norm} (создастся при скачивании)`)
                        });
                    } else {
                        applyFolder(`📁 Подпапка: ${norm}`);
                    }
                };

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

                inp.onkeydown = (ke) => {
                    if (ke.key === 'Enter') { ke.preventDefault(); saveVal(); }
                    else if (ke.key === 'Escape') { ke.preventDefault(); _editPopoverEl.style.display = 'none'; _editMode = null; }
                };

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
                                inp.value = h.name;
                                inp.focus();
                            }
                        } catch (_) {}
                    };
                    row.appendChild(btnPick);
                }
                row.appendChild(btnOk);
                row.appendChild(btnClr);

                _editPopoverEl.appendChild(titleEl);
                _editPopoverEl.appendChild(row);

                // Глобальный список: 3 самых частых сверху -> цветной разделитель -> остальные от самых свежих
                const listBox = document.createElement('div');
                listBox.style.cssText = 'margin-top:6px; max-height:190px; overflow-y:auto; display:flex; flex-direction:column; gap:2px;';
                const renderHistoryList = () => {
                    listBox.innerHTML = '';
                    const { top, rest } = splitSortedHistory(loadGlobalList(mode));
                    if (!top.length && !rest.length) {
                        listBox.style.display = 'none';
                        return;
                    }
                    listBox.style.display = 'flex';
                    const appendItemRow = (item, isTop) => {
                        const r = document.createElement('div');
                        r.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:4px; padding:3px 5px; border-radius:4px; cursor:pointer; background:rgba(255,255,255,0.03);';
                        r.onmouseenter = () => { r.style.background = 'rgba(56,189,248,0.14)'; };
                        r.onmouseleave = () => { r.style.background = 'rgba(255,255,255,0.03)'; };
                        const lbl = document.createElement('span');
                        lbl.style.cssText = `flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:11px; color:${isTop ? '#93c5fd' : '#e5e7eb'};`;
                        lbl.textContent = item.val;
                        lbl.title = `${item.val} (использований: ${item.count || 1})`;
                        const del = document.createElement('button');
                        del.type = 'button';
                        del.textContent = '×';
                        del.title = 'Удалить из списка';
                        del.style.cssText = 'background:transparent; border:none; color:#6b7280; cursor:pointer; font-size:12px; padding:0 3px; line-height:1;';
                        del.onclick = (ev) => { ev.stopPropagation(); removeGlobalItem(mode, item.val); renderHistoryList(); };
                        r.onclick = () => { inp.value = item.val; saveVal(); };
                        r.appendChild(lbl);
                        r.appendChild(del);
                        listBox.appendChild(r);
                    };
                    top.forEach(it => appendItemRow(it, true));
                    if (rest.length > 0) {
                        const sep = document.createElement('div');
                        sep.style.cssText = 'border-top:1px solid #38bdf8; margin:3px 0; opacity:0.65;';
                        listBox.appendChild(sep);
                        rest.forEach(it => appendItemRow(it, false));
                    }
                };
                renderHistoryList();
                _editPopoverEl.appendChild(listBox);

                _editPopoverEl.style.display = 'block';
                setTimeout(() => { inp.focus(); inp.select(); }, 10);

                if (isFolder && navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
                    try {
                        const clip = (await navigator.clipboard.readText() || '').trim();
                        if (clip && !clip.includes('\n') && clip.length <= 160 && clip !== inp.value.trim()) {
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
                            btnUse.onclick = () => { inp.value = clip; inp.focus(); };
                            clipHint.appendChild(clipTxt);
                            clipHint.appendChild(btnUse);
                            _editPopoverEl.appendChild(clipHint);
                        }
                    } catch (_) {}
                }
            };

            _folderBtn.onclick = (e) => { e.stopPropagation(); openEditPopover('folder'); };
            _tagBtn.onclick = (e) => { e.stopPropagation(); openEditPopover('tag'); };

            _pillEl.appendChild(_folderBtn);
            _pillEl.appendChild(_tagBtn);
            _pillEl.appendChild(_infoCardEl);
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

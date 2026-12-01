    // ============================================
    // PINTEREST / DOWNLOAD ENGINE
    // ============================================
    function mossadRenderSessionTag(rawTag) {
        const raw = String(rawTag || '').trim();
        if (!raw) return '';
        if (!raw.includes('{')) return raw;
        try {
            let ctx = {};
            if (rootDomain === 'grok.com' && typeof grokFilenameContext === 'function') {
                const gm = (typeof getGrokMedia === 'function') ? getGrokMedia() : null;
                ctx = grokFilenameContext(gm || {});
            } else if (typeof mossadFilenameContext === 'function') {
                const m = (typeof findMediaForDownload === 'function') ? findMediaForDownload() : null;
                ctx = mossadFilenameContext(m || {});
            }
            if (typeof buildFilenameVars === 'function') {
                const vars = buildFilenameVars(ctx);
                return raw.replace(/\{([a-z0-9_]+)\}/gi, (_, k) => (vars[k] != null ? String(vars[k]) : ''));
            }
        } catch (_) {}
        return raw;
    }
    window.mossadRenderSessionTag = mossadRenderSessionTag;

    function _buildDownloadTargetParts(filename) {
        let name = String(filename || 'file');
        const sessTag = mossadRenderSessionTag(typeof window._mossadSessionTag === 'string' ? window._mossadSessionTag : '');
        if (sessTag) {
            const safeTag = sessTag.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim();
            if (safeTag) {
                name = `${safeTag}_${name}`;
            }
        }
        const sessSub = (typeof window._mossadSessionSubfolder === 'string') ? window._mossadSessionSubfolder.trim() : '';
        const subfolder = sessSub || (typeof mossadGetSiteSubfolder === 'function' ? mossadGetSiteSubfolder() : '') || (config && config.subfolder) || '';
        const cleanSub = subfolder ? subfolder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '') : '';
        return {
            file: name,
            subfolder: cleanSub,
            full: cleanSub ? `${cleanSub}/${name}` : name
        };
    }

    function triggerDirectBlobDownload(url, filename, onErrorCallback, postUrl = null, onSuccess = null) {
        // v1.4.19: blob: URL (Telegram Web, Gradio, Hls) читаются напрямую через fetchBlobFallback без падений GM_download
        if (url && typeof url === 'string' && url.startsWith('blob:')) {
            fetchBlobFallback(url, filename, postUrl, onSuccess);
            return;
        }

        // v1.3.52: onSuccess — файл сохранён (для слайдшоу «скачать и листать»: не ждать страховочные 8 с)
        // 1. Предпочитаем GM_download (без CORS-проблем, скачивает напрямую в Загрузки)
        if (typeof GM_download === 'function') {
            try {
                const parts = _buildDownloadTargetParts(filename);
                showToast(`⏳ Скачивание: ${parts.full}...`);
                GM_download({
                    url: url,
                    name: parts.full,
                    saveAs: false,
                    onload: () => {
                        const siteCount = (typeof mossadGetSiteDlCount === 'function') ? mossadGetSiteDlCount() : 0;
                        showToast(siteCount ? `✅ Сохранено! [№${siteCount} на ${rootDomain}]` : '✅ Сохранено!');
                        if (onSuccess) { try { onSuccess(); } catch (e) {} }
                        const doSave = (hashVal = '', sizeVal = 0) => {
                            saveFileToHistory({
                                hash: hashVal,
                                size: sizeVal,
                                filename: parts.file,
                                path: parts.full,
                                rootFilename: extractRootFilename(parts.file),
                                url: url || location.href,
                                postUrl: postUrl || location.href,
                                domain: rootDomain
                            });
                            if (typeof mossadRecordSiteDownload === 'function') mossadRecordSiteDownload(rootDomain);
                        };
                        if (typeof resolveMediaMeta === 'function') {
                            resolveMediaMeta(url).then(m => doSave((m && m.hash) || '', (m && m.size) || 0)).catch(() => doSave('', 0));
                        } else if (typeof resolveMediaHash === 'function') {
                            resolveMediaHash(url).then(h => doSave(h || '', 0)).catch(() => doSave('', 0));
                        } else {
                            doSave('', 0);
                        }
                    },
                    onerror: (err) => {
                        console.warn('[MOSSAD] GM_download failed, trying fallback:', err);
                        _downloadViaXhrOrFetch(url, filename, onErrorCallback, postUrl, onSuccess);
                    }
                });
                return;
            } catch(e) {
                console.warn('[MOSSAD] GM_download call exception:', e);
            }
        }
        _downloadViaXhrOrFetch(url, filename, onErrorCallback, postUrl, onSuccess);
    }

    function _downloadViaXhrOrFetch(url, filename, onErrorCallback, postUrl = null, onSuccess = null) {
        if (typeof GM_xmlhttpRequest === 'function') {
            GM_xmlhttpRequest({
                method: 'GET',
                url: url,
                responseType: 'blob',
                onprogress: (p) => {
                    if (p.total > 0) {
                        const pct = Math.round((p.loaded / p.total) * 100);
                        showToast(`⏳ Скачивание: ${pct}%`);
                    }
                },
                onload: (res) => {
                    if (res.status === 200 && res.response) {
                        saveBlobToDisk(res.response, filename, url, postUrl);
                        if (onSuccess) { try { onSuccess(); } catch (e) {} }
                    } else {
                        if (onErrorCallback) onErrorCallback();
                        else fetchBlobFallback(url, filename, postUrl);
                    }
                },
                onerror: () => {
                    if (onErrorCallback) onErrorCallback();
                    else fetchBlobFallback(url, filename, postUrl);
                }
            });
        } else {
            if (onErrorCallback) onErrorCallback();
            else fetchBlobFallback(url, filename, postUrl);
        }
    }

    function downloadBlobMedia(url, filename, postUrl = null) {
        triggerDirectBlobDownload(url, filename, null, postUrl);
    }

    function fetchBlobFallback(url, filename, postUrl = null, onSuccess = null) {
        fetch(url).then(res => {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.blob();
        }).then(blob => {
            saveBlobToDisk(blob, filename, url, postUrl);
            if (onSuccess) { try { onSuccess(); } catch (e) {} }
        })
        .catch(err => {
            console.warn('[MOSSAD] fetch blob failed, using <a> download:', err);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            a.target = '_self';
            document.body.appendChild(a);
            a.click();
            setTimeout(() => a.remove(), 1000);
            showToast('📥 Скачивание запущено через браузер');
            if (onSuccess) { try { onSuccess(); } catch (e) {} }
        });
    }

    function saveBlobToDisk(blob, filename, directUrl = null, postUrl = null, rawBlobForHash = null) {
        const activeDom = (typeof canonicalDomain !== 'undefined' ? canonicalDomain : rootDomain);
        const parts = _buildDownloadTargetParts(filename);
        if (typeof computeSHA256 === 'function' && typeof saveFileToHistory === 'function') {
            // Унификация Fast-Hash среза до 64 КБ (65536 байт).
            // Сохраняем и сырой hash (для сверки с сетью), и diskHash/diskSize (после инъекции метаданных — для поиска на диске).
            const hashSrc = rawBlobForHash || blob;
            const rawSlice = hashSrc.slice(0, 65536);
            const hasEnriched = Boolean(rawBlobForHash && rawBlobForHash !== blob);
            Promise.all([
                computeSHA256(rawSlice),
                hasEnriched ? computeSHA256(blob.slice(0, 65536)) : Promise.resolve('')
            ]).then(([hash, diskHash]) => {
                saveFileToHistory({
                    hash,
                    diskHash: diskHash || '',
                    diskSize: blob.size,
                    filename: parts.file,
                    path: parts.full,
                    rootFilename: extractRootFilename(parts.file),
                    url: directUrl || location.href,
                    postUrl: postUrl || location.href,
                    size: hashSrc.size,
                    domain: activeDom
                });
                if (typeof mossadRecordSiteDownload === 'function') mossadRecordSiteDownload(activeDom);
            });
        }
        const blobUrl = URL.createObjectURL(blob);
        const fallbackAnchorSave = (warnSub = false) => {
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = parts.file;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { a.remove(); URL.revokeObjectURL(blobUrl); }, 2000);
            const siteCount = (typeof mossadGetSiteDlCount === 'function') ? mossadGetSiteDlCount() : 0;
            if (warnSub) {
                showToast(`⚠️ Браузер сохранил без подпапки: ${parts.file}`, true, 3500);
            } else {
                showToast(siteCount ? `✅ Сохранено! [№${siteCount} на ${activeDom}]` : '✅ Сохранено!');
            }
        };
        if (parts.subfolder && typeof GM_download === 'function') {
            try {
                GM_download({
                    url: blobUrl,
                    name: parts.full,
                    saveAs: false,
                    onload: () => {
                        setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
                        const siteCount = (typeof mossadGetSiteDlCount === 'function') ? mossadGetSiteDlCount() : 0;
                        showToast(siteCount ? `✅ Сохранено в ${parts.subfolder}! [№${siteCount}]` : `✅ Сохранено в ${parts.subfolder}!`);
                    },
                    onerror: () => fallbackAnchorSave(true)
                });
                return;
            } catch (_) {}
        }
        fallbackAnchorSave(false);
    }


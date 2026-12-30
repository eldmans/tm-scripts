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

    function mossadSessionTagWithCurrentSeparator() {
        const tag = window._mossadSessionTag || '';
        const oldSep = window._mossadSessionTagSep;
        const sep = mossadTplSep();
        return oldSep && oldSep !== sep ? tag.split(oldSep).join(sep) : tag;
    }

    function _buildDownloadTargetParts(filename, mediaType, mimeType = '', starPrefix = '') {
        let name = String(filename || 'file');
        const sessTag = mossadRenderSessionTag(mossadSessionTagWithCurrentSeparator());
        let hasTag = false;
        if (sessTag) {
            const tagSep = mossadTplSep();
            const escSep = tagSep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const safeTag = sessTag
                .replace(/[\\/:*?"<>|]/g, tagSep)
                .replace(/[\s_~]+/g, tagSep)
                .trim();
            const cleanTag = tagSep ? safeTag
                .replace(new RegExp(`(?:${escSep}){2,}`, 'g'), () => tagSep)
                .replace(new RegExp(`^(?:${escSep})+|(?:${escSep})+$`, 'g'), '') : safeTag;
            if (cleanTag) {
                hasTag = true;
                const cleanName = tagSep ? name.replace(new RegExp(`^(?:${escSep})+`), '') : name;
                name = `${cleanTag}${tagSep}${cleanName}`;
            }
        }
        const sp = String(starPrefix || '').trim();
        if (sp) {
            const starSep = mossadTplSep();
            const escStarSep = starSep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const cleanNameForStar = starSep ? name.replace(new RegExp(`^(?:${escStarSep})+`), '') : name;
            name = `${sp}${starSep}${cleanNameForStar}`;
        }
        const sessSub = (typeof window._mossadSessionSubfolder === 'string') ? window._mossadSessionSubfolder.trim() : '';
        const isPhoto = mediaType && mediaType !== 'photo' && mediaType !== 'image' ? false
            : mimeType && mimeType !== 'application/octet-stream' ? mimeType.startsWith('image/')
            : !!mediaType || /\.(?:jpe?g|png|gif|webp|avif|bmp|heic|tiff?)$/i.test(name);
        const usualSubfolder = sessSub || (typeof mossadGetSiteSubfolder === 'function' ? mossadGetSiteSubfolder() : '') || (config && config.subfolder) || '';
        const tagRoutes = (window._mossadSessionTagRoutes && typeof window._mossadSessionTagRoutes === 'object')
            ? window._mossadSessionTagRoutes : null;
        const rawTagRoute = tagRoutes ? String((isPhoto ? tagRoutes.photo : tagRoutes.video) || '').trim() : '';
        const safeTagRoute = (rawTagRoute && !rawTagRoute.includes(':') && !/^[\\/]/.test(rawTagRoute) && !/[<>:"|?*\x00-\x1f]/.test(rawTagRoute))
            ? rawTagRoute.replace(/\\/g, '/').split('/').filter(Boolean) : null;
        const explicitTagRoute = (safeTagRoute && safeTagRoute.length && !safeTagRoute.includes('..'))
            ? safeTagRoute.join('/') : '';
        // A missing session flag means the default route, including after reload.
        const folder = sessSub.replace(/^W(?:[\\/]+|$)/i, '');
        const picsFolder = sessSub.replace(/^14Pics_HERE(?:[\\/]+|$)/i, '');
        const subfolder = explicitTagRoute
            ? explicitTagRoute
            : window._mossadSessionW !== false
            ? (sessSub || hasTag ? ['W', folder].filter(Boolean).join('/') : '')
            : config.watchPhotoRoute === true && isPhoto
            ? ['14Pics_HERE', picsFolder].filter(Boolean).join('/') : usualSubfolder;
        const cleanSub = subfolder ? subfolder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '') : '';
        return {
            file: name,
            subfolder: cleanSub,
            full: cleanSub ? `${cleanSub}/${name}` : name
        };
    }

    function mossadCollectDownloadMetadata(postUrl = null, details = {}) {
        const url = String(postUrl || location.href || '').trim();
        let prompt = '';
        let model = (typeof rootDomain !== 'undefined' && rootDomain) ? rootDomain : (location.hostname || '');
        let promptHash = '';
        try {
            if (typeof rootDomain !== 'undefined' && rootDomain === 'grok.com') {
                if (typeof getGrokPromptText === 'function') prompt = String(getGrokPromptText() || '').trim();
                model = 'Grok';
            } else if (location.hostname.includes('huggingface.co') || location.hostname.includes('hf.space')) {
                const hf = window.MOSSAD_ENGINES && window.MOSSAD_ENGINES.huggingface;
                if (hf && typeof hf.getPromptText === 'function') {
                    prompt = String(hf.getPromptText() || '').trim();
                }
                if (hf && typeof hf.getSpaceMetadata === 'function') {
                    const sm = hf.getSpaceMetadata();
                    if (sm) {
                        const base = [sm.author, sm.space].filter(Boolean).join('/');
                        model = base ? (sm.subtype ? `${base} (${sm.subtype})` : base) : (sm.subtype || 'HuggingFace');
                    }
                }
            }
        } catch (_) {}
        return { prompt, url, model, promptHash, author: details.author || '', title: details.title || '' };
    }
    window.mossadCollectDownloadMetadata = mossadCollectDownloadMetadata;

    async function _maybeInjectDownloadMetadata(rawBlob, postUrl = null, details = {}) {
        if (!rawBlob) return rawBlob;
        if (typeof config !== 'undefined' && config && config.embedMetadataEnabled === false) return rawBlob;
        if (typeof injectGrokMetadataToBlob !== 'function') return rawBlob;
        // Ограничение 120 МБ, чтобы не перегружать RAM браузера на длинных фильмах
        if (rawBlob.size > 120 * 1024 * 1024) return rawBlob;
        try {
            const meta = mossadCollectDownloadMetadata(postUrl, details);
            return await injectGrokMetadataToBlob(rawBlob, meta.prompt, meta.url, meta.model, meta.promptHash, meta);
        } catch (err) {
            console.warn('[MOSSAD] _maybeInjectDownloadMetadata error:', err);
            return rawBlob;
        }
    }

    function _shouldEmbedViaXhr(url, filename) {
        if (typeof config !== 'undefined' && config && config.embedMetadataEnabled === false) return false;
        if (typeof injectGrokMetadataToBlob !== 'function') return false;
        if (typeof GM_xmlhttpRequest !== 'function') return false;
        const dom = (typeof rootDomain !== 'undefined' ? rootDomain : '').toLowerCase();
        // На крупных видеохостингах ролики часто >200МБ — оставляем прямой потоковый GM_download
        if (/\.(mp4|webm|mov|mkv)$/i.test(String(filename || '')) &&
            (dom.includes('xvideos') || dom.includes('xhamster') || dom.includes('faphouse') || dom.includes('noodle'))) {
            return false;
        }
        return true;
    }

    function triggerDirectBlobDownload(url, filename, onErrorCallback, postUrl = null, onSuccess = null, details = {}) {
        // v1.4.19: blob: URL (Telegram Web, Gradio, Hls) читаются напрямую через fetchBlobFallback без падений GM_download
        if (url && typeof url === 'string' && url.startsWith('blob:')) {
            fetchBlobFallback(url, filename, postUrl, onSuccess, details);
            return;
        }

        // v1.4.78: Если включено сохранение метаданных, скачиваем Blob через GM_xmlhttpRequest (без CORS),
        // вшиваем Source URL / Prompt / Model и сохраняем через saveBlobToDisk (GM_download с blobUrl).
        if (_shouldEmbedViaXhr(url, filename)) {
            _downloadViaXhrOrFetch(url, filename, () => {
                // Фоллбек на прямой GM_download без метаданных
                _triggerRawGmDownload(url, filename, onErrorCallback, postUrl, onSuccess, details);
            }, postUrl, onSuccess, details);
            return;
        }

        _triggerRawGmDownload(url, filename, onErrorCallback, postUrl, onSuccess, details);
    }

    function _triggerRawGmDownload(url, filename, onErrorCallback, postUrl = null, onSuccess = null, details = {}) {
        // v1.3.52: onSuccess — файл сохранён (для слайдшоу «скачать и листать»: не ждать страховочные 8 с)
        // 1. Предпочитаем GM_download (без CORS-проблем, скачивает напрямую в Загрузки)
        if (typeof GM_download === 'function') {
            try {
                const parts = _buildDownloadTargetParts(filename, details.type, '', details.starPrefix || '');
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
                        _downloadViaXhrOrFetch(url, filename, onErrorCallback, postUrl, onSuccess, details);
                    }
                });
                return;
            } catch(e) {
                console.warn('[MOSSAD] GM_download call exception:', e);
            }
        }
        _downloadViaXhrOrFetch(url, filename, onErrorCallback, postUrl, onSuccess, details);
    }

    function _downloadViaXhrOrFetch(url, filename, onErrorCallback, postUrl = null, onSuccess = null, details = {}) {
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
                onload: async (res) => {
                    if (res.status === 200 && res.response) {
                        const rawBlob = res.response;
                        const finalBlob = await _maybeInjectDownloadMetadata(rawBlob, postUrl, details);
                        saveBlobToDisk(finalBlob, filename, url, postUrl, rawBlob, details.type, details.starPrefix || '');
                        if (onSuccess) { try { onSuccess(); } catch (e) {} }
                    } else {
                        if (onErrorCallback) onErrorCallback();
                        else fetchBlobFallback(url, filename, postUrl, null, details);
                    }
                },
                onerror: () => {
                    if (onErrorCallback) onErrorCallback();
                    else fetchBlobFallback(url, filename, postUrl, null, details);
                }
            });
        } else {
            if (onErrorCallback) onErrorCallback();
            else fetchBlobFallback(url, filename, postUrl, null, details);
        }
    }

    function downloadBlobMedia(url, filename, postUrl = null, details = {}) {
        triggerDirectBlobDownload(url, filename, null, postUrl, null, details);
    }

    function fetchBlobFallback(url, filename, postUrl = null, onSuccess = null, details = {}) {
        fetch(url).then(res => {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.blob();
        }).then(async (rawBlob) => {
            const finalBlob = await _maybeInjectDownloadMetadata(rawBlob, postUrl, details);
            saveBlobToDisk(finalBlob, filename, url, postUrl, rawBlob, details.type, details.starPrefix || '');
            if (onSuccess) { try { onSuccess(); } catch (e) {} }
        })
        .catch(err => {
            console.warn('[MOSSAD] fetch blob failed, using <a> download:', err);
            const a = document.createElement('a');
            a.href = url;
            const parts = _buildDownloadTargetParts(filename, details.type, '', details.starPrefix || '');
            a.download = parts.file;
            a.target = '_self';
            document.body.appendChild(a);
            a.click();
            setTimeout(() => a.remove(), 1000);
            showToast(parts.subfolder ? `⚠️ Браузер скачивает без подпапки: ${parts.file}` : '📥 Скачивание запущено через браузер', !!parts.subfolder);
            if (onSuccess) { try { onSuccess(); } catch (e) {} }
        });
    }

    function saveBlobToDisk(blob, filename, directUrl = null, postUrl = null, rawBlobForHash = null, mediaType = null, starPrefix = '') {
        const activeDom = (typeof canonicalDomain !== 'undefined' ? canonicalDomain : rootDomain);
        const parts = _buildDownloadTargetParts(filename, mediaType, blob.type, starPrefix);
        const recordDownload = (savedPath) => {
            if (typeof computeSHA256 !== 'function' || typeof saveFileToHistory !== 'function') return;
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
                    path: savedPath,
                    rootFilename: extractRootFilename(parts.file),
                    url: directUrl || location.href,
                    postUrl: postUrl || location.href,
                    size: hashSrc.size,
                    domain: activeDom
                });
                if (typeof mossadRecordSiteDownload === 'function') mossadRecordSiteDownload(activeDom);
            });
        };
        const blobUrl = URL.createObjectURL(blob);
        const fallbackAnchorSave = (warnSub = false) => {
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = parts.file;
            document.body.appendChild(a);
            a.click();
            recordDownload(parts.file);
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
                        recordDownload(parts.full);
                        setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
                        const siteCount = (typeof mossadGetSiteDlCount === 'function') ? mossadGetSiteDlCount() : 0;
                        showToast(siteCount ? `✅ Сохранено в ${parts.subfolder}! [№${siteCount}]` : `✅ Сохранено в ${parts.subfolder}!`);
                    },
                    onerror: () => fallbackAnchorSave(true)
                });
                return;
            } catch (_) {}
        }
        fallbackAnchorSave(!!parts.subfolder);
    }


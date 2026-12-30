    function findMediaForDownload() {
        if (rootDomain === 'tiktok.com') {
            const video = getActiveVideo();
            const src = video?.currentSrc || video?.src || video?.querySelector('source[src]')?.src;
            return src && /^https?:\/\//i.test(src) ? { urls: [src], type: 'video' } : null;
        }

        // v1.4.18: Делегирование активному платформенному движку через MossadEngineRegistry
        if (typeof MossadEngineRegistry !== 'undefined') {
            const active = MossadEngineRegistry.getActiveEngine();
            if (active && typeof active.findMedia === 'function') {
                const m = active.findMedia();
                if (m && typeof m.then !== 'function') return m;
            }
        }

        // Hugging Face Spaces — делегируем к движку
        if (window.MOSSAD_ENGINES?.huggingface?.isSupported()) {
            const hfMedia = window.MOSSAD_ENGINES.huggingface.findMedia();
            if (hfMedia) return hfMedia;
        }

        // Instagram — делегируем к движку
        if (window.MOSSAD_ENGINES.instagram?.isSupported()) {
            return window.MOSSAD_ENGINES.instagram.findMedia();
        }

        // v1.3.86: XVideos / xv-ru.com / xnxx.com — извлечение прямого MP4 вместо hls.m3u8
        if (window.MOSSAD_ENGINES?.xvideos?.isSupported()) {
            const xvMedia = window.MOSSAD_ENGINES.xvideos.findMedia();
            if (xvMedia) return xvMedia;
        }

        // v1.4.10: Faphouse — извлечение прямого MP4 / HLS вместо иконки/постера
        if (window.MOSSAD_ENGINES?.faphouse?.isSupported()) {
            const fhMedia = window.MOSSAD_ENGINES.faphouse.findMedia();
            if (fhMedia) return fhMedia;
        }

        // v1.4.13: xHamster — извлечение MP4 / HLS
        if (window.MOSSAD_ENGINES?.xhamster?.isSupported()) {
            const xhMedia = window.MOSSAD_ENGINES.xhamster.findMedia();
            if (xhMedia) return xhMedia;
        }

        // v1.3.52: Pinterest — асинхронно через pinterestResolveMedia() в triggerDownload (API пина).
        // Синхронный путь сюда больше не заходит; запасной ответ — только главный пин, без «первой картинки страницы».
        if (rootDomain.includes('pinterest.')) {
            const img = pinterestMainImage();
            return img ? { urls: [img.currentSrc || img.src], type: 'photo' } : null;
        }

        if (rootDomain.includes('redgifs.com')) {
            if (window.MOSSAD_ENGINES?.redgifs?.findMedia) {
                const res = window.MOSSAD_ENGINES.redgifs.findMedia();
                if (res) return res;
            }
            const active = getActiveRedGifsItem();
            const urls = [];
            const itemId = active ? active.getAttribute('data-feed-item-id') : null;

            // Из картинки poster
            if (active) {
                const poster = active.querySelector('img.Player-Poster, img[src*="media.redgifs.com"]')
                            || (itemId ? document.querySelector(`img[src*="${itemId}"]`) : null)
                            || document.querySelector('img[src*="media.redgifs.com"]');
                if (poster && poster.src) {
                    const mp4Hd = poster.src.replace(/-(?:mobile|poster|thumbnail)\.(?:jpg|png|jpeg)/i, '.mp4').replace(/\.(?:jpg|png|jpeg)/i, '.mp4');
                    const mp4Sd = poster.src.replace(/-(?:mobile|poster|thumbnail)\.(?:jpg|png|jpeg)/i, '-mobile.mp4').replace(/\.(?:jpg|png|jpeg)/i, '-mobile.mp4');
                    urls.push(mp4Hd, mp4Sd);
                }
            }

            const v = getRedGifsVideo();
            if (v) {
                const src = v.currentSrc || v.src || (v.querySelector('source') && v.querySelector('source').src);
                if (src && !src.startsWith('blob:') && !urls.includes(src)) urls.push(src);
            }

            if (itemId) {
                const capId = itemId.charAt(0).toUpperCase() + itemId.slice(1);
                urls.push(`https://media.redgifs.com/${capId}.mp4`);
                urls.push(`https://media.redgifs.com/${capId}-mobile.mp4`);
            }

            if (urls.length > 0) return { urls: Array.from(new Set(urls.filter(Boolean))), type: 'video', itemId: itemId || 'video' };
        }

        const video = getActiveVideo();
        if (video) {
            let src = '';
            if (!src) {
                const sources = Array.from(video.querySelectorAll('source'));
                for (const s of sources) {
                    if (s.src && !s.src.startsWith('blob:')) { src = s.src; break; }
                }
                if (!src && video.src && !video.src.startsWith('blob:')) src = video.src;
                if (!src && video.currentSrc && !video.currentSrc.startsWith('blob:')) src = video.currentSrc;
            }
            if (src) return { urls: [src], type: 'video' };
        }

        const img = document.querySelector('img[src*="pinimg.com/originals/"]') || document.querySelector('img[src*="pinimg.com/736x/"]');
        if (img && img.src) {
            const fullImg = img.src.replace(/\/736x\//, '/originals/').replace(/\/474x\//, '/originals/');
            return { urls: [fullImg], type: 'image' };
        }
        
        // v1.4.13: на видео-платформах категорически запрещено падать в фоллбэк картинок (скачивание короны/логотипа)
        const isVideoPlatform = /(?:faphouse|xvideos|xnxx|xv-ru|xhamster|noodlemagazine|vkvideo|pornhub|redgifs)/i.test(rootDomain) ||
                                (config && config.downloadType === 'video');
        if (isVideoPlatform) {
            return null;
        }

        const allImgs = Array.from(document.querySelectorAll('img')).filter(i => {
            if (i.width < 200 || i.height < 200) return false;
            const src = (i.currentSrc || i.src || '').toLowerCase();
            if (!src || src.includes('.svg') || src.startsWith('data:image/svg') || src.includes('image/svg+xml')) return false;
            if (src.includes('logo') || src.includes('avatar') || src.includes('badge') ||
                src.includes('crown') || src.includes('vip') || src.includes('premium') ||
                src.includes('icon') || src.includes('header') || src.includes('banner')) return false;
            return true;
        });
        if (allImgs.length > 0 && !rootDomain.includes('redgifs.com') && !rootDomain.includes('vk')) {
            return { urls: [allImgs[0].currentSrc || allImgs[0].src], type: 'image' };
        }
        
        return null;
    }

    /**
     * v1.3.53: данные поста для шаблона имени (не Grok-пост: у него grokFilenameContext). Общие для скачивания и окна «?».
     * → { postId, convId, type, ext, authorName, desc, account }
     */
    function mossadFilenameContext(media) {
        media = media || {};
        let postId = '';
        if (rootDomain.includes('pinterest.')) {
            postId = pinterestCurrentPinId();
        } else if (rootDomain.includes('redgifs.com')) {
            postId = media.itemId || '';
        } else if (rootDomain.includes('instagram.com')) {
            const m = location.pathname.match(/\/(?:p|reel)\/([^/?#]+)/);
            if (m) postId = m[1];
        } else if (rootDomain === 'grok.com') {
            postId = (location.pathname.match(/\/imagine\/post\/([^/?#]+)/) || [])[1] || '';
        }
        if (!postId && media.itemId) postId = media.itemId;
        if (!postId) postId = String(Date.now());

        let authorName = '';
        if (media.userName) {
            authorName = media.userName;
        } else if (rootDomain.includes('redgifs.com')) {
            authorName = getRedGifsUserName();
        } else if (rootDomain.includes('instagram.com')) {
            const m = location.pathname.match(/^\/([A-Za-z0-9_.]+)\//);
            if (m && !['p', 'reel', 'stories', 'explore'].includes(m[1])) authorName = m[1];
        } else if (window.MOSSAD_ENGINES?.huggingface?.isSupported()) {
            authorName = media.userName || '';
        }

        // {desc}: Pinterest — из API пина (media.desc); иначе описание страницы (og:description), если есть
        let desc = media.desc || '';
        if (!desc && !rootDomain.includes('pinterest.')) {
            const meta = document.querySelector('meta[property="og:description"], meta[name="description"]');
            desc = meta ? (meta.getAttribute('content') || '') : '';
        }
        const type = media.type === 'video' ? 'video' : 'photo';
        const firstUrl = (Array.isArray(media.urls) && media.urls[0]) || media.url || '';
        const srcname = (firstUrl && typeof mossadExtractUrlFilenameStem === 'function')
            ? mossadExtractUrlFilenameStem(firstUrl)
            : '';
        return {
            postId,
            convId: rootDomain === 'grok.com' && typeof grokCurrentConvId === 'function' ? grokCurrentConvId(postId) : '',
            type,
            ext: type === 'video' ? 'mp4' : 'jpg',
            authorName,
            desc: String(desc).slice(0, 300),
            srcname,
            account: typeof mossadGetAccount === 'function' ? mossadGetAccount() : '',
            isInput: Boolean(media && media.isInput),
        };
    }

    function mossadDownloadPostUrl(media) {
        const redGifsId = rootDomain.includes('redgifs.com') && media.itemId !== 'video' && /^[a-z0-9]+$/i.test(media.itemId || '') ? media.itemId : '';
        return redGifsId ? `https://www.redgifs.com/watch/${redGifsId}` : (media.postUrl || location.href);
    }

    function mossadDownloadDetails(media, fctx) {
        return {
            type: media.type,
            author: fctx.authorName,
            title: media.title || document.querySelector('meta[property="og:title"]')?.content || document.title
        };
    }

    let _activeDuplicateRecord = null;

    function triggerDownload(bypassDuplicateCheck = false, duplicateRecord = null, onDoneCallback = null, presetMedia = null, starPrefix = null) {
        const effStarPrefix = (starPrefix !== null) ? String(starPrefix) : String(window._mossadNextStarPrefix || '');
        if (starPrefix === null) window._mossadNextStarPrefix = '';
        const keyAction = showToast.keyAction;
        if (typeof window.mossadShowPillsIfHidden === 'function') {
            window.mossadShowPillsIfHidden();
        }
        // v1.4.32: Если проверка истории отключена пользователем — всегда обходим проверку дубликатов
        if (typeof mossadIsDupCheckSuppressed === 'function' ? mossadIsDupCheckSuppressed() : (config && config.checkHistory === false)) {
            bypassDuplicateCheck = true;
        }
        // v1.3.52: Pinterest — медиа главного пина из PinResource API (асинхронно, кэш по id пина)
        if (rootDomain.includes('pinterest.') && !presetMedia) {
            const pinUrlAtStart = location.href;
            pinterestResolveMedia().then(m => {
                if (location.href !== pinUrlAtStart) return; // ушли на другой пин, пока ждали
                if (!m || m.error || !m.urls || !m.urls.length) {
                    showToast(m && m.error === 'video-not-found' ? '❌ Видео не найдено' : '❌ Медиа не найдено', true, 3500, keyAction);
                    if (onDoneCallback) onDoneCallback(); // слайдшоу не ждёт 8 с
                    return;
                }
                triggerDownload(bypassDuplicateCheck, duplicateRecord, onDoneCallback, m, effStarPrefix);
            }).catch(e => { console.error('[MOSSAD] Pinterest download resolve error:', e); showToast('❌ Медиа не найдено', true, 3500, keyAction); if (onDoneCallback) onDoneCallback(); });
            return;
        }
        const pendingConfirm = (typeof getPendingDuplicateInfo === 'function') ? getPendingDuplicateInfo() : null;
        if (duplicateRecord) {
            _activeDuplicateRecord = duplicateRecord;
        } else if (pendingConfirm && pendingConfirm.record) {
            _activeDuplicateRecord = pendingConfirm.record;
        } else if (!bypassDuplicateCheck) {
            _activeDuplicateRecord = null;
        }

        if (rootDomain === 'grok.com') {
            if (triggerGrokDownload(bypassDuplicateCheck, duplicateRecord || _activeDuplicateRecord, onDoneCallback, effStarPrefix)) return;
        }

        const media = presetMedia || findMediaForDownload();
        if (!media || !media.urls || media.urls.length === 0) {
            if (window.top === window.self && hostname.includes('huggingface.co') && window.MOSSAD_ENGINES?.huggingface?.delegateDownloadToIframe?.(bypassDuplicateCheck, duplicateRecord)) {
                return;
            }
            showToast('❌ Медиа не найдено', true, 3500, keyAction);
            return;
        }

        // v1.4.36: Запрос/автоопределение аккаунта контейнера перед первым скачиванием (все сайты)
        if (config && config.askAccountIfMissing && typeof mossadEnsureAccountForDownload === 'function' && !mossadGetAccount() && !mossadIsAccountSkipped()) {
            mossadEnsureAccountForDownload().then(ok => {
                if (ok) triggerDownload(bypassDuplicateCheck, duplicateRecord, onDoneCallback, media, effStarPrefix);
                else if (onDoneCallback) onDoneCallback();
            });
            return;
        }

        const primaryUrl = media.urls[0];
        const canonicalPostUrl = mossadDownloadPostUrl(media);
        const hfEngine = window.MOSSAD_ENGINES?.huggingface;
        const isHfTab = Boolean(hfEngine && hfEngine.isSupported && hfEngine.isSupported());

        // На Hugging Face — только вкладко-ориентированная проверка (без глобальной истории, чтобы новые генерации не блокировались)
        if (isHfTab && !bypassDuplicateCheck && !isDuplicateConfirmed(primaryUrl)) {
            if (hfEngine.isMediaDownloaded && hfEngine.isMediaDownloaded(media)) {
                const hfDupRec = {
                    filename: (primaryUrl.split('/').pop() || 'hf_output').split('?')[0],
                    date: 'в этой вкладке',
                    url: primaryUrl,
                    postUrl: canonicalPostUrl,
                    hfTabOnly: true,
                    type: media.type || 'image'
                };
                if (typeof showDuplicateDownloadNotice === 'function') {
                    showDuplicateDownloadNotice(hfDupRec, () => triggerDownload(true, null, onDoneCallback, media, effStarPrefix), canonicalPostUrl, primaryUrl);
                } else {
                    showToast('⚠️ Этот результат уже скачан в этой вкладке', true, 3000);
                }
                return;
            }
            triggerDownload(true, null, onDoneCallback, media, effStarPrefix);
            return;
        }

        // Проверка дубликата в истории (для Pinterest, Instagram, RedGifs и др.)
        if (!isHfTab && !bypassDuplicateCheck && !isDuplicateConfirmed(primaryUrl) && !isDuplicateConfirmed(canonicalPostUrl)) {
            checkFileInHistory(null, primaryUrl, canonicalPostUrl, media.type).then(record => {
                if (record && record.deletedOnDisk) {
                    showToast(`🗑 Скачивался (${record.date || 'ранее'}), но удалён с диска — качаю заново`, false, 3500);
                    _activeDuplicateRecord = null;
                    triggerDownload(true, null, onDoneCallback, presetMedia, effStarPrefix);
                } else if (record) {
                    _activeDuplicateRecord = record;
                    // v1.4.22: НЕ перелистывать слайд сразу при дубликате! Даем 6 секунд на повторное скачивание
                    const onTimeout = () => {
                        if (!config.allowDuplicates) {
                            const act = mossadPdAction();
                            if (act === 'wait_end' || act === 'always') {
                                performPostDownloadAction();
                            }
                        }
                    };
                    showDuplicateDownloadNotice(record, () => triggerDownload(true, record, null, presetMedia, effStarPrefix), canonicalPostUrl, primaryUrl, onTimeout);
                } else {
                    _activeDuplicateRecord = null;
                    triggerDownload(true, null, onDoneCallback, presetMedia, effStarPrefix);
                }
            });
            return;
        }

        // Защита от повторного скачивания одного файла за короткое время
        const now = Date.now();
        if (!isHfTab && config.checkHistory !== false && primaryUrl === _lastDownloadUrl && (now - _lastDownloadTime) < 5000) {
            console.warn('[MOSSAD] Повторное скачивание того же файла за 5сек, запрос подтверждения дубликата.');
            try { mossadBeep('dup'); } catch (e) {}
            const rec = (typeof _cachedUrls !== 'undefined' && _cachedUrls.get(primaryUrl))
                || (typeof _cachedCleanUrls !== 'undefined' && typeof cleanMediaUrl === 'function' && _cachedCleanUrls.get(cleanMediaUrl(primaryUrl)))
                || {
                    filename: 'только что скачанный файл',
                    date: 'только что',
                    url: primaryUrl,
                    postUrl: canonicalPostUrl
                };
            if (typeof showDuplicateDownloadNotice === 'function') {
                showDuplicateDownloadNotice(rec, () => {
                    _lastDownloadTime = 0;
                    triggerDownload(true, rec, onDoneCallback, presetMedia, effStarPrefix);
                }, canonicalPostUrl, primaryUrl);
            } else {
                showToast(`⚠️ Только что скачано (${Math.max(1, Math.round((now - _lastDownloadTime) / 1000))} с назад)`, false, 2500);
            }
            const act = mossadPdAction();
            if (act === 'wait_end' || act === 'always') {
                performPostDownloadAction();
            }
            return;
        }
        _lastDownloadUrl = primaryUrl;
        _lastDownloadTime = now;

        const currentDup = duplicateRecord || _activeDuplicateRecord || (pendingConfirm && pendingConfirm.record ? pendingConfirm.record : null);
        const dupInfo = currentDup ? (typeof findOriginalRecordInfo === 'function' ? findOriginalRecordInfo(currentDup) : null) : null;
        const isDup = Boolean(currentDup && (currentDup.filename || currentDup.rootFilename));
        const rootBase = dupInfo ? dupInfo.rootBase : (isDup ? (currentDup.rootFilename || extractRootFilename(currentDup.filename)) : '');
        const dupNum = dupInfo ? (dupInfo.count || 1) : 1;
        const dblSuffix = isDup ? ` DBL${dupNum}` : '';
        const siteCount = (typeof mossadIncSiteDlCount === 'function') ? mossadIncSiteDlCount(rootDomain) : 1;
        
        // v1.3.53: данные для имени — общий mossadFilenameContext (его же использует окно «?»)
        const fctx = mossadFilenameContext(media);
        const downloadDetails = mossadDownloadDetails(media, fctx);
        downloadDetails.starPrefix = effStarPrefix;
        const postId = fctx.postId;
        const convId = fctx.convId;
        const shortId = postId.replace(/^grok-video-/, '').slice(0, 8);
        const domainClean = rootDomain.replace(/[^a-z0-9._-]/gi, '_');

        // --- Базовое имя файла (по умолчанию: 8 символов ID + домен) ---
        let filename;
        const ext = media.type === 'video' ? 'mp4' : 'jpg';
        const inMark = media.isInput ? '-input' : '';
        if (rootDomain.includes('redgifs.com') && media.itemId) {
            filename = `${getRedGifsTitleFilename(media.itemId)}${inMark}.${ext}`;
        } else if (rootDomain === 'grok.com' && shortId && shortId.length >= 4) {
            const shortConv4 = convId ? convId.slice(0, 4) : '';
            const shortId4 = postId ? postId.slice(0, 4) : '';
            const defaultPrefix = shortConv4 ? `${shortConv4}-${shortId4 || shortId}` : shortId;
            filename = `${defaultPrefix}-${domainClean}${inMark}.${ext}`;
        } else if (shortId && shortId.length >= 4) {
            // Формат по умолчанию: {8 символов UUID}-{домен}.{ext}
            filename = `${shortId}-${domainClean}${inMark}.${ext}`;
        } else {
            const titleClean = (document.title || '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim() || `media_${Date.now()}`;
            filename = `${titleClean}${inMark}.${ext}`;
        }
        if (!config.filenameTemplateEnabled && fctx.account) {
            const accSafe = typeof mossadSafeNamePart === 'function' ? mossadSafeNamePart(fctx.account) : fctx.account;
            if (accSafe) {
                const dotIdx = filename.lastIndexOf('.');
                filename = dotIdx !== -1
                    ? `${filename.slice(0, dotIdx)}~${accSafe}${filename.slice(dotIdx)}`
                    : `${filename}~${accSafe}`;
            }
        }

        // --- Применяем шаблон имени файла, если включён ---
        if (config.filenameTemplateEnabled) {
            const ext2 = media.type === 'video' ? 'mp4' : 'jpg';
            const vars = buildFilenameVars(Object.assign({}, fctx, { dblSuffix, rootBase, siteCount, dupNum }));
            filename = renderFilenameTemplate(config.filenameTemplate, vars, isDup, dblSuffix, ext2);
        } else if (isDup && config.dblMarkEnabled !== false) {
            // Без шаблона: добавляем разметку дубликата с учетом dblPosition (end/middle)
            const lastDot = filename.lastIndexOf('.');
            const base = lastDot !== -1 ? filename.slice(0, lastDot) : filename;
            const extPart = lastDot !== -1 ? filename.slice(lastDot) : (media.type === 'video' ? '.mp4' : '.jpg');
            const formatted = (typeof formatDblMark === 'function')
                ? formatDblMark(base, dblSuffix, rootBase, dupNum, config.dblPosition || 'end')
                : `${base}${dblSuffix}`;
            filename = `${formatted}${extPart}`;
        }

        const urls = media.urls;
        let attemptedIndex = 0;

        // v1.4.33: Отмечаем медиа скачанным на HF Spaces для защиты от ложных предупреждений
        if (media && window.MOSSAD_ENGINES?.huggingface?.markMediaDownloaded) {
            window.MOSSAD_ENGINES.huggingface.markMediaDownloaded(media);
        }

        let postActionDone = false; // v1.3.52: «После DL» — один раз, а не на каждую запасную ссылку (_720w → _360w)
        function tryNext() {
            if (attemptedIndex >= urls.length) {
                console.warn('Все ссылки не сработали, fallback на Blob...');
                if (onDoneCallback) onDoneCallback();
                downloadBlobMedia(urls[0], filename, canonicalPostUrl, downloadDetails);
                return;
            }
            const targetUrl = urls[attemptedIndex++];
            showToast('⏳ Запуск скачивания...');
            // v1.3.52: слайдшоу листает, как только файл сохранён (раньше колбэк не вызывался — всегда ждали 8 с страховки)
            triggerDirectBlobDownload(targetUrl, filename, tryNext, canonicalPostUrl, onDoneCallback, downloadDetails);
            if (!postActionDone) { postActionDone = true; try { mossadBeep('start'); } catch (e) {} performPostDownloadAction(); } // v1.3.82: сигнал старта — один раз
        }
        
        tryNext();
    }


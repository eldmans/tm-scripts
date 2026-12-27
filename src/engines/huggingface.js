    // ============================================
    // HUGGING FACE SPACES ENGINE (v1.3.70)
    // Поддержка Gradio / Streamlit спейсов:
    // - Поиск кнопки отправки/генерации (Generate / Submit / Run / Queue)
    // - Поиск готового медиа (выходные изображения/видео Gradio/Streamlit, кнопки a[download])
    // - Извлечение метаданных спейса (автор, название спейса, подтип/модель) для шаблона имён файлов
    // - Наблюдатель («ждун») автосохранения
    // ============================================
    window.MOSSAD_ENGINES = window.MOSSAD_ENGINES || {};
    window.MOSSAD_ENGINES.huggingface = (() => {
        let _lastDownloadedSrc = null;
        let _downloadedUrls = new Set(); // v1.4.33: кеш всех скачанных URL медиа
        let _downloadedContentHashes = new Set(); // v1.4.32: кеш хешей содержимого скачанных медиа
        let _downloadedSignatures = new Set();
        let _autoSaveTimer = null;
        let _isWaitingForGeneration = false;
        let _topConfigOverride = null;
        let _preGenSnapshot = null;
        let _sawOutputMissingDuringCycle = false;

        function readTopHfSiteConfig() {
            if (!isIframeHfSpace() || typeof GM_getValue !== 'function') return null;
            try {
                const raw = GM_getValue('mossad_site_huggingface_co_config', '');
                if (raw && typeof raw === 'string') return JSON.parse(raw);
            } catch (_) {}
            return null;
        }

        function getEffectiveDownloadType() {
            if (isIframeHfSpace()) {
                if (_topConfigOverride && _topConfigOverride.downloadType !== undefined) {
                    return _topConfigOverride.downloadType || 'none';
                }
                const topCfg = readTopHfSiteConfig();
                if (topCfg && topCfg.downloadType !== undefined) {
                    return topCfg.downloadType || 'none';
                }
            }
            return (typeof config !== 'undefined' && config && config.downloadType) ? config.downloadType : 'none';
        }

        function isDownloadTypeAllowed(media) {
            if (!media) return false;
            const dt = getEffectiveDownloadType();
            if (dt === 'none') return false;
            const isVid = media.type === 'video';
            if (dt === 'video') return isVid;
            if (dt === 'photo') return !isVid;
            return true;
        }

        function resetTabDownloadTracking() {
            _lastDownloadedSrc = null;
            _downloadedUrls.clear();
            _downloadedContentHashes.clear();
            _downloadedSignatures.clear();
        }

        function capturePreGenSnapshot() {
            if (_preGenSnapshot) return;
            const cur = findMedia({ allowInput: false });
            _preGenSnapshot = cur ? {
                el: cur.element || null,
                src: (cur.urls && cur.urls[0]) || '',
                ch: getMediaContentHash(cur) || ''
            } : { el: null, src: '', ch: '' };
        }

        function checkAndResetForNewOutput(curMedia) {
            if (!curMedia) {
                _sawOutputMissingDuringCycle = true;
                return false;
            }
            const src = (curMedia.urls && curMedia.urls[0]) || '';
            const ch = getMediaContentHash(curMedia) || '';
            const el = curMedia.element || null;

            if (_preGenSnapshot) {
                const isNew = !_preGenSnapshot.el
                    || el !== _preGenSnapshot.el
                    || (src && src !== _preGenSnapshot.src)
                    || (ch && _preGenSnapshot.ch && ch !== _preGenSnapshot.ch);
                if (isNew) {
                    resetTabDownloadTracking();
                    _preGenSnapshot = null;
                    _sawOutputMissingDuringCycle = false;
                    return true;
                }
                if (!isGradioGenerating()) {
                    _preGenSnapshot = null;
                }
            } else if (_sawOutputMissingDuringCycle) {
                resetTabDownloadTracking();
                _sawOutputMissingDuringCycle = false;
                return true;
            }
            return false;
        }

        function getMediaContentHash(media) {
            if (!media) return null;
            const el = media.element;
            if (el && el.tagName === 'IMG' && (el.naturalWidth > 0 || el.offsetWidth > 0)) {
                try {
                    const canvas = document.createElement('canvas');
                    const w = Math.min(el.naturalWidth || el.offsetWidth || 64, 64);
                    const h = Math.min(el.naturalHeight || el.offsetHeight || 64, 64);
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(el, 0, 0, w, h);
                    const data = ctx.getImageData(0, 0, w, h).data;
                    let hash = 0;
                    for (let i = 0; i < data.length; i += 4) {
                        hash = ((hash << 5) - hash + data[i] + (data[i+1] << 8) + (data[i+2] << 16)) | 0;
                    }
                    return 'img_' + (hash >>> 0).toString(16) + `_${el.naturalWidth || el.offsetWidth}x${el.naturalHeight || el.offsetHeight}`;
                } catch (_) {
                    // CORS tainted canvas fallback
                }
            }
            if (el && el.tagName === 'VIDEO') {
                const dur = Math.round((el.duration || 0) * 10) / 10;
                const vw = el.videoWidth || el.offsetWidth || 0;
                const vh = el.videoHeight || el.offsetHeight || 0;
                if (dur > 0 || vw > 0) {
                    return `vid_${vw}x${vh}_${dur}s`;
                }
            }
            const u = (media.urls && media.urls[0]) || '';
            const itemId = media.itemId || '';
            return 'media_' + itemId + '_' + u.slice(-30);
        }

        function getMediaSignature(media) {
            if (!media) return '';
            const u = (media.urls && media.urls[0]) || '';
            const el = media.element;
            const w = el ? (el.naturalWidth || el.videoWidth || el.offsetWidth || 0) : 0;
            const h = el ? (el.naturalHeight || el.videoHeight || el.offsetHeight || 0) : 0;
            return `${u}#${w}x${h}#${media.itemId || ''}`;
        }

        function markMediaDownloaded(media) {
            if (!media) return;
            const src = (media.urls && media.urls[0]) || '';
            if (src) {
                _lastDownloadedSrc = src;
                _downloadedUrls.add(src);
            }
            const ch = getMediaContentHash(media);
            if (ch) _downloadedContentHashes.add(ch);
            if (media.element) {
                try {
                    media.element.dataset.mossadDownloaded = 'true';
                    if (ch) media.element.dataset.mossadHash = ch;
                } catch (_) {}
            }
            const sig = getMediaSignature(media);
            if (sig) _downloadedSignatures.add(sig);
            notifyTopMediaState(true);
            try {
                if (window.top === window.self) {
                    window.dispatchEvent(new CustomEvent('mossad:hf-iframe-media'));
                }
            } catch (_) {}
        }

        function isMediaDownloaded(media) {
            if (!media) return true;
            const src = (media.urls && media.urls[0]) || '';
            const ch = getMediaContentHash(media);
            // Если на элементе уже сохранён флаг скачивания или хеш
            if (media.element && media.element.dataset) {
                if (media.element.dataset.mossadDownloaded === 'true') {
                    if (!ch || !media.element.dataset.mossadHash || media.element.dataset.mossadHash === ch) return true;
                }
                if (media.element.dataset.mossadHash && ch && media.element.dataset.mossadHash === ch) return true;
            }
            // Проверка по кешу хешей содержимого (для HF с переиспользуемыми URL приоритетнее URL, см. ANTI_PATTERNS §71)
            if (ch && _downloadedContentHashes.has(ch)) return true;
            // Сигнатура (URL + размеры + ID)
            const sig = getMediaSignature(media);
            if (sig && _downloadedSignatures.has(sig)) return true;
            // Фолбэк по URL только если не удалось получить контент-хеш (img_/vid_)
            if ((!ch || ch.startsWith('media_')) && src && (_downloadedUrls.has(src) || src === _lastDownloadedSrc)) return true;
            return false;
        }

        function isSupported() {
            return hostname.includes('huggingface.co') || hostname.includes('hf.space');
        }

        /**
         * Извлечение метаданных спейса (автор, название спейса, тип/подтип модели)
         */
        function getSpaceMetadata() {
            let author = '';
            let space = '';
            let subtype = '';

            // 1. Извлечение из URL huggingface.co/spaces/{author}/{space}
            if (hostname.includes('huggingface.co')) {
                const m = location.pathname.match(/\/spaces\/([^/]+)\/([^/?#]+)/i);
                if (m) {
                    author = m[1];
                    space = m[2];
                }
            } else if (hostname.includes('hf.space')) {
                // {author}-{space}.hf.space или {space}.hf.space
                const sub = hostname.replace('.hf.space', '');
                const parts = sub.split('-');
                if (parts.length >= 2) {
                    author = parts[0];
                    space = parts.slice(1).join('-');
                } else {
                    space = sub;
                }
            }

            // Fallback: title или h1
            if (!space) {
                const h1 = document.querySelector('h1, h2, title');
                if (h1) space = (h1.textContent || '').trim().toLowerCase();
            }

            const cleanStr = (s) => (s || '').replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_{2,}/g, '_');
            author = cleanStr(author);
            space = cleanStr(space);

            // Определение подтипа / семейства модели из названия спейса или контекста страницы
            const fullContext = `${author} ${space} ${document.title || ''} ${(document.querySelector('h1, h2, .gradio-container')?.textContent || '').slice(0, 500)}`.toLowerCase();
            
            const models = [
                'qwen2.5', 'qwen2', 'qwen', 'flux-schnell', 'flux-dev', 'flux', 'sdxl', 'sd-turbo', 'stable-diffusion',
                'wan2.1', 'wan', 'hunyuan', 'cogvideo', 'svd', 'animatediff', 'midjourney', 'omnigen', 'kolors', 'lumina',
                'mochi', 'ltx-video', 'aura-flow', 'pixart', 'playground'
            ];
            for (const m of models) {
                if (fullContext.includes(m)) {
                    subtype = m.replace(/[^a-z0-9._-]/g, '_');
                    break;
                }
            }
            if (!subtype) {
                const verMatch = fullContext.match(/\b(?:v)?(\d+\.\d+|\d{2}\.\d{2})\b/);
                if (verMatch) subtype = verMatch[1].replace('.', '_');
            }
            if (!subtype && space) {
                subtype = space.slice(0, 12);
            }

            return {
                author: author || 'hf',
                space: space || 'space',
                subtype: subtype || 'model'
            };
        }

        function getPromptText() {
            try {
                const areas = Array.from(document.querySelectorAll('textarea')).filter(el => {
                    if (!el || el.disabled || el.readOnly) return false;
                    const r = el.getBoundingClientRect();
                    return r.width > 40 && r.height > 18 && String(el.value || '').trim().length > 0;
                });
                if (!areas.length) return '';
                const score = (el) => {
                    const hint = `${el.placeholder || ''} ${el.getAttribute('aria-label') || ''} ${el.closest('label, .block')?.textContent?.slice(0, 80) || ''}`.toLowerCase();
                    if (/negative/.test(hint)) return -10;
                    if (/prompt|instruction|describe|описани|промпт/.test(hint)) return 10;
                    return 1;
                };
                areas.sort((a, b) => score(b) - score(a) || String(b.value || '').length - String(a.value || '').length);
                return String(areas[0].value || '').trim();
            } catch (_) {
                return '';
            }
        }

        function hasCrossOriginHfIframe() {
            if (!isTopHfHost()) return false;
            try {
                return Array.from(document.querySelectorAll('iframe')).some(f => {
                    const src = (f.getAttribute('src') || f.src || '').toLowerCase();
                    if (!src.includes('.hf.space') && !src.includes('huggingface.co')) return false;
                    try { return !(f.contentDocument && f.contentDocument.body); } catch (_) { return true; }
                });
            } catch (_) {
                return false;
            }
        }

        function isElementVisible(el, checkOpacity = false) {
            if (!el || !el.isConnected) return false;
            const rectOk = (el.offsetWidth > 0 || el.offsetHeight > 0 || (el.getClientRects && el.getClientRects().length > 0));
            if (!rectOk) return false;
            let node = el;
            while (node && node.nodeType === 1) {
                if (node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true') return false;
                try {
                    const st = getComputedStyle(node);
                    if (st.display === 'none' || st.visibility === 'hidden') return false;
                    if (checkOpacity && parseFloat(st.opacity) <= 0.01) return false;
                } catch (_) {}
                if (node === document.body || node === document.documentElement) break;
                node = node.parentElement;
            }
            return true;
        }

        function getGradioBlock(el) {
            if (!el || !el.closest) return null;
            return el.closest('.block, .gradio-image, .gradio-video, .gradio-gallery')
                || el.closest('div[data-testid="image"], div[data-testid="video"], div[data-testid="gallery"], .image-container, .gallery-container');
        }

        function getGradioBlockLabel(block) {
            if (!block) return '';
            const labelEl = block.querySelector('[data-testid="block-label"]')
                || block.querySelector('[data-testid="block-info"]')
                || block.querySelector('.block-title, label');
            if (!labelEl || labelEl.closest('[data-testid="status-tracker"]')) return '';
            return (labelEl.textContent || '').trim().toLowerCase();
        }

        /**
         * Поиск кнопки генерации (Generate / Submit / Run) в Gradio / Streamlit
         */
        function findSubmitButton() {
            if (hasCrossOriginHfIframe()) return null;

            const docRoots = [document];
            try {
                document.querySelectorAll('iframe').forEach(f => {
                    try {
                        if (f.contentDocument && f.contentDocument.body) docRoots.push(f.contentDocument);
                    } catch (_) {}
                });
            } catch (_) {}

            const isGenCandidate = (b) => {
                if (!isElementVisible(b)) return false;
                if (b.getAttribute('role') === 'tab') return false;
                if (b.closest('[role="tablist"], .tab-wrapper, .tab-container, .icon-button-wrapper, .source-selection, footer, header, nav')) return false;
                if (b.classList && b.classList.contains('icon-button')) return false;
                return true;
            };

            for (const doc of docRoots) {
                const buttons = Array.from(doc.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"]')).filter(isGenCandidate);
                const byGradioId = buttons.find(b => {
                    const id = (b.id || '').toLowerCase();
                    const cls = (b.className || '').toLowerCase();
                    const variant = (b.getAttribute('variant') || '').toLowerCase();
                    return id === 'submit' || id === 'generate' || id === 'run' ||
                           variant === 'primary' || cls.includes('primary') || cls.includes('generate-btn');
                });
                if (byGradioId) return byGradioId;

                const submitKeywords = [
                    'generate', 'submit', 'run', 'queue', 'render', 'start', 'create',
                    'edit', 'animate', 'process', 'enhance', 'upscale',
                    'сгенерировать', 'запуск', 'создать', 'отправить', 'старт',
                    'изменить', 'обработать', 'анимировать', 'улучшить'
                ];
                const byText = buttons.find(b => {
                    const txt = (b.textContent || '').trim().toLowerCase();
                    const aria = (b.getAttribute('aria-label') || '').toLowerCase();
                    const title = (b.getAttribute('title') || '').toLowerCase();
                    return submitKeywords.some(kw => txt === kw || aria === kw || title === kw || txt.startsWith(kw + ' '));
                });
                if (byText) return byText;

                const partial = buttons.find(b => {
                    const txt = (b.textContent || '').trim().toLowerCase();
                    return submitKeywords.some(kw => txt.includes(kw));
                });
                if (partial) return partial;
            }
            return null;
        }
        function _legacyFindSubmitButton_UNUSED() {
            const buttons = [];
            
            // 1. По стандартным Gradio ID / классам
            const byGradioId = buttons.find(b => {
                if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
                const id = (b.id || '').toLowerCase();
                const cls = (b.className || '').toLowerCase();
                const variant = (b.getAttribute('variant') || '').toLowerCase();
                return id === 'submit' || id === 'generate' || id === 'run' || 
                       variant === 'primary' || cls.includes('primary') || cls.includes('generate-btn');
            });
            if (byGradioId) return byGradioId;

            // 2. По тексту на кнопке или aria-label
            const submitKeywords = [
                'generate', 'submit', 'run', 'queue', 'render', 'start', 'create',
                'сгенерировать', 'запуск', 'создать', 'отправить', 'старт'
            ];
            const byText = buttons.find(b => {
                if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
                const txt = (b.textContent || '').trim().toLowerCase();
                const aria = (b.getAttribute('aria-label') || '').toLowerCase();
                const title = (b.getAttribute('title') || '').toLowerCase();
                return submitKeywords.some(kw => txt === kw || aria === kw || title === kw || txt.startsWith(kw + ' '));
            });
            if (byText) return byText;

            // 3. Частичное совпадение
            return buttons.find(b => {
                if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
                const txt = (b.textContent || '').trim().toLowerCase();
                return submitKeywords.some(kw => txt.includes(kw));
            }) || null;
        }

        function isSvgMedia(src) {
            if (!src || typeof src !== 'string') return true;
            const s = src.toLowerCase();
            return s.includes('.svg') || s.startsWith('data:image/svg') || s.includes('image/svg+xml');
        }

        function extractItemId(src) {
            if (!src) return String(Date.now()).slice(-8);
            const m = src.match(/\/([a-zA-Z0-9_-]{6,36})\.(?:png|jpe?g|webp|mp4|webm)/i);
            if (m && m[1] && !/^(?:image|output|result|video|edited)$/i.test(m[1])) return m[1].slice(0, 12);
            const gradioDir = src.match(/\/gradio\/([a-zA-Z0-9_-]{8,})\//i);
            if (gradioDir && gradioDir[1]) return gradioDir[1].slice(0, 12);
            if (m && m[1]) return m[1].slice(0, 12);
            return String(Date.now()).slice(-8);
        }

        const INPUT_LABEL_RE = /^(?:main|base|init|source|input|upload|ref(?:erence)?s?|extra\s*refs?|control|style|mask|inpaint|sketch|pose|depth|canny|subject|character|face|foreground|background|examples?)\b|\b(?:input|source|upload|main\s*image|base\s*image|init\s*image|extra\s*refs?|ref(?:erence)?\s*(?:image|photo|img|video)|control\s*(?:image|net)|prompt\s*(?:image|video))\b|входн|исходн|загруз|референс|маска|примеры/i;
        const OUTPUT_LABEL_RE = /\b(?:output|result|generated|edited|upscaled|enhanced|restored)\b|сгенерир|выходн|результат/i;

        function isExcludedGradioElement(el) {
            if (!el) return true;
            if (el.closest('.empty, .placeholder, [data-testid="empty-image"], .examples, [data-testid="examples"], .gradio-dataset')) return true;
            const block = getGradioBlock(el);
            if (block) {
                const lbl = getGradioBlockLabel(block);
                if (/^(?:examples?|примеры)$/i.test(lbl)) return true;
            }
            return false;
        }

        /**
         * v1.4.33 / v1.4.34 / v1.4.64: Надежное определение, принадлежит ли медиа-элемент форме ввода (input)
         * Учитывает Gradio 6 (ImageUploader vs ImagePreview, входные gr.Gallery вроде Extra refs, лейблы Main image / Edited / Image)
         */
        function isInputMediaElement(el) {
            if (!el) return false;
            // 1. Прямые классы и атрибуты входных контейнеров
            if (el.closest('.input-image, .input-video, .input-container, .drop-area, .dropzone, [data-testid="upload"], [data-testid="dropzone"], [data-testid="empty-image"], .upload-container, .upload-wrapper, .examples, [data-testid="examples"], .gradio-dataset')) {
                return true;
            }
            // 2. Прямые классы и атрибуты явных выходных контейнеров (НЕ gallery — т.к. gallery бывает входной!)
            if (el.closest('.output-image, .output-video, #output-image-container, #output-video-container, div[id*="output" i], div[class*="output" i], .modern-out-img, .modern-out-video')) {
                return false;
            }
            // 3. Внешний Gradio-блок (где лежит [data-testid="block-label"], общий для Image и Gallery)
            const block = getGradioBlock(el);
            if (block) {
                // 3a. Интерактивные элементы ввода внутри блока (исключая status-tracker)
                const inputControls = block.querySelectorAll(
                    'input[type="file"], [data-testid="upload"], .upload-button, .upload-container, .upload-wrapper, .source-selection, ' +
                    'button[aria-label*="Clear" i], button[title*="Clear" i], button[aria-label*="Upload" i], button[title*="Upload" i], ' +
                    'button[aria-label*="Remove" i], button[title*="Remove" i], button[aria-label*="Delete" i], button[title*="Delete" i], button.delete-button'
                );
                for (const ctrl of inputControls) {
                    if (!ctrl.closest('[data-testid="status-tracker"]')) {
                        return true;
                    }
                }
                // 3b. Подпись блока (strict priority: block-label -> block-info -> label)
                const labelTxt = getGradioBlockLabel(block);
                if (labelTxt) {
                    if (INPUT_LABEL_RE.test(labelTxt)) {
                        return true;
                    }
                    if (OUTPUT_LABEL_RE.test(labelTxt)) {
                        return false;
                    }
                }
                // 3c. Gradio 6 ImagePreview (output) рендерит <a download data-testid="download-link">, а ImageUploader (input) — нет
                if (block.querySelector('a[download], a[data-testid="download-link"]')) {
                    return false;
                }
                // 3d. Эвристика колонки/позиции: если блок в одной колонке с активной кнопкой генерации и стоит ДО неё (без output-лейбла и a[download])
                const submitBtn = findSubmitButton();
                if (submitBtn) {
                    const blockCol = block.closest('.column, .tabitem, [role="tabpanel"]');
                    const btnCol = submitBtn.closest('.column, .tabitem, [role="tabpanel"]');
                    if (blockCol && btnCol && blockCol === btnCol && (block.compareDocumentPosition(submitBtn) & Node.DOCUMENT_POSITION_FOLLOWING)) {
                        return true;
                    }
                }
            }
            return false;
        }

        /**
         * Поиск готового результата для скачивания (img / video / download button)
         * Исключает скрытые вкладки, SVG-логотипы, примеры и инпуты (если не разрешены).
         */
        function findMedia(options = {}) {
            if (!isSupported()) return null;
            if (hasCrossOriginHfIframe()) return null;
            const allowInput = options.allowInput !== undefined ? options.allowInput : Boolean(config && config.hfDownloadInput);
            const onlyType = options.onlyType || null; // 'photo' | 'video' | null

            const docRoots = [document];
            try {
                document.querySelectorAll('iframe').forEach(f => {
                    try {
                        if (f.contentDocument && f.contentDocument.body) docRoots.push(f.contentDocument);
                    } catch (_) {}
                });
            } catch (_) {}

            let foundInputMedia = null;

            for (const doc of docRoots) {
                // 1. Проверяем видео в Gradio / Streamlit (только видимые)
                const videos = (onlyType === 'photo') ? [] : Array.from(doc.querySelectorAll('.output-video video, #output-video-container video, .modern-out-video, .gradio-video video, div[data-testid="video"] video, video'));
                for (const v of videos) {
                    if (!isElementVisible(v) || isExcludedGradioElement(v)) continue;
                    const src = v.src || (v.querySelector('source') && v.querySelector('source').src) || v.currentSrc;
                    if (!src || src.startsWith('blob:http') || src.includes('tampermonkey') || isSvgMedia(src)) continue;
                    if (v.videoWidth <= 100 && v.offsetWidth <= 150) continue;
                    const isInput = isInputMediaElement(v);
                    const meta = getSpaceMetadata();
                    const mediaObj = {
                        urls: [src],
                        element: v,
                        type: 'video',
                        userName: meta.author,
                        spaceName: meta.space,
                        subtype: meta.subtype,
                        itemId: extractItemId(src),
                        postUrl: location.href,
                        isInput
                    };
                    if (!isInput) {
                        return mediaObj;
                    } else if (!foundInputMedia) {
                        foundInputMedia = mediaObj;
                    }
                }

                // 2. Ссылки скачивания a[download] (строго видимые, исключая .svg и скрытые вкладки)
                const dlLinks = Array.from(doc.querySelectorAll('a[download], a[data-testid="download-link"], a.download-button, a[title*="Download" i]'));
                for (const a of dlLinks) {
                    if (!isElementVisible(a) || isExcludedGradioElement(a)) continue;
                    const href = a.href || '';
                    const dlAttr = a.getAttribute('download') || '';
                    if (isSvgMedia(href) || isSvgMedia(dlAttr)) continue;
                    if (href && (href.startsWith('http') || href.startsWith('blob:'))) {
                        const isVid = /\.(mp4|webm)(\?|$)/i.test(href) || /\.(mp4|webm)$/i.test(dlAttr);
                        if (onlyType === 'photo' && isVid) continue;
                        if (onlyType === 'video' && !isVid) continue;
                        const isInput = isInputMediaElement(a);
                        const block = getGradioBlock(a);
                        const previewEl = block
                            ? Array.from(block.querySelectorAll(isVid ? 'video' : 'img')).find(m => isElementVisible(m) && !isSvgMedia(m.currentSrc || m.src || ''))
                            : null;
                        const meta = getSpaceMetadata();
                        const mediaObj = {
                            urls: [href],
                            element: previewEl || a,
                            type: isVid ? 'video' : 'image',
                            userName: meta.author,
                            spaceName: meta.space,
                            subtype: meta.subtype,
                            itemId: extractItemId(href) || extractItemId(dlAttr),
                            postUrl: location.href,
                            isInput
                        };
                        if (!isInput) {
                            return mediaObj;
                        } else if (!foundInputMedia) {
                            foundInputMedia = mediaObj;
                        }
                    }
                }

                // 3. Выходные изображения Gradio 4/5/6 / Streamlit (строго видимые, без входной галереи впереди)
                const imgSelectors = (onlyType === 'video') ? [] : [
                    '.output-image img',
                    '#output-image-container img',
                    '.modern-out-img',
                    'div.image-container:not([data-testid="image"]) img',
                    'img[data-testid="detailed-image"]',
                    '.preview img',
                    'div[data-testid="image"]:not(.input-image) img',
                    '.image-preview img',
                    'div[data-testid="stImage"] img',
                    '.gradio-image:not(.input-image) img',
                    'div.image-container img',
                    '.gallery img'
                ];
                for (const sel of imgSelectors) {
                    const imgs = Array.from(doc.querySelectorAll(sel));
                    for (const i of imgs) {
                        if (!isElementVisible(i) || isExcludedGradioElement(i)) continue;
                        const src = i.currentSrc || i.src || '';
                        if (!src || isSvgMedia(src)) continue;
                        if (src.includes('avatar') || src.includes('icon') || src.includes('logo') || src.includes('badge')) continue;
                        if (i.naturalWidth > 0 && i.naturalWidth < 120) continue;
                        if (i.naturalWidth === 0 && (i.offsetWidth < 120 || i.offsetHeight < 120)) continue;

                        const isInput = isInputMediaElement(i);
                        const meta = getSpaceMetadata();
                        const mediaObj = {
                            urls: [src],
                            element: i,
                            type: 'image',
                            userName: meta.author,
                            spaceName: meta.space,
                            subtype: meta.subtype,
                            itemId: extractItemId(src),
                            postUrl: location.href,
                            isInput
                        };
                        if (!isInput) {
                            return mediaObj;
                        } else if (!foundInputMedia) {
                            foundInputMedia = mediaObj;
                        }
                    }
                }

                // 4. Fallback: крупное видимое растровое изображение
                const allImgs = (onlyType === 'video') ? [] : Array.from(doc.querySelectorAll('img')).filter(i => {
                    if (!isElementVisible(i) || isExcludedGradioElement(i)) return false;
                    if (i.naturalWidth < 200 && i.offsetWidth < 200) return false;
                    const src = i.currentSrc || i.src || '';
                    if (!src || isSvgMedia(src)) return false;
                    if (src.includes('logo') || src.includes('avatar') || src.includes('badge') || src.includes('icon')) return false;
                    return true;
                });
                for (let idx = allImgs.length - 1; idx >= 0; idx--) {
                    const targetImg = allImgs[idx];
                    const src = targetImg.currentSrc || targetImg.src;
                    if (src && !isSvgMedia(src)) {
                        const isInput = isInputMediaElement(targetImg);
                        const meta = getSpaceMetadata();
                        const mediaObj = {
                            urls: [src],
                            element: targetImg,
                            type: 'image',
                            userName: meta.author,
                            spaceName: meta.space,
                            subtype: meta.subtype,
                            itemId: extractItemId(src),
                            postUrl: location.href,
                            isInput
                        };
                        if (!isInput) {
                            return mediaObj;
                        } else if (!foundInputMedia) {
                            foundInputMedia = mediaObj;
                        }
                    }
                }
            }

            // Если выходного медиа нет, но найден input и разрешено скачивание input
            if (allowInput && foundInputMedia) {
                return foundInputMedia;
            }

            return null;
        }

        let _iframeMediaState = null;
        let _lastSentMediaKey = '__unset__';

        function isTopHfHost() {
            return window.top === window.self && hostname.includes('huggingface.co');
        }

        function isIframeHfSpace() {
            return window.top !== window.self && hostname.includes('hf.space');
        }

        function getSpaceAutoSaveKey(spaceName) {
            const norm = String(spaceName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            return norm ? `mossad_hf_autosave_${norm}` : '';
        }

        function setSpaceAutoSave(enabled = true) {
            const meta = getSpaceMetadata();
            const gmKey = getSpaceAutoSaveKey(meta.space);
            const lsKey = meta.space ? `mossad_hf_autosave_${meta.space}` : '';
            if (gmKey && typeof GM_setValue === 'function') {
                try { GM_setValue(gmKey, Boolean(enabled)); } catch (_) {}
            }
            if (lsKey) {
                try {
                    if (enabled) localStorage.setItem(lsKey, 'true');
                    else localStorage.removeItem(lsKey);
                } catch (_) {}
            }
        }

        function postToHfIframes(payload) {
            if (!isTopHfHost()) return false;
            const iframes = Array.from(document.querySelectorAll('iframe'));
            const hfFrames = iframes.filter(f => {
                const src = (f.getAttribute('src') || f.src || '').toLowerCase();
                return src.includes('.hf.space') || src.includes('huggingface.co');
            });
            const targets = hfFrames.length ? hfFrames : iframes;
            let sent = 0;
            for (const f of targets) {
                try {
                    if (f.contentWindow) {
                        f.contentWindow.postMessage(payload, '*');
                        sent++;
                    }
                } catch (_) {}
            }
            return sent > 0;
        }

        function notifyTopMediaState(force = false) {
            if (!isIframeHfSpace()) return;
            let summary = null;
            const generating = isGradioGenerating();
            try {
                if (generating) {
                    capturePreGenSnapshot();
                    summary = {
                        url: '',
                        postUrl: location.href,
                        type: null,
                        downloaded: false,
                        generating: true,
                        contentHash: '',
                        sig: ''
                    };
                } else {
                    const m = findMedia({ allowInput: false });
                    if (m && m.urls && m.urls.length) {
                        checkAndResetForNewOutput(m);
                        const ch = getMediaContentHash(m) || '';
                        const sig = getMediaSignature(m) || '';
                        summary = {
                            url: m.urls[0],
                            postUrl: m.postUrl || location.href,
                            type: m.type || null,
                            downloaded: Boolean(isMediaDownloaded(m)),
                            generating: false,
                            contentHash: ch,
                            sig
                        };
                    } else {
                        _sawOutputMissingDuringCycle = true;
                        summary = {
                            url: '',
                            postUrl: location.href,
                            type: null,
                            downloaded: false,
                            generating: false,
                            contentHash: '',
                            sig: ''
                        };
                    }
                }
            } catch (_) {}
            const key = summary
                ? `${summary.url}|${summary.type || ''}|${summary.downloaded ? 1 : 0}|${summary.generating ? 1 : 0}|${summary.contentHash || ''}|${summary.sig || ''}`
                : '';
            if (!force && key === _lastSentMediaKey) return;
            _lastSentMediaKey = key;
            try {
                window.top.postMessage({ type: 'MOSSAD_HF_MEDIA', media: summary }, '*');
            } catch (_) {}
        }

        function syncConfigToIframes() {
            if (!isTopHfHost()) return false;
            return postToHfIframes({
                type: 'MOSSAD_HF_SET_CONFIG',
                config: {
                    downloadType: (typeof config !== 'undefined' && config && config.downloadType) ? config.downloadType : 'none',
                    hfAutoSave: (typeof config !== 'undefined' && config && config.hfAutoSave) ? config.hfAutoSave : 'off',
                    hfWarnUnsaved: !(typeof config !== 'undefined' && config && config.hfWarnUnsaved === false)
                }
            });
        }

        function delegateDownloadToIframe(bypassDuplicateCheck = false, duplicateRecord = null) {
            if (!isTopHfHost()) return false;
            let safeDup = null;
            if (duplicateRecord && typeof duplicateRecord === 'object') {
                safeDup = {
                    filename: duplicateRecord.filename || '',
                    rootFilename: duplicateRecord.rootFilename || '',
                    date: duplicateRecord.date || '',
                    url: duplicateRecord.url || '',
                    postUrl: duplicateRecord.postUrl || '',
                    hash: duplicateRecord.hash || '',
                    type: duplicateRecord.type || ''
                };
            }
            return postToHfIframes({
                type: 'MOSSAD_HF_DOWNLOAD',
                bypassDuplicateCheck: Boolean(bypassDuplicateCheck),
                duplicateRecord: safeDup
            });
        }

        function getIframeMediaState() {
            return _iframeMediaState;
        }

        function pingIframeMedia() {
            return postToHfIframes({ type: 'MOSSAD_HF_PING' });
        }

        /**
         * Запуск генерации по кнопке
         */
        function triggerGenerate() {
            if (!isSupported()) return false;
            const btn = findSubmitButton();
            if (btn) {
                if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') {
                    showToast('⚠️ Кнопка генерации Space неактивна', true);
                    return true;
                }
                triggerClick(btn, 'HuggingFace Space Generate');
                showToast('🚀 Генерация в Space запущена!');

                // Если включен режим автосохранения — запускаем "ждуна"
                if (isAutoSaveEnabled()) {
                    startWatcher();
                }
                return true;
            }
            if (isTopHfHost() && postToHfIframes({ type: 'MOSSAD_HF_GENERATE' })) {
                return true;
            }
            return false;
        }

        /**
         * Проверка включен ли режим автосохранения
         */
        function isAutoSaveEnabled() {
            let mode = (typeof config !== 'undefined' && config && config.hfAutoSave) || 'off';
            if (isIframeHfSpace()) {
                if (_topConfigOverride && _topConfigOverride.hfAutoSave !== undefined) {
                    mode = _topConfigOverride.hfAutoSave || 'off';
                } else {
                    const topCfg = readTopHfSiteConfig();
                    if (topCfg && topCfg.hfAutoSave !== undefined) mode = topCfg.hfAutoSave || 'off';
                }
            }
            if (mode === 'always') return true;
            if (mode === 'page') return true;
            if (mode === 'space') {
                const meta = getSpaceMetadata();
                const gmKey = getSpaceAutoSaveKey(meta.space);
                if (gmKey && typeof GM_getValue === 'function') {
                    try {
                        if (GM_getValue(gmKey, false) === true) return true;
                    } catch (_) {}
                }
                const key = `mossad_hf_autosave_${meta.space}`;
                try { return localStorage.getItem(key) === 'true'; } catch (_) { return false; }
            }
            return false;
        }

        function isGradioGenerating() {
            const trackers = Array.from(document.querySelectorAll('div[data-testid="status-tracker"]'));
            for (const st of trackers) {
                if (!isElementVisible(st)) continue;
                if (st.classList.contains('hide')) continue;
                if (st.querySelector('.error, .validation-error, .clear-status')) continue;
                if (isInputMediaElement(st)) continue;
                if (st.classList.contains('generating') || st.querySelector('.eta-bar, .progress-bar, .progress-level, .progress-text, .loading, [role="progressbar"], svg')) {
                    return true;
                }
            }
            const activeIndicators = Array.from(document.querySelectorAll('.generating, .loading, .progress-bar, [role="progressbar"], [aria-busy="true"]'));
            for (const el of activeIndicators) {
                if (!isElementVisible(el)) continue;
                if (el.closest('.hide, .error, .validation-error')) continue;
                if (isInputMediaElement(el)) continue;
                return true;
            }
            return false;
        }

        /**
         * "Ждун" готового результата генерации
         */
        function startWatcher() {
            if (_isWaitingForGeneration) {
                console.log('[MOSSAD HF] Ждун уже активен, проверка продолжается...');
                return;
            }
            _isWaitingForGeneration = true;
            showToast('⏳ Ждун HF Авто-DL активен...');

            const startMedia = findMedia({ allowInput: false });
            const initialSrc = startMedia && startMedia.urls ? startMedia.urls[0] : null;
            const initialHash = startMedia ? getMediaContentHash(startMedia) : null;
            let sawGenerating = isGradioGenerating();
            let checkCount = 0;
            const maxChecks = 500; // до 5 минут

            if (_autoSaveTimer) clearInterval(_autoSaveTimer);

            _autoSaveTimer = setInterval(() => {
                if (window._mossadPaused) return;
                checkCount++;
                const isGenerating = isGradioGenerating();
                if (isGenerating) {
                    sawGenerating = true;
                    capturePreGenSnapshot();
                    if (isIframeHfSpace()) notifyTopMediaState();
                }

                const dt = getEffectiveDownloadType();
                const onlyType = (dt === 'photo' || dt === 'video') ? dt : null;
                const curMedia = (onlyType ? findMedia({ allowInput: false, onlyType }) : null) || findMedia({ allowInput: false });
                if (!curMedia) _sawOutputMissingDuringCycle = true;
                if (!isGenerating && curMedia) checkAndResetForNewOutput(curMedia);

                const curSrc = curMedia && curMedia.urls ? curMedia.urls[0] : null;
                const curHash = curMedia ? getMediaContentHash(curMedia) : null;

                const changedFromStart = !startMedia
                    || (curHash && initialHash && curHash !== initialHash)
                    || (curSrc && curSrc !== initialSrc)
                    || (sawGenerating && !isMediaDownloaded(curMedia));

                // Если появился готовый результат (строго не input!), и генерация завершена
                if (curMedia && !curMedia.isInput && !isGenerating && (changedFromStart || checkCount >= 3) && (!isMediaDownloaded(curMedia) || (curHash && initialHash && curHash !== initialHash) || (curSrc && curSrc !== initialSrc))) {
                    clearInterval(_autoSaveTimer);
                    _autoSaveTimer = null;
                    _isWaitingForGeneration = false;
                    if (!isDownloadTypeAllowed(curMedia)) {
                        notifyTopMediaState(true);
                        showToast(`⏭ HF Авто-DL: ${curMedia.type === 'video' ? 'видео' : 'фото'} отключено в СКАЧИВАНИЯ`, false, 3000);
                        return;
                    }
                    showToast('🎉 Генерация завершена! HF Авто-DL...');
                    // Передаём bypassDuplicateCheck = true: факт нового результата в этой вкладке уже проверен через !isMediaDownloaded(curMedia)
                    triggerDownload(true, null, null, curMedia);
                    return;
                }

                if (checkCount >= maxChecks) {
                    clearInterval(_autoSaveTimer);
                    _autoSaveTimer = null;
                    _isWaitingForGeneration = false;
                    console.log('[MOSSAD HF] Тайм-аут ожидания генерации');
                }
            }, 600);
        }

        /**
         * v1.4.23 / v1.4.32: Защита от потери результатов генерации на Hugging Face Spaces
         * Предупреждает пользователя, если он запускает новую генерацию при нескачанном результате.
         * Полная поддержка хоткеев: Enter (скачать+пуск), Ctrl+Enter (пуск без скачивания), Esc (отмена).
         */
        let _warnModal = null;
        function showUnsavedResultWarning(media, proceedCallback) {
            // Если предупреждение отключено пользователем в меню или результат уже скачан — сразу продолжаем
            if (config && config.hfWarnUnsaved === false) {
                if (typeof proceedCallback === 'function') proceedCallback();
                return;
            }
            if (isMediaDownloaded(media)) {
                if (typeof proceedCallback === 'function') proceedCallback();
                return;
            }

            if (_warnModal && _warnModal.parentNode) _warnModal.remove();

            const modal = document.createElement('div');
            modal.id = 'mossad-hf-unsaved-modal';
            modal.tabIndex = -1;
            modal.style.cssText = `
                position: fixed; top: 24px; left: 50%; transform: translateX(-50%);
                z-index: 2147483647; background: rgba(20, 18, 24, 0.96); backdrop-filter: blur(16px);
                border: 1px solid #f59e0b; border-radius: 12px; padding: 12px 16px;
                box-shadow: 0 12px 36px rgba(0,0,0,0.8), 0 0 15px rgba(245, 158, 11, 0.25);
                font-family: system-ui, -apple-system, sans-serif; color: #fff;
                display: flex; flex-direction: column; gap: 8px; animation: mossadFadeIn 0.2s ease;
                min-width: 330px;
            `;

            modal.innerHTML = `
                <div style="font-weight:bold; color:#fbbf24; font-size:13px; display:flex; align-items:center; gap:6px;">
                    ⚠️ Предыдущий результат ещё не скачан!
                </div>
                <div style="font-size:11px; color:#d1d5db; line-height:1.4;">
                    Запуск новой генерации сотрёт текущее медиа без сохранения.
                </div>
                <div style="font-size:10px; color:#9ca3af; line-height:1.3; background:rgba(255,255,255,0.05); padding:4px 8px; border-radius:6px;">
                    ⌨ <b>Enter</b> — Скачать и запустить &nbsp;|&nbsp; <b>Ctrl+Enter</b> — Всё равно запустить &nbsp;|&nbsp; <b>Esc</b> — Отмена
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px; flex-wrap:wrap; gap:6px;">
                    <label style="display:flex; align-items:center; gap:5px; font-size:10px; color:#9ca3af; cursor:pointer;" title="Отключить предупреждения о нескачанном результате на этом сайте">
                        <input id="mossad-hf-dont-warn" type="checkbox" style="accent-color:#f59e0b;">
                        <span>Больше не спрашивать</span>
                    </label>
                    <div style="display:flex; gap:6px;">
                        <button id="mossad-hf-save-and-gen" style="background:#10b981; color:#fff; border:2px solid #34d399; box-shadow:0 0 10px rgba(16,185,129,0.5); border-radius:6px; padding:6px 12px; cursor:pointer; font-weight:bold; font-size:11px; transition:all 0.2s;">💾 Скачать и запустить</button>
                        <button id="mossad-hf-ignore-and-gen" style="background:#374151; color:#e5e7eb; border:1px solid #4b5563; border-radius:6px; padding:6px 10px; cursor:pointer; font-size:11px;">Всё равно запустить</button>
                        <button id="mossad-hf-cancel" style="background:transparent; color:#9ca3af; border:1px solid #4b5563; border-radius:6px; padding:6px 8px; cursor:pointer; font-size:11px;">Отмена (Esc)</button>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);
            _warnModal = modal;

            const btnSave = modal.querySelector('#mossad-hf-save-and-gen');
            const btnIgnore = modal.querySelector('#mossad-hf-ignore-and-gen');
            const btnCancel = modal.querySelector('#mossad-hf-cancel');

            // Визуальный фокус СРАЗУ на кнопку «Скачать и запустить»
            setTimeout(() => {
                if (btnSave) {
                    btnSave.focus();
                    btnSave.style.outline = '2px solid #34d399';
                    btnSave.style.boxShadow = '0 0 14px rgba(16,185,129,0.8)';
                }
            }, 30);

            const close = () => {
                window.removeEventListener('keydown', keyHandler, true);
                document.removeEventListener('keydown', keyHandler, true);
                if (modal && modal.parentNode) modal.remove();
                _warnModal = null;
            };

            const keyHandler = (ke) => {
                if (!_warnModal) return;
                if (ke.key === 'Escape') {
                    ke.preventDefault();
                    ke.stopPropagation();
                    close();
                    const ta = Array.from(document.querySelectorAll('textarea, input[type="text"]')).find(el => isElementVisible(el));
                    if (ta) ta.focus();
                    return;
                }
                if (ke.key === 'Enter') {
                    ke.preventDefault();
                    ke.stopPropagation();
                    if (ke.ctrlKey) {
                        btnIgnore.click();
                    } else {
                        btnSave.click();
                    }
                }
            };
            window.addEventListener('keydown', keyHandler, true);
            document.addEventListener('keydown', keyHandler, true);

            btnSave.onclick = () => {
                const cbDontWarn = modal.querySelector('#mossad-hf-dont-warn');
                if (cbDontWarn && cbDontWarn.checked) {
                    Settings.set('hfWarnUnsaved', false);
                    showToast('⚡ Защита нескачанного отключена');
                }
                close();
                markMediaDownloaded(media);
                if (typeof triggerDownload === 'function') {
                    triggerDownload(false, null, null, media);
                }
                if (typeof proceedCallback === 'function') proceedCallback();
            };

            btnIgnore.onclick = () => {
                const cbDontWarn = modal.querySelector('#mossad-hf-dont-warn');
                if (cbDontWarn && cbDontWarn.checked) {
                    Settings.set('hfWarnUnsaved', false);
                    showToast('⚡ Защита нескачанного отключена');
                }
                close();
                markMediaDownloaded(media);
                if (typeof proceedCallback === 'function') proceedCallback();
            };

            btnCancel.onclick = () => {
                close();
                const ta = Array.from(document.querySelectorAll('textarea, input[type="text"]')).find(el => isElementVisible(el));
                if (ta) ta.focus();
            };
        }

        /**
         * Быстрый переход по слэшу (\) между ключевыми блоками спейса:
         * 1) Поле ввода промпта
         * 2) Пресеты качества / разрешения
         * 3) Продолжительность / слайдер
         * 4) Кнопка «2input»
         */
        let _hfCycleStep = 0;
        function cycleHfSections() {
            const firstVisible = (sel) => Array.from(document.querySelectorAll(sel)).find(el => isElementVisible(el));
            const targets = [
                {
                    name: 'Промпт',
                    el: firstVisible('textarea[data-testid="textbox"], textarea, input[type="text"]')
                },
                {
                    name: 'Пресеты качества',
                    el: firstVisible('.gradio-dropdown input, select, fieldset, div[data-testid="radio-group"]')
                },
                {
                    name: 'Продолжительность',
                    el: firstVisible('input[type="range"], div[data-testid="slider"] input, input[type="number"]')
                },
                {
                    name: '2input (в инпут)',
                    el: Array.from(document.querySelectorAll('button, a')).find(b => isElementVisible(b) && /2input|to\s*input|send\s*to|image\s*to|результат\s*в\s*инпут/i.test((b.textContent || '') + (b.id || '')))
                }
            ].filter(t => t.el && isElementVisible(t.el));

            if (!targets.length) {
                showToast('ℹ️ Поля ввода для слэша не найдены', true);
                return;
            }

            _hfCycleStep = (_hfCycleStep + 1) % targets.length;
            const cur = targets[_hfCycleStep];
            try {
                cur.el.focus();
                cur.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                const prevOutline = cur.el.style.outline;
                cur.el.style.outline = '2px solid #38bdf8';
                cur.el.style.boxShadow = '0 0 10px rgba(56, 189, 248, 0.6)';
                setTimeout(() => {
                    cur.el.style.outline = prevOutline;
                    cur.el.style.boxShadow = '';
                }, 1200);
                showToast(`🎯 Фокус: ${cur.name}`);
            } catch (_) {}
        }

        /**
         * v1.4.7: Автоматическое отслеживание клика «Generate/Submit» и нажатия Enter
         * для гарантированного запуска «ждуна» при включенном Авто-DL.
         */
        let _hfAutoDlHooked = false;
        function initAutoDlListeners() {
            if (_hfAutoDlHooked || !isSupported()) return;
            _hfAutoDlHooked = true;

            // 1. Клик по кнопке генерации на странице (с защитой от стирания нескачанного медиа)
            document.addEventListener('click', (e) => {
                const target = e.target;
                if (!target) return;
                const btn = target.closest('button, input[type="submit"], input[type="button"], [role="button"]');
                if (!btn) return;
                if (btn.getAttribute('role') === 'tab' || btn.closest('[role="tablist"], .tab-wrapper, .tab-container, .icon-button-wrapper, .source-selection, footer, header, nav')) {
                    if (isIframeHfSpace()) {
                        setTimeout(() => notifyTopMediaState(true), 80);
                    }
                    return;
                }
                if (btn.classList && btn.classList.contains('icon-button')) return;
                const submitBtn = findSubmitButton();
                const isGenBtn = btn === submitBtn || (
                    !btn.closest('[data-testid="image"], [data-testid="gallery"], .gallery-container, .image-container') &&
                    /generate|submit|run|queue|render|start|create|edit|animate|process|enhance|upscale|старт|создать|запуск|изменить|обработать|анимировать|улучшить/i.test((btn.textContent || '') + ' ' + (btn.getAttribute('aria-label') || '') + ' ' + (btn.id || '') + ' ' + (btn.className || ''))
                );
                if (!isGenBtn) return;

                const curMedia = findMedia({ allowInput: false });
                if (config && config.hfWarnUnsaved !== false && curMedia && !isMediaDownloaded(curMedia) && !btn.dataset.mossadConfirmed) {
                    e.preventDefault();
                    e.stopPropagation();
                    e.stopImmediatePropagation();
                    showUnsavedResultWarning(curMedia, () => {
                        btn.dataset.mossadConfirmed = 'true';
                        btn.click();
                        setTimeout(() => { delete btn.dataset.mossadConfirmed; }, 500);
                    });
                    return;
                }

                    capturePreGenSnapshot();
                    if (isAutoSaveEnabled()) {
                        setTimeout(() => startWatcher(), 200);
                    }
                    if (isIframeHfSpace()) setTimeout(() => notifyTopMediaState(true), 60);
                }, true);

            // 2. Нажатия клавиш: слэш (\) для навигации, Enter для генерации с защитой, Ctrl+Shift+Enter для прямого пуска
            document.addEventListener('keydown', (e) => {
                // Переход по слэшу (\)
                if ((e.code === 'Backslash' || e.key === '\\') && !e.ctrlKey && !e.altKey && !e.metaKey) {
                    const tag = (e.target && e.target.tagName || '').toLowerCase();
                    // Если курсор не внутри обычного набора текста
                    if (tag !== 'textarea' && tag !== 'input') {
                        e.preventDefault();
                        e.stopPropagation();
                        cycleHfSections();
                        return;
                    }
                }

                // v1.4.32: Сквозной Ctrl+Shift+Enter — запускает генерацию в любом случае в обход проверок нескачанного
                if (e.key === 'Enter' && e.ctrlKey && e.shiftKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    showToast('⚡ Прямой запуск генерации (Ctrl+Shift+Enter)...');
                    triggerGenerate();
                    if (isAutoSaveEnabled()) {
                        setTimeout(() => startWatcher(), 200);
                    }
                    return;
                }

                if (e.key === 'Enter') {
                    const tag = (e.target && e.target.tagName || '').toLowerCase();
                    const isTextEdit = (tag === 'textarea' || tag === 'input');
                    // Срабатывает по Ctrl+Enter в любом месте, либо по Enter внутри полей ввода
                    if (e.ctrlKey || isTextEdit) {
                        const curMedia = findMedia({ allowInput: false });
                        if (config && config.hfWarnUnsaved !== false && curMedia && !isMediaDownloaded(curMedia)) {
                            e.preventDefault();
                            e.stopPropagation();
                            showUnsavedResultWarning(curMedia, () => {
                                triggerGenerate();
                            });
                            return;
                        }
                        capturePreGenSnapshot();
                        if (isAutoSaveEnabled()) {
                            setTimeout(() => startWatcher(), 300);
                        }
                        if (isIframeHfSpace()) setTimeout(() => notifyTopMediaState(true), 60);
                    }
                }
            }, true);

            // 3. Наблюдатель за появлением статуса генерации Gradio
            let _mediaSyncTimer = null;
            try {
                const observer = new MutationObserver((mutations) => {
                    if (isIframeHfSpace()) {
                        clearTimeout(_mediaSyncTimer);
                        _mediaSyncTimer = setTimeout(() => notifyTopMediaState(), 300);
                    }
                    if (!isAutoSaveEnabled() || _isWaitingForGeneration) return;
                    if (!mutations.some(m => m.type === 'childList' || m.type === 'attributes')) return;
                    if (isGradioGenerating()) {
                        startWatcher();
                    }
                });
                observer.observe(document.body || document.documentElement, {
                    childList: true,
                    subtree: true,
                    attributes: true,
                    attributeFilter: ['class', 'style', 'hidden', 'aria-selected', 'data-testid', 'aria-busy', 'src', 'href']
                });
            } catch(e) {}

            // 5. v1.4.63: Кросс-доменный мост huggingface.co (top) <-> *.hf.space (iframe)
            window.addEventListener('message', (e) => {
                const d = e && e.data;
                if (!d || typeof d !== 'object' || typeof d.type !== 'string' || !d.type.startsWith('MOSSAD_HF_')) return;
                if (isIframeHfSpace()) {
                    if (e.source !== window.top) return;
                    if (typeof window.mossadSetHfBridgeReady === 'function') window.mossadSetHfBridgeReady();
                    if (d.type === 'MOSSAD_HF_PING') {
                        notifyTopMediaState(true);
                    } else if (d.type === 'MOSSAD_HF_SET_CONFIG') {
                        if (d.config && typeof d.config === 'object') {
                            _topConfigOverride = d.config;
                        }
                    } else if (d.type === 'MOSSAD_HF_GENERATE') {
                        triggerGenerate();
                    } else if (d.type === 'MOSSAD_HF_DOWNLOAD') {
                        if (typeof triggerDownload === 'function') {
                            triggerDownload(Boolean(d.bypassDuplicateCheck), d.duplicateRecord || null);
                        }
                    }
                } else if (isTopHfHost()) {
                    if (!/^https:\/\/[^/]+\.hf\.space$/i.test(e.origin || '')) return;
                    if (d.type === 'MOSSAD_HF_MEDIA') {
                        _iframeMediaState = d.media || null;
                        try { window.dispatchEvent(new CustomEvent('mossad:hf-iframe-media')); } catch (_) {}
                    } else if (d.type === 'MOSSAD_HF_HISTORY_UPDATED') {
                        try { window.dispatchEvent(new CustomEvent('mossad:history-updated')); } catch (_) {}
                    } else if (d.type === 'MOSSAD_HF_TOAST') {
                        if (typeof showToast === 'function') showToast(d.message, Boolean(d.isError), d.durationMs || 3500);
                    } else if (d.type === 'MOSSAD_HF_HIDE_TOAST') {
                        if (typeof hideToast === 'function') hideToast();
                    } else if (d.type === 'MOSSAD_HF_IFRAME_HELLO') {
                        syncConfigToIframes();
                        pingIframeMedia();
                    } else if (d.type === 'MOSSAD_HF_UI_CMD') {
                        if (d.cmd === 'help') {
                            if (document.getElementById('mossad-hk-modal')) {
                                if (typeof closeSettingsWindow === 'function') closeSettingsWindow(true);
                            } else if (typeof openSettingsWindow === 'function') {
                                openSettingsWindow();
                            }
                        } else if (d.cmd === 'openSettings') {
                            openSettingsWindow();
                        } else if (d.cmd === 'openTodos') {
                            if (typeof toggleSettingsWindow === 'function') toggleSettingsWindow('todos');
                        } else if (d.cmd === 'slideshowPanel') {
                            if (typeof window.cycleWidgetMenuState === 'function') window.cycleWidgetMenuState();
                        } else if (d.cmd === 'snapWidget') {
                            if (typeof window.snapWidgetToCorner === 'function') window.snapWidgetToCorner();
                        } else if (d.cmd === 'updateScript') {
                            if (typeof window.mossadCheckOrWaitUpdate === 'function') window.mossadCheckOrWaitUpdate();
                        } else if (d.cmd === 'home') {
                            if (typeof window.mossadNavigateHome === 'function') window.mossadNavigateHome();
                        }
                    }
                }
            });

            if (isIframeHfSpace()) {
                try { window.top.postMessage({ type: 'MOSSAD_HF_IFRAME_HELLO' }, '*'); } catch (_) {}
                setTimeout(() => notifyTopMediaState(true), 800);
                setTimeout(() => notifyTopMediaState(true), 2500);
                window.addEventListener('mossad:history-updated', () => {
                    setTimeout(() => {
                        try { window.top.postMessage({ type: 'MOSSAD_HF_HISTORY_UPDATED' }, '*'); } catch (_) {}
                    }, 60);
                });
            } else if (isTopHfHost()) {
                setTimeout(() => pingIframeMedia(), 1000);
                setTimeout(() => pingIframeMedia(), 2800);
            }

            // 4. v1.4.33 / v1.4.78: Перехват кликов по нативным кнопкам скачивания Gradio (Alt+клик — нативный обход)
            document.addEventListener('click', (e) => {
                const target = e.target;
                if (!target) return;
                const dlBtn = target.closest('a[download], a[data-testid="download-link"], a.download-button, a[title*="Download" i], button[title*="Download" i], button[aria-label*="Download" i]');
                if (!dlBtn) return;
                if (e.isTrusted && !e.altKey && !window._mossadPaused && typeof triggerDownload === 'function') {
                    const media = findMedia({ allowInput: true });
                    if (media && media.urls && media.urls.length) {
                        e.preventDefault();
                        e.stopPropagation();
                        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
                        triggerDownload(true);
                        return;
                    }
                }
                const media = findMedia({ allowInput: true });
                if (media) {
                    markMediaDownloaded(media);
                }
            }, true);
        }

        if (typeof document !== 'undefined') {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', initAutoDlListeners);
            } else {
                initAutoDlListeners();
            }
        }

        return {
            id: 'huggingface',
            isSupported,
            getSpaceMetadata,
            getPromptText,
            setSpaceAutoSave,
            findSubmitButton,
            findMedia,
            triggerGenerate,
            delegateDownloadToIframe,
            getIframeMediaState,
            pingIframeMedia,
            syncConfig: syncConfigToIframes,
            markMediaDownloaded,
            isMediaDownloaded,
            isDownloadTypeAllowed,
            isGradioGenerating,
            getMediaContentHash,
            getMediaSignature,
            startWatcher,
            isAutoSaveEnabled,
            init: initAutoDlListeners
        };
    })();
    if (typeof MossadEngineRegistry !== 'undefined') {
        MossadEngineRegistry.register('huggingface', window.MOSSAD_ENGINES.huggingface);
    }

    // ============================================
    // v1.3.53: «?» у шаблона имени файла — окно с итоговым именем и тегами
    // Создаётся лениво при первом клике, одно на страницу; Esc / клик вне / × закрывают (слушатели снимаются).
    // Имя считается тем же кодом, что и настоящее скачивание: mossadFilenameContext / grokFilenameContext →
    // buildFilenameVars → renderFilenameTemplate. Данные поста берутся один раз при открытии, дальше —
    // пересчёт при каждом вводе в поле шаблона. ANTI_PATTERNS §32.
    // ============================================
    let _tplHelp = null; // { box, input, btn, ctx, vars, cleanup }

    // v1.3.74: справка по модификаторам (клик по примеру — вставить в шаблон)
    const _tplEx = (t, what) => `<div><code data-th-ins="${t.replace(/"/g, '&quot;')}" title="Вставить в шаблон" style="cursor:pointer;color:#93c5fd;">${t.replace(/</g, '&lt;')}</code> — ${what}</div>`;
    const MOSSAD_TPL_HELP_MODS = `
            <div style="margin-top:8px;padding-top:6px;border-top:1px solid #374151;line-height:1.5;">
              <b style="color:#e5e7eb;">✂ Модификаторы — дописываются внутрь скобок любого тега</b>
              <div style="color:#9ca3af;">Применяются всегда по порядку: минус-слова → слова → символы.</div>
              ${_tplEx('{title--Watch Online}', 'убрать «Watch Online» (регистр не важен, все повторы; лишние пробелы и разделители по краям подчищаются)')}
              ${_tplEx('{title--Watch Online--Brave}', 'убрать несколько: каждое после своих «--»')}
              ${_tplEx('{title--" - Brave"}', 'текст со своими дефисами или пробелами по краям — в кавычках')}
              ${_tplEx('{title[[2]]}', 'первые 2 слова')}
              ${_tplEx('{title[[-2]]}', 'последние 2 слова')}
              ${_tplEx('{title[[2:]]}', 'без первых 2 слов')}
              ${_tplEx('{title[[:-2]]}', 'без последних 2 слов')}
              ${_tplEx('{title[[1:3]]}', 'слова со 2-го по 3-е (как срез в Python, счёт с 0)')}
              ${_tplEx('{title[40]}', 'первые 40 символов (то же, что {title40})')}
              ${_tplEx('{title--Watch Online[[3]][40]}', 'всё вместе: убрать, взять 3 слова, обрезать до 40 символов')}
              <div style="color:#9ca3af;">Слова разделяются пробелом, точкой, запятой, «_», «|» и тире (- – —); разделители между оставшимися словами остаются как были.
              Ошибка в модификаторе — тег красный и в имени пропадает.</div>
            </div>
            <div style="margin-top:8px;padding-top:6px;border-top:1px solid #374151;line-height:1.5;">
              <b style="color:#e5e7eb;">🌐 Теги со страницы</b> <span style="color:#9ca3af;">(то, что видно в «Просмотр кода страницы»; берётся в момент скачивания)</span>
              ${_tplEx('{meta:og:title}', 'содержимое &lt;meta property=&quot;og:title&quot; content=&quot;…&quot;&gt; (так же name= и itemprop=)')}
              ${_tplEx('{ld:name}', 'поле из блока schema.org &lt;script type=&quot;application/ld+json&quot;&gt; (сначала VideoObject / ImageObject)')}
              ${_tplEx('{ld:author.name}', 'вложенное поле — через точку; номер элемента списка — {ld:thumbnailUrl.0}')}
              ${_tplEx('{css:h1}', 'текст первого элемента по CSS-селектору; можно с пробелами и [атрибутами]: {css:div.info [itemprop=name]}')}
              ${_tplEx('{css:video@poster}', 'значение атрибута элемента — через @ в конце')}
              ${_tplEx('{css:"a.b--c"}', 'селектор с «--» или «[[» — в кавычках')}
              ${_tplEx('{ld:description--watch online hight quality video}', 'модификаторы --, [[ ]], [ ] работают и тут')}
              ${_tplEx('{re:ld:description/^(.+?) watch online/$1}', 'регулярка с группами, как в PowerRename: re:ИСТОЧНИК/РЕГУЛЯРКА/ЗАМЕНА')}
              <div style="color:#9ca3af;">Регулярка: ИСТОЧНИК — любой тег без скобок (title, desc, meta:…, ld:…, css:…); регистр не важен; в ЗАМЕНЕ $1…$9 — группы в любом порядке
              (например <code>$2 - $1</code>), $&amp; — всё совпадение. Результат — только ЗАМЕНА с подставленными группами (нет совпадения — пусто); без ЗАМЕНЫ — группа 1 (или всё совпадение).
              «/» внутри регулярки — <code>\\/</code>. Модификаторы к результату — после ещё одного «/»: <code>{re:title/(\\w+)/$1/[10]}</code>. Ошибка в регулярке — тег красный.</div>
              <div style="color:#9ca3af;">Пример: страница с og:title «Pppe 062 en» и описанием «Pppe 062 en watch online hight quality video» — все три
              <code>{meta:og:title}</code>, <code>{ld:description--watch online hight quality video}</code>, <code>{re:ld:description/^(.+?) watch online/$1}</code> дают «Pppe 062 en».</div>
            </div>`;

    function _tplEsc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    /** Данные текущего поста для предпросмотра (асинхронно: Pinterest — API пина, Grok — e-mail аккаунта + метаданные). */
    async function mossadTplPreviewContext() {
        try {
            if (rootDomain === 'grok.com') {
                if (!grokAccountEmail()) await grokRefreshAccount(true);
                const onPost = (typeof isGrokPostPage === 'function' && isGrokPostPage());
                const onLib = (typeof isGrokLibraryPage === 'function' && isGrokLibraryPage());
                const isNew = (typeof grokEffectiveUiMode === 'function' && grokEffectiveUiMode() === 'new');
                const gm = (onPost || onLib || isNew) && typeof getGrokMedia === 'function' ? getGrokMedia() : null;
                const ctx = (gm || onPost || onLib) ? grokFilenameContext(gm) : mossadFilenameContext({});
                const prompt = typeof getGrokCurrentPrompt === 'function' ? (getGrokCurrentPrompt() || '') : (ctx.desc || '');
                const model = typeof getGrokCurrentModel === 'function' ? (getGrokCurrentModel() || '') : '';
                const promptHash = typeof computeGrokPromptHash === 'function' ? (computeGrokPromptHash(prompt) || '') : '';
                let ext = ctx.ext || (gm && gm.ext) || 'mp4';
                if (gm && gm.url) {
                    const extM = String(gm.url).match(/\.(png|jpe?g|webp|mp4|webm)(?:[?#]|$)/i);
                    if (extM) ext = extM[1].toLowerCase();
                }
                ctx._metaInfo = { prompt, url: (gm && gm.postUrl) || location.href, model, promptHash, ext, isGrok: true };
                return ctx;
            }
            if (rootDomain.includes('pinterest.')) {
                const m = await pinterestResolveMedia();
                const ctx = (m && m.error)
                    ? mossadFilenameContext({ type: 'video', desc: (pinterestCachedPinInfo() || {}).desc || '' })
                    : mossadFilenameContext(m || {});
                ctx._metaInfo = { prompt: ctx.desc || '', url: (m && m.postUrl) || location.href, model: '', promptHash: '', ext: ctx.ext || 'jpg', isGrok: false };
                return ctx;
            }
            const m = typeof findMediaForDownload === 'function' ? findMediaForDownload() : null;
            const ctx = mossadFilenameContext(m || {});
            let ext = ctx.ext || (m && m.type === 'video' ? 'mp4' : 'jpg');
            const mUrl = m && m.urls && m.urls[0] ? String(m.urls[0]) : '';
            const extM = mUrl.match(/\.(png|jpe?g|webp|mp4|webm)(?:[?#]|$)/i);
            if (extM) ext = extM[1].toLowerCase();
            ctx._metaInfo = { prompt: ctx.desc || '', url: (m && m.postUrl) || location.href, model: '', promptHash: '', ext, isGrok: false };
            return ctx;
        } catch (e) {
            console.warn('[MOSSAD] tpl preview context:', e);
            const ctx = mossadFilenameContext({});
            ctx._metaInfo = { prompt: ctx.desc || '', url: location.href, model: '', promptHash: '', ext: ctx.ext || 'jpg', isGrok: rootDomain === 'grok.com' };
            return ctx;
        }
    }

    /** Сохранить шаблон ЭТОГО сайта (поле меню / окно настроек). Если есть GM-шаблон сайта (💾) — обновить и его,
     *  иначе он при следующей загрузке вернул бы старое значение. */
    function mossadSaveSiteTemplate(val) {
        const v = String(val == null ? '' : val).trim();
        Settings.setQuiet('filenameTemplate', v);
        if (typeof GM_getValue === 'function' && typeof GM_setValue === 'function') {
            try { if (GM_getValue('mossad_tpl_' + rootDomain, null)) GM_setValue('mossad_tpl_' + rootDomain, v); } catch (e) {}
        }
        document.querySelectorAll('#mossad-in-fn-tpl, #mossad-gen-tpl, #mossad-site-tpl').forEach(el => { if (el.value !== v && el !== document.activeElement) el.value = v; });
    }
    window.mossadSaveSiteTemplate = mossadSaveSiteTemplate;

    // ── v1.3.65: разделитель между тегами при вставке кликом (общий для всех сайтов: GM, копия в localStorage) ──
    const TPL_SEP_KEY = 'mossad_tpl_sep';
    const TPL_SEP_CHARS = '-_~.+ ()[]';
    function mossadTplSep() {
        let v = null;
        try { if (typeof GM_getValue === 'function') v = GM_getValue(TPL_SEP_KEY, null); } catch (e) {}
        if (v == null) { try { v = localStorage.getItem(TPL_SEP_KEY); } catch (e) {} }
        return v == null ? '~' : String(v);
    }
    function mossadSetTplSep(v) {
        const x = String(v == null ? '' : v).slice(0, 8);
        try { if (typeof GM_setValue === 'function') GM_setValue(TPL_SEP_KEY, x); } catch (e) {}
        try { localStorage.setItem(TPL_SEP_KEY, x); } catch (e) {}
    }
    /** Текст для двусторонней вставки между prefix и suffix: добавляет разделитель и слева, и справа при необходимости. */
    function mossadTplInsertText(prefix, tag, sep, suffix = '') {
        const p = String(prefix || '');
        const s = String(suffix || '');
        const t = String(tag || '');
        if (!t) return '';
        let leftSep = '';
        let rightSep = '';
        if (sep) {
            if (p) {
                const last = p[p.length - 1];
                if (!p.endsWith(sep) && (last === '}' || !TPL_SEP_CHARS.includes(last))) {
                    leftSep = sep;
                }
            }
            if (s) {
                const first = s[0];
                if (!s.startsWith(sep) && (first === '{' || !TPL_SEP_CHARS.includes(first))) {
                    rightSep = sep;
                }
            }
        }
        return leftSep + t + rightSep;
    }

    function _tplTagKey(inner) {
        if (typeof mossadTplExtractTagKey === 'function') return mossadTplExtractTagKey(inner);
        const m = String(inner || '').trim().match(/^([a-z]+)/i);
        return m ? m[1].toLowerCase() : '';
    }

    function _tplDraftVars(h) {
        if (!h || !h.ctx) return h && h.vars ? h.vars : null;
        return buildFilenameVars(Object.assign({}, h.ctx, { junk: h.draft.junk }));
    }

    function _tplMissingPinned(tplStr, pinnedList) {
        const list = Array.isArray(pinnedList) ? pinnedList : [];
        if (!list.length) return [];
        const present = new Set();
        mossadTplScan(tplStr || '').forEach(p => {
            if (p.raw != null) {
                const k = _tplTagKey(p.inner);
                if (k) present.add(k);
            }
        });
        return list.filter(k => !present.has(k));
    }

    function _tplRenderDynamic() {
        const h = _tplHelp;
        if (!h) return;
        const tpl = (h.draft && typeof h.draft.tpl === 'string' && h.draft.tpl.trim())
            ? h.draft.tpl.trim()
            : ((h.input && h.input.placeholder) || getDefaultFilenameTemplate());
        const dblOpts = {
            dblMarkEnabled: h.draft.dblMarkEnabled,
            dblPosition: h.draft.dblMiddle ? 'middle' : 'end',
        };
        const vars = h.vars || (h.ctx ? _tplDraftVars(h) : null);
        if (vars) {
            const name = renderFilenameTemplate(tpl, vars, false, '', vars.ext, dblOpts);
            const nameEl = h.box.querySelector('[data-th="name"]');
            if (nameEl) nameEl.textContent = name;
            const dblRow = h.box.querySelector('[data-th="name-dbl-row"]');
            const dblEl = h.box.querySelector('[data-th="name-dbl"]');
            if (dblRow && dblEl) {
                if (h.draft.dblMarkEnabled) {
                    const dupVars = Object.assign({}, vars, { dbl: ' DBL1', oldname: vars.oldname || name.replace(/\.[^.]+$/, ''), dupnum: 1 });
                    dblEl.textContent = renderFilenameTemplate(tpl, dupVars, true, ' DBL1', vars.ext, dblOpts);
                    dblRow.style.display = 'block';
                } else {
                    dblRow.style.display = 'none';
                }
            }
            const issues = mossadTemplateTagIssues(tpl, vars);
            const bad = (raw) => issues.find(x => x.raw === raw);
            const pinnedSet = new Set(h.draft.pinnedTags || []);
            const tplHl = h.box.querySelector('[data-th="tpl"]');
            if (tplHl) {
                tplHl.innerHTML = mossadTplScan(tpl).map(p => {
                    if (p.raw == null) return _tplEsc(p.text);
                    const b = bad(p.raw);
                    if (b) return `<span style="color:#f87171;text-decoration:line-through;" title="${_tplEsc(b.err)}">${_tplEsc(p.raw)}</span>`;
                    const tk = _tplTagKey(p.inner);
                    if (tk && pinnedSet.has(tk)) {
                        return `<span style="color:#fca5a5;background:rgba(127,29,29,0.55);border:1px solid #ef4444;border-radius:4px;padding:0 3px;font-weight:700;" title="Закреплён (нельзя удалить)">🔒${_tplEsc(p.raw)}</span>`;
                    }
                    return `<span style="color:#93c5fd;">${_tplEsc(p.raw)}</span>`;
                }).join('');
            }
            const warn = h.box.querySelector('[data-th="warn"]');
            if (warn) {
                warn.style.display = issues.length ? 'block' : 'none';
                warn.textContent = issues.length ? `${L('tplHelpUnknown')} ${issues.map(x => `${x.raw} (${x.err})`).join(' ')}` : '';
            }
        }
        // Некликабельный автохвост (domain + dbl + ext)
        const autoEl = h.box.querySelector('[data-th="autotail"]');
        if (autoEl) {
            const hasDomVar = /\{(domain|site|domainfull)\b/i.test(tpl);
            const hasDblVar = /\{dbl\}/i.test(tpl);
            const hasExtVar = /\{ext\b/i.test(tpl);
            const chip = (txt, title) => `<span title="${_tplEsc(title)}" style="display:inline-block;padding:1px 6px;border-radius:9999px;background:rgba(55,65,81,0.55);border:1px dashed #4b5563;color:#9ca3af;font-size:10px;cursor:default;">${_tplEsc(txt)}</span>`;
            const parts = [];
            if (!hasDomVar) parts.push(chip('+ {domain} (в начало)', 'Домен добавляется автоматически, если тег домена не указан в шаблоне'));
            if (h.draft.dblMarkEnabled && !hasDblVar) parts.push(chip(`+ DBL (${h.draft.dblMiddle ? 'в середину' : 'в конец'})`, 'Пометка дубликата добавляется автоматически при совпадении'));
            if (!hasExtVar) parts.push(chip('+ .{ext}', 'Расширение файла добавляется автоматически'));
            autoEl.innerHTML = parts.length
                ? `<span style="color:#6b7280;font-size:11px;">Автохвост (не кликается):</span> ${parts.join(' ')}`
                : '<span style="color:#6b7280;font-size:11px;">Автохвост: все системные поля заданы в шаблоне вручную</span>';
        }
        const offEl = h.box.querySelector('[data-th="off"]');
        if (offEl) offEl.style.display = config.filenameTemplateEnabled ? 'none' : 'block';
        const dblMid = h.box.querySelector('[data-th="dbl-middle"]');
        const dblMidLbl = h.box.querySelector('[data-th="dbl-mid-lbl"]');
        if (dblMid) {
            dblMid.disabled = !h.draft.dblMarkEnabled;
            if (dblMidLbl) dblMidLbl.style.opacity = h.draft.dblMarkEnabled ? '1' : '0.45';
        }
        if (h.syncUndoButtons) h.syncUndoButtons();
    }

    function _tplRenderTable() {
        const h = _tplHelp;
        if (!h) return;
        const pinnedSet = new Set((h.draft && h.draft.pinnedTags) || []);
        const rows = MOSSAD_TPL_TAGS.map(t => {
            const val = h.vars ? String(h.vars[t.k] == null ? '' : h.vars[t.k]) : '…';
            const len = h.vars ? val.length : 0;
            const nRange = len > 1 ? `{${t.k}[1..${len}]}` : (len === 1 ? `{${t.k}[1]}` : '—');
            const shown = val.length > 60 ? val.slice(0, 60) + '…' : val;
            const isPinned = pinnedSet.has(t.k);
            const codeStyle = isPinned
                ? 'cursor:pointer;color:#fca5a5;background:rgba(127,29,29,0.55);border:1px solid #ef4444;border-radius:4px;padding:1px 5px;font-weight:700;display:inline-block;user-select:none;'
                : 'cursor:pointer;color:#93c5fd;padding:1px 4px;border-radius:4px;display:inline-block;user-select:none;';
            const tagTitle = isPinned
                ? `🔒 Закреплён (красный): нельзя удалить из шаблона. Удерживайте 0.5 с для открепления; клик — вставить {${t.k}}`
                : `Клик — вставить {${t.k}}; долгое нажатие (0.5 с) — закрепить в шаблоне красным`;
            return `<tr style="${isPinned ? 'background:rgba(127,29,29,0.16);' : ''}">
                <td style="padding:2px 6px;white-space:nowrap;"><code data-th-ins="{${t.k}}" data-th-tag="${t.k}" title="${_tplEsc(tagTitle)}" style="${codeStyle}">${isPinned ? '🔒 ' : ''}{${t.k}}</code></td>
                <td style="padding:2px 4px;color:#9ca3af;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${_tplEsc(t.aliases.map(a => `{${a}}`).join(' '))}">${t.aliases.map(a => `{${a}}`).join(' ')}</td>
                <td style="padding:2px 4px;color:#9ca3af;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${nRange}</td>
                <td style="padding:2px 6px;color:#fbbf24;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${_tplEsc(val)}">${val ? _tplEsc(shown) : '<span style="color:#6b7280;">пусто</span>'}</td>
                <td data-th-what style="padding:2px 6px;color:#d1d5db;line-height:1.35;">${_tplEsc(t.what)}</td></tr>`;
        }).join('');
        h.box.querySelector('[data-th="tbody"]').innerHTML = rows;
    }

    /** v1.4.72: Вкладка «Метаданные» — предпросмотр полей и бинарных тегов/атомов текущего файла. */
    function _tplRenderMetadata() {
        const h = _tplHelp;
        if (!h) return;
        const wrap = h.box.querySelector('[data-th="meta-body"]');
        if (!wrap) return;
        const mi = (h.ctx && h.ctx._metaInfo) || {
            prompt: (h.vars && h.vars.desc) || '',
            url: location.href,
            model: '',
            promptHash: '',
            ext: (h.vars && h.vars.ext) || 'mp4',
            isGrok: rootDomain === 'grok.com',
        };
        if (typeof mossadGetMetadataPreviewSpec !== 'function') {
            wrap.innerHTML = '<div style="color:#f87171;">Модуль предпросмотра метаданных не загружен.</div>';
            return;
        }
        const spec = mossadGetMetadataPreviewSpec(mi);
        const selContainer = h.metaContainer || spec.activeContainer || 'mp4';

        const statusBadge = (f) => {
            if (!spec.willInject) return '<span style="color:#9ca3af;background:rgba(55,65,81,0.5);padding:1px 6px;border-radius:9999px;font-size:10px;">○ Пропуск (нет данных)</span>';
            if (!f.empty) return '<span style="color:#34d399;background:rgba(6,95,70,0.45);border:1px solid #059669;padding:1px 6px;border-radius:9999px;font-size:10px;font-weight:700;">✅ Запишется</span>';
            if (f.emptyBehavior === 'conditional_fallback') return '<span style="color:#93c5fd;background:rgba(30,58,138,0.45);border:1px solid #3b82f6;padding:1px 6px;border-radius:9999px;font-size:10px;">ℹ Фолбэк / пропуск</span>';
            if (f.emptyBehavior === 'skipped') return '<span style="color:#fbbf24;background:rgba(120,53,15,0.45);border:1px solid #d97706;padding:1px 6px;border-radius:9999px;font-size:10px;">⚠ Пусто (пропуск)</span>';
            return '<span style="color:#9ca3af;background:rgba(55,65,81,0.45);border:1px solid #4b5563;padding:1px 6px;border-radius:9999px;font-size:10px;">○ Пусто (пустая строка)</span>';
        };

        const fieldRows = spec.fields.map(f => {
            const valShown = f.value ? _tplEsc(f.value.length > 140 ? f.value.slice(0, 140) + '…' : f.value) : '<span style="color:#6b7280;">пусто</span>';
            return `<tr style="border-bottom:1px solid rgba(55,65,81,0.5);">
                <td style="padding:3px 6px;white-space:nowrap;font-family:monospace;color:#93c5fd;">${_tplEsc(f.name)}</td>
                <td style="padding:3px 6px;white-space:nowrap;">${statusBadge(f)}</td>
                <td style="padding:3px 6px;color:#fbbf24;word-break:break-word;font-family:monospace;font-size:11px;" title="${_tplEsc(f.value)}">${valShown}</td>
                <td style="padding:3px 6px;color:#9ca3af;font-size:10px;">${_tplEsc(f.where)}</td>
            </tr>`;
        }).join('');

        const cList = spec.containers[selContainer] || [];
        const cRows = cList.map(item => {
            const st = item.written
                ? (item.empty && item.fallback ? `<span style="color:#93c5fd;font-size:10px;">ℹ Фолбэк: ${_tplEsc(item.fallback)}</span>`
                    : item.empty ? '<span style="color:#9ca3af;font-size:10px;">○ Пустая строка</span>'
                    : '<span style="color:#34d399;font-size:10px;font-weight:700;">✅ Запишется</span>')
                : '<span style="color:#fbbf24;font-size:10px;">⚠ Не пишется</span>';
            const val = item.val ? _tplEsc(item.val.length > 140 ? item.val.slice(0, 140) + '…' : item.val) : '<span style="color:#6b7280;">пусто</span>';
            return `<tr style="border-bottom:1px solid rgba(55,65,81,0.4);">
                <td style="padding:2px 6px;white-space:nowrap;font-family:monospace;color:#e5e7eb;">${_tplEsc(item.atom)}</td>
                <td style="padding:2px 6px;white-space:nowrap;">${st}</td>
                <td style="padding:2px 6px;color:#d1d5db;word-break:break-word;font-family:monospace;font-size:11px;">${val}</td>
            </tr>`;
        }).join('');

        const fmtBtn = (id, label) => {
            const active = selContainer === id;
            return `<button type="button" data-th-mfmt="${id}" style="padding:2px 8px;border-radius:6px;cursor:pointer;font-size:11px;font-weight:700;background:${active ? '#2563eb' : '#1f2937'};border:1px solid ${active ? '#60a5fa' : '#4b5563'};color:${active ? '#fff' : '#9ca3af'};">${label}${id === spec.activeContainer ? ' •' : ''}</button>`;
        };

        const injectBanner = mi.isGrok
            ? `<span style="color:#34d399;font-weight:700;">✅ Вшивание метаданных активно на grok.com</span> <span style="color:#9ca3af;">(текущий формат: <b style="color:#e5e7eb;">${_tplEsc(spec.ext.toUpperCase())}</b>)</span>`
            : `<span style="color:#fbbf24;font-weight:700;">ℹ️ Бинарное вшивание выполняется при скачивании с grok.com</span> <span style="color:#9ca3af;">(для ${_tplEsc(rootDomain)} показаны извлечённые со страницы поля, формат: <b style="color:#e5e7eb;">${_tplEsc(spec.ext.toUpperCase())}</b>)</span>`;

        wrap.innerHTML = `
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;padding:6px 8px;background:rgba(31,41,55,0.65);border:1px solid #374151;border-radius:6px;flex-wrap:wrap;">
              <div style="flex:1;min-width:220px;">${injectBanner}</div>
              <button type="button" data-th="meta-refresh" style="background:#1f2937;border:1px solid #4b5563;color:#93c5fd;border-radius:5px;padding:2px 8px;cursor:pointer;font-size:11px;">↻ Обновить</button>
            </div>
            <div style="color:#e5e7eb;font-weight:700;margin-bottom:4px;">📋 Поля метаданных (что заполнено vs пусто):</div>
            <table style="border-collapse:collapse;width:100%;margin-bottom:10px;">
              <thead><tr style="color:#6b7280;text-align:left;border-bottom:1px solid #374151;"><th style="padding:2px 6px;">Поле</th><th style="padding:2px 6px;">Статус</th><th style="padding:2px 6px;">Значение сейчас</th><th style="padding:2px 6px;">Куда пишется</th></tr></thead>
              <tbody>${fieldRows}</tbody>
            </table>
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;flex-wrap:wrap;">
              <span style="color:#e5e7eb;font-weight:700;">📦 Атомы / чанки формата:</span>
              ${fmtBtn('mp4', 'MP4 атомы')}
              ${fmtBtn('png', 'PNG tEXt')}
              ${fmtBtn('jpeg', 'JPEG COM+XMP')}
              ${fmtBtn('webp', 'WebP XMP')}
            </div>
            <table style="border-collapse:collapse;width:100%;">
              <thead><tr style="color:#6b7280;text-align:left;border-bottom:1px solid #374151;"><th style="padding:2px 6px;">Чанк / атом</th><th style="padding:2px 6px;">Запись</th><th style="padding:2px 6px;">Содержимое</th></tr></thead>
              <tbody>${cRows}</tbody>
            </table>`;

        const refBtn = wrap.querySelector('[data-th="meta-refresh"]');
        if (refBtn) {
            refBtn.onclick = () => {
                mossadTplPreviewContext().then(ctx => {
                    if (_tplHelp !== h) return;
                    h.ctx = ctx;
                    h.vars = _tplDraftVars(h);
                    _tplRenderMetadata();
                });
            };
        }
        wrap.querySelectorAll('[data-th-mfmt]').forEach(b => {
            b.onclick = () => {
                h.metaContainer = b.getAttribute('data-th-mfmt');
                _tplRenderMetadata();
            };
        });
    }

    /** v1.3.75: список meta-тегов и полей ld+json текущей страницы со значениями (клик — вставить тег). */
    function _tplRenderPageTags() {
        const h = _tplHelp;
        const el = h && h.page && h.page.querySelector('[data-th="pagelist"]');
        if (!el) return;
        const cat = mossadPageTagCatalog(document);
        const q = (k) => /--|\[\[|\[\d+\]/.test(k) ? `"${k}"` : k;
        const row = (tag, name, val) => `<tr data-th-ins="${_tplEsc(tag)}" title="Вставить ${_tplEsc(tag)}" style="cursor:pointer;"><td style="padding:1px 6px;white-space:nowrap;vertical-align:top;"><code data-th-ins="${_tplEsc(tag)}" title="Вставить ${_tplEsc(tag)}" style="cursor:pointer;color:#93c5fd;">${_tplEsc(name)}</code></td>` +
            `<td style="padding:1px 6px;color:#fbbf24;word-break:break-word;" title="${_tplEsc(val)}">${_tplEsc(val.length > 120 ? val.slice(0, 120) + '…' : val) || '<span style="color:#6b7280;">пусто</span>'}</td></tr>`;
        const tbl = (title, rows) => `<div style="color:#9ca3af;margin-top:4px;">${title}</div>` +
            (rows.length ? `<table style="border-collapse:collapse;width:100%;">${rows.join('')}</table>` : '<div style="color:#6b7280;">— нет на этой странице</div>');
        el.innerHTML = tbl('meta → {meta:…}', cat.meta.map(([n, v]) => row(`{meta:${q(n)}}`, n, v))) +
            tbl('ld+json → {ld:…}', cat.ld.map(([n, v]) => row(`{ld:${q(n)}}`, n, v)));
    }

    const MOSSAD_TPL_WIN_CSS = 'position:fixed;z-index:2147483646;background:rgba(17,24,39,0.97);border:1px solid #4b5563;border-radius:10px;' +
        'padding:10px 12px;box-shadow:0 10px 30px rgba(0,0,0,0.6);color:#e5e7eb;font:12px system-ui,-apple-system,sans-serif;box-sizing:border-box;overflow:auto;';

    /** v1.3.76: окно «Теги этой страницы» — рядом с окном «?» (справа, если влезает, иначе слева). */
    function _tplDockPage() {
        const h = _tplHelp;
        if (!h || !h.page || h.page.dataset.winRestored || h.page.dataset.winMoved) return; // v1.3.78: своё место — не двигаем
        try {
            const r = h.box.getBoundingClientRect(), vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
            const w = Math.min(460, Math.max(240, vw * 0.4));
            h.page.style.width = w + 'px';
            h.page.style.left = (r.right + 6 + w <= vw - 4 ? r.right + 6 : Math.max(4, r.left - w - 6)) + 'px';
            h.page.style.top = Math.max(4, Math.min(r.top, vh - 120)) + 'px';
            h.page.style.maxHeight = Math.max(160, Math.min(vh * 0.8, vh - Math.max(4, r.top) - 4)) + 'px';
        } catch (e) {}
    }

    function _tplTogglePage(force) {
        const h = _tplHelp;
        if (!h) return;
        const want = force == null ? !h.page : !!force;
        const btn = h.box.querySelector('[data-th="pagebtn"]');
        if (!want) {
            if (h.page) { h.page.remove(); h.page = null; }
            if (btn) btn.style.background = '#1f2937';
            return;
        }
        if (h.page) return;
        const pg = document.createElement('div');
        pg.id = 'mossad-tpl-page';
        pg.style.cssText = MOSSAD_TPL_WIN_CSS;
        pg.innerHTML = `
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <b style="flex:1;">📄 Теги этой страницы</b>
              <button data-th="pageclose" title="Закрыть" style="background:transparent;border:none;color:#9ca3af;cursor:pointer;font-size:14px;">✕</button>
            </div>
            <div style="color:#9ca3af;margin-bottom:4px;">meta и ld+json из кода страницы. Клик по строке — вставить тег в шаблон.</div>
            <div data-th="pagelist"></div>`;
        document.body.appendChild(pg);
        h.page = pg;
        mossadWinAttach(pg, 'tplpage', { handle: pg.firstElementChild }); // v1.3.78
        if (btn) btn.style.background = '#374151';
        pg.querySelector('[data-th="pageclose"]').onclick = () => _tplTogglePage(false);
        pg.addEventListener('click', h.onIns);
        _tplRenderPageTags();
        _tplDockPage();
    }

    function mossadCloseTplHelp(commit = false) {
        const h = _tplHelp;
        if (!h) return;
        if (commit && typeof h.commit === 'function') {
            h.commit();
        }
        _tplHelp = null;
        if (h.cleanup) h.cleanup();
        if (h.page) h.page.remove();
        h.box.remove();
    }
    window.mossadCloseTplHelp = mossadCloseTplHelp;

    /** Открыть/закрыть окно «?» для поля шаблона input (btn — кнопка «?», к ней прикладывается окно). */
    function mossadToggleTplHelp(btn, input) {
        if (_tplHelp && _tplHelp.input === input) { mossadCloseTplHelp(false); return; }
        mossadCloseTplHelp(false);
        if (!input) return;
        const initPinned = Array.isArray(config.filenameTemplatePinned) ? [...config.filenameTemplatePinned] : [];
        const draft = {
            tpl: String(input.value != null ? input.value : (config.filenameTemplate || '')),
            sep: mossadTplSep(),
            junk: typeof mossadJunkText === 'function' ? mossadJunkText() : '',
            dblMarkEnabled: config.dblMarkEnabled !== false,
            dblMiddle: (config.dblPosition || 'end') === 'middle',
            pinnedTags: initPinned,
        };
        const box = document.createElement('div');
        box.id = 'mossad-tpl-help';
        box.style.cssText = MOSSAD_TPL_WIN_CSS + 'width:min(920px,96vw);max-height:84vh;'; // v1.4.71: транзакционная модалка (без ✕, сохранение по ОК)
        box.innerHTML = `
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
              <b style="flex:1;" data-mossad-label="tplHelpTitle">${LH('tplHelpTitle')}</b>
              <span style="color:#6b7280;font-size:11px;">Удержание тега 0.5 с — закрепить 🔒</span>
            </div>
            <div data-th="tabs" style="display:flex;gap:6px;margin-bottom:8px;border-bottom:1px solid #374151;padding-bottom:6px;">
              <button type="button" data-th-tab="filename" style="padding:4px 12px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:700;background:#2563eb;border:1px solid #60a5fa;color:#fff;">📝 Имя файла</button>
              <button type="button" data-th-tab="metadata" style="padding:4px 12px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:700;background:#1f2937;border:1px solid #4b5563;color:#9ca3af;">🏷 Метаданные</button>
            </div>
            <div data-th-pane="filename">
            <div style="margin-bottom:6px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <span style="display:inline-flex;align-items:center;gap:6px;" title="Вставляется между тегами при клике (общий для всех сайтов). Пусто — без разделителя">
                <span style="color:#9ca3af;" data-mossad-label="tplSepLabel">${LH('tplSepLabel')}</span>
                <input data-th="sep" type="text" maxlength="8" style="width:46px;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:1px 4px;font-size:12px;">
              </span>
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;color:#e5e7eb;" title="Добавлять пометку DBL при скачивании дубликата">
                <input data-th="dbl-mark" type="checkbox" style="accent-color:#38bdf8;" ${draft.dblMarkEnabled ? 'checked' : ''}>
                <span>Дубли</span>
              </label>
              <label data-th="dbl-mid-lbl" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;color:#d1d5db;opacity:${draft.dblMarkEnabled ? '1' : '0.45'};" title="Помещать пометку дубликата в середину имени файла вместо конца">
                <input data-th="dbl-middle" type="checkbox" style="accent-color:#38bdf8;" ${draft.dblMiddle ? 'checked' : ''} ${draft.dblMarkEnabled ? '' : 'disabled'}>
                <span>в середину</span>
              </label>
            </div>
            <div style="margin-bottom:6px;display:flex;align-items:center;gap:5px;">
              <span style="color:#38bdf8;font-weight:bold;white-space:nowrap;">✏️ Шаблон:</span>
              <input data-th="tpl-edit" type="text" placeholder="например: {id8}-{domain}~{account}"
                style="flex:1;min-width:0;background:#111827;border:1px solid #38bdf8;border-radius:4px;color:#fff;padding:3px 8px;font-size:12px;font-family:monospace;outline:none;"
                title="Редактируйте шаблон здесь — изменения применятся после нажатия ОК">
              <button data-th="undo" type="button" title="Отменить (Ctrl+Z)" style="background:#1f2937;border:1px solid #374151;color:#93c5fd;border-radius:4px;padding:2px 7px;cursor:pointer;font-size:13px;line-height:1.2;">↶</button>
              <button data-th="redo" type="button" title="Вернуть (Ctrl+Y / Ctrl+Shift+Z)" style="background:#1f2937;border:1px solid #374151;color:#93c5fd;border-radius:4px;padding:2px 7px;cursor:pointer;font-size:13px;line-height:1.2;">↷</button>
              <button data-th="tpl-clear" type="button" title="Очистить незакреплённые теги" style="background:#1f2937;border:1px solid #374151;color:#9ca3af;border-radius:4px;padding:2px 7px;cursor:pointer;font-size:12px;line-height:1.2;">🧹</button>
            </div>
            <div style="margin-bottom:3px;"><span style="color:#9ca3af;" data-mossad-label="tplHelpNow">${LH('tplHelpNow')}</span>
              <code data-th="name" style="color:#34d399;font-weight:700;word-break:break-all;">…</code></div>
            <div data-th="name-dbl-row" style="margin-bottom:3px;"><span style="color:#9ca3af;">Дубль назовётся:</span>
              <code data-th="name-dbl" style="color:#fbbf24;font-weight:700;word-break:break-all;">…</code></div>
            <div style="margin-bottom:4px;color:#9ca3af;font-size:11px;">Подсветка тегов: <code data-th="tpl" style="word-break:break-all;"></code></div>
            <div data-th="autotail" style="margin-bottom:4px;display:flex;align-items:center;gap:5px;flex-wrap:wrap;pointer-events:none;user-select:none;"></div>
            <div data-th="lock-msg" style="display:none;color:#fca5a5;background:rgba(127,29,29,0.35);border:1px solid #ef4444;border-radius:6px;padding:3px 8px;margin-bottom:4px;font-size:11px;"></div>
            <div data-th="warn" style="display:none;color:#f87171;margin-bottom:4px;"></div>
            <div data-th="off" style="display:none;color:#fbbf24;margin-bottom:4px;">Галочка «Шаблон» выключена — сейчас файл сохранится с именем по умолчанию (без шаблона).</div>
            <table style="border-collapse:collapse;width:100%;margin-top:4px;table-layout:fixed;">
              <colgroup><col style="width:106px;"><col style="width:92px;"><col style="width:72px;"><col style="width:24%;"><col></colgroup>
              <thead><tr style="color:#6b7280;text-align:left;"><th style="padding:2px 6px;">Тег (удерж. = 🔒)</th><th style="padding:2px 4px;">Синонимы</th><th style="padding:2px 4px;">Длина N</th><th style="padding:2px 6px;">Сейчас</th><th style="padding:2px 6px;">Что это</th></tr></thead>
              <tbody data-th="tbody"></tbody>
            </table>
            <div style="margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <button data-th="pagebtn" title="Открыть рядом окно с meta-тегами и полями ld+json этой страницы" style="background:#1f2937;border:1px solid #4b5563;color:#e5e7eb;border-radius:6px;padding:2px 8px;cursor:pointer;font-size:12px;">📄 Теги этой страницы (meta, ld+json)</button>
            </div>
            <details data-th="howto" style="margin-top:8px;padding-top:6px;border-top:1px solid #374151;">
            <summary style="cursor:pointer;color:#e5e7eb;font-weight:700;">❔ Как пользоваться (модификаторы --, [[ ]], [ ], теги meta / ld / css / re)</summary>
            <div style="margin-top:6px;color:#9ca3af;line-height:1.4;">
              {тег} — целиком; {тегN} или {тег[N]} — первые N символов (например {id8}, {desc[40]}).
              Регистр не важен. Неизвестный тег в имени файла пропадает. Расширение (.mp4 / .jpg) добавляется само,
              если имя на него не оканчивается. Пустые теги убирают лишние «-», «_», «~». Клик по тегу — вставить в шаблон; долгое нажатие (0.5 с) — закрепить тег красным.
            </div>
            ${MOSSAD_TPL_HELP_MODS}
            </details>
            <div style="margin-top:6px;display:flex;align-items:center;gap:6px;" title="Через запятую. Убираются из {title} и {desc} всегда, без правки шаблона (без учёта регистра). Текст с запятой или пробелами по краям — в кавычках: &quot; - Brave&quot;. Свой список у каждого сайта">
              <span style="color:#9ca3af;white-space:nowrap;">Минус-слова сайта ${_tplEsc(rootDomain)} (title, desc):</span>
              <input data-th="junk" type="text" placeholder="Watch Online, &quot; - Brave&quot;" style="flex:1;min-width:0;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:1px 4px;font-size:12px;">
            </div>
            </div>
            <div data-th-pane="metadata" style="display:none;">
              <div data-th="meta-body">Загрузка предпросмотра метаданных…</div>
            </div>
            <div style="margin-top:10px;padding-top:8px;border-top:1px solid #374151;display:flex;align-items:center;justify-content:flex-end;gap:8px;">
              <button data-th="cancel" type="button" title="Закрыть без сохранения изменений (Esc)" style="background:#1f2937;border:1px solid #4b5563;color:#d1d5db;border-radius:6px;padding:6px 14px;cursor:pointer;font-size:12px;font-weight:600;">Отмена</button>
              <button data-th="ok" type="button" title="Применить и сохранить изменения" style="background:linear-gradient(135deg,#059669,#10b981);border:1px solid #34d399;color:#ffffff;border-radius:6px;padding:7px 24px;min-width:120px;cursor:pointer;font-size:13px;font-weight:700;box-shadow:0 2px 10px rgba(16,185,129,0.35);">ОК</button>
            </div>`;
        document.body.appendChild(box);
        // Позиция: под кнопкой, в пределах экрана
        try {
            const r = (btn || input).getBoundingClientRect();
            const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
            box.style.left = Math.max(4, Math.min(r.left, vw - Math.min(640, vw * 0.96) - 4)) + 'px';
            if (r.bottom + 300 > vh && r.top > 300) box.style.bottom = Math.max(4, vh - r.top + 4) + 'px';
            else box.style.top = Math.max(4, r.bottom + 4) + 'px';
        } catch (e) {}

        const tplEdit = box.querySelector('[data-th="tpl-edit"]');
        const undoBtn = box.querySelector('[data-th="undo"]');
        const redoBtn = box.querySelector('[data-th="redo"]');
        const lockMsgEl = box.querySelector('[data-th="lock-msg"]');
        let lockMsgTimer = null;
        const showLockMsg = (txt) => {
            if (!lockMsgEl) return;
            lockMsgEl.textContent = txt;
            lockMsgEl.style.display = 'block';
            clearTimeout(lockMsgTimer);
            lockMsgTimer = setTimeout(() => { if (lockMsgEl) lockMsgEl.style.display = 'none'; }, 3200);
        };

        const undoStack = [draft.tpl];
        let undoIdx = 0;
        const syncUndoButtons = () => {
            if (undoBtn) {
                const dis = undoIdx <= 0;
                undoBtn.disabled = dis;
                undoBtn.style.opacity = dis ? '0.35' : '1';
                undoBtn.style.cursor = dis ? 'default' : 'pointer';
            }
            if (redoBtn) {
                const dis = undoIdx >= undoStack.length - 1;
                redoBtn.disabled = dis;
                redoBtn.style.opacity = dis ? '0.35' : '1';
                redoBtn.style.cursor = dis ? 'default' : 'pointer';
            }
        };

        const ensureLockedPresent = (val) => {
            const missing = _tplMissingPinned(val, draft.pinnedTags);
            if (!missing.length) return val;
            let res = val;
            for (const tk of missing) {
                const ins = mossadTplInsertText(res, `{${tk}}`, draft.sep, '');
                res += ins;
            }
            return res;
        };

        const applyDraftTpl = (nextVal, opts = {}) => {
            const candidate = String(nextVal == null ? '' : nextVal);
            if (!opts.allowMissingPinned) {
                const missing = _tplMissingPinned(candidate, draft.pinnedTags);
                if (missing.length) {
                    if (tplEdit) tplEdit.value = draft.tpl;
                    showLockMsg(`🔒 Нельзя удалить закреплённый тег: ${missing.map(k => `{${k}}`).join(', ')} (удерживайте 0.5 с в таблице, чтобы снять защиту)`);
                    return false;
                }
            }
            draft.tpl = candidate;
            if (tplEdit && tplEdit.value !== draft.tpl) tplEdit.value = draft.tpl;
            if (opts.recordUndo !== false && undoStack[undoIdx] !== draft.tpl) {
                undoStack.splice(undoIdx + 1);
                undoStack.push(draft.tpl);
                if (undoStack.length > 80) undoStack.shift();
                undoIdx = undoStack.length - 1;
            }
            _tplRenderDynamic();
            return true;
        };

        const doUndo = () => {
            if (undoIdx <= 0) return;
            undoIdx--;
            const restored = ensureLockedPresent(undoStack[undoIdx]);
            applyDraftTpl(restored, { recordUndo: false, allowMissingPinned: true });
        };
        const doRedo = () => {
            if (undoIdx >= undoStack.length - 1) return;
            undoIdx++;
            const restored = ensureLockedPresent(undoStack[undoIdx]);
            applyDraftTpl(restored, { recordUndo: false, allowMissingPinned: true });
        };

        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation();
                mossadCloseTplHelp(false);
                return;
            }
            if ((e.ctrlKey || e.metaKey) && !e.altKey) {
                const ae = document.activeElement;
                if (ae && ae !== tplEdit && (ae === sepIn || ae === junkIn)) return;
                const k = (e.key || '').toLowerCase();
                if (k === 'z' && !e.shiftKey) {
                    e.preventDefault(); e.stopPropagation();
                    doUndo();
                } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
                    e.preventDefault(); e.stopPropagation();
                    doRedo();
                }
            }
        };
        const onDown = (e) => {
            const t = e.target;
            if (box.contains(t) || t === btn || t === input || (mine.page && mine.page.contains(t))) return;
            mossadCloseTplHelp(false);
        };
        window.addEventListener('keydown', onKey, true);
        document.addEventListener('pointerdown', onDown, true);

        const mine = _tplHelp = {
            box, input, btn, page: null, ctx: null, vars: null, draft,
            syncUndoButtons,
            onIns: null,
            commit: () => {
                mossadSaveSiteTemplate(draft.tpl);
                mossadSetTplSep(draft.sep);
                mossadSetJunkText(draft.junk);
                Settings.set('filenameTemplatePinned', [...draft.pinnedTags]);
                Settings.set('dblMarkEnabled', Boolean(draft.dblMarkEnabled));
                Settings.set('dblPosition', draft.dblMiddle ? 'middle' : 'end');
                input.value = draft.tpl;
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
                const gJunk = document.getElementById('mossad-gen-junk');
                if (gJunk) gJunk.value = draft.junk;
                const gDblM = document.getElementById('mossad-gen-dbl-mark');
                if (gDblM) gDblM.checked = Boolean(draft.dblMarkEnabled);
                const gDblMid = document.getElementById('mossad-gen-dbl-middle');
                if (gDblMid) {
                    gDblMid.checked = Boolean(draft.dblMiddle);
                    gDblMid.disabled = !draft.dblMarkEnabled;
                }
                const gDblMidLbl = document.getElementById('mossad-gen-dbl-mid-lbl');
                if (gDblMidLbl) gDblMidLbl.style.opacity = draft.dblMarkEnabled ? '1' : '0.45';
            },
            cleanup: () => {
                clearTimeout(lockMsgTimer);
                window.removeEventListener('keydown', onKey, true);
                document.removeEventListener('pointerdown', onDown, true);
            }
        };
        mossadWinAttach(box, 'tplhelp', { handle: box.firstElementChild, onGeom: () => _tplDockPage() });

        const sepIn = box.querySelector('[data-th="sep"]');
        sepIn.value = draft.sep;
        sepIn.oninput = () => { draft.sep = String(sepIn.value || '').slice(0, 8); };

        const dblMarkCb = box.querySelector('[data-th="dbl-mark"]');
        const dblMidCb = box.querySelector('[data-th="dbl-middle"]');
        if (dblMarkCb) {
            dblMarkCb.onchange = () => {
                draft.dblMarkEnabled = Boolean(dblMarkCb.checked);
                _tplRenderDynamic();
            };
        }
        if (dblMidCb) {
            dblMidCb.onchange = () => {
                draft.dblMiddle = Boolean(dblMidCb.checked);
                _tplRenderDynamic();
            };
        }

        box.querySelector('[data-th="pagebtn"]').onclick = (e) => { e.preventDefault(); _tplTogglePage(); };
        const junkIn = box.querySelector('[data-th="junk"]');
        junkIn.value = draft.junk;
        junkIn.oninput = () => {
            draft.junk = junkIn.value;
            if (mine.ctx) { mine.vars = _tplDraftVars(mine); _tplRenderTable(); _tplRenderDynamic(); }
        };

        if (undoBtn) undoBtn.onclick = (e) => { e.preventDefault(); doUndo(); tplEdit && tplEdit.focus(); };
        if (redoBtn) redoBtn.onclick = (e) => { e.preventDefault(); doRedo(); tplEdit && tplEdit.focus(); };

        const tplClear = box.querySelector('[data-th="tpl-clear"]');
        if (tplEdit) {
            tplEdit.value = draft.tpl;
            tplEdit.oninput = () => applyDraftTpl(tplEdit.value);
            if (tplClear) {
                tplClear.onclick = () => {
                    if (draft.pinnedTags.length) {
                        const kept = draft.pinnedTags.map(k => `{${k}}`).join(draft.sep || '~');
                        applyDraftTpl(kept, { allowMissingPinned: true });
                        showLockMsg('🔒 Незакреплённые теги удалены; закреплённые красные теги сохранены');
                    } else {
                        applyDraftTpl('');
                    }
                    tplEdit.focus();
                };
            }
        }

        box.querySelector('[data-th="cancel"]').onclick = () => mossadCloseTplHelp(false);
        box.querySelector('[data-th="ok"]').onclick = () => mossadCloseTplHelp(true);

        let _suppressClickUntil = 0;
        let _holdTimer = null;
        let _holdTarget = null;
        let _holdXY = null;
        const togglePinTag = (tagKey) => {
            const k = String(tagKey || '').toLowerCase();
            if (!k) return;
            const i = draft.pinnedTags.indexOf(k);
            if (i >= 0) {
                draft.pinnedTags.splice(i, 1);
                showLockMsg(`🔓 Тег {${k}} откреплён`);
            } else {
                draft.pinnedTags.push(k);
                const baseVal = draft.tpl.trim() ? draft.tpl : ((input.placeholder || getDefaultFilenameTemplate()));
                if (_tplMissingPinned(baseVal, [k]).length) {
                    const text = mossadTplInsertText(baseVal, `{${k}}`, draft.sep, '');
                    applyDraftTpl(baseVal + text, { allowMissingPinned: true });
                }
                showLockMsg(`🔒 Тег {${k}} закреплён (красный — нельзя удалить)`);
            }
            _tplRenderTable();
            _tplRenderDynamic();
        };

        const cancelHold = () => {
            if (_holdTimer) { clearTimeout(_holdTimer); _holdTimer = null; }
            _holdTarget = null;
            _holdXY = null;
        };
        const startHold = (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            const tagEl = e.target && e.target.closest && e.target.closest('[data-th-tag]');
            if (!tagEl) return;
            cancelHold();
            _holdTarget = tagEl.getAttribute('data-th-tag');
            _holdXY = { x: e.clientX || 0, y: e.clientY || 0 };
            _holdTimer = setTimeout(() => {
                const k = _holdTarget;
                _holdTimer = null;
                _holdTarget = null;
                _suppressClickUntil = Date.now() + 450;
                togglePinTag(k);
            }, 450);
        };
        const tbodyEl = box.querySelector('[data-th="tbody"]');
        if (tbodyEl) {
            tbodyEl.addEventListener('pointerdown', startHold);
            tbodyEl.addEventListener('pointerup', cancelHold);
            tbodyEl.addEventListener('pointercancel', cancelHold);
            tbodyEl.addEventListener('pointerleave', cancelHold);
            tbodyEl.addEventListener('pointermove', (e) => {
                if (!_holdXY) return;
                if (Math.hypot((e.clientX || 0) - _holdXY.x, (e.clientY || 0) - _holdXY.y) > 8) cancelHold();
            });
            // Fallback для сред без PointerEvent (напр. синтетический mousedown)
            tbodyEl.addEventListener('mousedown', (e) => { if (!_holdTimer) startHold(e); });
            tbodyEl.addEventListener('mouseup', cancelHold);
            tbodyEl.addEventListener('mouseleave', cancelHold);
        }

        mine.onIns = (e) => {
            if (Date.now() < _suppressClickUntil) {
                e.preventDefault(); e.stopPropagation();
                return;
            }
            const ins = e.target.closest && e.target.closest('[data-th-ins]');
            if (!ins) return;
            const target = tplEdit;
            const cur = draft.tpl;
            const s0 = target && target.selectionStart != null ? target.selectionStart : cur.length;
            const s1 = target && target.selectionEnd != null ? target.selectionEnd : cur.length;
            const prefix = cur.slice(0, s0);
            const suffix = cur.slice(s1);
            const text = mossadTplInsertText(prefix, ins.getAttribute('data-th-ins'), draft.sep, suffix);
            const next = prefix + text + suffix;
            if (applyDraftTpl(next) && target) {
                const pos = prefix.length + text.length;
                try { target.setSelectionRange(pos, pos); } catch (err) {}
                target.focus();
            }
        };
        box.addEventListener('click', mine.onIns);
        mine.togglePinTag = togglePinTag; // для программных тестов

        const tabBtns = box.querySelectorAll('[data-th-tab]');
        const tabPanes = box.querySelectorAll('[data-th-pane]');
        const setActiveTab = (tabName) => {
            mine.activeTab = tabName;
            tabBtns.forEach(b => {
                const on = b.getAttribute('data-th-tab') === tabName;
                b.style.background = on ? '#2563eb' : '#1f2937';
                b.style.borderColor = on ? '#60a5fa' : '#4b5563';
                b.style.color = on ? '#ffffff' : '#9ca3af';
            });
            tabPanes.forEach(p => {
                p.style.display = p.getAttribute('data-th-pane') === tabName ? 'block' : 'none';
            });
            if (tabName === 'metadata') _tplRenderMetadata();
        };
        tabBtns.forEach(b => {
            b.onclick = (e) => {
                e.preventDefault();
                setActiveTab(b.getAttribute('data-th-tab'));
            };
        });
        mine.setActiveTab = setActiveTab;

        _tplRenderTable();
        _tplRenderDynamic();
        _tplRenderMetadata();
        mossadTplPreviewContext().then(ctx => {
            if (_tplHelp !== mine) return; // окно уже закрыто/переоткрыто
            mine.ctx = ctx;
            mine.vars = _tplDraftVars(mine);
            _tplRenderTable();
            _tplRenderDynamic();
            _tplRenderMetadata();
        });
    }
    window.mossadToggleTplHelp = mossadToggleTplHelp;

    /** Подключить кнопки «?» (class mossad-tpl-help-btn, data-for = id поля шаблона) внутри root. */
    function mossadWireTplHelp(root) {
        (root || document).querySelectorAll('.mossad-tpl-help-btn').forEach(b => {
            b.onclick = (e) => {
                e.preventDefault(); e.stopPropagation();
                mossadToggleTplHelp(b, document.getElementById(b.dataset.for));
            };
        });
    }
    window.mossadWireTplHelp = mossadWireTplHelp;
    const MOSSAD_TPL_HELP_BTN_CSS = 'background:#1f2937;border:1px solid #4b5563;color:#fbbf24;border-radius:50%;width:18px;height:18px;padding:0;cursor:pointer;font-size:11px;font-weight:700;line-height:16px;flex:none;';

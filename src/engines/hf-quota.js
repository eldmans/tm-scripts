    // ============================================
    // HUGGING FACE QUOTA & CREDITS DISPLAY (v1.4.65)
    // - Отображает только израсходованные минуты ZeroGPU и остаток $ credits.
    // - Одно-вкладочный лидер (Single-Reader): считывает ровно 1 вкладка,
    //   остальные получают данные через GM_addValueChangeListener без нагрузки.
    // - Приоритет у huggingface.co/settings/billing; при закрытии лидера
    //   эстафета автоматически передаётся другой открытой вкладке.
    // - Опциональный мост в локальный I2ANY (http://127.0.0.1:7860/api/hf_quota_push).
    // ============================================

    const HF_QUOTA_DATA_GM_KEY = 'mossad_hf_quota_data_v1';
    const HF_QUOTA_LEADER_GM_KEY = 'mossad_hf_quota_leader_v1';
    const HF_QUOTA_LEADER_TTL_MS = 22000;
    const HF_I2ANY_PUSH_URL = 'http://127.0.0.1:7860/api/hf_quota_push';

    const _hfTabId = 'hf_' + Math.random().toString(36).slice(2, 8) + '_' + Date.now().toString(36);
    let _cachedHfQuota = null;
    let _hfQuotaPillEl = null;
    let _hfPollTimer = null;
    let _hfStandbyTimer = null;
    let _hfLastI2AnyPushAt = 0;
    let _hfLastI2AnyHash = '';
    let _hfI2AnyBackoffUntil = 0;
    let _hfFetchInFlight = false;

    const _hfEsc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    function isHfQuotaHost() {
        if (window.top !== window.self) return false;
        const h = (typeof hostname === 'string' ? hostname : location.hostname || '').toLowerCase();
        return h.includes('huggingface.co') || h.includes('hf.space');
    }

    function isHfBillingPage() {
        const h = (typeof hostname === 'string' ? hostname : location.hostname || '').toLowerCase();
        return h.includes('huggingface.co') && /^\/settings\/billing(?:\/|$)/i.test(location.pathname || '');
    }

    function _hfReadGmJson(key) {
        try {
            if (typeof GM_getValue === 'function') {
                const raw = GM_getValue(key, null);
                if (!raw) return null;
                return typeof raw === 'string' ? JSON.parse(raw) : raw;
            }
        } catch (_) {}
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        } catch (_) {}
        return null;
    }

    function _hfWriteGmJson(key, val) {
        const str = val ? JSON.stringify(val) : '';
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue(key, str);
            }
        } catch (_) {}
        try {
            if (str) localStorage.setItem(key, str);
            else localStorage.removeItem(key);
        } catch (_) {}
    }

    function _hfIsQuotaUiActive() {
        if (!isHfQuotaHost()) return false;
        if (typeof config !== 'undefined' && config && config.hfQuotaEnabled === false) return false;
        if (typeof mossadGetPillsHidden === 'function' && mossadGetPillsHidden()) return false;
        if (window._mossadPaused) return false;
        return true;
    }

    function _hfReadLeader() {
        const l = _hfReadGmJson(HF_QUOTA_LEADER_GM_KEY);
        if (!l || typeof l !== 'object' || !l.tabId) return null;
        return l;
    }

    function _hfIsLeaderAlive(leader) {
        if (!leader || !leader.tabId) return false;
        return (Date.now() - (Number(leader.heartbeatAt) || 0)) < HF_QUOTA_LEADER_TTL_MS;
    }

    function hfIsThisTabLeader() {
        const l = _hfReadLeader();
        return Boolean(l && l.tabId === _hfTabId && _hfIsLeaderAlive(l));
    }

    function _hfCanThisTabRead() {
        if (!_hfIsQuotaUiActive()) return false;
        if (isHfBillingPage()) return true;
        return !(typeof config !== 'undefined' && config && config.hfQuotaApiFallback === false);
    }

    function _hfClaimLeadership(manual = false) {
        if (!_hfCanThisTabRead()) return false;
        const now = Date.now();
        const next = {
            tabId: _hfTabId,
            isBilling: isHfBillingPage(),
            url: location.href.slice(0, 160),
            claimedAt: now,
            heartbeatAt: now,
            manual: Boolean(manual),
        };
        _hfWriteGmJson(HF_QUOTA_LEADER_GM_KEY, next);
        return true;
    }

    function _hfRefreshLeaderHeartbeat() {
        const cur = _hfReadLeader();
        if (!cur || cur.tabId !== _hfTabId) return;
        cur.heartbeatAt = Date.now();
        cur.isBilling = isHfBillingPage();
        cur.url = location.href.slice(0, 160);
        _hfWriteGmJson(HF_QUOTA_LEADER_GM_KEY, cur);
    }

    function _hfReleaseLeadershipIfMine() {
        const cur = _hfReadLeader();
        if (cur && cur.tabId === _hfTabId) {
            _hfWriteGmJson(HF_QUOTA_LEADER_GM_KEY, null);
        }
    }

    function _hfShouldTakeOverLeadership() {
        if (!_hfCanThisTabRead()) return false;
        const cur = _hfReadLeader();
        const alive = _hfIsLeaderAlive(cur);
        if (!alive) return true;
        if (cur.tabId === _hfTabId) return true;
        // Вкладка биллинга автоматически забирает роль у не-биллинг вкладки (если та не выбрана вручную)
        if (isHfBillingPage() && !cur.isBilling && !cur.manual) return true;
        return false;
    }

    function _hfParseNum(str) {
        if (str == null) return null;
        const clean = String(str).replace(/[\s,]+/g, '').replace(/[^\d.-]/g, '');
        if (!clean) return null;
        const n = Number(clean);
        return Number.isFinite(n) ? n : null;
    }

    function _hfExtractJsonProps(doc) {
        const out = { usedSec: null, baseSec: null, remainingSec: null, overquotaSec: null, creditsUsd: null, resetsAt: null, user: null };
        if (!doc || !doc.querySelectorAll) return out;

        const walkObj = (obj, depth = 0) => {
            if (!obj || typeof obj !== 'object' || depth > 5) return;
            if (Array.isArray(obj)) {
                for (let i = 0; i < Math.min(obj.length, 30); i++) walkObj(obj[i], depth + 1);
                return;
            }
            for (const [k, v] of Object.entries(obj)) {
                const kl = k.toLowerCase();
                if (typeof v === 'number' && Number.isFinite(v)) {
                    if (out.creditsUsd == null && (kl === 'prepaidcredits' || kl === 'remainingcredits' || kl === 'availablecredits' || kl === 'creditbalance' || kl === 'credits')) {
                        out.creditsUsd = v;
                    } else if (out.creditsUsd == null && (kl === 'creditscents' || kl === 'balancecents' || kl === 'prepaidcreditscents')) {
                        out.creditsUsd = v / 100;
                    } else if (out.baseSec == null && (kl === 'zerogpubase' || kl === 'quotabase')) {
                        out.baseSec = v;
                    } else if (out.remainingSec == null && (kl === 'zerogpucurrent' || kl === 'quotacurrent' || kl === 'quotaremaining')) {
                        out.remainingSec = v;
                    } else if (out.overquotaSec == null && kl === 'overquotaused') {
                        out.overquotaSec = v;
                    }
                } else if (typeof v === 'string') {
                    if (!out.user && (kl === 'username' || kl === 'user') && v.length < 60) {
                        out.user = v;
                    }
                } else if (v && typeof v === 'object') {
                    if (kl.includes('zerogpu') || kl === 'quota') {
                        if (typeof v.base === 'number') out.baseSec = v.base;
                        if (typeof v.current === 'number') out.remainingSec = v.current;
                        if (typeof v.overquotaUsed === 'number') out.overquotaSec = v.overquotaUsed;
                        if (typeof v.resetsAt === 'string') out.resetsAt = v.resetsAt;
                    }
                    walkObj(v, depth + 1);
                }
            }
        };

        try {
            const propEls = doc.querySelectorAll('[data-props]');
            for (const el of propEls) {
                const raw = el.getAttribute('data-props');
                if (!raw || raw.length > 100000) continue;
                try { walkObj(JSON.parse(raw)); } catch (_) {}
            }
            const scripts = doc.querySelectorAll('script[type="application/json"]');
            for (const sc of scripts) {
                const raw = sc.textContent || '';
                if (!raw || raw.length > 100000) continue;
                try { walkObj(JSON.parse(raw)); } catch (_) {}
            }
        } catch (_) {}
        return out;
    }

    function parseHfBillingFromDoc(doc) {
        const res = _hfExtractJsonProps(doc);
        if (!doc || !doc.body) return res;

        // 1. Поиск блока ZeroGPU в DOM
        try {
            const candidates = Array.from(doc.querySelectorAll('section, article, div, tr, li'))
                .filter(el => {
                    if (!el || el.closest('nav, header, footer')) return false;
                    const txt = el.textContent || '';
                    return txt.length > 10 && txt.length < 1200 && /zero\s*gpu/i.test(txt);
                })
                .sort((a, b) => (a.textContent || '').length - (b.textContent || '').length);

            for (const el of candidates) {
                const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
                // Формат "12m 30s / 25m" или "12.5 / 40 min" или "Used 12 min of 40 min"
                const slashMatch = txt.match(/(\d+(?:[.,]\d+)?)\s*(?:m|min|mins|minutes?|мин)\s*(?:\/\s*|of\s+|из\s+)(\d+(?:[.,]\d+)?)\s*(?:m|min|mins|minutes?|мин)/i);
                if (slashMatch) {
                    const firstMin = parseFloat(slashMatch[1].replace(',', '.'));
                    const totalMin = parseFloat(slashMatch[2].replace(',', '.'));
                    if (Number.isFinite(firstMin) && Number.isFinite(totalMin) && totalMin > 0) {
                        const before = txt.slice(Math.max(0, slashMatch.index - 25), slashMatch.index + slashMatch[0].length + 25).toLowerCase();
                        if (/\b(?:left|remaining|осталось)\b/.test(before)) {
                            res.baseSec = Math.round(totalMin * 60);
                            res.remainingSec = Math.round(firstMin * 60);
                            res.usedSec = Math.max(0, res.baseSec - res.remainingSec);
                        } else {
                            res.baseSec = Math.round(totalMin * 60);
                            res.usedSec = Math.round(firstMin * 60);
                            res.remainingSec = Math.max(0, res.baseSec - res.usedSec);
                        }
                        break;
                    }
                }
                const mmssMatch = txt.match(/(\d+)\s*m(?:in)?\s*(\d+)\s*s(?:ec)?\s*(?:\/\s*|of\s+)(\d+)\s*m/i);
                if (mmssMatch) {
                    const sec = parseInt(mmssMatch[1], 10) * 60 + parseInt(mmssMatch[2], 10);
                    const base = parseInt(mmssMatch[3], 10) * 60;
                    const after = txt.slice(mmssMatch.index, mmssMatch.index + mmssMatch[0].length + 20).toLowerCase();
                    res.baseSec = base;
                    if (/\b(?:left|remaining|осталось)\b/.test(after)) {
                        res.remainingSec = sec;
                        res.usedSec = Math.max(0, base - sec);
                    } else {
                        res.usedSec = sec;
                        res.remainingSec = Math.max(0, base - sec);
                    }
                    break;
                }
            }
        } catch (_) {}

        // 2. Поиск блока Credits ($) в DOM
        if (res.creditsUsd == null) {
            try {
                const creditBlocks = Array.from(doc.querySelectorAll('section, article, div, tr, li'))
                    .filter(el => {
                        if (!el || el.closest('nav, header, footer')) return false;
                        const txt = el.textContent || '';
                        return txt.length > 5 && txt.length < 900 && /\b(?:credits?|prepaid|compute\s+credits?|credit\s+balance)\b/i.test(txt);
                    })
                    .sort((a, b) => (a.textContent || '').length - (b.textContent || '').length);

                for (const el of creditBlocks) {
                    // Убираем кнопки (Add $10 / Buy credits) и тарифы ($9/month, $1/10 min)
                    const clone = el.cloneNode(true);
                    clone.querySelectorAll('button, a, select, input').forEach(n => n.remove());
                    const cleaned = (clone.textContent || '')
                        .replace(/\$\s*\d+(?:[.,]\d+)?\s*\/\s*(?:mo|month|yr|year|min|10\s*min|hour|hr)\b/gi, '')
                        .replace(/\b(?:per\s+10\s*min|per\s+month|monthly|subscription|pro\s+plan)\b[^.;\n]{0,30}/gi, '');
                    const dollarMatches = Array.from(cleaned.matchAll(/\$\s*(\d{1,6}(?:[.,]\d{1,2})?)|(\d{1,6}(?:[.,]\d{1,2})?)\s*USD\b/gi));
                    if (dollarMatches.length) {
                        // Если рядом есть "remaining" / "available" / "balance", отдаём приоритет ему
                        let picked = null;
                        for (const m of dollarMatches) {
                            const ctx = cleaned.slice(Math.max(0, m.index - 35), m.index + m[0].length + 35).toLowerCase();
                            const val = parseFloat((m[1] || m[2]).replace(',', '.'));
                            if (!Number.isFinite(val)) continue;
                            if (/\b(?:remaining|available|balance|left|current|осталось|баланс)\b/.test(ctx)) {
                                picked = val;
                                break;
                            }
                            if (picked == null) picked = val;
                        }
                        if (picked != null) {
                            res.creditsUsd = picked;
                            break;
                        }
                    }
                }
            } catch (_) {}
        }

        if (res.usedSec == null && res.baseSec != null && res.remainingSec != null) {
            res.usedSec = Math.max(0, res.baseSec - res.remainingSec) + (res.overquotaSec || 0);
        }
        return res;
    }

    async function _hfFetchZeroGpuApi() {
        const url = 'https://huggingface.co/api/spaces/zero-gpu/quota';
        const h = (typeof hostname === 'string' ? hostname : location.hostname || '').toLowerCase();
        // Same-origin fetch на huggingface.co, иначе GM_xmlhttpRequest с куками браузера
        if (h.includes('huggingface.co')) {
            const r = await fetch(url, { credentials: 'include', cache: 'no-store' });
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return await r.json();
        }
        if (typeof GM_xmlhttpRequest === 'function') {
            return await new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url,
                    timeout: 6000,
                    onload: (res) => {
                        if (res.status >= 200 && res.status < 300) {
                            try { resolve(JSON.parse(res.responseText)); }
                            catch (e) { reject(e); }
                        } else {
                            reject(new Error('HTTP ' + res.status));
                        }
                    },
                    onerror: () => reject(new Error('network error')),
                    ontimeout: () => reject(new Error('timeout')),
                });
            });
        }
        return null;
    }

    async function _hfFetchBillingHtmlDoc() {
        const res = await fetch('https://huggingface.co/settings/billing', { credentials: 'include', cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const html = await res.text();
        return new DOMParser().parseFromString(html, 'text/html');
    }

    function _hfPushToI2Any(data) {
        if (!data || (typeof config !== 'undefined' && config && config.hfQuotaPushToI2Any === false)) return;
        if (typeof GM_xmlhttpRequest !== 'function') return;
        const now = Date.now();
        if (now < _hfI2AnyBackoffUntil) return;
        const hash = `${data.usedSec}|${data.baseSec}|${data.creditsUsd}|${data.overquotaSec}`;
        if (hash === _hfLastI2AnyHash && (now - _hfLastI2AnyPushAt) < 20000) return;

        _hfLastI2AnyHash = hash;
        _hfLastI2AnyPushAt = now;
        try {
            GM_xmlhttpRequest({
                method: 'POST',
                url: HF_I2ANY_PUSH_URL,
                headers: { 'Content-Type': 'application/json' },
                data: JSON.stringify(data),
                timeout: 1500,
                onload: (r) => {
                    if (r.status >= 200 && r.status < 300) {
                        _hfI2AnyBackoffUntil = 0;
                    } else {
                        _hfI2AnyBackoffUntil = Date.now() + 30000;
                    }
                },
                onerror: () => { _hfI2AnyBackoffUntil = Date.now() + 45000; },
                ontimeout: () => { _hfI2AnyBackoffUntil = Date.now() + 45000; },
            });
        } catch (_) {}
    }

    function _hfRememberQuota(nextData) {
        if (!nextData || typeof nextData !== 'object') return;
        const prev = _cachedHfQuota || _hfReadGmJson(HF_QUOTA_DATA_GM_KEY) || {};
        const merged = {
            usedSec: nextData.usedSec != null ? nextData.usedSec : (prev.usedSec ?? null),
            baseSec: nextData.baseSec != null ? nextData.baseSec : (prev.baseSec ?? null),
            remainingSec: nextData.remainingSec != null ? nextData.remainingSec : (prev.remainingSec ?? null),
            overquotaSec: nextData.overquotaSec != null ? nextData.overquotaSec : (prev.overquotaSec ?? 0),
            creditsUsd: nextData.creditsUsd != null ? nextData.creditsUsd : (prev.creditsUsd ?? null),
            creditsUpdatedAt: nextData.creditsUsd != null ? Date.now() : (prev.creditsUpdatedAt ?? null),
            resetsAt: nextData.resetsAt || prev.resetsAt || null,
            user: nextData.user || prev.user || null,
            source: nextData.source || prev.source || 'api',
            updatedAt: Date.now(),
            readerTabId: _hfTabId,
        };
        _cachedHfQuota = merged;
        _hfWriteGmJson(HF_QUOTA_DATA_GM_KEY, merged);
        updateHfQuotaPill();
        _hfPushToI2Any(merged);
    }

    async function hfFetchQuotaOnce(options = {}) {
        if (!isHfQuotaHost()) return _cachedHfQuota;
        if (_hfFetchInFlight) return _cachedHfQuota;
        const forceBillingFetch = Boolean(options.fetchBillingHtml);
        const allowNonBilling = Boolean(options.force);

        if (!isHfBillingPage() && !allowNonBilling && config && config.hfQuotaApiFallback === false) {
            return _cachedHfQuota;
        }

        _hfFetchInFlight = true;
        try {
            let parsedDom = null;
            if (isHfBillingPage()) {
                if (forceBillingFetch) {
                    try {
                        const doc = await _hfFetchBillingHtmlDoc();
                        parsedDom = parseHfBillingFromDoc(doc);
                    } catch (_) {
                        parsedDom = parseHfBillingFromDoc(document);
                    }
                } else {
                    parsedDom = parseHfBillingFromDoc(document);
                }
            }

            let apiData = null;
            try {
                apiData = await _hfFetchZeroGpuApi();
            } catch (_) {}

            const out = {
                usedSec: parsedDom ? parsedDom.usedSec : null,
                baseSec: parsedDom ? parsedDom.baseSec : null,
                remainingSec: parsedDom ? parsedDom.remainingSec : null,
                overquotaSec: parsedDom ? (parsedDom.overquotaSec || 0) : 0,
                creditsUsd: parsedDom ? parsedDom.creditsUsd : null,
                resetsAt: parsedDom ? parsedDom.resetsAt : null,
                user: parsedDom ? parsedDom.user : null,
                source: isHfBillingPage() ? (forceBillingFetch ? 'billing-fetch' : 'billing-dom') : 'api',
            };

            if (apiData && typeof apiData.base === 'number' && typeof apiData.current === 'number') {
                const over = Number(apiData.overquotaUsed) || 0;
                const dailyUsed = Math.max(0, apiData.base - apiData.current);
                out.baseSec = apiData.base;
                out.remainingSec = apiData.current;
                out.overquotaSec = over;
                out.usedSec = dailyUsed + over;
                out.resetsAt = apiData.resetsAt || out.resetsAt;
            }

            if (out.usedSec != null || out.creditsUsd != null) {
                _hfRememberQuota(out);
            }
        } finally {
            _hfFetchInFlight = false;
        }
        return _cachedHfQuota;
    }

    function hfGetCachedQuota() {
        if (!_cachedHfQuota) _cachedHfQuota = _hfReadGmJson(HF_QUOTA_DATA_GM_KEY);
        return _cachedHfQuota;
    }

    function _hfFormatMinutesNum(sec) {
        if (sec == null || !Number.isFinite(sec)) return null;
        const mins = Math.max(0, sec) / 60;
        if (mins <= 0) return '0';
        if (mins < 10) {
            const rounded = Math.round(mins * 10) / 10;
            return rounded % 1 === 0 ? String(Math.round(rounded)) : rounded.toFixed(1);
        }
        return String(Math.round(mins));
    }

    function _hfFormatQuotaText(data, mode = 'rem') {
        if (!data || (data.usedSec == null && data.remainingSec == null)) return '—';
        const baseSec = (typeof data.baseSec === 'number' && data.baseSec > 0) ? data.baseSec : null;
        const usedSec = (typeof data.usedSec === 'number') ? Math.max(0, data.usedSec) : (baseSec != null && typeof data.remainingSec === 'number' ? Math.max(0, baseSec - data.remainingSec) : null);
        const remSec = (typeof data.remainingSec === 'number') ? Math.max(0, data.remainingSec) : (baseSec != null && usedSec != null ? Math.max(0, baseSec - usedSec) : null);
        const overSec = Number(data.overquotaSec) || 0;

        if (mode === 'ratio' && usedSec != null && baseSec != null) {
            const uStr = _hfFormatMinutesNum(usedSec);
            const bStr = _hfFormatMinutesNum(baseSec);
            return `${uStr}/${bStr}м`;
        }
        if (mode === 'used' && usedSec != null) {
            return '+' + _hfFormatMinutesNum(usedSec) + 'м';
        }
        if (remSec != null) {
            if (remSec <= 0 && overSec > 0) {
                return `0м (+${_hfFormatMinutesNum(overSec)}м)`;
            }
            return '-' + _hfFormatMinutesNum(remSec) + 'м';
        }
        if (usedSec != null) {
            return '+' + _hfFormatMinutesNum(usedSec) + 'м';
        }
        return '—';
    }

    function _hfFormatCredits(usd) {
        if (usd == null || !Number.isFinite(usd)) return '';
        return '$' + usd.toFixed(2);
    }

    function _hfGetUsedColor(data) {
        if (!data || (typeof data.usedSec !== 'number' && typeof data.remainingSec !== 'number')) return '#9ca3af';
        if (data.overquotaSec > 0) return '#ef4444';
        const baseSec = (typeof data.baseSec === 'number' && data.baseSec > 0) ? data.baseSec : null;
        const usedSec = (typeof data.usedSec === 'number') ? data.usedSec : (baseSec != null ? Math.max(0, baseSec - data.remainingSec) : 0);
        if (baseSec) {
            const pct = (usedSec / baseSec) * 100;
            if (pct >= 90) return '#ef4444';
            if (pct >= 70) return '#f59e0b';
        }
        return '#10b981';
    }

    function _hfCycleDisplayMode() {
        const order = ['rem', 'used', 'ratio'];
        const cur = (typeof config !== 'undefined' && config && config.hfQuotaDisplayMode) || 'rem';
        const idx = order.indexOf(cur);
        const next = order[(idx + 1) % order.length];
        if (typeof Settings !== 'undefined' && Settings.set) {
            Settings.set('hfQuotaDisplayMode', next);
        } else if (typeof config !== 'undefined' && config) {
            config.hfQuotaDisplayMode = next;
        }
        updateHfQuotaPill();
        const data = hfGetCachedQuota();
        const preview = _hfFormatQuotaText(data, next);
        const labels = { rem: 'Остаток', used: 'Израсходовано', ratio: 'Из лимита' };
        if (typeof showToast === 'function') {
            showToast(`⏱ ${labels[next]}: ${preview}`);
        }
        return next;
    }

    function renderHfQuotaHtml(data, cfg) {
        const isCompact = Boolean(cfg && cfg.grokPillsCompact);
        const sep = (cfg && cfg.grokQuotaSep != null) ? cfg.grokQuotaSep : ' · ';
        const mode = (cfg && cfg.hfQuotaDisplayMode) || 'rem';
        const minStr = _hfFormatQuotaText(data, mode);
        const usedColor = _hfGetUsedColor(data);
        const creditsStr = data ? _hfFormatCredits(data.creditsUsd) : '';
        const isLeader = hfIsThisTabLeader();

        const pinStyle = isLeader
            ? 'display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;font-size:11px;line-height:1;cursor:pointer;margin-right:3px;background:rgba(16,185,129,0.22);border:1px solid #10b981;box-shadow:inset 0 2px 4px rgba(0,0,0,0.85),0 0 6px rgba(16,185,129,0.45);transform:translateY(1px) scale(0.95);transition:all 0.15s;'
            : 'display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;font-size:11px;line-height:1;cursor:pointer;margin-right:3px;background:rgba(55,65,81,0.45);border:1px solid rgba(107,114,128,0.6);box-shadow:0 1px 2px rgba(0,0,0,0.6);opacity:0.65;filter:grayscale(0.75);transform:rotate(-40deg);transition:all 0.15s;';
        const pinTitle = isLeader
            ? '📌 Вколота: эта вкладка считывает лимит (клик — обновить сейчас)'
            : '📌 Отпущена: данные с другой вкладки (клик — вколоть сюда и считывать здесь)';
        const pinHtml = `<span data-hf-pin="1" title="${pinTitle}" style="${pinStyle}">📌</span>`;

        if (isCompact) {
            let html = `${pinHtml}<span style="color:${usedColor};font-weight:700;">${_hfEsc(minStr)}</span>`;
            if (creditsStr) {
                html += `<span style="color:#6b7280;margin:0 2px;">${_hfEsc(sep)}</span><span style="color:#fbbf24;font-weight:700;">${_hfEsc(creditsStr)}</span>`;
            }
            return html;
        }

        let html = `${pinHtml}<span style="color:${usedColor};font-weight:700;">${_hfEsc(minStr)}</span>`;
        if (creditsStr) {
            html += `<span style="color:#6b7280;margin:0 2px;">${_hfEsc(sep)}</span><span style="color:#fbbf24;font-weight:700;">${_hfEsc(creditsStr)}</span>`;
        } else {
            html += `<span style="color:#6b7280;margin:0 2px;">${_hfEsc(sep)}</span><span style="color:#6b7280;" title="Откройте huggingface.co/settings/billing для считывания $ credits">$—</span>`;
        }
        return html;
    }

    function updateHfQuotaPill() {
        if (!isHfQuotaHost()) return;
        const wrap = (typeof getOrCreateGrokPillsWrap === 'function')
            ? getOrCreateGrokPillsWrap()
            : (typeof window.getOrCreateMossadPillsWrap === 'function' ? window.getOrCreateMossadPillsWrap() : null);
        if (!wrap) return;

        if (typeof config !== 'undefined' && config && config.hfQuotaEnabled === false) {
            if (_hfQuotaPillEl) _hfQuotaPillEl.style.display = 'none';
            if (typeof window.checkMossadPillsWrapVisibility === 'function') window.checkMossadPillsWrapVisibility();
            return;
        }

        const data = hfGetCachedQuota();

        if (!_hfQuotaPillEl || !_hfQuotaPillEl.isConnected) {
            _hfQuotaPillEl = document.createElement('div');
            _hfQuotaPillEl.id = 'mossad-hf-quota-pill';
            _hfQuotaPillEl.style.cssText = `
                order: 0;
                display: inline-flex; align-items: center; gap: 4px;
                padding: 4px 12px;
                background: rgba(17, 24, 39, 0.88);
                backdrop-filter: blur(12px);
                -webkit-backdrop-filter: blur(12px);
                border: 1px solid rgba(75, 85, 99, 0.65);
                border-radius: 9999px;
                box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5);
                color: #e5e7eb;
                font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 12px;
                font-weight: 600;
                letter-spacing: 0.02em;
                cursor: pointer;
                user-select: none;
                transition: border-color 0.15s, box-shadow 0.15s;
            `;
            _hfQuotaPillEl.addEventListener('pointerdown', (e) => e.stopPropagation());
            let _hfClickTimer = null;
            _hfQuotaPillEl.addEventListener('click', (e) => {
                e.stopPropagation();
                if (e.target && e.target.closest && e.target.closest('[data-hf-pin]')) {
                    if (_hfClickTimer) { clearTimeout(_hfClickTimer); _hfClickTimer = null; }
                    const switched = !hfIsThisTabLeader() && _hfCanThisTabRead();
                    if (switched) {
                        _hfClaimLeadership(true);
                        _hfRestartLeaderPoll();
                    }
                    hfFetchQuotaOnce({ fetchBillingHtml: isHfBillingPage(), force: true }).then(() => {
                        showToast(switched ? '📌 Кнопка вколота: эта вкладка считывает квоту HF' : '✓ Квота Hugging Face обновлена');
                        updateHfQuotaPill();
                    }).catch(() => {
                        showToast('⚠️ Не удалось обновить квоту HF');
                    });
                    return;
                }
                if (e.shiftKey || e.ctrlKey) {
                    if (_hfClickTimer) { clearTimeout(_hfClickTimer); _hfClickTimer = null; }
                    window.open('https://huggingface.co/settings/billing', '_blank', 'noopener');
                    return;
                }
                if (e.detail >= 2) {
                    if (_hfClickTimer) { clearTimeout(_hfClickTimer); _hfClickTimer = null; }
                    return;
                }
                if (_hfClickTimer) clearTimeout(_hfClickTimer);
                _hfClickTimer = setTimeout(() => {
                    _hfClickTimer = null;
                    _hfCycleDisplayMode();
                }, 220);
            });
            if (wrap.firstChild) wrap.insertBefore(_hfQuotaPillEl, wrap.firstChild);
            else wrap.appendChild(_hfQuotaPillEl);
        }

        _hfQuotaPillEl.style.display = 'inline-flex';
        _hfQuotaPillEl.innerHTML = renderHfQuotaHtml(data, config);

        const isLeader = hfIsThisTabLeader();
        const leader = _hfReadLeader();
        const usedNum = _hfFormatMinutesNum(data ? data.usedSec : null);
        const remNum = _hfFormatMinutesNum(data ? data.remainingSec : null);
        const baseNum = _hfFormatMinutesNum(data ? data.baseSec : null);
        const usedStr = usedNum != null ? `+${usedNum}м` : '—';
        const remStr = remNum != null ? `-${remNum}м` : '—';
        const baseMin = baseNum != null ? `${baseNum}м` : '—';
        const creditsStr = (data && data.creditsUsd != null) ? _hfFormatCredits(data.creditsUsd) : 'не считано (откройте billing)';
        const ageStr = (data && data.updatedAt) ? new Date(data.updatedAt).toLocaleTimeString() : '—';
        const roleStr = isLeader
            ? (isHfBillingPage() ? '📌 вколота (Billing)' : '📌 вколота (API)')
            : (leader && _hfIsLeaderAlive(leader) ? `только вывод (читает ${leader.isBilling ? 'Billing' : 'другая вкладка'})` : 'ожидание считывателя');

        let tip = `ZeroGPU: осталось ${remStr} · израсходовано ${usedStr} (лимит ${baseMin})`;
        if (data && data.overquotaSec > 0) tip += `\nСверх квоты (из credits): +${_hfFormatMinutesNum(data.overquotaSec)}м`;
        tip += `\nCredits: ${creditsStr}`;
        if (data && data.resetsAt) tip += `\nСброс квоты: ${new Date(data.resetsAt).toLocaleString()}`;
        tip += `\nСчитыватель: ${roleStr}`;
        tip += `\nОбновлено: ${ageStr}`;
        tip += `\n(Клик по цифре — -остаток / +прошло / из 40м · Клик по 📌 — вколоть/обновить · 2x клик — компактный вид · Ctrl+клик — Billing)`;
        _hfQuotaPillEl.title = tip;

        if (typeof window.checkMossadPillsWrapVisibility === 'function') {
            window.checkMossadPillsWrapVisibility();
        }
    }

    function _hfStopLeaderPoll() {
        if (_hfPollTimer) {
            clearInterval(_hfPollTimer);
            _hfPollTimer = null;
        }
    }

    function _hfGetPollIntervalMs() {
        if (isHfBillingPage()) {
            const baseSec = Math.max(5, Math.min(120, Number(config && config.hfQuotaBillingIntervalSec) || 8));
            return document.hidden ? Math.max(15000, baseSec * 2000) : baseSec * 1000;
        }
        return document.hidden ? 60000 : 30000;
    }

    function _hfRestartLeaderPoll() {
        _hfStopLeaderPoll();
        if (!hfIsThisTabLeader() || !_hfIsQuotaUiActive()) return;
        const ms = _hfGetPollIntervalMs();
        _hfPollTimer = setInterval(() => {
            if (!_hfIsQuotaUiActive()) {
                _hfStopLeaderPoll();
                _hfReleaseLeadershipIfMine();
                updateHfQuotaPill();
                return;
            }
            if (!hfIsThisTabLeader()) {
                _hfStopLeaderPoll();
                updateHfQuotaPill();
                return;
            }
            _hfRefreshLeaderHeartbeat();
            hfFetchQuotaOnce({ fetchBillingHtml: isHfBillingPage() }).catch(() => {});
        }, ms);
    }

    function _hfEvaluateLeadership(fromRemote = false) {
        if (!_hfIsQuotaUiActive()) {
            _hfStopLeaderPoll();
            _hfReleaseLeadershipIfMine();
            updateHfQuotaPill();
            return;
        }

        const wasLeader = hfIsThisTabLeader();
        if (!wasLeader && _hfShouldTakeOverLeadership()) {
            // Небольшая задержка на non-billing вкладках, чтобы billing-вкладка или главный домен победил без гонки
            if (fromRemote && !isHfBillingPage()) {
                const h = (typeof hostname === 'string' ? hostname : location.hostname || '').toLowerCase();
                const jitter = h.includes('hf.space') ? 1400 : 450;
                setTimeout(() => {
                    if (_hfShouldTakeOverLeadership() && _hfClaimLeadership(false)) {
                        _hfRestartLeaderPoll();
                        hfFetchQuotaOnce({ fetchBillingHtml: false }).catch(() => {});
                        updateHfQuotaPill();
                    }
                }, jitter);
                return;
            }
            if (_hfClaimLeadership(false)) {
                _hfRestartLeaderPoll();
                hfFetchQuotaOnce({ fetchBillingHtml: false }).catch(() => {});
            }
        } else if (wasLeader) {
            const cur = _hfReadLeader();
            if (cur && cur.tabId === _hfTabId) {
                if (!_hfPollTimer) _hfRestartLeaderPoll();
            } else {
                _hfStopLeaderPoll();
            }
        }
        updateHfQuotaPill();
    }

    window.hfQuotaClaimReader = function () {
        if (!_hfCanThisTabRead()) return false;
        _hfClaimLeadership(true);
        _hfRestartLeaderPoll();
        updateHfQuotaPill();
        return hfFetchQuotaOnce({ fetchBillingHtml: isHfBillingPage(), force: true });
    };
    window.hfQuotaGetReaderStatus = function () {
        const leader = _hfReadLeader();
        return {
            thisTabId: _hfTabId,
            isThisTabLeader: hfIsThisTabLeader(),
            isBillingPage: isHfBillingPage(),
            leader: leader && _hfIsLeaderAlive(leader) ? leader : null,
            data: hfGetCachedQuota(),
        };
    };
    window.isHfQuotaHost = isHfQuotaHost;
    window.hfParseBillingFromDoc = parseHfBillingFromDoc;
    window.hfQuotaRestartPoll = _hfRestartLeaderPoll;
    window.updateHfQuotaPill = updateHfQuotaPill;
    window.hfFetchQuotaOnce = hfFetchQuotaOnce;
    window.renderHfQuotaHtml = renderHfQuotaHtml;
    window.hfGetCachedQuota = hfGetCachedQuota;

    function initHfQuota() {
        if (!isHfQuotaHost()) return;
        _cachedHfQuota = _hfReadGmJson(HF_QUOTA_DATA_GM_KEY);
        updateHfQuotaPill();

        if (typeof GM_addValueChangeListener === 'function') {
            try {
                GM_addValueChangeListener(HF_QUOTA_DATA_GM_KEY, (name, oldVal, newVal, remote) => {
                    if (!remote) return;
                    try {
                        _cachedHfQuota = newVal ? (typeof newVal === 'string' ? JSON.parse(newVal) : newVal) : null;
                    } catch (_) {}
                    updateHfQuotaPill();
                });
                GM_addValueChangeListener(HF_QUOTA_LEADER_GM_KEY, (name, oldVal, newVal, remote) => {
                    if (!remote) return;
                    _hfEvaluateLeadership(true);
                });
            } catch (_) {}
        }

        // Стартовая проверка лидерства с минимальной задержкой, чтобы не грузить загрузку страницы
        setTimeout(() => {
            _hfEvaluateLeadership(false);
            if (hfIsThisTabLeader()) {
                hfFetchQuotaOnce({ fetchBillingHtml: false }).catch(() => {});
            }
        }, isHfBillingPage() ? 600 : 1200);

        // Резервный легковесный тик на случай закрытия лидера без pagehide
        if (!_hfStandbyTimer) {
            _hfStandbyTimer = setInterval(() => {
                if (!_hfIsQuotaUiActive()) return;
                if (!hfIsThisTabLeader() && _hfShouldTakeOverLeadership()) {
                    _hfEvaluateLeadership(true);
                }
            }, 10000);
        }

        document.addEventListener('visibilitychange', () => {
            if (hfIsThisTabLeader()) {
                _hfRestartLeaderPoll();
                if (!document.hidden) {
                    _hfRefreshLeaderHeartbeat();
                    hfFetchQuotaOnce({ fetchBillingHtml: isHfBillingPage() }).catch(() => {});
                }
            }
        });

        window.addEventListener('popstate', () => setTimeout(() => _hfEvaluateLeadership(false), 300));
        window.addEventListener('mossad:pills-visibility-changed', () => _hfEvaluateLeadership(false));
        window.addEventListener('mossad:script-paused-changed', () => _hfEvaluateLeadership(false));
        window.addEventListener('pagehide', _hfReleaseLeadershipIfMine);
        window.addEventListener('beforeunload', _hfReleaseLeadershipIfMine);
    }

    if (isHfQuotaHost()) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initHfQuota, { once: true });
        } else {
            initHfQuota();
        }
    }

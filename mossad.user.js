// ==UserScript==
// @name         MOSSAD (Media Objects Slideshow and Download)
// @namespace    http://tampermonkey.net/
// @version      1.4.55
// @description  Универсальный скрипт для авто-слайдшоу, скачивания медиа и горячих клавиш.
// @author       Antigravity
// @match        *://*/*
// @grant        GM_openInTab
// @grant        GM_xmlhttpRequest
// @grant        GM_download
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @connect      pinimg.com
// @connect      *.pinimg.com
// @connect      *
// @updateURL    https://raw.githubusercontent.com/eldmans/tm-scripts/grok/mossad.user.js
// @downloadURL  https://raw.githubusercontent.com/eldmans/tm-scripts/grok/mossad.user.js
// @supportURL   https://github.com/eldmans/tm-scripts
// ==/UserScript==

(function () {
    'use strict';

// ── src/light/dnd.js ──
const MOSSAD_DND_GM_KEY = 'mossad_dnd';
function mossadDndCfg() {
let o = null;
try { if (typeof GM_getValue === 'function') o = GM_getValue(MOSSAD_DND_GM_KEY, null); } catch (e) {}
try { if (typeof o === 'string') o = JSON.parse(o); } catch (e) { o = null; }
o = (o && typeof o === 'object') ? o : {};
return { enabled: o.enabled !== false, folder: typeof o.folder === 'string' ? o.folder : 'DND/', leftMod: typeof o.leftMod === 'string' ? o.leftMod : 'ctrl', rightMod: typeof o.rightMod === 'string' ? o.rightMod : 'ctrl' };
}
function mossadDndSave(patch) {
const c = Object.assign(mossadDndCfg(), patch || {});
try { if (typeof GM_setValue === 'function') GM_setValue(MOSSAD_DND_GM_KEY, JSON.stringify(c)); } catch (e) {}
return c;
}
function mossadDndModMatch(e, modKey) {
const c = !!e.ctrlKey, a = !!e.altKey, s = !!e.shiftKey, m = !!e.metaKey;
if (m) return false;
switch (modKey || 'ctrl') {
case 'ctrl': return c && !a && !s;
case 'alt': return !c && a && !s;
case 'shift': return !c && !a && s;
case 'ctrl+shift': return c && !a && s;
case 'alt+shift': return !c && a && s;
case 'ctrl+alt': return c && a && !s;
default: return c && !a && !s;
}
}
function mossadDndNormFolder(f) {
const parts = String(f || '').replace(/\\/g, '/').split('/').map(p => p.trim().replace(/[<>:"|?*\x00-\x1f]/g, '_')).filter(p => p && p !== '.' && p !== '..');
return parts.length ? parts.join('/') + '/' : '';
}
function mossadLightToast(msg, isError) {
try {
const host = document.fullscreenElement || document.body || document.documentElement;
let t = document.getElementById('mossad-light-toast');
if (!t) {
t = document.createElement('div');
t.id = 'mossad-light-toast';
t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;padding:8px 14px;border-radius:8px;' +
'background:rgba(17,17,17,0.92);color:#fff;font:600 13px system-ui,sans-serif;pointer-events:none;max-width:90vw;';
}
if (t.parentNode !== host) host.appendChild(t);
t.textContent = msg;
t.style.border = '1px solid ' + (isError ? '#ef4444' : '#10b981');
clearTimeout(t._mossadT);
t._mossadT = setTimeout(() => t.remove(), 2600);
} catch (e) {}
}
function mossadMediaAt(x, y, target) {
const pick = (el) => {
if (!el || !el.tagName) return null;
const tag = el.tagName;
if (tag === 'IMG' || tag === 'VIDEO') return el;
if (tag === 'PICTURE' || tag === 'SOURCE') return el.closest('picture') && el.closest('picture').querySelector('img');
return null;
};
let m = pick(target);
if (m) return m;
if (document.elementsFromPoint) {
for (const el of document.elementsFromPoint(x, y)) {
if (el.id && String(el.id).indexOf('mossad') === 0) continue;
m = pick(el);
if (m) return m;
}
}
return null;
}
function mossadMediaUrl(el) {
if (!el) return '';
if (el.tagName === 'VIDEO') {
try {
if (window.MOSSAD_ENGINES?.xvideos?.findMedia) {
const m = window.MOSSAD_ENGINES.xvideos.findMedia();
if (m && m.urls && m.urls[0] && !/\.m3u8(\?|$)/i.test(m.urls[0])) return m.urls[0];
}
const u = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
if (u.html5player && (u.html5player.sUrlHigh || u.html5player.sUrlLow)) {
const uMp4 = u.html5player.sUrlHigh || u.html5player.sUrlLow;
if (uMp4 && !/\.m3u8(\?|$)/i.test(uMp4)) return uMp4;
}
} catch (e) {}
const s = el.currentSrc || el.src || (el.querySelector('source[src]') && el.querySelector('source[src]').src) || '';
return s;
}
return el.currentSrc || el.src || '';
}
function mossadDndFileName(url, el) {
let name = '';
try { name = decodeURIComponent(new URL(url, location.href).pathname.split('/').pop() || ''); } catch (e) {}
name = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(-120);
const isVid = el && el.tagName === 'VIDEO';
if (!name || name.indexOf('.') < 0) {
const host = (location.hostname || 'page').replace(/^www\./, '');
name = (name || host + '-' + Date.now().toString(36)) + (isVid ? '.mp4' : '.jpg');
}
return name;
}
function _dndSaveBlob(blob, name) {
const a = document.createElement('a');
const u = URL.createObjectURL(blob);
a.href = u; a.download = name; a.style.display = 'none';
(document.body || document.documentElement).appendChild(a);
a.click();
setTimeout(() => { a.remove(); URL.revokeObjectURL(u); }, 4000);
}
function mossadDndDownload(el) {
const url = mossadMediaUrl(el);
if (!url) { mossadLightToast('⚠️ У элемента нет адреса файла', true); return false; }
const name = mossadDndFileName(url, el);
const folder = mossadDndNormFolder(mossadDndCfg().folder);
if (/^blob:/.test(url)) {
fetch(url).then(r => r.blob()).then(b => { _dndSaveBlob(b, name); mossadLightToast('⬇ ' + name + ' (blob — в корень «Загрузок»)'); })
.catch(() => mossadLightToast('⚠️ Потоковое видео (blob/MSE) так не скачать — попробуйте «Копировать кадр» или MOSSAD на сайте', true));
return true;
}
if (/^data:/.test(url)) { fetch(url).then(r => r.blob()).then(b => _dndSaveBlob(b, name)); mossadLightToast('⬇ ' + name); return true; }
if (/\.m3u8(\?|$)/i.test(url)) {
mossadLightToast('⚠️ HLS-поток (.m3u8) — используйте PageDown в MOSSAD или HLS-расширение', true);
return true;
}
if (typeof GM_download !== 'function') { window.open(url, '_blank'); return true; }
try {
GM_download({
url, name: folder + name, saveAs: false,
onload: () => mossadLightToast('✅ ' + folder + name),
onerror: (err) => {
const why = (err && (err.error || err.details && err.details.current)) || '';
mossadLightToast('⚠️ Не скачалось' + (why ? ' (' + why + ')' : '') + '. Tampermonkey → Настройки → Загрузки: «Browser API» и разрешить расширения файлов', true);
},
});
mossadLightToast('⬇ ' + folder + name);
} catch (e) { mossadLightToast('⚠️ GM_download: ' + e.message, true); }
return true;
}
function mossadEnhanceImageData(imgData) {
const d = imgData.data;
const w = imgData.width;
const h = imgData.height;
const copy = new Uint8ClampedArray(d);
const k = 0.32;
const center = 1 + 4 * k;
const contrast = 1.06;
const sat = 1.08;
for (let y = 1; y < h - 1; y++) {
const row = y * w;
const rowUp = (y - 1) * w;
const rowDown = (y + 1) * w;
for (let x = 1; x < w - 1; x++) {
const idx = (row + x) << 2;
const u = (rowUp + x) << 2;
const dn = (rowDown + x) << 2;
const l = (row + (x - 1)) << 2;
const r = (row + (x + 1)) << 2;
let red = copy[idx] * center - (copy[u] + copy[dn] + copy[l] + copy[r]) * k;
let grn = copy[idx + 1] * center - (copy[u + 1] + copy[dn + 1] + copy[l + 1] + copy[r + 1]) * k;
let blu = copy[idx + 2] * center - (copy[u + 2] + copy[dn + 2] + copy[l + 2] + copy[r + 2]) * k;
red = (red - 128) * contrast + 128;
grn = (grn - 128) * contrast + 128;
blu = (blu - 128) * contrast + 128;
const gray = 0.299 * red + 0.587 * grn + 0.114 * blu;
red = gray + (red - gray) * sat;
grn = gray + (grn - gray) * sat;
blu = gray + (blu - gray) * sat;
d[idx] = red < 0 ? 0 : (red > 255 ? 255 : red);
d[idx + 1] = grn < 0 ? 0 : (grn > 255 ? 255 : grn);
d[idx + 2] = blu < 0 ? 0 : (blu > 255 ? 255 : blu);
}
}
return imgData;
}
function mossadCopyFrame(el, enhance) {
enhance = !!enhance;
const origW = el.tagName === 'VIDEO' ? el.videoWidth : (el.naturalWidth || el.width);
const origH = el.tagName === 'VIDEO' ? el.videoHeight : (el.naturalHeight || el.height);
if (!origW || !origH) { mossadLightToast('⚠️ Медиа ещё не загружено', true); return; }
const isVideo = el.tagName === 'VIDEO';
const curTime = isVideo ? Math.max(0, Math.min(el.currentTime || 0, (el.duration || 9999) - 0.04)) : 0;
const base = (enhance ? 'enhanced-' : '') +
mossadDndFileName(mossadMediaUrl(el) || 'frame', el).replace(/\.[a-z0-9]+$/i, '') +
(isVideo ? '-' + Math.floor(curTime) + 's' : '') + '.png';
const finishExport = (sourceCanvas, sw, sh) => {
let finalCanvas = sourceCanvas;
let targetW = sw, targetH = sh;
if (enhance) {
let scale = 1.0;
const maxDim = Math.max(sw, sh);
if (maxDim <= 640) scale = 2.0;
else if (maxDim < 1100) scale = 1.5;
targetW = Math.round(sw * scale);
targetH = Math.round(sh * scale);
if (targetW !== sw || targetH !== sh) {
finalCanvas = document.createElement('canvas');
finalCanvas.width = targetW;
finalCanvas.height = targetH;
const fCtx = finalCanvas.getContext('2d');
fCtx.imageSmoothingEnabled = true;
fCtx.imageSmoothingQuality = 'high';
fCtx.drawImage(sourceCanvas, 0, 0, targetW, targetH);
}
try {
const fCtx = finalCanvas.getContext('2d');
const imgData = fCtx.getImageData(0, 0, targetW, targetH);
mossadEnhanceImageData(imgData);
fCtx.putImageData(imgData, 0, 0);
} catch (e) {
console.warn('[MOSSAD] Enhance filter warning:', e);
}
}
finalCanvas.toBlob(blob => {
if (!blob) { mossadLightToast('⚠️ Пустой кадр', true); return; }
const dimStr = targetW + '×' + targetH;
const label = enhance ? '✨ Кадр улучшен и скопирован (' + dimStr + ')' : '📋 Кадр скопирован (' + dimStr + ')';
if (navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem === 'function') {
navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
.then(() => mossadLightToast(label))
.catch(() => {
_dndSaveBlob(blob, base);
mossadLightToast('📋 Буфер недоступен — кадр сохранён: ' + base);
});
} else {
_dndSaveBlob(blob, base);
mossadLightToast('📋 Буфер не поддерживается — кадр сохранён: ' + base);
}
}, 'image/png');
};
const c = document.createElement('canvas');
c.width = origW; c.height = origH;
let directOk = false;
try {
c.getContext('2d').drawImage(el, 0, 0, origW, origH);
c.getContext('2d').getImageData(0, 0, 1, 1);
directOk = true;
} catch (e) {
directOk = false;
}
if (directOk) {
finishExport(c, origW, origH);
return;
}
const mediaUrl = mossadMediaUrl(el);
if (!mediaUrl || typeof GM_xmlhttpRequest !== 'function') {
mossadLightToast('⚠️ Сайт защищает кадр (CORS) — скопировать нельзя. «Скачать» сохранит оригинал', true);
return;
}
mossadLightToast('⏳ Захват кадра (обход CORS)...');
GM_xmlhttpRequest({
method: 'GET',
url: mediaUrl,
responseType: 'blob',
onload: (res) => {
if (!res.response || (res.status && res.status >= 400)) {
mossadLightToast('⚠️ Не удалось загрузить медиа (HTTP ' + (res.status || '') + ')', true);
return;
}
const blob = res.response;
const blobUrl = URL.createObjectURL(blob);
if (!isVideo) {
const img = new Image();
img.onload = () => {
const c2 = document.createElement('canvas');
const iw = img.naturalWidth || origW;
const ih = img.naturalHeight || origH;
c2.width = iw; c2.height = ih;
c2.getContext('2d').drawImage(img, 0, 0, iw, ih);
URL.revokeObjectURL(blobUrl);
finishExport(c2, iw, ih);
};
img.onerror = () => {
URL.revokeObjectURL(blobUrl);
mossadLightToast('⚠️ Ошибка декодирования картинки', true);
};
img.src = blobUrl;
} else {
const tempVid = document.createElement('video');
tempVid.muted = true;
tempVid.playsInline = true;
tempVid.preload = 'auto';
let cleaned = false;
const cleanup = () => {
if (cleaned) return;
cleaned = true;
URL.revokeObjectURL(blobUrl);
tempVid.removeAttribute('src');
try { tempVid.load(); } catch (e) {}
};
let done = false;
const doCapture = () => {
if (done) return;
done = true;
try {
const c2 = document.createElement('canvas');
const vw = tempVid.videoWidth || origW;
const vh = tempVid.videoHeight || origH;
c2.width = vw; c2.height = vh;
c2.getContext('2d').drawImage(tempVid, 0, 0, vw, vh);
cleanup();
finishExport(c2, vw, vh);
} catch (err) {
cleanup();
mossadLightToast('⚠️ Ошибка захвата: ' + (err && err.message || err), true);
}
};
let seekTimer = null;
tempVid.onloadedmetadata = () => {
const dur = tempVid.duration || 9999;
const targetT = Math.max(0, Math.min(curTime, dur - 0.04));
if (targetT > 0.05) {
tempVid.currentTime = targetT;
} else {
if (tempVid.readyState >= 2) doCapture();
else tempVid.onloadeddata = doCapture;
}
};
tempVid.onseeked = () => {
if (seekTimer) clearTimeout(seekTimer);
doCapture();
};
tempVid.onerror = () => {
if (seekTimer) clearTimeout(seekTimer);
cleanup();
mossadLightToast('⚠️ Не удалось воспроизвести видео-кадр', true);
};
seekTimer = setTimeout(() => {
if (!done && tempVid.readyState >= 2) doCapture();
}, 4000);
tempVid.src = blobUrl;
}
},
onerror: (err) => {
mossadLightToast('⚠️ XHR ошибка: ' + (err && err.error || 'не удалось скачать'), true);
}
});
}
function mossadDndCloseMenu() {
const m = document.getElementById('mossad-dnd-menu');
if (m) { if (m._mossadOff) m._mossadOff(); m.remove(); }
}
function mossadDndMenu(el, x, y) {
mossadDndCloseMenu();
const m = document.createElement('div');
m.id = 'mossad-dnd-menu';
m.style.cssText = 'position:fixed;z-index:2147483647;background:#111827;border:1px solid #4b5563;border-radius:8px;padding:4px;' +
'box-shadow:0 8px 24px rgba(0,0,0,0.6);font:13px system-ui,sans-serif;color:#e5e7eb;min-width:185px;';
const folder = mossadDndNormFolder(mossadDndCfg().folder) || '(корень)';
const items = [
['dl', '⬇ Скачать'],
['folder', '📁 Папка… (' + folder + ')'],
['frame', '📋 Копировать кадр'],
['enhance', '✨ Улучшить и скопировать']
];
m.innerHTML = items.map(([k, t]) => `<div data-dnd="${k}" style="padding:6px 10px;border-radius:5px;cursor:pointer;white-space:nowrap;">${t.replace(/</g, '&lt;')}</div>`).join('');
(document.fullscreenElement || document.body || document.documentElement).appendChild(m);
const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
m.style.left = Math.max(2, Math.min(x, vw - 215)) + 'px';
m.style.top = Math.max(2, Math.min(y, vh - 150)) + 'px';
m.addEventListener('mouseover', (e) => { const it = e.target.closest('[data-dnd]'); m.querySelectorAll('[data-dnd]').forEach(d => { d.style.background = d === it ? '#1f2937' : ''; }); });
m.addEventListener('click', (e) => {
const it = e.target.closest('[data-dnd]');
if (!it) return;
e.preventDefault(); e.stopPropagation();
const k = it.getAttribute('data-dnd');
mossadDndCloseMenu();
if (k === 'dl') mossadDndDownload(el);
else if (k === 'frame') mossadCopyFrame(el, false);
else if (k === 'enhance') mossadCopyFrame(el, true);
else if (k === 'folder') {
const v = prompt('MOSSAD DND: подпапка в «Загрузках» (пусто — корень):', mossadDndCfg().folder);
if (v !== null) { const f = mossadDndNormFolder(v); mossadDndSave({ folder: f }); mossadLightToast('📁 Папка: ' + (f || '(корень «Загрузок»)')); }
}
});
const off = (e) => { if (e.type === 'keydown' && e.key !== 'Escape') return; if (e.type !== 'keydown' && m.contains(e.target)) return; mossadDndCloseMenu(); };
setTimeout(() => {
window.addEventListener('pointerdown', off, true);
window.addEventListener('keydown', off, true);
window.addEventListener('blur', off);
}, 0);
m._mossadOff = () => { window.removeEventListener('pointerdown', off, true); window.removeEventListener('keydown', off, true); window.removeEventListener('blur', off); };
}
function _dndOnClick(e) {
const cfg = mossadDndCfg();
if (!mossadDndModMatch(e, cfg.leftMod) || e.button !== 0) return;
const el = mossadMediaAt(e.clientX, e.clientY, e.target);
if (!el || !cfg.enabled) return;
e.preventDefault(); e.stopPropagation();
mossadDndDownload(el);
}
function _dndOnContext(e) {
const cfg = mossadDndCfg();
if (!mossadDndModMatch(e, cfg.rightMod)) return;
const el = mossadMediaAt(e.clientX, e.clientY, e.target);
if (!el || !cfg.enabled) return;
e.preventDefault(); e.stopPropagation();
mossadDndMenu(el, e.clientX, e.clientY);
}
window.addEventListener('click', _dndOnClick, true);
window.addEventListener('contextmenu', _dndOnContext, true);

// ── src/light/speed.js ──
const MOSSAD_SPEED_GM_KEY = 'mossad_speed';
const MOSSAD_SPEED_LIST_DEFAULT = '0.1,0.2,0.3,0.5,0.7,0.8,0.9,1,1.1,1.2,1.3,1.5,1.7,2,2.5,3,4,5,7.5,10,15,20';
const MOSSAD_SPEED_ACTIONS = [
['badge', 'Показать/скрыть скорость'], ['slower', 'Медленнее'], ['faster', 'Быстрее'],
['rewind', 'Перемотка назад'], ['advance', 'Вперёд'], ['reset', 'Сброс'], ['fav', 'Любимая скорость'],
];
const _spRow = (a, code, key, v) => ({ a, code, key, ctrl: false, alt: false, shift: false, v: v == null ? '' : String(v) });
const MOSSAD_SPEED_ROWS_DEFAULT = [
_spRow('badge', 'F2', 'F2'), _spRow('slower', 'KeyW', 'w'), _spRow('faster', 'KeyE', 'e'),
_spRow('rewind', 'KeyZ', 'z', 5), _spRow('advance', 'KeyX', 'x', 5), _spRow('reset', 'KeyR', 'r'),
_spRow('fav', 'KeyG', 'g', 2), _spRow('advance', 'KeyV', 'v', 30), _spRow('rewind', 'KeyC', 'c', 30),
_spRow('rewind', 'Numpad0', '0', 5), _spRow('advance', 'NumpadDecimal', '.', 5), _spRow('reset', 'Numpad3', '3'),
];
let _spCfg = null;
function mossadSpeedCfg(fresh) {
if (_spCfg && !fresh) return _spCfg;
let o = null;
try { if (typeof GM_getValue === 'function') o = GM_getValue(MOSSAD_SPEED_GM_KEY, null); } catch (e) {}
try { if (typeof o === 'string') o = JSON.parse(o); } catch (e) { o = null; }
o = (o && typeof o === 'object') ? o : {};
_spCfg = {
enabled: o.enabled !== false, remember: o.remember !== false, hold: o.hold !== false, audio: !!o.audio,
badge: ['off', 'ne1', 'always'].includes(o.badge) ? o.badge : 'ne1',
list: typeof o.list === 'string' && o.list.trim() ? o.list : MOSSAD_SPEED_LIST_DEFAULT,
rows: Array.isArray(o.rows) ? o.rows.filter(r => r && typeof r === 'object' && r.a) : MOSSAD_SPEED_ROWS_DEFAULT.map(r => Object.assign({}, r)),
};
return _spCfg;
}
function mossadSpeedSave(patch) {
const c = Object.assign({}, mossadSpeedCfg(), patch || {});
_spCfg = c;
try { if (typeof GM_setValue === 'function') GM_setValue(MOSSAD_SPEED_GM_KEY, JSON.stringify(c)); } catch (e) {}
return c;
}
if (typeof GM_addValueChangeListener === 'function') { try { GM_addValueChangeListener(MOSSAD_SPEED_GM_KEY, () => { _spCfg = null; }); } catch (e) {} }
function mossadSpeedList() {
const arr = String(mossadSpeedCfg().list).split(/[,;\s]+/).map(Number).filter(x => isFinite(x) && x > 0 && x <= 100);
return Array.from(new Set(arr)).sort((a, b) => a - b);
}
function mossadSpeedMatch(e) {
const c = mossadSpeedCfg();
if (!c.enabled || !e.code) return null;
return c.rows.find(r => r.code && r.code === e.code && !!r.ctrl === !!e.ctrlKey && !!r.alt === !!e.altKey && !!r.shift === !!e.shiftKey && !e.metaKey) || null;
}
function mossadSpeedBusyCodes() {
const c = mossadSpeedCfg();
return c.enabled ? c.rows.filter(r => r.code && !r.ctrl && !r.alt).map(r => r.code) : [];
}
const _sp = { x: -1, y: -1, last: 1, hidden: false, badge: null, badgeFor: null, onMove: null };
function _spEditable(el) {
if (!el || !el.tagName) return false;
const t = el.tagName;
if (t === 'TEXTAREA' || t === 'SELECT') return true;
if (t === 'INPUT') return !/^(checkbox|radio|button|submit|reset|range|color|file|image)$/i.test(el.type || '');
return !!(el.isContentEditable || (el.closest && el.closest('[contenteditable=""],[contenteditable="true"],[role="textbox"]')));
}
function _spArea(v) {
const r = v.getBoundingClientRect();
const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
return Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
}
function mossadSpeedTarget() {
const audio = mossadSpeedCfg().audio;
if (_sp.x >= 0 && document.elementsFromPoint) {
for (const el of document.elementsFromPoint(_sp.x, _sp.y)) {
if (el.tagName === 'VIDEO' || (audio && el.tagName === 'AUDIO')) return el;
}
}
const all = Array.from(document.querySelectorAll(audio ? 'video, audio' : 'video'));
if (!all.length) return null;
const vis = (m) => m.tagName === 'AUDIO' ? 1 : _spArea(m);
const best = (list) => { let b = null, mx = 0; for (const m of list) { const a = vis(m); if (a > mx) { mx = a; b = m; } } return b; };
return best(all.filter(m => !m.paused && !m.ended)) || best(all) || (audio ? all.find(m => m.tagName === 'AUDIO') : null);
}
function _spFmt(r) { return (Math.round(r * 100) / 100).toString(); }
function _spGetBadgeMode() {
try {
const v = localStorage.getItem('mossad_speed_badge_mode');
if (v === 'always' || v === 'off' || v === 'boosted') return v;
if (v === 'ne1') return 'boosted';
} catch (e) {}
return 'boosted';
}
function _spSetBadgeMode(mode) {
try { localStorage.setItem('mossad_speed_badge_mode', mode); } catch (e) {}
}
function _spBadgeWanted(m) {
if (!m || m.tagName !== 'VIDEO') return false;
const mode = _spGetBadgeMode();
if (mode === 'off') return false;
if (mode === 'always') return true;
return (m.playbackRate || 1) > 1.0001;
}
function _spPlaceBadge() {
const b = _sp.badge, m = _sp.badgeFor;
if (!b || !m) return;
if (!m.isConnected || !_spBadgeWanted(m)) { _spHideBadge(); return; }
const r = m.getBoundingClientRect();
b.textContent = _spFmt(m.playbackRate) + '×';
const host = document.fullscreenElement && document.fullscreenElement !== m && document.fullscreenElement.contains(m) ? document.fullscreenElement : (document.body || document.documentElement);
if (b.parentNode !== host) host.appendChild(b);
b.style.top = Math.max(0, r.top) + 'px';
b.style.left = Math.max(0, r.right - (b.offsetWidth || 40)) + 'px';
}
function _spHideBadge() {
if (_sp.badge) _sp.badge.remove();
_sp.badge = null; _sp.badgeFor = null;
if (_sp.onMove) { window.removeEventListener('scroll', _sp.onMove, true); window.removeEventListener('resize', _sp.onMove); _sp.onMove = null; }
}
function mossadSpeedShowBadge(m) {
if (!_spBadgeWanted(m)) { if (!m || _sp.badgeFor === m || !_sp.badgeFor || mossadSpeedCfg().badge === 'off') _spHideBadge(); return; }
if (!_sp.badge) {
const b = document.createElement('div');
b.id = 'mossad-speed-badge';
b.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;padding:1px 6px;border-radius:0 0 0 6px;background:rgba(0,0,0,0.65);' +
'color:#fff;font:600 12px/16px system-ui,sans-serif;';
_sp.badge = b;
_sp.onMove = () => _spPlaceBadge();
window.addEventListener('scroll', _sp.onMove, { capture: true, passive: true });
window.addEventListener('resize', _sp.onMove, { passive: true });
}
_sp.badgeFor = m;
_spPlaceBadge();
}
function _spRememberKey() { return 'mossad_speed_rate'; }
function _spGetLastRate() {
let r = null;
if (_sp.last && typeof _sp.last === 'number' && Math.abs(_sp.last - 1) > 1e-6) {
r = _sp.last;
} else {
try {
const s = localStorage.getItem('mossad_speed_last_rate');
const n = parseFloat(s);
if (isFinite(n) && Math.abs(n - 1) > 1e-6) r = n;
} catch (e) {}
}
return r;
}
function _spSaveLastRate(r) {
if (!r || !isFinite(r) || Math.abs(r - 1) <= 1e-6) return;
_sp.last = r;
try { localStorage.setItem('mossad_speed_last_rate', String(r)); } catch (e) {}
}
function mossadSetRate(m, r) {
r = Math.max(0.0625, Math.round(r * 1000) / 1000);
m._mossadRate = r;
m._mossadGuardUntil = Date.now() + 2000;
try { m.playbackRate = r; } catch (e) { r = Math.min(r, 16); m._mossadRate = r; try { m.playbackRate = r; } catch (e2) {} }
if (mossadSpeedCfg().remember) { try { localStorage.setItem(_spRememberKey(), String(r)); } catch (e) {} }
if (Math.abs(r - 1) > 1e-6) _spSaveLastRate(r);
if (_spBadgeWanted(m)) mossadSpeedShowBadge(m); else _spHideBadge();
if (!_sp.badge || _sp.badgeFor !== m) mossadLightToast('⏩ ' + _spFmt(r) + '×');
return r;
}
function mossadSpeedAction(row, m) {
const list = mossadSpeedList();
const cur = m.playbackRate || 1;
const num = parseFloat(row.v);
switch (row.a) {
case 'badge': {
const curMode = _spGetBadgeMode();
let nextMode = 'boosted';
if (curMode === 'boosted') nextMode = 'always';
else if (curMode === 'always') nextMode = 'off';
else nextMode = 'boosted';
_spSetBadgeMode(nextMode);
if (nextMode === 'off') {
_spHideBadge();
mossadLightToast('⚡ Значок скорости: НЕ показывать');
} else if (nextMode === 'always') {
mossadSpeedShowBadge(m);
mossadLightToast('⚡ Значок скорости: ВСЕГДА');
} else {
if (_spBadgeWanted(m)) mossadSpeedShowBadge(m); else _spHideBadge();
mossadLightToast('⚡ Значок скорости: когда > 1×');
}
return;
}
case 'faster': case 'slower': {
const up = row.a === 'faster';
let next;
if (isFinite(num) && num > 0) next = up ? cur + num : cur - num;
else next = up ? (list.find(x => x > cur + 1e-6) || list[list.length - 1] || cur) : (list.slice().reverse().find(x => x < cur - 1e-6) || list[0] || cur);
if (Math.abs(cur - 1) > 1e-6) _spSaveLastRate(cur);
mossadSetRate(m, next);
return;
}
case 'rewind': case 'advance': {
const s = isFinite(num) ? num : 5;
try { m.currentTime = Math.max(0, (m.currentTime || 0) + (row.a === 'advance' ? s : -s)); } catch (e) {}
return;
}
case 'reset': {
if (Math.abs(cur - 1) > 1e-6) {
_spSaveLastRate(cur);
mossadSetRate(m, 1);
mossadLightToast('⏪ Скорость: 1×');
} else {
let target = _spGetLastRate();
if (!target) {
const favRow = (mossadSpeedCfg().rows || []).find(r => r && r.a === 'fav');
const favVal = favRow ? parseFloat(favRow.v) : NaN;
target = (isFinite(favVal) && favVal > 0) ? favVal : 2.0;
}
_spSaveLastRate(target);
mossadSetRate(m, target);
mossadLightToast('⏩ Скорость: ' + _spFmt(target) + '×');
}
return;
}
case 'fav': {
if (Math.abs(cur - 1) > 1e-6) _spSaveLastRate(cur);
const favRate = (isFinite(num) && num > 0) ? num : 2.0;
_spSaveLastRate(favRate);
mossadSetRate(m, favRate);
return;
}
}
}
function _spOnKey(e) {
if (e.repeat && !/^(faster|slower|rewind|advance)$/.test((mossadSpeedMatch(e) || {}).a || '')) return;
if (window.capturingFor != null || window.mossadSpeedCapturing) return;
const row = mossadSpeedMatch(e);
if (!row || _spEditable(document.activeElement) || _spEditable(e.target)) return;
const m = mossadSpeedTarget();
if (!m) return;
mossadSpeedAction(row, m);
}
window.addEventListener('keydown', _spOnKey, true);
window.addEventListener('pointermove', (e) => { _sp.x = e.clientX; _sp.y = e.clientY; }, { capture: true, passive: true });
window.addEventListener('ratechange', (e) => {
const m = e.target;
if (!m || m._mossadRate == null) { if (m === _sp.badgeFor) _spPlaceBadge(); return; }
if (Math.abs(m.playbackRate - m._mossadRate) > 1e-6 && (Date.now() < m._mossadGuardUntil || mossadSpeedCfg().hold)) {
try { m.playbackRate = m._mossadRate; } catch (err) {}
return;
}
if (m === _sp.badgeFor) _spPlaceBadge();
}, true);
window.addEventListener('play', (e) => {
const m = e.target;
const c = mossadSpeedCfg();
if (!c.enabled || !m || (m.tagName !== 'VIDEO' && !(c.audio && m.tagName === 'AUDIO'))) return;
if (c.remember && m._mossadRate == null) {
let r = NaN;
try { r = parseFloat(localStorage.getItem(_spRememberKey())); } catch (err) {}
if (isFinite(r) && r > 0 && Math.abs(r - (m.playbackRate || 1)) > 1e-6) { m._mossadRate = r; m._mossadGuardUntil = Date.now() + 2000; try { m.playbackRate = r; } catch (err) {} }
}
if (_spBadgeWanted(m)) mossadSpeedShowBadge(m); else _spHideBadge();
}, true);
function mossadSpeedOwners(binding, comboId, exceptIdx) {
const id = comboId(binding);
if (!id) return [];
const c = mossadSpeedCfg();
const names = Object.fromEntries(MOSSAD_SPEED_ACTIONS);
return c.rows.map((r, i) => ({ r, i })).filter(({ r, i }) => i !== exceptIdx && r.code && comboId({ key: r.key, code: r.code, ctrl: r.ctrl, alt: r.alt, shift: r.shift }) === id)
.map(({ r, i }) => ({ label: '🎬 ' + (names[r.a] || r.a) + (r.v !== '' ? ' ' + r.v : ''), clear: () => {
const rows = mossadSpeedCfg().rows.slice(); if (rows[i]) rows[i] = Object.assign({}, rows[i], { code: '', key: '' }); mossadSpeedSave({ rows });
} }));
}
function mossadSpeedComboId(b) {
if (!b || !(b.code || b.key)) return '';
return [b.ctrl, b.alt, b.shift].map(x => x ? 1 : 0).join('') + '|' + (b.code || String(b.key).toLowerCase());
}
let mossadLightHkHook = null;

// ── src/light/ui.js ──
const mossadLightSections = [];
mossadLightSections.push({ id: 'dnd', render(box) {
const c = mossadDndCfg();
const sec = document.createElement('div');
sec.setAttribute('data-light', 'dnd');
sec.style.cssText = 'background:#1f2937;border:1px solid #374151;border-radius:6px;padding:8px;margin-bottom:8px;font-size:12px;color:#d1d5db;';
sec.innerHTML = `<div style="font-weight:bold;color:#fff;margin-bottom:4px;">⬇ DND: скачивание по клику с модификатором (все сайты)</div>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin-bottom:4px;"><input data-dnd-cfg="enabled" type="checkbox" ${c.enabled ? 'checked' : ''} style="accent-color:#3b82f6;"> Включено</label>
            <label style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">Левый клик (скачать):
              <select data-dnd-cfg="leftMod" style="background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 6px;font-size:12px;">
                <option value="ctrl">Ctrl</option>
                <option value="alt">Alt</option>
                <option value="shift">Shift</option>
                <option value="ctrl+shift">Ctrl+Shift</option>
                <option value="alt+shift">Alt+Shift</option>
                <option value="ctrl+alt">Ctrl+Alt</option>
              </select>
              + клик
            </label>
            <label style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">Правый клик (меню):
              <select data-dnd-cfg="rightMod" style="background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 6px;font-size:12px;">
                <option value="ctrl">Ctrl</option>
                <option value="alt">Alt</option>
                <option value="shift">Shift</option>
                <option value="ctrl+shift">Ctrl+Shift</option>
                <option value="alt+shift">Alt+Shift</option>
                <option value="ctrl+alt">Ctrl+Alt</option>
              </select>
              + ПКМ
            </label>
            <label style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">Подпапка в «Загрузках»:
              <input data-dnd-cfg="folder" type="text" value="${String(c.folder).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}" placeholder="пусто — корень" style="width:120px;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 6px;font-size:12px;"></label>
            <div data-dnd-desc style="color:#9ca3af;line-height:1.35;"></div>`;
sec.querySelector('[data-dnd-cfg="enabled"]').onchange = (e) => mossadDndSave({ enabled: e.target.checked });
const f = sec.querySelector('[data-dnd-cfg="folder"]');
f.onchange = () => { const v = mossadDndNormFolder(f.value); f.value = v; mossadDndSave({ folder: v }); };
const selLeft = sec.querySelector('[data-dnd-cfg="leftMod"]');
const selRight = sec.querySelector('[data-dnd-cfg="rightMod"]');
const descEl = sec.querySelector('[data-dnd-desc]');
const modLabel = (k) => ({ ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', 'ctrl+shift': 'Ctrl+Shift', 'alt+shift': 'Alt+Shift', 'ctrl+alt': 'Ctrl+Alt' }[k] || k);
const _updateDesc = () => {
const lm = selLeft.value, rm = selRight.value;
descEl.textContent = modLabel(lm) + ' + левый клик по картинке/видео — скачать. ' + modLabel(rm) + ' + правый клик — меню: Скачать, Папка…, Копировать кадр, Улучшить и скопировать. Для подпапок в Tampermonkey: Настройки → «Режим загрузки: Browser API».';
};
selLeft.value = c.leftMod || 'ctrl';
selRight.value = c.rightMod || 'ctrl';
selLeft.onchange = (e) => { mossadDndSave({ leftMod: e.target.value }); _updateDesc(); };
selRight.onchange = (e) => { mossadDndSave({ rightMod: e.target.value }); _updateDesc(); };
_updateDesc();
box.appendChild(sec);
} });
mossadLightSections.push({ id: 'speed', render(box) {
const c = mossadSpeedCfg(true);
const esc = (x) => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const inCss = 'background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 6px;font-size:12px;';
const sec = document.createElement('div');
sec.setAttribute('data-light', 'speed');
sec.style.cssText = 'background:#1f2937;border:1px solid #374151;border-radius:6px;padding:8px;margin-bottom:8px;font-size:12px;color:#d1d5db;';
const keyLabel = (r) => r.code ? [r.ctrl && 'Ctrl', r.alt && 'Alt', r.shift && 'Shift', r.code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ').replace('Num Decimal', 'Num .')].filter(Boolean).join('+') : '—';
const cb = (k, t) => `<label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin-bottom:3px;"><input data-sp-cfg="${k}" type="checkbox" ${c[k] ? 'checked' : ''} style="accent-color:#3b82f6;"> ${t}</label>`;
sec.innerHTML = `<div style="font-weight:bold;color:#fff;margin-bottom:4px;">⏩ Видео / скорость (все сайты)</div>
            <div data-sp-rows style="display:flex;flex-direction:column;gap:3px;margin-bottom:4px;"></div>
            <button data-sp-add style="background:#374151;border:1px solid #4b5563;border-radius:4px;color:#e5e7eb;padding:2px 10px;cursor:pointer;font-size:12px;margin-bottom:8px;">+ Добавить</button>
            ${cb('enabled', 'Включено')}${cb('remember', 'Запоминать скорость')}${cb('hold', 'Удерживать скорость (если сайт её сбрасывает)')}${cb('audio', 'Работать на аудио')}
            <label style="display:flex;align-items:center;gap:6px;margin:4px 0;">Значок скорости:
              <select data-sp-cfg="badge" style="${inCss}"><option value="boosted">показывать, когда > 1×</option><option value="always">всегда</option><option value="off">не показывать</option></select></label>
            <label style="display:flex;align-items:center;gap:6px;">Скорости:
              <input data-sp-cfg="list" type="text" value="${esc(c.list)}" style="flex:1;min-width:0;${inCss}"></label>
            <div style="color:#9ca3af;line-height:1.35;margin-top:4px;">Медленнее/Быстрее: значение пусто — соседняя скорость из списка, число — шаг. Назад/Вперёд — секунды. Сброс: ≠1 → 1, при 1 — прошлая. Клавиши работают на всех сайтах, кроме полей ввода.</div>`;
sec.querySelector('[data-sp-cfg="badge"]').value = (typeof _spGetBadgeMode === "function" ? _spGetBadgeMode() : c.badge);
['enabled', 'remember', 'hold', 'audio'].forEach(k => { sec.querySelector(`[data-sp-cfg="${k}"]`).onchange = (e) => mossadSpeedSave({ [k]: e.target.checked }); });
sec.querySelector('[data-sp-cfg="badge"]').onchange = (e) => { if (typeof _spSetBadgeMode === 'function') _spSetBadgeMode(e.target.value); mossadSpeedSave({ badge: e.target.value }); const m = mossadSpeedTarget(); if (m) { if (_spBadgeWanted(m)) mossadSpeedShowBadge(m); else _spHideBadge(); } };
const listIn = sec.querySelector('[data-sp-cfg="list"]');
listIn.onchange = () => { const v = listIn.value.trim() || MOSSAD_SPEED_LIST_DEFAULT; mossadSpeedSave({ list: v }); listIn.value = v; };
const rowsBox = sec.querySelector('[data-sp-rows]');
const opts = MOSSAD_SPEED_ACTIONS.map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
const setRows = (rows) => { mossadSpeedSave({ rows }); paint(); };
const paint = () => {
const rows = mossadSpeedCfg().rows;
rowsBox.innerHTML = rows.map((r, i) => `<div data-sp-row="${i}" style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
                <select data-sp="a" style="width:190px;${inCss}">${opts}</select>
                <button data-sp="key" style="min-width:70px;${inCss}cursor:pointer;color:#93c5fd;font-weight:bold;">${esc(keyLabel(r))}</button>
                <input data-sp="v" type="text" value="${esc(r.v)}" placeholder="${r.a === 'slower' || r.a === 'faster' ? 'шаг списка' : (r.a === 'fav' ? '2' : (r.a === 'reset' || r.a === 'badge' ? '' : '5'))}" ${r.a === 'reset' || r.a === 'badge' ? 'disabled' : ''} style="width:60px;${inCss}">
                <button data-sp="x" title="Удалить строку" style="background:#374151;border:1px solid #4b5563;border-radius:4px;color:#f87171;cursor:pointer;padding:1px 7px;">X</button></div>`).join('');
rowsBox.querySelectorAll('[data-sp-row]').forEach(el => { el.querySelector('[data-sp="a"]').value = rows[+el.dataset.spRow].a; });
};
rowsBox.addEventListener('change', (e) => {
const rowEl = e.target.closest('[data-sp-row]'); if (!rowEl) return;
const i = +rowEl.dataset.spRow, rows = mossadSpeedCfg().rows.slice(), k = e.target.getAttribute('data-sp');
if (k === 'a') { rows[i] = Object.assign({}, rows[i], { a: e.target.value }); setRows(rows); }
if (k === 'v') { rows[i] = Object.assign({}, rows[i], { v: e.target.value.trim() }); mossadSpeedSave({ rows }); }
});
rowsBox.addEventListener('click', (e) => {
const b = e.target.closest('button[data-sp]'); if (!b) return;
e.preventDefault(); e.stopPropagation();
const rowEl = b.closest('[data-sp-row]'); const i = +rowEl.dataset.spRow;
if (b.dataset.sp === 'x') { const rows = mossadSpeedCfg().rows.slice(); rows.splice(i, 1); setRows(rows); return; }
b.textContent = '...'; b.style.color = '#ef4444';
window.mossadSpeedCapturing = true;
const h = (ev) => {
ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(ev.key)) return;
window.removeEventListener('keydown', h, true);
window.mossadSpeedCapturing = false;
if (ev.key === 'Escape') { paint(); return; }
const nb = { key: ev.key, code: ev.code || '', ctrl: ev.ctrlKey, alt: ev.altKey, shift: ev.shiftKey };
const own = mossadSpeedOwners(nb, mossadLightHkHook ? mossadLightHkHook.comboId : mossadSpeedComboId, i);
const hk = mossadLightHkHook ? mossadLightHkHook.owners(nb) : [];
const all = own.concat(hk);
const apply = () => { const rows = mossadSpeedCfg().rows.slice(); rows[i] = Object.assign({}, rows[i], nb); setRows(rows); };
if (!all.length) { apply(); return; }
const box2 = document.createElement('div');
box2.className = 'mossad-sp-conflict';
box2.style.cssText = 'flex-basis:100%;color:#fbbf24;display:flex;gap:6px;align-items:center;flex-wrap:wrap;';
box2.innerHTML = '<span>Эта клавиша уже занята: <b></b>. Переназначить?</span><button data-yes style="background:#b91c1c;border:none;color:#fff;border-radius:4px;padding:1px 8px;cursor:pointer;">Да</button><button data-no style="background:#374151;border:none;color:#e5e7eb;border-radius:4px;padding:1px 8px;cursor:pointer;">Отмена</button>';
box2.querySelector('b').textContent = all.map(o => o.label).join(', ');
rowEl.appendChild(box2);
b.textContent = keyLabel(Object.assign({ a: '' }, nb)); b.style.color = '#fbbf24';
box2.querySelector('[data-yes]').onclick = (e2) => { e2.stopPropagation(); all.forEach(o => o.clear()); apply(); };
box2.querySelector('[data-no]').onclick = (e2) => { e2.stopPropagation(); paint(); };
};
window.addEventListener('keydown', h, true);
});
sec.querySelector('[data-sp-add]').onclick = (e) => { e.preventDefault(); setRows(mossadSpeedCfg().rows.concat([_spRow('faster', '', '', '')])); };
paint();
box.appendChild(sec);
} });
function mossadLightRenderSettings(container) {
container.innerHTML = '';
for (const s of mossadLightSections) { try { s.render(container); } catch (e) { console.warn('[MOSSAD] light settings', s.id, e); } }
}
function mossadLightOpenPanel() {
let p = document.getElementById('mossad-light-panel');
if (p) { p.remove(); return; }
p = document.createElement('div');
p.id = 'mossad-light-panel';
p.style.cssText = 'position:fixed;top:40px;right:20px;z-index:2147483646;width:440px;max-width:94vw;max-height:85vh;overflow:auto;background:rgba(17,24,39,0.97);' +
'border:1px solid #4b5563;border-radius:10px;padding:10px 12px;box-shadow:0 10px 30px rgba(0,0,0,0.6);font:12px system-ui,sans-serif;color:#e5e7eb;';
p.innerHTML = '<div style="display:flex;align-items:center;margin-bottom:6px;"><b style="flex:1;">🎬 MOSSAD: видео и DND</b><button data-x style="background:none;border:none;color:#9ca3af;font-size:16px;cursor:pointer;">×</button></div><div data-body></div>';
(document.body || document.documentElement).appendChild(p);
p.querySelector('[data-x]').onclick = () => p.remove();
mossadLightRenderSettings(p.querySelector('[data-body]'));
}
try { if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('🎬 MOSSAD: видео и DND', mossadLightOpenPanel); } catch (e) {}

// ── src/core/domain.js ──
const SCRIPT_VERSION = (typeof GM_info !== 'undefined' && GM_info.script && GM_info.script.version) ? GM_info.script.version : '1.4.55';
console.log(`%c[MOSSAD v${SCRIPT_VERSION}] Скрипт загружен`, 'color:#10b981; font-weight:bold');
const hostname = location.hostname.toLowerCase();
function getRootDomain(host) {
const parts = host.split('.');
if (parts.length <= 2) return host;
return parts.slice(-2).join('.');
}
const rootDomain = getRootDomain(hostname);
function mossadCanonicalSite(host) {
const h = String(host || '').toLowerCase();
if (h.includes('huggingface.co') || h.includes('hf.space')) return 'huggingface.co';
if (h.includes('pinterest.ru') || h.includes('pinterest.com')) return 'pinterest.com';
if (h.includes('vk.video') || h.includes('vkvideo.ru')) return 'vkvideo.ru';
if (h.includes('xv-ru.com') || h.includes('xvideos.com') || h.includes('xvideos2.com') || h.includes('xnxx.com')) return 'xvideos.com';
if (h.includes('xhamster.com') || h.includes('xhamster.desi') || h.includes('xhamster2.com')) return 'xhamster.com';
return getRootDomain(h);
}
const canonicalDomain = mossadCanonicalSite(hostname);
const STORAGE_KEY = `mossad_${canonicalDomain.replace(/[^a-z0-9]/g, '_')}_config`;
const MOSSAD_BUILTIN_SITES = ['grok.com', 'redgifs.com', 'pinterest.com', 'pinterest.ru', 'civitai.red', 'vkvideo.ru', 'vk.video', 'noodlemagazine.com', 'instagram.com', 'huggingface.co', 'hf.space', 'xv-ru.com', 'xvideos.com', 'faphouse.com', 'xhamster.com', 'xhamster.desi', 'xhamster2.com', 'telegram.org'];
const MOSSAD_SITES_GM_KEY = 'mossad_sites';
function mossadNormSite(s) {
let d = String(s == null ? '' : s).trim().toLowerCase();
d = d.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[/?#]/)[0].replace(/:\d+$/, '');
d = d.replace(/^\*\./, '').replace(/^\.+|\.+$/g, '').replace(/^www\./, '');
return /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(d) ? d : '';
}
function mossadHostMatches(host, site) {
const d = mossadNormSite(site);
const h = String(host || '').toLowerCase();
return !!d && (h === d || h.endsWith('.' + d));
}
function mossadReadUserSites() {
let raw = null;
try { if (typeof GM_getValue === 'function') raw = GM_getValue(MOSSAD_SITES_GM_KEY, null); } catch (e) {}
let arr = raw;
try { if (typeof raw === 'string') arr = JSON.parse(raw); } catch (e) { arr = null; }
if (!Array.isArray(arr)) return [];
const out = [];
for (const x of arr) { const d = mossadNormSite(x); if (d && !out.includes(d)) out.push(d); }
return out;
}
function mossadWriteUserSites(list) {
const out = [];
for (const x of (list || [])) { const d = mossadNormSite(x); if (d && !out.includes(d) && !MOSSAD_BUILTIN_SITES.includes(d)) out.push(d); }
try { if (typeof GM_setValue === 'function') { GM_setValue(MOSSAD_SITES_GM_KEY, JSON.stringify(out)); return out; } } catch (e) {}
return null;
}
const MOSSAD_SITES_META_KEY = 'mossad_sites_meta';
const MOSSAD_SITE_CATEGORIES = {
video: { id: 'video', label: 'Видео', icon: '🎬', sites: ['faphouse.com', 'xvideos.com', 'xv-ru.com', 'xnxx.com', 'xhamster.com', 'xhamster.desi', 'xhamster2.com', 'noodlemagazine.com', 'vkvideo.ru', 'vk.video', 'pornhub.com'] },
feed: { id: 'feed', label: 'Ленты / Пины', icon: '📌', sites: ['pinterest.com', 'pinterest.ru', 'instagram.com', 'redgifs.com'] },
ai: { id: 'ai', label: 'Нейросети', icon: '🤖', sites: ['grok.com', 'huggingface.co', 'hf.space', 'civitai.red'] },
general: { id: 'general', label: 'Общие', icon: '🌐', sites: [] }
};
function mossadGetSiteCategory(site) {
const d = mossadNormSite(site);
if (!d) return MOSSAD_SITE_CATEGORIES.general;
for (const cat of ['video', 'feed', 'ai']) {
if (MOSSAD_SITE_CATEGORIES[cat].sites.some(s => d === s || d.endsWith('.' + s))) {
return MOSSAD_SITE_CATEGORIES[cat];
}
}
return MOSSAD_SITE_CATEGORIES.general;
}
function mossadReadSiteMeta() {
let raw = null;
try { if (typeof GM_getValue === 'function') raw = GM_getValue(MOSSAD_SITES_META_KEY, null); } catch (e) {}
let obj = raw;
try { if (typeof raw === 'string') obj = JSON.parse(raw); } catch (e) { obj = null; }
if (!obj || typeof obj !== 'object') obj = {};
return obj;
}
function mossadWriteSiteMeta(meta) {
try { if (typeof GM_setValue === 'function') { GM_setValue(MOSSAD_SITES_META_KEY, JSON.stringify(meta)); return true; } } catch (e) {}
return false;
}
function mossadRecordSiteVisit(site) {
const d = mossadNormSite(site);
if (!d) return;
const meta = mossadReadSiteMeta();
meta.stats = meta.stats || {};
meta.stats[d] = meta.stats[d] || { visits: 0, downloads: 0, lastVisited: 0 };
meta.stats[d].visits = (meta.stats[d].visits || 0) + 1;
meta.stats[d].lastVisited = Date.now();
mossadWriteSiteMeta(meta);
}
function mossadRecordSiteDownload(site) {
const d = mossadNormSite(site);
if (!d) return;
const meta = mossadReadSiteMeta();
meta.stats = meta.stats || {};
meta.stats[d] = meta.stats[d] || { visits: 0, downloads: 0, lastVisited: 0 };
meta.stats[d].downloads = (meta.stats[d].downloads || 0) + 1;
meta.stats[d].lastDownloaded = Date.now();
mossadWriteSiteMeta(meta);
}
function mossadGetSiteStatsSummary() {
const meta = mossadReadSiteMeta();
const stats = meta.stats || {};
const first = meta.firstAdded || (MOSSAD_BUILTIN_SITES.length ? MOSSAD_BUILTIN_SITES[0] : '—');
const last = meta.lastAdded || (MOSSAD_BUILTIN_SITES.length ? MOSSAD_BUILTIN_SITES[MOSSAD_BUILTIN_SITES.length - 1] : '—');
let topDomain = '—';
let topScore = 0;
for (const [dom, st] of Object.entries(stats)) {
const score = (st.visits || 0) + (st.downloads || 0) * 3;
if (score > topScore) {
topScore = score;
topDomain = dom;
}
}
return {
firstAdded: first,
lastAdded: last,
mostFrequent: topDomain,
topScore: topScore,
stats: stats
};
}
function mossadIsBuiltinHost(host) { return MOSSAD_BUILTIN_SITES.some(d => mossadHostMatches(host, d)); }
function mossadIsHostAllowed(host) { return mossadIsBuiltinHost(host) || mossadReadUserSites().some(d => mossadHostMatches(host, d)); }
function mossadAddUserSite(site) {
const d = mossadNormSite(site);
if (!d) return '';
if (MOSSAD_BUILTIN_SITES.includes(d)) return d;
const list = mossadReadUserSites();
if (!list.includes(d)) list.push(d);
const ok = mossadWriteUserSites(list);
if (ok) {
const meta = mossadReadSiteMeta();
if (!meta.firstAdded) meta.firstAdded = d;
meta.lastAdded = d;
meta.sites = meta.sites || {};
meta.sites[d] = { addedAt: Date.now() };
mossadWriteSiteMeta(meta);
}
return ok ? d : '';
}
function mossadRemoveUserSite(hostOrSite) {
const h = mossadNormSite(hostOrSite);
const list = mossadReadUserSites();
const keep = list.filter(d => d !== h && !mossadHostMatches(h, d));
if (keep.length === list.length) return 0;
return mossadWriteUserSites(keep) ? list.length - keep.length : 0;
}
try {
const _legacyCfg = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
if (_legacyCfg && Array.isArray(_legacyCfg.allowedDomains) && typeof GM_setValue === 'function') {
const cur = mossadReadUserSites();
const add = _legacyCfg.allowedDomains.map(mossadNormSite).filter(d => d && !MOSSAD_BUILTIN_SITES.includes(d) && !cur.includes(d));
if (add.length) { mossadWriteUserSites(cur.concat(add)); console.log('[MOSSAD] v1.3.50: сайты перенесены в общий список:', add.join(', ')); }
delete _legacyCfg.allowedDomains;
if (Object.keys(_legacyCfg).length) localStorage.setItem(STORAGE_KEY, JSON.stringify(_legacyCfg));
else localStorage.removeItem(STORAGE_KEY);
}
} catch (e) {}
const _isAllowed = mossadIsHostAllowed(hostname);
let _mossadMenuId = null;
let mossadOpenSettingsHook = null;
let mossadOpenWizardHook = null;
let _mossadWizardMenuId = null;
function mossadRegisterSiteMenu() {
if (typeof GM_registerMenuCommand !== 'function') return;
try { if (_mossadMenuId !== null && typeof GM_unregisterMenuCommand === 'function') GM_unregisterMenuCommand(_mossadMenuId); } catch (e) {}
try { if (_mossadWizardMenuId !== null && typeof GM_unregisterMenuCommand === 'function') GM_unregisterMenuCommand(_mossadWizardMenuId); } catch (e) {}
_mossadMenuId = null;
_mossadWizardMenuId = null;
const builtin = mossadIsBuiltinHost(hostname);
const added = !builtin && mossadIsHostAllowed(hostname);
let title, fn;
if (builtin) {
if (!_isAllowed || typeof mossadOpenSettingsHook !== 'function') return;
title = '🌍 Сайты MOSSAD';
fn = () => { try { mossadOpenSettingsHook('sites'); } catch (e) {} };
} else if (added) {
title = '➖ Убрать этот сайт из MOSSAD';
fn = () => {
mossadRemoveUserSite(hostname);
mossadRegisterSiteMenu();
if (confirm(`MOSSAD: ${hostname} убран из списка сайтов.\nПерезагрузить страницу, чтобы выключить скрипт здесь?`)) location.reload();
};
} else {
title = '➕ Добавить этот сайт в MOSSAD';
fn = () => {
const d = mossadAddUserSite(hostname);
if (!d) { alert('MOSSAD: не удалось сохранить (GM-хранилище недоступно)'); return; }
mossadRegisterSiteMenu();
try { if (typeof GM_setValue === 'function') GM_setValue('mossad_wizard_pending_' + d, true); } catch (e) {}
if (confirm(`MOSSAD: ${d} добавлен в список сайтов.\nПерезагрузить страницу, чтобы открыть мастер первичной настройки сайта?`)) location.reload();
};
}
try { _mossadMenuId = GM_registerMenuCommand(title, fn); } catch (e) {}
if (_isAllowed && typeof mossadOpenWizardHook === 'function') {
try { _mossadWizardMenuId = GM_registerMenuCommand('🪄 Мастер настройки сайта (' + hostname + ')', () => mossadOpenWizardHook(hostname)); } catch (e) {}
}
}
mossadRegisterSiteMenu();
if (!_isAllowed) return;
try { mossadRecordSiteVisit(rootDomain); } catch (e) {}

// ── v1.3.54: дальше — только на сайтах из списка (на остальных V8 тело лишь пред-разбирает) ──
mossadMain();
function mossadMain() {

// ── src/core/boot.js ──
var SESSION_ACTIVE_KEY = `mossad_${rootDomain.replace(/[^a-z0-9]/g, '_')}_active`;
var SESSION_STATE_KEY = `mossad_${rootDomain.replace(/[^a-z0-9]/g, '_')}_wstate`;
var SESSION_PAUSED_KEY = `mossad_${rootDomain.replace(/[^a-z0-9]/g, '_')}_paused`;
var SESSION_NAV_KEY = 'mossad_navigating';
var slideshowActive = sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true';
var slideshowPaused = sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true';
mossadOpenSettingsHook = openSettingsWindow;
mossadOpenWizardHook = (h) => { if (typeof mossadOpenSiteWizard === 'function') mossadOpenSiteWizard(h); };
mossadLightHkHook = {
comboId: (b) => hotkeyComboId(b),
owners: (b) => {
const id = hotkeyComboId(b);
if (!id || !config.hk) return [];
return Object.keys(config.hk).filter(k => hotkeyComboId(config.hk[k]) === id)
.map(k => ({ label: 'MOSSAD: ' + k, clear: () => { config.hk[k] = normalizeHotkeyBinding(null); Settings.save(); } }));
},
};
mossadRegisterSiteMenu();
if (typeof GM_addValueChangeListener === 'function') {
try {
GM_addValueChangeListener(MOSSAD_SITES_GM_KEY, (name, oldVal, newVal, remote) => {
if (!remote) return;
mossadRegisterSiteMenu();
try { mossadSitesRerender(); } catch (e) {}
});
} catch (e) {}
}

// ── src/core/config.js ──
const DEFAULT_CONFIG = {
slideshowMode: 'auto',
slideshowOrientation: 'h',
slideshowLoopMode: 'off',
loopFeed: false,
slideshowDirections: ['up'],
videoLoops: 1,
videoAutoAdvanceOnEnd: true,
slideshowDelay: 1,
delayAfterVideo: 1,
downloadType: 'none',
pdAction: 'upns',
stopOnTabSwitch: false,
stopOnBrsrSwitch: false,
playInWindowMode: 'popup',
floatOnTabSwitch: false,
floatWinWidth: 854,
floatWinHeight: 480,
floatWinLeft: 100,
floatWinTop: 100,
deleteAutoconfirm: true,
deleteHoldpost: true,
allowDuplicates: false,
checkHistory: ['grok.com', 'redgifs.com', 'xvideos.com', 'xhamster.com'].includes(typeof canonicalDomain !== 'undefined' ? canonicalDomain : activeSiteKey),
askAccountIfMissing: false,
hfWarnUnsaved: true,
hfDownloadInput: false,
dblPosition: 'end',
githubToken: '',
githubConfigPath: 'mossad-config.json',
filenameTemplate: '',
filenameTemplateEnabled: true,
hfAutoSave: 'off',
playlistRows: 30,
playlistWidth: 0,
widgetZoom: 0.9,
closePanelOnOutsideClick: true,
collectWatchSec: 30,
showSoundToast: true,
debugSlideshow: false,
pinterestMode: 'rand',
promptHotkeysOn: true,
promptHotkeys: 'download',
grokNoPromptKeys: 'RWEZXGVCF',
grokKeepSound: true,
grokQuotaEnabled: true,
grokHistPillEnabled: true,
grokPillsCompact: false,
grokQuotaSep: ' · ',
grokQuotaTimeMode: 'auto',
grokQuotaPos: null,
grokCollapsePromptOnNav: true,
grokHistoryDwellSec: 5,
pinterestJumpKeys: 'focus',
relatedNavPreset: 'cycle',
relatedNavArrows: true,
pinterestDir: 'fwd',
pinterestFilterType: 'ratio',
pinterestPhotoPercent: 50,
pinterestMaxVideoDuration: 0,
pinterestAutoFS: false,
autoFS: false,
pinterestHistory: [],
pinterestHistoryIdx: -1,
hk: {
download: { key: 'PageDown', ctrl: false, alt: false, shift: false },
upscale: { key: '+', ctrl: false, alt: false, shift: true },
deleteVid: { key: 'Delete', ctrl: false, alt: false, shift: false },
sound: { key: 'ScrollLock', ctrl: false, alt: false, shift: false },
playPause: { key: 'Pause', ctrl: false, alt: false, shift: false },
help: { key: 'F1', ctrl: true, alt: false, shift: false },
history: { key: 'Home', ctrl: false, alt: false, shift: false },
slideshowPanel: { key: 'Insert', ctrl: true, alt: false, shift: false },
slideshowStart: { key: 'Insert', ctrl: false, alt: false, shift: true },
galleryPlayPause: { key: 'Insert', ctrl: false, alt: false, shift: false },
galleryStop: { key: '', ctrl: false, alt: false, shift: false },
focusWidget: { key: 'F7', ctrl: false, alt: false, shift: false },
snapWidget: { key: 'F8', ctrl: false, alt: false, shift: false },
openTodos: { key: '', ctrl: false, alt: false, shift: false },
xvDoubleSize: { key: 't', ctrl: false, alt: false, shift: false },
expand: { key: 'f', ctrl: false, alt: false, shift: false },
grokCycle: { key: '\\', ctrl: false, alt: false, shift: false },
nextSlide: { key: 'ArrowRight', ctrl: false, alt: false, shift: false },
prevSlide: { key: 'ArrowLeft', ctrl: false, alt: false, shift: false },
nextGroup: { key: 'PageDown', ctrl: false, alt: true, shift: false },
prevGroup: { key: 'PageUp', ctrl: false, alt: true, shift: false },
duplicateNext: { key: ' ', ctrl: true, alt: false, shift: false },
rewind: { key: 'r', ctrl: false, alt: true, shift: false },
generate: { key: 'Enter', ctrl: true, alt: false, shift: false },
grokFirstSlide: { key: '1', ctrl: false, alt: true, shift: false },
grokHistBack: { key: '2', ctrl: false, alt: true, shift: false },
grokHistFwd: { key: '3', ctrl: false, alt: true, shift: false },
grokLastSlide: { key: '4', ctrl: false, alt: true, shift: false },
updateScript: { key: 'F5', ctrl: true, alt: false, shift: true, meta: false },
playInWindow: { key: '', ctrl: false, alt: false, shift: false },
stickyPlayer: { key: 'V', ctrl: false, alt: false, shift: true },
}
};
const activeSiteKey = (typeof canonicalDomain !== 'undefined' ? canonicalDomain : rootDomain);
const SITE_CONFIG_GM_KEY = `mossad_site_${activeSiteKey.replace(/[^a-z0-9]/g, '_')}_config`;
const LOOP_SINGLE_LS_KEY = 'mossad_loop_single';
function mossadGetLoopSingle() {
try {
const v = localStorage.getItem(LOOP_SINGLE_LS_KEY);
if (v === '0' || v === 'false') return false;
if (v === '1' || v === 'true') return true;
} catch (e) {}
return true;
}
function mossadSetLoopSingle(enabled) {
const val = !!enabled;
try { localStorage.setItem(LOOP_SINGLE_LS_KEY, val ? '1' : '0'); } catch (e) {}
return val;
}
let config = {};
let siteHasSavedConfig = false;
try {
let gmStored = null;
if (typeof GM_getValue === 'function') {
const raw = GM_getValue(SITE_CONFIG_GM_KEY, null);
if (raw) gmStored = (typeof raw === 'string' ? JSON.parse(raw) : raw);
}
const localRaw = localStorage.getItem(STORAGE_KEY);
const localStored = localRaw ? JSON.parse(localRaw) : null;
if (gmStored && typeof gmStored === 'object') {
config = gmStored;
siteHasSavedConfig = true;
} else if (localStored && typeof localStored === 'object') {
config = localStored;
siteHasSavedConfig = true;
if (typeof GM_setValue === 'function') {
try { GM_setValue(SITE_CONFIG_GM_KEY, JSON.stringify(config)); } catch (_) {}
}
}
} catch (e) {}
const GLOBAL_DEFAULTS_GM_KEY = 'mossad_global_defaults';
const GLOBAL_DEFAULT_KEYS = [
'slideshowDelay', 'videoLoops', 'videoAutoAdvanceOnEnd', 'delayAfterVideo', 'slideshowDirections', 'loopFeed',
'downloadType', 'pdAction', 'filenameTemplateEnabled',
'stopOnTabSwitch', 'stopOnBrsrSwitch', 'playInWindowMode', 'floatOnTabSwitch', 'floatWinWidth', 'floatWinHeight', 'floatWinLeft', 'floatWinTop',
'deleteAutoconfirm', 'deleteHoldpost', 'allowDuplicates', 'checkHistory', 'askAccountIfMissing', 'hfWarnUnsaved', 'hfDownloadInput', 'dblPosition',
'autoFS', 'widgetZoom', 'closePanelOnOutsideClick', 'showSoundToast',
'playlistRows', 'playlistWidth', 'collectWatchSec',
'grokQuotaEnabled', 'grokHistPillEnabled', 'grokPillsCompact', 'grokQuotaSep', 'grokQuotaTimeMode',
'grokCollapsePromptOnNav', 'grokHistoryDwellSec',
'pinterestMode', 'pinterestFilterType', 'pinterestPhotoPercent', 'pinterestMaxVideoDuration', 'pinterestAutoFS', 'pinterestJumpKeys',
'relatedNavPreset', 'relatedNavArrows',
];
const GlobalDefaults = {
KEY: GLOBAL_DEFAULTS_GM_KEY,
keys: GLOBAL_DEFAULT_KEYS,
sanitize(src) {
const out = {};
if (!src || typeof src !== 'object') return out;
for (const k of GLOBAL_DEFAULT_KEYS) {
if (!(k in src)) continue;
const f = DEFAULT_CONFIG[k], v = src[k];
if (Array.isArray(f)) { if (Array.isArray(v)) out[k] = v.filter(x => typeof x === 'string'); }
else if (typeof f === 'number') { const n = Number(v); if (isFinite(n)) out[k] = n; }
else if (typeof v === typeof f) out[k] = v;
}
return out;
},
read() {
if (typeof GM_getValue !== 'function') return null;
try {
const raw = GM_getValue(GLOBAL_DEFAULTS_GM_KEY, '');
if (!raw) return null;
const o = GlobalDefaults.sanitize(typeof raw === 'string' ? JSON.parse(raw) : raw);
return Object.keys(o).length ? o : null;
} catch (e) { return null; }
},
write(obj) {
if (typeof GM_setValue !== 'function') return false;
GM_setValue(GLOBAL_DEFAULTS_GM_KEY, JSON.stringify(GlobalDefaults.sanitize(obj)));
return true;
},
clear() { if (typeof GM_setValue === 'function') GM_setValue(GLOBAL_DEFAULTS_GM_KEY, ''); },
factory() { return GlobalDefaults.sanitize(JSON.parse(JSON.stringify(DEFAULT_CONFIG))); },
effective() { return Object.assign(GlobalDefaults.factory(), GlobalDefaults.read() || {}); },
fromConfig(cfg) { return GlobalDefaults.sanitize(JSON.parse(JSON.stringify(cfg || {}))); },
APPLY_KEY: 'mossad_global_defaults_apply',
SEEN_LS_KEY: 'mossad_global_defaults_apply_seen',
readStamp() {
if (typeof GM_getValue !== 'function') return null;
try {
const raw = GM_getValue('mossad_global_defaults_apply', '');
const st = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
return (st && st.id && Array.isArray(st.keys)) ? st : null;
} catch (e) { return null; }
},
writeStamp(keys) {
if (typeof GM_setValue !== 'function') return null;
const st = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, ts: Date.now(), keys: keys.filter(k => GLOBAL_DEFAULT_KEYS.includes(k)) };
GM_setValue('mossad_global_defaults_apply', JSON.stringify(st));
return st;
},
applyStampIfNew(stamp) {
const st = stamp || GlobalDefaults.readStamp();
if (!st) return null;
let seen = '';
try { seen = localStorage.getItem('mossad_global_defaults_apply_seen') || ''; } catch (e) {}
if (seen === st.id) return null;
const vals = GlobalDefaults.effective();
const applied = [];
for (const k of st.keys) {
if (!(k in vals)) continue;
config[k] = JSON.parse(JSON.stringify(vals[k]));
applied.push(k);
}
try {
if (applied.length && GlobalDefaults.siteHasSavedConfig()) persistLocalConfig();
localStorage.setItem('mossad_global_defaults_apply_seen', st.id);
} catch (e) {}
if (applied.length) console.log('[MOSSAD] Общие умолчания применены (штамп ' + st.id + '):', applied.join(', '));
return applied;
},
loadedWithGlobalDefaults: () => !siteHasSavedConfig && !!GlobalDefaults.read(),
siteHasSavedConfig: () => { try { return !!localStorage.getItem(STORAGE_KEY); } catch (e) { return siteHasSavedConfig; } },
};
function mergeDeep(target, source) {
for (const key of Object.keys(source)) {
if (source[key] instanceof Object && key in target) {
Object.assign(source[key], mergeDeep(target[key], source[key]));
}
}
Object.assign(target || {}, source);
return target;
}
{
const base = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
if (!siteHasSavedConfig) {
const gd = GlobalDefaults.read();
if (gd) Object.assign(base, JSON.parse(JSON.stringify(gd)));
}
config = mergeDeep(base, config);
}
if (!(config.pinterestMode === 'rand' || config.pinterestMode === '+1' || /^\d+$/.test(String(config.pinterestMode)))) config.pinterestMode = 'rand';
if (/^\d+$/.test(String(config.pinterestMode))) config.pinterestMode = String(Math.min(30, Math.max(1, parseInt(config.pinterestMode, 10))));
if (config.pinterestDir !== 'back') config.pinterestDir = 'fwd';
if (!['off', 'focus', 'keys', 'badges', 'shift'].includes(config.pinterestJumpKeys)) config.pinterestJumpKeys = 'off';
if (!['cycle', 'digits'].includes(config.relatedNavPreset)) config.relatedNavPreset = 'cycle';
if (typeof config.relatedNavArrows !== 'boolean') config.relatedNavArrows = true;
const GITHUB_TOKEN_GM_KEY = 'mossad_github_token';
const _hasGmStore = (typeof GM_getValue === 'function' && typeof GM_setValue === 'function');
function serializeLocalConfig() {
const copy = Object.assign({}, config);
delete copy.allowedDomains;
if (!_hasGmStore) return JSON.stringify(copy);
delete copy.githubToken;
return JSON.stringify(copy);
}
function persistLocalConfig() {
const serialized = serializeLocalConfig();
try { localStorage.setItem(STORAGE_KEY, serialized); } catch (_) {}
if (typeof GM_setValue === 'function') {
try { GM_setValue(SITE_CONFIG_GM_KEY, serialized); } catch (_) {}
}
}
function normalizeHotkeyBinding(v) {
const clean = (h) => {
const o = { key: (h && typeof h.key === 'string') ? h.key : '', ctrl: !!(h && h.ctrl), alt: !!(h && h.alt), shift: !!(h && h.shift) };
if (h && h.meta) o.meta = true;
if (h && typeof h.code === 'string' && h.code) o.code = h.code;
return o;
};
if (!v || typeof v !== 'object') return clean(null);
const isSlots = Array.isArray(v) || Object.prototype.hasOwnProperty.call(v, '0') || Object.prototype.hasOwnProperty.call(v, '1');
if (!isSlots) return clean(v);
const slots = [v[0], v[1]];
const pick = slots.find(h => h && typeof h === 'object' && h.key);
return clean(pick || null);
}
function isHotkeyBindingClean(v) {
if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
return JSON.stringify(v) === JSON.stringify(normalizeHotkeyBinding(v));
}
function normalizeAllHotkeys() {
if (!config.hk || typeof config.hk !== 'object') return false;
let changed = false;
for (const k of Object.keys(config.hk)) {
if (!isHotkeyBindingClean(config.hk[k])) {
config.hk[k] = normalizeHotkeyBinding(config.hk[k]);
changed = true;
}
}
return changed;
}
function setGithubToken(token) {
config.githubToken = (token || '').trim();
if (_hasGmStore) {
try { GM_setValue(GITHUB_TOKEN_GM_KEY, config.githubToken); } catch(e) {}
}
}
if (_hasGmStore) {
try {
const legacyToken = config.githubToken || '';
const gmToken = GM_getValue(GITHUB_TOKEN_GM_KEY, '') || '';
if (legacyToken && !gmToken) GM_setValue(GITHUB_TOKEN_GM_KEY, legacyToken);
config.githubToken = gmToken || legacyToken;
const rawCfg = localStorage.getItem(STORAGE_KEY);
if (rawCfg) {
const parsedCfg = JSON.parse(rawCfg);
if (parsedCfg && Object.prototype.hasOwnProperty.call(parsedCfg, 'githubToken')) {
delete parsedCfg.githubToken;
localStorage.setItem(STORAGE_KEY, JSON.stringify(parsedCfg));
}
}
} catch(e) {
console.warn('[MOSSAD] githubToken migration failed:', e);
}
}
if (rootDomain.includes('redgifs.com')) {
let storedHasDir = false;
try {
const raw = localStorage.getItem(STORAGE_KEY);
if (raw) {
const parsed = JSON.parse(raw);
if (parsed.slideshowDirections) storedHasDir = true;
}
} catch(e) {}
if (!storedHasDir || (config.slideshowDirections && config.slideshowDirections[0] === 'up')) {
config.slideshowDirections = ['down'];
}
}
if (rootDomain === 'grok.com') {
if (config.filenameTemplate === '{id8}-{domain}.{ext}') {
config.filenameTemplate = '{conv4}-{id4}-{domain}.{ext}';
}
}
const isOldDlShiftPd = (h) => h && h.key === 'PageDown' && h.shift && !h.ctrl && !h.alt;
const isOldNextPd = (h) => h && h.key === 'PageDown' && !h.shift && !h.ctrl && !h.alt;
const isOldPrevPu = (h) => h && h.key === 'PageUp' && !h.shift && !h.ctrl && !h.alt;
if (Array.isArray(config.hk.download)) {
if (config.hk.download.some(isOldDlShiftPd)) {
config.hk.download = config.hk.download.map(h => isOldDlShiftPd(h) ? { key: 'PageDown', ctrl: false, alt: false, shift: false } : h);
}
} else if (!config.hk.download || isOldDlShiftPd(config.hk.download)) {
config.hk.download = { key: 'PageDown', ctrl: false, alt: false, shift: false };
}
if (config.hk.upscale && config.hk.upscale.key === 'PageUp' && !config.hk.upscale.ctrl && !config.hk.upscale.alt && !config.hk.upscale.shift) {
config.hk.upscale = { key: 'PageUp', ctrl: true, alt: false, shift: false };
}
if (Array.isArray(config.hk.nextSlide)) {
if (config.hk.nextSlide.some(isOldNextPd)) {
config.hk.nextSlide = config.hk.nextSlide.map(h => isOldNextPd(h) ? { key: 'ArrowRight', ctrl: false, alt: false, shift: false } : h);
}
} else if (!config.hk.nextSlide || isOldNextPd(config.hk.nextSlide)) {
config.hk.nextSlide = { key: 'ArrowRight', ctrl: false, alt: false, shift: false };
}
if (!config.hk.prevSlide || isOldPrevPu(config.hk.prevSlide)) {
config.hk.prevSlide = { key: 'ArrowLeft', ctrl: false, alt: false, shift: false };
}
if (!config.hk.nextGroup) {
config.hk.nextGroup = { key: 'PageDown', ctrl: false, alt: true, shift: false };
}
if (!config.hk.prevGroup) {
config.hk.prevGroup = { key: 'PageUp', ctrl: false, alt: true, shift: false };
}
if (!config.hk.galleryPlayPause) {
config.hk.galleryPlayPause = { key: 'Insert', ctrl: false, alt: false, shift: false };
}
if (!config.hk.galleryStop) {
config.hk.galleryStop = { key: '', ctrl: false, alt: false, shift: false };
}
if (config.hk.slideshowStart && config.hk.slideshowStart.key === 'Insert' && !config.hk.slideshowStart.ctrl && !config.hk.slideshowStart.alt && !config.hk.slideshowStart.shift) {
config.hk.slideshowStart = { key: 'Insert', ctrl: false, alt: false, shift: true };
}
if (!config.hk.history) {
config.hk.history = { key: 'Home', ctrl: false, alt: false, shift: false };
}
if (!config.hk.slideshowPanel) {
config.hk.slideshowPanel = { key: 'Insert', ctrl: true, alt: false, shift: false };
}
if (typeof GM_getValue === 'function') {
try {
const gmHk = GM_getValue('mossad_hk_global', null);
if (gmHk) {
const parsedHk = JSON.parse(gmHk);
if (parsedHk && typeof parsedHk === 'object') {
config.hk = mergeDeep(config.hk, parsedHk);
}
}
} catch (e) {}
}
delete config.hk.videoGen6s;
delete config.hk.videoGen10s;
migrateUpscaleDefaultHotkey();
if (normalizeAllHotkeys()) {
try { persistLocalConfig(); } catch (e) {}
if (typeof GM_setValue === 'function') { try { GM_setValue('mossad_hk_global', JSON.stringify(config.hk)); } catch (e) {} }
}
const HK_SITE_GM_KEY = 'mossad_hk_site';
const HK_SITE_SEED = {
'grok.com': ['grokCycle', 'grokFirstSlide', 'grokHistBack', 'grokHistFwd', 'grokLastSlide'],
'xv-ru.com': ['xvDoubleSize'],
'xvideos.com': ['xvDoubleSize'],
'xvideos2.com': ['xvDoubleSize'],
'xnxx.com': ['xvDoubleSize']
};
let _hkGlobalShadow = {};
function _hkSiteReadAll() {
let raw = null;
try { if (typeof GM_getValue === 'function') raw = GM_getValue(HK_SITE_GM_KEY, null); } catch (e) {}
if (raw == null) { try { raw = localStorage.getItem(HK_SITE_GM_KEY); } catch (e) {} }
try { const o = typeof raw === 'string' ? JSON.parse(raw) : raw; return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {}; } catch (e) { return {}; }
}
function _hkSiteWriteAll(all) {
const json = JSON.stringify(all);
try { if (typeof GM_setValue === 'function') GM_setValue(HK_SITE_GM_KEY, json); } catch (e) {}
try { localStorage.setItem(HK_SITE_GM_KEY, json); } catch (e) {}
}
function mossadHkSiteEntry() {
const e = _hkSiteReadAll()[rootDomain];
return { hk: (e && e.hk && typeof e.hk === 'object') ? e.hk : {}, order: (e && Array.isArray(e.order)) ? e.order.filter(x => typeof x === 'string') : [] };
}
function _hkSiteSaveEntry(entry) {
const all = _hkSiteReadAll();
all[rootDomain] = { hk: entry.hk, order: entry.order };
_hkSiteWriteAll(all);
}
function mossadHkSiteKeys() { return Object.keys(mossadHkSiteEntry().hk); }
function mossadHkIsSite(k) { return Object.prototype.hasOwnProperty.call(mossadHkSiteEntry().hk, k); }
function mossadApplySiteHotkeys() {
if (!config.hk) return;
const all = _hkSiteReadAll();
if (!all[rootDomain]) {
const seed = (HK_SITE_SEED[rootDomain] || []).filter(k => DEFAULT_CONFIG.hk[k]);
const hk = {};
seed.forEach(k => { hk[k] = normalizeHotkeyBinding(config.hk[k] || DEFAULT_CONFIG.hk[k]); });
all[rootDomain] = { hk, order: seed.slice() };
_hkSiteWriteAll(all);
}
const e = all[rootDomain];
_hkGlobalShadow = {};
for (const k of Object.keys(e.hk || {})) {
_hkGlobalShadow[k] = normalizeHotkeyBinding(config.hk[k] || DEFAULT_CONFIG.hk[k]);
config.hk[k] = normalizeHotkeyBinding(e.hk[k]);
}
}
function mossadHkGlobalTable() {
const out = JSON.parse(JSON.stringify(config.hk || {}));
for (const k of Object.keys(_hkGlobalShadow)) out[k] = _hkGlobalShadow[k];
return out;
}
function mossadHkPersist() {
if (typeof GM_setValue === 'function' && config.hk) {
try { GM_setValue('mossad_hk_global', JSON.stringify(mossadHkGlobalTable())); } catch (e) {}
}
const keys = Object.keys(_hkGlobalShadow);
if (!keys.length) return;
const entry = mossadHkSiteEntry();
const hk = {};
keys.forEach(k => { hk[k] = normalizeHotkeyBinding(config.hk[k]); });
entry.hk = hk;
entry.order = entry.order.filter(k => hk[k]).concat(keys.filter(k => !entry.order.includes(k)));
_hkSiteSaveEntry(entry);
}
function mossadHkSetSite(k, on, orderHint) {
const entry = mossadHkSiteEntry();
const was = Object.prototype.hasOwnProperty.call(entry.hk, k);
if (on && !was) {
_hkGlobalShadow[k] = normalizeHotkeyBinding(config.hk[k]);
entry.hk[k] = normalizeHotkeyBinding(config.hk[k]);
} else if (!on && was) {
config.hk[k] = normalizeHotkeyBinding(Object.prototype.hasOwnProperty.call(_hkGlobalShadow, k) ? _hkGlobalShadow[k] : DEFAULT_CONFIG.hk[k]);
delete _hkGlobalShadow[k];
delete entry.hk[k];
}
entry.order = Array.isArray(orderHint) ? orderHint.filter(x => entry.hk[x]) : entry.order.filter(x => entry.hk[x]);
Object.keys(entry.hk).forEach(x => { if (!entry.order.includes(x)) entry.order.push(x); });
_hkSiteSaveEntry(entry);
try { persistLocalConfig(); } catch (e) {}
if (typeof GM_setValue === 'function') { try { GM_setValue('mossad_hk_global', JSON.stringify(mossadHkGlobalTable())); } catch (e) {} }
mossadDebug('hotkey', on ? 'клавиша только для сайта' : 'клавиша снова общая', { k, site: rootDomain, hk: config.hk[k] });
}
function mossadHkSaveSiteOrder(order) {
const entry = mossadHkSiteEntry();
entry.order = order.filter(x => entry.hk[x]);
Object.keys(entry.hk).forEach(x => { if (!entry.order.includes(x)) entry.order.push(x); });
_hkSiteSaveEntry(entry);
}
function mossadHkSetGlobalValue(k, v) {
if (Object.prototype.hasOwnProperty.call(_hkGlobalShadow, k)) { _hkGlobalShadow[k] = normalizeHotkeyBinding(v); return true; }
return false;
}
function mossadHkPushAllSites(skip) {
const sk = new Set(skip || []);
const eff = JSON.parse(JSON.stringify(config.hk || {}));
const prevGlobal = sk.size ? mossadHkGlobalTable() : null;
sk.forEach(k => { delete eff[k]; });
Object.keys(_hkGlobalShadow).forEach(k => { if (!sk.has(k)) _hkGlobalShadow[k] = normalizeHotkeyBinding(eff[k]); });
const glob = sk.size ? Object.assign({}, eff) : eff;
sk.forEach(k => { if (prevGlobal && prevGlobal[k]) glob[k] = prevGlobal[k]; });
if (typeof GM_setValue === 'function') { try { GM_setValue('mossad_hk_global', JSON.stringify(glob)); } catch (e) {} }
const comboId = (b) => (typeof window.hotkeyComboId === 'function' ? window.hotkeyComboId(b) : (b && b.key ? JSON.stringify(b) : ''));
const mine = HK_SITE_SEED[rootDomain] || [];
const all = _hkSiteReadAll();
const rep = { sites: 0, kept: [], cleared: [] };
for (const dom of Object.keys(all)) {
const e = all[dom];
if (dom === rootDomain || !e || !e.hk || typeof e.hk !== 'object') continue;
const only = (HK_SITE_SEED[dom] || []).filter(k => !mine.includes(k));
const keep = [];
for (const k of Object.keys(e.hk)) {
if (only.includes(k)) { keep.push(k); continue; }
if (Object.prototype.hasOwnProperty.call(eff, k)) e.hk[k] = normalizeHotkeyBinding(eff[k]);
}
for (const k of keep) {
const id = comboId(e.hk[k]);
if (!id) continue;
const clash = Object.keys(eff).concat(Object.keys(e.hk)).some(a => a !== k && comboId(Object.prototype.hasOwnProperty.call(e.hk, a) ? e.hk[a] : eff[a]) === id);
if (clash) { e.hk[k] = normalizeHotkeyBinding(null); rep.cleared.push(dom + ': ' + k); }
else rep.kept.push(dom + ': ' + k);
}
rep.sites++;
}
all[rootDomain] = { hk: {}, order: mossadHkSiteEntry().order };
Object.keys(_hkGlobalShadow).forEach(k => { all[rootDomain].hk[k] = normalizeHotkeyBinding(config.hk[k]); });
_hkSiteWriteAll(all);
try { persistLocalConfig(); } catch (e) {}
mossadDebug('hotkey', 'клавиши сайта применены на всех сайтах', rep);
return rep;
}
function mossadHkAllToSite(orderHint) {
const entry = mossadHkSiteEntry();
let n = 0;
for (const k of Object.keys(config.hk || {})) {
if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG.hk, k)) continue;
if (!Object.prototype.hasOwnProperty.call(_hkGlobalShadow, k)) { _hkGlobalShadow[k] = normalizeHotkeyBinding(config.hk[k]); n++; }
entry.hk[k] = normalizeHotkeyBinding(config.hk[k]);
}
const hint = Array.isArray(orderHint) ? orderHint : [];
entry.order = hint.filter(x => entry.hk[x]).concat(entry.order.filter(x => entry.hk[x] && !hint.includes(x)));
Object.keys(entry.hk).forEach(x => { if (!entry.order.includes(x)) entry.order.push(x); });
_hkSiteSaveEntry(entry);
try { persistLocalConfig(); } catch (e) {}
mossadDebug('hotkey', 'все клавиши — только для этого сайта', { site: rootDomain, n });
return n;
}
try { mossadApplySiteHotkeys(); } catch (e) {}
try { GlobalDefaults.applyStampIfNew(); } catch (e) {}
if (typeof GM_addValueChangeListener === 'function') {
try {
GM_addValueChangeListener(SITE_CONFIG_GM_KEY, (name, oldVal, newVal) => {
if (!newVal) return;
try {
const parsed = typeof newVal === 'string' ? JSON.parse(newVal) : newVal;
if (parsed && typeof parsed === 'object') {
Object.assign(config, parsed);
siteHasSavedConfig = true;
if (window.updateWidgetUI) window.updateWidgetUI();
}
} catch (_) {}
});
GM_addValueChangeListener(GLOBAL_DEFAULTS_GM_KEY, () => {
if (GlobalDefaults.siteHasSavedConfig()) return;
const gd = GlobalDefaults.effective();
for (const k of Object.keys(gd)) config[k] = JSON.parse(JSON.stringify(gd[k]));
if (window.updateWidgetUI) window.updateWidgetUI();
});
GM_addValueChangeListener('mossad_global_defaults_apply', (name, oldVal, newVal) => {
let st = null;
try { st = newVal ? (typeof newVal === 'string' ? JSON.parse(newVal) : newVal) : null; } catch (e) {}
if (!st || !st.id || !Array.isArray(st.keys)) return;
const applied = GlobalDefaults.applyStampIfNew(st);
if (applied && applied.length) {
if (window.updateWidgetUI) window.updateWidgetUI();
if (typeof showToast === 'function') showToast(`🌐 Общие умолчания применены (${applied.length})`);
}
});
} catch (e) {}
}
const OLD_DEFAULT_TPL_V1336 = '{id8}-{domain[4]}~{RadugaStud}';
if (config.pdAction === 'up' || !['none', 'upns', 'always', 'del'].includes(config.pdAction)) {
const wasSaved = config.pdAction === 'up';
config.pdAction = 'upns';
try { if (wasSaved && GlobalDefaults.siteHasSavedConfig()) persistLocalConfig(); } catch (e) {}
}
if (typeof GM_getValue === 'function') {
try {
const rawGd0 = GM_getValue(GLOBAL_DEFAULTS_GM_KEY, '');
const gd0 = rawGd0 ? (typeof rawGd0 === 'string' ? JSON.parse(rawGd0) : rawGd0) : null;
if (gd0 && gd0.pdAction === 'up') { gd0.pdAction = 'upns'; GM_setValue(GLOBAL_DEFAULTS_GM_KEY, JSON.stringify(gd0)); }
} catch (e) {}
}
if (typeof GM_getValue === 'function') {
let gmTpl = GM_getValue('mossad_tpl_' + activeSiteKey, null);
if (gmTpl === OLD_DEFAULT_TPL_V1336) {
gmTpl = '';
try { GM_setValue('mossad_tpl_' + activeSiteKey, ''); } catch (e) {}
}
if (gmTpl && typeof gmTpl === 'string') {
config.filenameTemplate = gmTpl;
}
try {
const rawGd = GM_getValue(GLOBAL_DEFAULTS_GM_KEY, '');
const gd = rawGd ? (typeof rawGd === 'string' ? JSON.parse(rawGd) : rawGd) : null;
if (gd && gd.filenameTemplate === OLD_DEFAULT_TPL_V1336) {
gd.filenameTemplate = '';
GM_setValue(GLOBAL_DEFAULTS_GM_KEY, JSON.stringify(gd));
}
} catch (e) {}
}
if (config.filenameTemplate === OLD_DEFAULT_TPL_V1336) {
config.filenameTemplate = '';
try { if (GlobalDefaults.siteHasSavedConfig()) persistLocalConfig(); } catch (e) {}
}
if (!config._checkHistSiteDefaultsV2) {
config._checkHistSiteDefaultsV2 = true;
config.checkHistory = ['grok.com', 'redgifs.com', 'xvideos.com', 'xhamster.com'].includes(typeof canonicalDomain !== 'undefined' ? canonicalDomain : activeSiteKey);
try { if (typeof persistLocalConfig === 'function') persistLocalConfig(); } catch (e) {}
}
function mossadGetSiteSubfolder(domain = activeSiteKey) {
try {
if (typeof GM_getValue === 'function') {
const v = GM_getValue('mossad_subfolder_' + domain, null);
if (v != null) return String(v).trim();
}
} catch (_) {}
return (config && config.subfolder) ? String(config.subfolder).trim() : '';
}
function mossadSetSiteSubfolder(folder, domain = activeSiteKey) {
const clean = String(folder || '').trim().replace(/^\/+|\/+$/g, '');
try {
if (typeof GM_setValue === 'function') {
GM_setValue('mossad_subfolder_' + domain, clean);
}
} catch (_) {}
if (config) config.subfolder = clean;
if (typeof Settings !== 'undefined' && Settings.save) Settings.save();
return clean;
}
function mossadGetWatchPrefixes(domain = activeSiteKey) {
try {
if (typeof GM_getValue === 'function') {
const raw = GM_getValue('mossad_watch_prefixes_' + domain, null);
if (raw) {
const arr = (typeof raw === 'string' ? JSON.parse(raw) : raw);
if (Array.isArray(arr)) return arr.map(s => String(s || '').trim()).filter(Boolean);
}
}
} catch (_) {}
return [];
}
function mossadSetWatchPrefixes(list, domain = activeSiteKey) {
const clean = [];
const seen = new Set();
for (const item of (Array.isArray(list) ? list : [])) {
const s = String(item || '').trim();
if (s && !seen.has(s)) {
seen.add(s);
clean.push(s);
}
}
try {
if (typeof GM_setValue === 'function') {
GM_setValue('mossad_watch_prefixes_' + domain, JSON.stringify(clean));
}
} catch (_) {}
try { window.dispatchEvent(new CustomEvent('mossad:watch-prefixes-changed')); } catch (_) {}
return clean;
}
function mossadDefaultPrefixFromUrl(href = location.href) {
try {
const u = new URL(href);
let p = u.pathname || '/';
if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
const idx = p.lastIndexOf('/');
const basePath = idx > 0 ? p.slice(0, idx + 1) : '/';
return u.origin + basePath;
} catch (_) {
return String(href || '').split('?')[0];
}
}
function mossadMatchWatchPrefix(href = location.href, domain = activeSiteKey) {
const list = mossadGetWatchPrefixes(domain);
let best = null;
for (const p of list) {
if (href.startsWith(p) && (!best || p.length > best.length)) {
best = p;
}
}
return best;
}
function mossadGetPillsHidden(domain = activeSiteKey) {
try {
if (typeof GM_getValue === 'function') {
const v = GM_getValue('mossad_pills_hidden_' + domain, null);
if (v !== null && v !== undefined) return v === true || v === 'true';
}
} catch (_) {}
return false;
}
function mossadSetPillsHidden(hidden, domain = activeSiteKey) {
const val = Boolean(hidden);
try {
if (typeof GM_setValue === 'function') {
GM_setValue('mossad_pills_hidden_' + domain, val);
}
} catch (_) {}
try { window.dispatchEvent(new CustomEvent('mossad:pills-visibility-changed', { detail: { hidden: val } })); } catch (_) {}
return val;
}
function mossadGetPillsPos(domain = activeSiteKey) {
try {
if (typeof GM_getValue === 'function') {
const raw = GM_getValue('mossad_pills_pos_' + domain, null);
if (raw) {
const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
if (p && typeof p.left === 'number' && typeof p.top === 'number') return p;
}
}
} catch (_) {}
return (config && config.grokQuotaPos && typeof config.grokQuotaPos.left === 'number') ? config.grokQuotaPos : null;
}
function mossadSetPillsPos(pos, domain = activeSiteKey) {
const clean = (pos && typeof pos.left === 'number' && typeof pos.top === 'number')
? { left: Math.round(pos.left), top: Math.round(pos.top) }
: null;
try {
if (typeof GM_setValue === 'function') {
GM_setValue('mossad_pills_pos_' + domain, clean ? JSON.stringify(clean) : '');
}
} catch (_) {}
if (config) {
config.grokQuotaPos = clean;
if (typeof Settings !== 'undefined' && Settings.save) Settings.save();
}
return clean;
}
function mossadGetSiteNotes(domain = activeSiteKey) {
try {
if (typeof GM_getValue === 'function') {
return GM_getValue('mossad_site_notes_' + domain, '') || '';
}
} catch (_) {}
return localStorage.getItem('mossad_site_notes_' + domain) || '';
}
function mossadSetSiteNotes(notes, domain = activeSiteKey) {
const text = String(notes || '').trim();
try {
if (typeof GM_setValue === 'function') {
GM_setValue('mossad_site_notes_' + domain, text);
}
} catch (_) {}
try {
localStorage.setItem('mossad_site_notes_' + domain, text);
} catch (_) {}
return text;
}
window.mossadGetSiteSubfolder = mossadGetSiteSubfolder;
window.mossadSetSiteSubfolder = mossadSetSiteSubfolder;
window.mossadGetSiteNotes = mossadGetSiteNotes;
window.mossadSetSiteNotes = mossadSetSiteNotes;
function migrateUpscaleDefaultHotkey() {
const FLAG = 'mossad_mig_upscale_v1339';
const hasGm = (typeof GM_getValue === 'function' && typeof GM_setValue === 'function');
try { if (hasGm && GM_getValue(FLAG, false)) return false; } catch(e) {}
const isOldDefault = (h) => !!h && h.key === 'PageUp' && !!h.ctrl && !h.alt && !h.shift && !h.meta;
const cur = config.hk && config.hk.upscale;
let untouched = false;
if (Array.isArray(cur)) {
const filled = cur.filter(h => h && h.key);
untouched = filled.length === 1 && isOldDefault(filled[0]);
} else {
untouched = isOldDefault(cur);
}
if (untouched) {
config.hk.upscale = JSON.parse(JSON.stringify(DEFAULT_CONFIG.hk.upscale));
try { persistLocalConfig(); } catch(e) {}
if (hasGm) { try { GM_setValue('mossad_hk_global', JSON.stringify(config.hk)); } catch(e) {} }
console.log('[MOSSAD] Миграция v1.3.39: хоткей «Улучшить» Ctrl+PageUp → Shift+«+»');
}
if (hasGm) { try { GM_setValue(FLAG, true); } catch(e) {} }
return untouched;
}
const Settings = {
get: () => config,
save: () => {
persistLocalConfig();
mossadHkPersist();
if (window.updateWidgetUI) window.updateWidgetUI();
scheduleSyncPush();
},
saveQuiet: () => {
persistLocalConfig();
mossadHkPersist();
scheduleSyncPush();
},
setQuiet: (key, val) => {
config[key] = val;
Settings.saveQuiet();
},
set: (key, val) => {
config[key] = val;
Settings.save();
},
};
window.saveGlobalHotkeys = function(showToastNotice = true) {
try {
persistLocalConfig();
mossadHkPersist();
if (window.updateWidgetUI) window.updateWidgetUI();
scheduleSyncPush();
if (showToastNotice) {
showToast('✅ Хоткеи сохранены для всех сайтов');
}
} catch(e) {
console.error('[MOSSAD] saveGlobalHotkeys failed:', e);
}
};
window.addEventListener('focus', () => {
if (typeof GM_getValue === 'function' && window.capturingFor === null) {
try {
const gmHk = GM_getValue('mossad_hk_global', null);
if (gmHk) {
const parsed = JSON.parse(gmHk);
if (parsed && typeof parsed === 'object') {
config.hk = mergeDeep(config.hk, parsed);
normalizeAllHotkeys();
mossadApplySiteHotkeys();
persistLocalConfig();
}
}
config.githubToken = GM_getValue(GITHUB_TOKEN_GM_KEY, '') || '';
const freshSiteCfg = GM_getValue(SITE_CONFIG_GM_KEY, null);
if (freshSiteCfg) {
const parsed = typeof freshSiteCfg === 'string' ? JSON.parse(freshSiteCfg) : freshSiteCfg;
if (parsed && typeof parsed === 'object') {
Object.assign(config, parsed);
siteHasSavedConfig = true;
}
}
} catch(e) {}
}
});

// ── src/core/sync.js ──
const GITHUB_OWNER = 'eldmans';
const GITHUB_REPO = 'tm-scripts';
const GITHUB_BRANCH = 'grok';
let _syncTimer = null;
let _syncStatusEl = null;
function getSyncStatusEl() {
if (!_syncStatusEl || !document.body.contains(_syncStatusEl)) {
_syncStatusEl = document.createElement('div');
_syncStatusEl.id = 'mossad-sync-status';
_syncStatusEl.style.cssText = `position:fixed;bottom:8px;right:8px;z-index:9999998;font-size:11px;padding:3px 8px;border-radius:6px;background:rgba(15,15,15,0.85);backdrop-filter:blur(6px);border:1px solid #374151;color:#9ca3af;font-family:system-ui;pointer-events:none;transition:opacity 0.3s;opacity:0;`;
document.body.appendChild(_syncStatusEl);
}
return _syncStatusEl;
}
function showSyncStatus(text, color = '#9ca3af', autoHide = false) {
const el = getSyncStatusEl();
el.textContent = text;
el.style.color = color;
el.style.opacity = '1';
if (autoHide) setTimeout(() => { el.style.opacity = '0'; }, 3000);
}
async function pushConfigToGitHub() {
if (!config.githubToken) return;
const token = config.githubToken;
const path = config.githubConfigPath || 'mossad-config.json';
const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${path}`;
let sha = null;
try {
const res = await new Promise((resolve, reject) => {
GM_xmlhttpRequest({
method: 'GET',
url: apiUrl,
headers: { 'Authorization': `token ${token}`, 'Accept': 'application/vnd.github.v3+json' },
onload: resolve,
onerror: reject
});
});
if (res.status === 200) {
const data = JSON.parse(res.responseText);
sha = data.sha;
}
} catch (e) {}
const exportCfg = JSON.parse(JSON.stringify(config));
delete exportCfg.githubToken;
delete exportCfg.allowedDomains;
delete exportCfg.pinterestHistory;
delete exportCfg.pinterestHistoryIdx;
delete exportCfg.filenameTemplate;
const content = btoa(unescape(encodeURIComponent(JSON.stringify(exportCfg, null, 2))));
const body = JSON.stringify({
message: `mossad: sync config from ${hostname}`,
content,
branch: GITHUB_BRANCH,
...(sha ? { sha } : {})
});
return new Promise((resolve, reject) => {
GM_xmlhttpRequest({
method: 'PUT',
url: apiUrl,
headers: { 'Authorization': `token ${token}`, 'Content-Type': 'application/json', 'Accept': 'application/vnd.github.v3+json' },
data: body,
onload: (res) => {
if (res.status >= 200 && res.status < 300) resolve();
else reject(new Error(`HTTP ${res.status}: ${res.responseText}`));
},
onerror: reject
});
});
}
async function pullConfigFromGitHub() {
if (!config.githubToken) return;
const token = config.githubToken;
const path = config.githubConfigPath || 'mossad-config.json';
const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${path}?t=${Date.now()}`;
return new Promise((resolve, reject) => {
GM_xmlhttpRequest({
method: 'GET',
url: apiUrl,
headers: { 'Authorization': `token ${token}`, 'Accept': 'application/vnd.github.v3+json' },
onload: (res) => {
if (res.status === 200) {
try {
const data = JSON.parse(res.responseText);
const decoded = JSON.parse(decodeURIComponent(escape(atob(data.content.replace(/\n/g, '')))));
const token = config.githubToken;
if (decoded && typeof decoded === 'object') {
delete decoded.pinterestHistory;
delete decoded.pinterestHistoryIdx;
delete decoded.filenameTemplate;
}
Object.assign(config, decoded);
config.githubToken = token;
try { normalizeAllHotkeys(); } catch (e) {}
persistLocalConfig();
if (window.updateWidgetUI) window.updateWidgetUI();
resolve(true);
} catch (e) { reject(e); }
} else {
reject(new Error(`HTTP ${res.status}`));
}
},
onerror: reject
});
});
}
function scheduleSyncPush() {
return;
}
async function checkAndPullOnStartup() {
return;
}
window.addEventListener('storage', (ev) => {
if (ev.key !== STORAGE_KEY || window.capturingFor !== null) return;
try {
const nc = JSON.parse(ev.newValue);
if (nc) {
Object.assign(config, nc);
if (window.updateWidgetUI) window.updateWidgetUI();
}
} catch {}
});
function formatHotkey(hk) {
if (!hk || !hk.key) return '—';
const parts = [];
if (hk.meta) parts.push('Win');
if (hk.ctrl) parts.push('Ctrl');
if (hk.alt) parts.push('Alt');
if (hk.shift) parts.push('Shift');
parts.push(hk.key === '+' ? '«+»' : hk.key);
return parts.join('+');
}
const MOSSAD_KEY_LAYOUT = (() => {
const rows = [
['Backquote', '`', '~', 'ё', 'Ё'], ['Minus', '-', '_'], ['Equal', '=', '+'],
['BracketLeft', '[', '{', 'х', 'Х'], ['BracketRight', ']', '}', 'ъ', 'Ъ'], ['Backslash', '\\', '|'],
['Semicolon', ';', ':', 'ж', 'Ж'], ['Quote', "'", '"', 'э', 'Э'],
['Comma', ',', '<', 'б', 'Б'], ['Period', '.', '>', 'ю', 'Ю'], ['Slash', '/', '?'],
['Digit1', '1', '!'], ['Digit2', '2', '@'], ['Digit3', '3', '#'], ['Digit4', '4', '$'], ['Digit5', '5', '%'],
['Digit6', '6', '^'], ['Digit7', '7', '&'], ['Digit8', '8', '*'], ['Digit9', '9', '('], ['Digit0', '0', ')'],
['Space', ' ', ' ']
];
const ru = 'йцукенгшщзфывапролдячсмитьбю';
const us = 'qwertyuiopasdfghjklzxcvbnm';
for (let i = 0; i < us.length; i++) rows.push(['Key' + us[i].toUpperCase(), us[i], us[i].toUpperCase(), ru[i], ru[i].toUpperCase()]);
const charToCode = new Map();
const codeToUs = new Map();
const codeToUsShift = new Map();
rows.forEach(([code, u, us2]) => {
codeToUs.set(code, u);
if (us2) codeToUsShift.set(code, us2);
if (!charToCode.has(u)) charToCode.set(u, code);
if (us2 && !charToCode.has(us2)) charToCode.set(us2, code);
});
rows.forEach(([code, , , r, r2]) => {
if (r && !charToCode.has(r)) charToCode.set(r, code);
if (r2 && !charToCode.has(r2)) charToCode.set(r2, code);
});
charToCode.set('ю', 'Period'); charToCode.set('Ю', 'Period'); charToCode.set('б', 'Comma'); charToCode.set('Б', 'Comma');
return { charToCode, codeToUs, codeToUsShift };
})();
function mossadCodeForKey(key) {
if (typeof key !== 'string' || key.length !== 1) return '';
return MOSSAD_KEY_LAYOUT.charToCode.get(key) || MOSSAD_KEY_LAYOUT.charToCode.get(key.toLowerCase()) || '';
}
function mossadUsKeyForCode(code, shift = false) {
return (shift && MOSSAD_KEY_LAYOUT.codeToUsShift.get(code)) || MOSSAD_KEY_LAYOUT.codeToUs.get(code) || '';
}
function hotkeyMatches(e, hk) {
if (!hk) return false;
if (Array.isArray(hk)) return hk.some(k => hotkeyMatches(e, k));
if (!hk.key) return false;
let keyMatch = e.key === hk.key || (typeof e.key === 'string' && typeof hk.key === 'string' && e.key.toLowerCase() === hk.key.toLowerCase());
const PLUS_CODES = ['Equal', 'NumpadAdd'];
if (!keyMatch && typeof e.code === 'string' && (hk.key === '+' || PLUS_CODES.includes(hk.code))) {
keyMatch = PLUS_CODES.includes(e.code);
} else if (!keyMatch && typeof e.code === 'string' && e.code) {
const code = hk.code || mossadCodeForKey(hk.key);
if (code) keyMatch = e.code === code;
}
return keyMatch &&
!!e.ctrlKey === !!hk.ctrl &&
!!e.altKey === !!hk.alt &&
!!e.shiftKey === !!hk.shift &&
(hk.meta === undefined ? true : !!e.metaKey === !!hk.meta);
}

// ── src/core/utils.js ──
const _mossadActive = { intervals: new Set(), observers: new Set() };
const _nativeSetInterval = window.setInterval.bind(window);
const _nativeClearInterval = window.clearInterval.bind(window);
const setInterval = (fn, ms, ...args) => {
const id = _nativeSetInterval(fn, ms, ...args);
_mossadActive.intervals.add(id);
return id;
};
const clearInterval = (id) => {
_mossadActive.intervals.delete(id);
return _nativeClearInterval(id);
};
const _NativeMO = window.MutationObserver;
function MutationObserver(cb) {
const o = new _NativeMO(cb);
try {
const obs = o.observe.bind(o), dis = o.disconnect.bind(o);
o.observe = (...a) => { _mossadActive.observers.add(o); return obs(...a); };
o.disconnect = () => { _mossadActive.observers.delete(o); return dis(); };
} catch (e) {}
return o;
}
let _toastTimer = null;
function showToast(message, isError = false, durationMs = 3500) {
let toast = document.getElementById('mossad-toast');
if (!toast) {
toast = document.createElement('div');
toast.id = 'mossad-toast';
toast.style.cssText = `
                position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 9999999;
                padding: 10px 18px; background: rgba(20, 20, 20, 0.92); backdrop-filter: blur(10px);
                border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 10px; color: #ffffff;
                font-family: system-ui, -apple-system, sans-serif; font-size: 13px; font-weight: 600;
                box-shadow: 0 10px 25px rgba(0,0,0,0.5); pointer-events: none;
                transition: opacity 0.2s ease; opacity: 0;
            `;
const b = document.body || document.documentElement;
if (b) b.appendChild(toast);
}
if (_toastTimer) clearTimeout(_toastTimer);
toast.textContent = message;
toast.style.borderColor = isError ? '#ef4444' : '#10b981';
toast.style.color = isError ? '#fca5a5' : '#6ee7b7';
toast.style.opacity = '1';
_toastTimer = setTimeout(() => { toast.style.opacity = '0'; }, durationMs);
}
function hideToast() {
if (_toastTimer) { clearTimeout(_toastTimer); _toastTimer = null; }
const toast = document.getElementById('mossad-toast');
if (toast) toast.style.opacity = '0';
}
window.showToast = showToast;
window.hideToast = hideToast;
function isCaretAtStart(el) {
if (!el) return true;
if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
return (el.selectionStart === 0 && el.selectionEnd === 0);
}
const sel = window.getSelection();
if (!sel || !sel.rangeCount) return true;
try {
const range = sel.getRangeAt(0);
if (range.startOffset !== 0) return false;
const preRange = range.cloneRange();
preRange.selectNodeContents(el);
preRange.setEnd(range.startContainer, range.startOffset);
return preRange.toString().length === 0;
} catch (e) {
return true;
}
}
function isCaretAtEnd(el) {
if (!el) return true;
if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
const len = (el.value || '').length;
return (el.selectionStart === len && el.selectionEnd === len);
}
const sel = window.getSelection();
if (!sel || !sel.rangeCount) return true;
try {
const range = sel.getRangeAt(0);
const postRange = range.cloneRange();
postRange.selectNodeContents(el);
postRange.setStart(range.endContainer, range.endOffset);
return postRange.toString().length === 0;
} catch (e) {
return true;
}
}
window.isCaretAtStart = isCaretAtStart;
window.isCaretAtEnd = isCaretAtEnd;
function stripUrlQuery(url) {
return String(url || '').split('?')[0];
}
function normUrlKey(url) {
return stripUrlQuery(url).toLowerCase();
}
const NON_TEXT_INPUT_TYPES = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image']);
function isEditableElement(el) {
if (!el || el === document.body || el === document.documentElement) return false;
if (el.tagName === 'INPUT') return !NON_TEXT_INPUT_TYPES.has(String(el.type || '').toLowerCase());
if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
if (el.isContentEditable) return true;
if (el.getAttribute && el.getAttribute('role') === 'textbox') return true;
return !!(el.closest && el.closest('textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"]'));
}
function waitForCondition(checkFn, timeoutMs = 2500, intervalMs = 50) {
return new Promise(resolve => {
const start = Date.now();
const maxAttempts = Math.max(1, Math.ceil(timeoutMs / intervalMs));
const hardCapMs = timeoutMs * 4;
let attempts = 0;
const timer = setInterval(() => {
attempts++;
let res = null;
try { res = checkFn(); } catch(e) {}
if (res) {
clearInterval(timer);
return resolve(res);
}
if (attempts >= maxAttempts || Date.now() - start >= hardCapMs) {
clearInterval(timer);
return resolve(null);
}
}, intervalMs);
});
}
const MOSSAD_DEBUG_MAX = 300;
const _mossadDebugBuf = [];
function isMossadDebugOn() {
try { return !!(config && config.debugSlideshow); } catch(e) { return false; }
}
function mossadDebug(source, msg, data) {
if (!isMossadDebugOn()) return;
const entry = {
t: new Date().toISOString().slice(11, 23),
source: String(source || '?'),
msg: String(msg || ''),
path: (location.pathname || '').slice(0, 80)
};
if (data !== undefined) entry.data = data;
_mossadDebugBuf.push(entry);
if (_mossadDebugBuf.length > MOSSAD_DEBUG_MAX) _mossadDebugBuf.splice(0, _mossadDebugBuf.length - MOSSAD_DEBUG_MAX);
try {
console.log('%c[MOSSAD DBG]', 'color:#f59e0b;font-weight:bold', entry.t, `[${entry.source}]`, entry.msg, data !== undefined ? data : '');
} catch(e) {}
}
const _mossadPerf = { timer: null, last: 0, lagMax: 0, lagCount: 0, slideAt: 0 };
function mossadPerfStart() {
if (_mossadPerf.timer || !isMossadDebugOn()) return;
_mossadPerf.last = performance.now();
_mossadPerf.timer = setInterval(() => {
const now = performance.now();
const lag = now - _mossadPerf.last - 250;
_mossadPerf.last = now;
if (document.hidden) return;
if (!isMossadDebugOn()) { clearInterval(_mossadPerf.timer); _mossadPerf.timer = null; return; }
if (lag > _mossadPerf.lagMax) _mossadPerf.lagMax = lag;
if (lag > 200) {
_mossadPerf.lagCount++;
mossadDebug('perf', 'главный поток занят (лаг)', { ms: Math.round(lag) });
}
}, 250);
}
function mossadPerfSnapshot(where) {
if (!isMossadDebugOn()) return;
mossadPerfStart();
const now = performance.now();
const data = {
where,
intervals: _mossadActive.intervals.size,
observers: _mossadActive.observers.size,
videos: document.getElementsByTagName('video').length,
nodes: document.getElementsByTagName('*').length,
lagMaxMs: Math.round(_mossadPerf.lagMax),
lags: _mossadPerf.lagCount,
slideMs: _mossadPerf.slideAt ? Math.round(now - _mossadPerf.slideAt) : 0
};
try { if (performance.memory) data.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576); } catch (e) {}
_mossadPerf.slideAt = now;
_mossadPerf.lagMax = 0;
_mossadPerf.lagCount = 0;
mossadDebug('perf', 'срез', data);
}
function mossadPerfStep(name, t0, thresholdMs = 30) {
const ms = performance.now() - t0;
if (ms >= thresholdMs) mossadDebug('perf', 'долгий шаг', { name, ms: Math.round(ms) });
}
function mossadDumpDebugLog() {
try { console.table(_mossadDebugBuf.slice()); } catch(e) { console.log(_mossadDebugBuf.slice()); }
return _mossadDebugBuf.slice();
}
function blurActiveInput() {
const activeEl = document.activeElement;
if (activeEl && (
activeEl.tagName === 'INPUT' ||
activeEl.tagName === 'TEXTAREA' ||
activeEl.isContentEditable ||
activeEl.getAttribute('role') === 'textbox' ||
!!activeEl.closest('input, textarea, [contenteditable="true"], [role="textbox"]')
)) {
try { activeEl.blur(); } catch (e) {}
}
}
function mossadPressEl(el) {
if (!el) return;
const P = window.PointerEvent || window.MouseEvent;
const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
const base = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
const fire = (C, type, extra) => { try { el.dispatchEvent(new C(type, Object.assign({}, base, extra))); } catch (e) {} };
fire(P, 'pointerdown', { buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true });
fire(window.MouseEvent, 'mousedown', { buttons: 1 });
fire(P, 'pointerup', { buttons: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true });
fire(window.MouseEvent, 'mouseup', { buttons: 0 });
try { el.click(); } catch (e) {}
}
function triggerClick(el, label = '') {
if (!el) return;
['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(evtType => {
try {
el.dispatchEvent(new MouseEvent(evtType, {
bubbles: true,
cancelable: true,
view: window,
buttons: 1
}));
} catch (e) {}
});
if (typeof el.click === 'function') {
try { el.click(); } catch(e) {}
}
if (label) {
console.log(`%c[MOSSAD] Clicked "${label}"`, 'color:#10b981;', el);
}
}
function retryAction(fn, delays = [100, 300, 500]) {
let stopped = false;
const timeouts = [];
delays.forEach((delay, idx) => {
const tid = setTimeout(() => {
if (stopped) return;
try {
const res = fn(idx + 1);
if (res) {
stopped = true;
timeouts.forEach(t => clearTimeout(t));
}
} catch (e) {
console.error('[MOSSAD] retryAction error:', e);
}
}, delay);
timeouts.push(tid);
});
return () => {
stopped = true;
timeouts.forEach(t => clearTimeout(t));
};
}
function getArrowKey(dir) {
if (dir === 'up') return 'ArrowUp';
if (dir === 'down') return 'ArrowDown';
if (dir === 'left') return 'ArrowLeft';
return 'ArrowRight';
}
window.getArrowKey = getArrowKey;
function sendDpadKeyEvent(key) {
blurActiveInput();
const keyCode = key === 'ArrowUp' ? 38 : (key === 'ArrowDown' ? 40 : (key === 'ArrowLeft' ? 37 : 39));
const eventInit = {
key: key,
code: key,
keyCode: keyCode,
which: keyCode,
bubbles: true,
cancelable: true,
composed: true
};
const active = (document.activeElement && document.activeElement !== document.body) ? document.activeElement : null;
if (active) {
try { active.dispatchEvent(new KeyboardEvent('keydown', eventInit)); } catch(e) {}
try { active.dispatchEvent(new KeyboardEvent('keyup', eventInit)); } catch(e) {}
}
try { document.dispatchEvent(new KeyboardEvent('keydown', eventInit)); } catch(e) {}
try { document.dispatchEvent(new KeyboardEvent('keyup', eventInit)); } catch(e) {}
try { window.dispatchEvent(new KeyboardEvent('keydown', eventInit)); } catch(e) {}
try { window.dispatchEvent(new KeyboardEvent('keyup', eventInit)); } catch(e) {}
triggerUniversalFullScreen();
}
window.sendDpadKeyEvent = sendDpadKeyEvent;
function findGrokNavButton(dir) {
const isNext = (dir === 'down' || dir === 'right');
const labels = isNext
? ['next post', 'next', 'следующий', 'следующая', 'следующее']
: ['previous post', 'previous', 'prev', 'предыдущий', 'предыдущая', 'предыдущее'];
const btns = Array.from(document.querySelectorAll('button, [role="button"]'));
return btns.find(b => {
if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
const aria = (b.getAttribute('aria-label') || '').toLowerCase();
const title = (b.getAttribute('title') || '').toLowerCase();
return labels.some(l => aria === l || title === l);
}) || null;
}
function performDpadStep(dirOverride = null, isSlideshow = false) {
const dirs = config.slideshowDirections;
const dir = dirOverride || ((dirs && dirs.length) ? dirs[0] : 'down');
const isFwd = (dir === 'down' || dir === 'right');
if (rootDomain.includes('pinterest.')) {
if (isSlideshow) selectNextPinterestPin(pinterestSlideDir(), { isManual: false, fromSlideshow: true });
else selectNextPinterestPin('next', { isManual: true });
return true;
}
if (rootDomain.includes('redgifs.com')) {
if (window.MOSSAD_ENGINES?.redgifs?.navigate) {
window.MOSSAD_ENGINES.redgifs.navigate(dir);
} else redGifsNavigate(dir);
return true;
}
if (rootDomain === 'grok.com') {
if (typeof isGrokLibraryPage === 'function' && isGrokLibraryPage()) {
const navBtn = findGrokNavButton(dir);
if (navBtn) {
triggerClick(navBtn, `Grok Library Nav (${dir})`);
return true;
}
sendDpadKeyEvent(getArrowKey(dir));
return true;
}
if ((dir === 'left' || dir === 'right') && isGrokPostPage()) {
{
const stepRes = grokStepFilmstrip(isFwd);
if (stepRes === true) return true;
if (stepRes === 'end') {
if (isSlideshow && !config.loopFeed) {
stopSlideshow();
showToast('⏹ Слайдшоу остановлено: конец ленты', true);
return false;
}
}
}
}
const neighborUrl = getGrokNeighborPostUrl(dir);
if (neighborUrl) {
if (typeof grokSpaNavigate === 'function') {
grokSpaNavigate(neighborUrl);
} else {
window.location.href = neighborUrl;
}
return true;
}
const navBtn = findGrokNavButton(dir);
if (navBtn) {
triggerClick(navBtn, `Grok Nav Button (${dir})`);
return true;
}
const key = getArrowKey(dir);
sendDpadKeyEvent(key);
return true;
}
const key = getArrowKey(dir);
sendDpadKeyEvent(key);
return true;
}
window.performDpadStep = performDpadStep;
let mossadSlideshowDlActive = false;
function mossadPdAction() {
const v = config && config.pdAction;
if (v === 'up') return 'upns';
return ['none', 'upns', 'always', 'del'].includes(v) ? v : 'upns';
}
function mossadAnySlideshowActive() {
try {
if (typeof slideshowActive !== 'undefined' && slideshowActive) return true;
if (window._mossadGalleryActive) return true;
if (sessionStorage.getItem(`mossad_${rootDomain.replace(/[^a-z0-9]/g, '_')}_active`) === 'true') return true;
} catch (e) {}
return false;
}
function performPostDownloadAction() {
const act = mossadPdAction();
if (!config || act === 'none') return;
if (act === 'upns' || act === 'always') {
if (mossadSlideshowDlActive) { mossadDebug('step', 'После скачивания +1 пропущен: скачивание запустило слайдшоу'); return; }
if (act === 'upns' && mossadAnySlideshowActive()) { mossadDebug('step', 'После скачивания «Не СШ +1»: слайдшоу запущено — без +1'); return; }
setTimeout(() => {
const dirs = config.slideshowDirections;
const dPadDir = (dirs && dirs.length) ? dirs[0] : 'down';
performDpadStep(dPadDir, false);
}, 600);
} else if (act === 'del' && rootDomain === 'grok.com') {
setTimeout(() => {
runSmartDelete();
}, 1000);
}
}
window.performPostDownloadAction = performPostDownloadAction;
function extractRootFilename(rawName) {
if (!rawName || typeof rawName !== 'string') return 'original';
let name = rawName.replace(/\.[^/.]+$/, '').trim();
if (!name) return 'original';
if (name.includes('(')) {
while (/\bDBL\d*\b/i.test(name)) {
const m = name.match(/\(([^()]+)\)\s*DBL\d*/i);
if (m && m[1]) {
name = m[1].trim();
} else {
name = name.replace(/\s*[-_]?\s*DBL\d*\b/gi, '').trim();
break;
}
}
if (name.includes('(')) {
const parts = name.split('(').map(p => p.replace(/[()]/g, '').trim()).filter(Boolean);
if (parts.length > 1) {
name = parts[1];
} else if (parts.length === 1) {
name = parts[0];
}
}
}
name = name.replace(/\s*[-_]?\s*DBL\d*\b/gi, '').trim();
name = name.replace(/^[()]+|[()]+$/g, '').trim();
name = name.replace(/[\s_-]+$/, '').trim();
if (name.length > 50) {
name = name.slice(0, 50).trim() + '…';
}
return name || 'original';
}
window.extractRootFilename = extractRootFilename;
function formatDblMark(base, dblSuffix, rootBase, dupNum = 1, dblPosition = (config.dblPosition || 'end')) {
if (!dblSuffix) return base;
const tag = `DBL${dupNum || 1}`;
const cleanRoot = rootBase || 'original';
if (dblPosition === 'middle') {
const sepMatch = base.match(/[-_~]/);
if (sepMatch) {
const sep = sepMatch[0];
const parts = base.split(sep);
if (parts.length >= 2) {
const mid = Math.floor(parts.length / 2);
const left = parts.slice(0, mid).join(sep);
const right = parts.slice(mid).join(sep);
return `${left}-(${cleanRoot})_${tag}-${right}`.replace(/-{2,}/g, '-');
}
}
return `${base}-(${cleanRoot})_${tag}`;
}
return `${base}${dblSuffix}`;
}
window.formatDblMark = formatDblMark;
function mossadSiteCounterKey(domain = rootDomain) {
const d = (domain || rootDomain || 'site').replace(/[^a-z0-9._-]/gi, '_').toLowerCase();
return `mossad_site_dl_count_${d}`;
}
function mossadGetSiteDlCount(domain = rootDomain) {
const k = mossadSiteCounterKey(domain);
let val = 0;
try {
if (typeof GM_getValue === 'function') val = parseInt(GM_getValue(k, 0), 10) || 0;
if (!val) val = parseInt(localStorage.getItem(k) || '0', 10) || 0;
} catch (e) {}
return val;
}
window.mossadGetSiteDlCount = mossadGetSiteDlCount;
function mossadIncSiteDlCount(domain = rootDomain) {
const k = mossadSiteCounterKey(domain);
const cur = mossadGetSiteDlCount(domain) + 1;
try {
if (typeof GM_setValue === 'function') GM_setValue(k, cur);
localStorage.setItem(k, String(cur));
} catch (e) {}
return cur;
}
window.mossadIncSiteDlCount = mossadIncSiteDlCount;
function mossadSetSiteDlCount(val, domain = rootDomain) {
const k = mossadSiteCounterKey(domain);
const num = Math.max(0, parseInt(val, 10) || 0);
try {
if (typeof GM_setValue === 'function') GM_setValue(k, num);
localStorage.setItem(k, String(num));
} catch (e) {}
return num;
}
window.mossadSetSiteDlCount = mossadSetSiteDlCount;
let _isRewinding = false;
window._isRewinding = false;
function doRewind(onComplete) {
if (_isRewinding) return;
_isRewinding = true;
window._isRewinding = true;
if (typeof window.cancelSlideTimers === 'function') window.cancelSlideTimers();
let oppDir = 'down';
const d0 = (config.slideshowDirections || ['up'])[0];
if (d0 === 'up') oppDir = 'down';
else if (d0 === 'down') oppDir = 'up';
else if (d0 === 'left') oppDir = 'right';
else if (d0 === 'right') oppDir = 'left';
const key = getArrowKey(oppDir);
showToast('↺ Перемотка на начало ленты...');
let lastUrl = location.href;
let unchangedCount = 0;
const interval = setInterval(() => {
sendDpadKeyEvent(key);
setTimeout(() => {
if (location.href === lastUrl) {
unchangedCount++;
if (unchangedCount >= 5) {
clearInterval(interval);
_isRewinding = false;
window._isRewinding = false;
if (typeof window.resetSlideTrackingState === 'function') window.resetSlideTrackingState('rewind');
showToast('🏁 Достигнуто начало ленты');
if (typeof onComplete === 'function') {
setTimeout(onComplete, 400);
}
}
} else {
lastUrl = location.href;
unchangedCount = 0;
}
}, 60);
}, 120);
}
window.doRewind = doRewind;
const MOSSAD_DEFAULT_TPL = '{id8}-{domain}~{account}';
const MOSSAD_DEFAULT_TPL_GROK = '{id8}-{domain}~{account}';
const MOSSAD_MEDIA_EXTS = ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'avi', 'gif', 'jpg', 'jpeg', 'png', 'webp', 'avif', 'bmp', 'heic', 'mp3', 'm4a', 'txt'];
const MOSSAD_NAME_MAX = 200;
const MOSSAD_TPL_TAGS = [
{ k: 'id', aliases: ['uuid', 'hash', 'postid'], what: 'ID поста: Pinterest — номер пина, Grok — UUID поста, RedGifs — id ролика, Instagram — код поста; иначе — время (мс)' },
{ k: 'conv', aliases: ['conversation'], what: 'Grok: UUID беседы (на других сайтах пусто)' },
{ k: 'domain', aliases: ['site'], what: 'Сайт одним словом: pinterest, grok, redgifs…' },
{ k: 'domainfull', aliases: [], what: 'Домен целиком: pinterest.com, grok.com…' },
{ k: 'account', aliases: ['email'], what: 'Аккаунт / e-mail текущего контейнера (для любого сайта; на Grok определяется также автоматически)' },
{ k: 'srcname', aliases: ['urlname', 'orig'], what: 'Исходное имя файла из ссылки медиа (без расширения, например ovkrah)' },
{ k: 'username', aliases: ['user', 'author'], what: 'Автор (RedGifs, Instagram); иначе — первые 8 символов ID; Grok — grok' },
{ k: 'desc', aliases: ['description'], what: 'Описание: Pinterest — заголовок/описание пина, Grok — промпт; иначе пусто' },
{ k: 'title', aliases: [], what: 'Заголовок вкладки (Grok — «Imagine - Grok»)' },
{ k: 'date', aliases: [], what: 'Дата скачивания: дд.мм.гг' },
{ k: 'time', aliases: [], what: 'Время скачивания: чч-мм-сс' },
{ k: 'ext', aliases: [], what: 'Расширение: mp4 / jpg (добавляется само, если имя не оканчивается на него)' },
{ k: 'n', aliases: [], what: 'Последние 6 цифр текущего времени в мс (не счётчик)' },
{ k: 'count', aliases: ['sitecount', 'num', 'seq', 'dlcount'], what: 'Порядковый номер успешной закачки на текущем сайте (1, 2, 3...)' },
{ k: 'dbl', aliases: [], what: 'Пометка дубликата « (исходное имя) DBL»; без тега добавляется в конец сама' },
{ k: 'oldname', aliases: ['copy', 'root'], what: 'Имя ранее скачанного файла (только для дубликата, до 50 символов)' },
{ k: 'input', aliases: ['in'], what: 'Пометка «input» для медиа из формы ввода (если не инпут — пусто)' },
];
const MOSSAD_TPL_ALIAS = {};
for (const t of MOSSAD_TPL_TAGS) { MOSSAD_TPL_ALIAS[t.k] = t.k; for (const a of t.aliases) MOSSAD_TPL_ALIAS[a] = t.k; }
const MOSSAD_TPL_SEP_CLS = '\\s.,_|\\-\u2013\u2014';
const MOSSAD_TPL_MOD_START = /--|\[\[|\[\d+\]/;
function mossadTplScan(tpl) {
const s = String(tpl || ''), out = [];
let i = 0, text = '';
while (i < s.length) {
if (s[i] !== '{') { text += s[i++]; continue; }
let j = i + 1, depth = 1, q = false;
for (; j < s.length; j++) {
const c = s[j];
if (c === '\\') { j++; continue; }
if (c === '"') { q = !q; continue; }
if (q) continue;
if (c === '{') depth++;
else if (c === '}' && --depth === 0) break;
}
if (j >= s.length) { text += s.slice(i); break; }
if (text) { out.push({ text }); text = ''; }
out.push({ raw: s.slice(i, j + 1), inner: s.slice(i + 1, j) });
i = j + 1;
}
if (text) out.push({ text });
return out;
}
function _tplParseMods(s, spec) {
let i = 0, m;
while (i < s.length) {
const rest = s.slice(i);
if (rest.startsWith('--')) {
i += 2;
if (s[i] === '"') {
const j = s.indexOf('"', i + 1);
if (j < 0) return 'нет закрывающей кавычки';
if (j > i + 1) spec.minus.push(s.slice(i + 1, j));
i = j + 1;
} else {
const r2 = s.slice(i), k = r2.search(MOSSAD_TPL_MOD_START);
const w = k < 0 ? r2 : r2.slice(0, k);
if (w.trim()) spec.minus.push(w.trim());
i += w.length;
}
continue;
}
if ((m = /^\[\[\s*(-?\d+)?\s*(:)?\s*(-?\d+)?\s*\]\]/.exec(rest))) {
if (m[1] == null && m[3] == null && !m[2]) return 'пустые [[ ]]';
if (!m[2] && m[1] == null) return 'нужно число в [[ ]]';
spec.words = { a: m[1] != null ? parseInt(m[1], 10) : null, b: m[3] != null ? parseInt(m[3], 10) : null, colon: !!m[2] };
i += m[0].length; continue;
}
if ((m = /^\[(\d+)\]/.exec(rest))) { spec.chars = parseInt(m[1], 10); i += m[0].length; continue; }
return 'непонятно: ' + rest;
}
return '';
}
function _tplPageKey(s) {
if (s[0] === '"') {
const j = s.indexOf('"', 1);
return j < 0 ? [null, ''] : [s.slice(1, j), s.slice(j + 1)];
}
const k = s.search(MOSSAD_TPL_MOD_START);
return k < 0 ? [s.trim(), ''] : [s.slice(0, k).trim(), s.slice(k)];
}
function _tplSplitSlash(s) {
const out = []; let cur = '';
for (let i = 0; i < s.length; i++) {
if (s[i] === '\\' && s[i + 1] === '/') { cur += '/'; i++; continue; }
if (s[i] === '\\') { cur += s[i] + (s[i + 1] || ''); i++; continue; }
if (s[i] === '/') { out.push(cur); cur = ''; continue; }
cur += s[i];
}
out.push(cur);
return out;
}
function mossadTplParse(inner) {
const s = String(inner || '');
const spec = { kind: 'var', name: '', chars: 0, words: null, minus: [], err: '' };
const pm = /^(meta|ld|css|re):/i.exec(s);
if (pm) {
spec.kind = pm[1].toLowerCase();
const body = s.slice(pm[0].length);
if (spec.kind === 're') {
const parts = _tplSplitSlash(body);
if (parts.length < 2 || !parts[1]) { spec.err = 'нужно re:ИСТОЧНИК/РЕГУЛЯРКА/ЗАМЕНА'; return spec; }
spec.src = mossadTplParse(parts[0]);
if (spec.src.err) { spec.err = 'источник: ' + spec.src.err; return spec; }
try { spec.re = new RegExp(parts[1], 'i'); } catch (e) { spec.err = 'ошибка в регулярке: ' + e.message; return spec; }
spec.repl = parts.length > 2 ? parts[2] : null;
spec.err = _tplParseMods(parts.slice(3).join('/'), spec);
return spec;
}
const [key, rest] = _tplPageKey(body);
if (!key) { spec.err = key === null ? 'нет закрывающей кавычки' : 'пустое имя после ' + pm[0]; return spec; }
spec.key = key;
if (spec.kind === 'css') {
const am = /@([\w:-]+)$/.exec(key);
if (am) { spec.attr = am[1]; spec.key = key.slice(0, am.index).trim(); }
try { document.createDocumentFragment().querySelector(spec.key); } catch (e) { spec.err = 'ошибка в CSS-селекторе'; return spec; }
}
spec.err = _tplParseMods(rest, spec);
return spec;
}
const m = /^([a-zA-Z]+)(\d+)?/.exec(s);
if (!m) { spec.err = 'нет имени тега'; return spec; }
spec.name = m[1];
if (m[2]) spec.chars = parseInt(m[2], 10);
spec.err = _tplParseMods(s.slice(m[0].length), spec);
return spec;
}
function mossadTplMinus(val, list) {
let v = String(val == null ? '' : val), hit = false;
for (const w of (list || [])) {
if (!w) continue;
const re = new RegExp(String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
const v2 = v.replace(re, '');
if (v2 !== v) { hit = true; v = v2; }
}
if (!hit) return v;
const S = MOSSAD_TPL_SEP_CLS;
return v.replace(/\s+/g, ' ')
.replace(new RegExp(`(\\s*[${S.slice(2)}]\\s*)(?:[${S.slice(2)}]\\s*)+`, 'g'), '$1')
.replace(new RegExp(`^[${S}]+|[${S}]+$`, 'g'), '');
}
function mossadTplWords(val, w) {
const v = String(val == null ? '' : val);
if (!w) return v;
const spans = [], re = new RegExp(`[^${MOSSAD_TPL_SEP_CLS}]+`, 'g');
let m;
while ((m = re.exec(v))) spans.push([m.index, m.index + m[0].length]);
const n = spans.length;
const norm = (x, d) => x == null ? d : (x < 0 ? Math.max(0, n + x) : Math.min(x, n));
let s, e;
if (!w.colon) {
if (w.a > 0) { s = 0; e = Math.min(w.a, n); }
else if (w.a < 0) { s = Math.max(0, n + w.a); e = n; }
else return '';
} else { s = norm(w.a, 0); e = norm(w.b, n); }
if (e <= s) return '';
return v.slice(spans[s][0], spans[e - 1][1]);
}
function mossadTplApplyMods(val, spec) {
let v = String(val == null ? '' : val);
if (spec.minus && spec.minus.length) v = mossadTplMinus(v, spec.minus);
if (spec.words) v = mossadTplWords(v, spec.words);
if (spec.chars > 0) v = v.slice(0, spec.chars);
return v;
}
function mossadParseJunkList(text) {
const out = [], s = String(text || '');
const re = /\s*(?:"([^"]*)"|([^,]*))\s*(?:,|$)/g;
let m;
while (re.lastIndex < s.length && (m = re.exec(s))) {
if (m[0] === '') { re.lastIndex++; continue; }
const w = m[1] != null ? m[1] : (m[2] || '').trim();
if (w && !out.includes(w)) out.push(w);
}
return out;
}
const MOSSAD_JUNK_KEY = 'mossad_junk_' + rootDomain;
function mossadJunkText() {
let v = null;
try { if (typeof GM_getValue === 'function') v = GM_getValue(MOSSAD_JUNK_KEY, null); } catch (e) {}
if (v == null) { try { v = localStorage.getItem(MOSSAD_JUNK_KEY); } catch (e) {} }
return v == null ? '' : String(v);
}
function mossadSetJunkText(v) {
const x = String(v == null ? '' : v);
try { if (typeof GM_setValue === 'function') GM_setValue(MOSSAD_JUNK_KEY, x); } catch (e) {}
try { localStorage.setItem(MOSSAD_JUNK_KEY, x); } catch (e) {}
document.querySelectorAll('#mossad-gen-junk, [data-th="junk"]').forEach(el => { if (el.value !== x && el !== document.activeElement) el.value = x; });
}
window.mossadSetJunkText = mossadSetJunkText;
function getDefaultFilenameTemplate() {
if (rootDomain === 'grok.com') return MOSSAD_DEFAULT_TPL_GROK;
if (rootDomain.includes('huggingface') || rootDomain.includes('hf.space')) return '{hf}-{space}-{subtype}-{id8}~{account}.{ext}';
return MOSSAD_DEFAULT_TPL;
}
window.getDefaultFilenameTemplate = getDefaultFilenameTemplate;
function mossadDomainWord(root) {
const parts = String(root || '').toLowerCase().split('.').filter(Boolean);
return parts.length >= 2 ? parts[parts.length - 2] : (parts[0] || '');
}
function mossadSafeNamePart(s) {
return String(s == null ? '' : s)
.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ')
.replace(/\s+/g, ' ')
.trim()
.replace(/[.\s]+$/, '');
}
function buildFilenameVars(ctx = {}) {
const now = ctx.now instanceof Date ? ctx.now : new Date();
const p2 = (n) => String(n).padStart(2, '0');
const postId = String(ctx.postId || '');
const shortId = postId.replace(/^grok-video-/, '').slice(0, 8);
const ext = ctx.ext || (ctx.type === 'video' ? 'mp4' : 'jpg');
const titleRaw = ctx.title != null ? ctx.title : (document.title || '');
const junk = mossadParseJunkList(ctx.junk != null ? ctx.junk : mossadJunkText());
const siteCount = ctx.siteCount != null ? ctx.siteCount : (typeof mossadGetSiteDlCount === 'function' ? mossadGetSiteDlCount() : 1);
const dupNum = ctx.dupNum || 1;
return {
id: postId,
conv: String(ctx.convId || ''),
hf: 'HF',
space: (ctx.spaceName || (window.MOSSAD_ENGINES?.huggingface?.getSpaceMetadata && window.MOSSAD_ENGINES.huggingface.getSpaceMetadata().space) || ''),
subtype: (ctx.subtype || (window.MOSSAD_ENGINES?.huggingface?.getSpaceMetadata && window.MOSSAD_ENGINES.huggingface.getSpaceMetadata().subtype) || ''),
model: (ctx.subtype || (window.MOSSAD_ENGINES?.huggingface?.getSpaceMetadata && window.MOSSAD_ENGINES.huggingface.getSpaceMetadata().subtype) || ''),
mediatype: ctx.type || '',
domain: mossadDomainWord(rootDomain),
domainfull: rootDomain.replace(/[^a-z0-9._-]/gi, '_'),
account: String(ctx.account || '').trim(),
username: String(ctx.authorName || '') || shortId,
desc: mossadSafeNamePart(junk.length ? mossadTplMinus(ctx.desc || '', junk) : (ctx.desc || '')),
title: mossadSafeNamePart(junk.length ? mossadTplMinus(titleRaw, junk) : titleRaw) || `media_${now.getTime()}`,
date: `${p2(now.getDate())}.${p2(now.getMonth() + 1)}.${String(now.getFullYear()).slice(-2)}`,
time: `${p2(now.getHours())}-${p2(now.getMinutes())}-${p2(now.getSeconds())}`,
ext,
n: String(now.getTime()).slice(-6),
count: String(siteCount).padStart(3, '0'),
countraw: String(siteCount),
dupnum: dupNum,
dbl: ctx.dblSuffix || '',
oldname: ctx.rootBase || '',
srcname: mossadSafeNamePart(ctx.srcname || ''),
input: (ctx.isInput || ctx.input) ? 'input' : '',
};
}
window.buildFilenameVars = buildFilenameVars;
function mossadTplValue(vars, name) {
const key = MOSSAD_TPL_ALIAS[String(name).toLowerCase()];
if (key && key in vars) return vars[key] != null ? String(vars[key]) : '';
const raw = String(name).toLowerCase();
if (raw in vars) return vars[raw] != null ? String(vars[raw]) : '';
return undefined;
}
function mossadTplEvalTag(inner, vars, cache) {
const spec = mossadTplParse(inner);
if (spec.err) return { val: '', err: spec.err };
const base = mossadTplEvalBase(spec, vars, cache || {});
if (base.err) return { val: '', err: base.err };
return { val: mossadTplApplyMods(base.val, spec), err: '' };
}
function mossadTplEvalBase(spec, vars, cache, raw) {
if (spec.kind === 'var') {
const v = mossadTplValue(vars, spec.name);
return v === undefined ? { val: '', err: 'неизвестный тег' } : { val: v, err: '' };
}
const doc = cache.doc || document;
let v = '';
if (spec.kind === 'meta') v = mossadPageMeta(spec.key, doc);
else if (spec.kind === 'ld') v = mossadPageLd(spec.key, doc, cache);
else if (spec.kind === 'css') {
let el = null;
try { el = doc.querySelector(spec.key); } catch (e) { return { val: '', err: 'ошибка в CSS-селекторе' }; }
if (el) v = spec.attr ? (el.getAttribute(spec.attr) || '')
: ((el.textContent || '').trim() || el.getAttribute('content') || el.value || el.getAttribute('alt') || el.getAttribute('title') || '');
} else if (spec.kind === 're') {
const src = mossadTplEvalBase(spec.src, vars, cache, true);
if (src.err) return src;
const m = spec.re.exec(mossadTplApplyMods(src.val, spec.src));
if (m) v = spec.repl == null ? (m[1] != null ? m[1] : m[0])
: spec.repl.replace(/\$(\$|&|\d)/g, (x, c) => c === '$' ? '$' : c === '&' ? m[0] : (m[+c] || ''));
}
v = String(v == null ? '' : v);
return { val: raw ? v : mossadSafeNamePart(v), err: '' };
}
function mossadPageMeta(key, doc) {
const k = String(key).toLowerCase();
for (const el of (doc || document).querySelectorAll('meta[content]')) {
const n = el.getAttribute('property') || el.getAttribute('name') || el.getAttribute('itemprop') || '';
if (n.toLowerCase() === k) return el.getAttribute('content') || '';
}
return '';
}
const MOSSAD_LD_MEDIA = /^(VideoObject|ImageObject|MediaObject|AudioObject|Movie|Clip|Episode)$/i;
function mossadPageLdNodes(doc, cache) {
if (cache && cache.ld) return cache.ld;
const nodes = [];
const add = (o) => {
if (Array.isArray(o)) { o.forEach(add); return; }
if (!o || typeof o !== 'object') return;
nodes.push(o);
if (Array.isArray(o['@graph'])) o['@graph'].forEach(add);
};
for (const sc of (doc || document).querySelectorAll('script[type="application/ld+json"]')) {
try { add(JSON.parse(sc.textContent || '')); } catch (e) {}
}
const isMedia = (o) => [].concat(o['@type'] || []).some(t => MOSSAD_LD_MEDIA.test(String(t)));
const out = nodes.filter(isMedia).concat(nodes.filter(o => !isMedia(o)));
if (cache) cache.ld = out;
return out;
}
function _ldGet(o, path) {
let cur = o;
for (const part of path.split('.')) {
if (cur == null) return undefined;
if (Array.isArray(cur) && !/^\d+$/.test(part)) cur = cur[0];
if (cur == null || typeof cur !== 'object') return undefined;
cur = cur[part];
}
if (Array.isArray(cur)) cur = cur[0];
if (cur && typeof cur === 'object') cur = cur.name || cur['@id'] || cur.url;
return cur == null || typeof cur === 'object' ? undefined : cur;
}
function mossadPageLd(path, doc, cache) {
for (const o of mossadPageLdNodes(doc, cache)) {
const v = _ldGet(o, path);
if (v !== undefined && v !== '') return String(v);
}
return '';
}
function mossadPageTagCatalog(doc) {
const d = doc || document, meta = [], ld = [], seen = new Set();
for (const el of d.querySelectorAll('meta[content]')) {
const n = el.getAttribute('property') || el.getAttribute('name') || el.getAttribute('itemprop');
if (!n || seen.has(n.toLowerCase())) continue;
seen.add(n.toLowerCase());
meta.push([n, el.getAttribute('content') || '']);
if (meta.length >= 80) break;
}
const lseen = new Set();
const walk = (o, pre, depth) => {
if (ld.length >= 120 || depth > 4 || o == null) return;
if (Array.isArray(o)) { o.slice(0, 3).forEach((x, i) => walk(x, pre ? `${pre}.${i}` : String(i), depth + 1)); return; }
if (typeof o === 'object') {
for (const k of Object.keys(o)) { if (k === '@context' || k === '@graph') continue; walk(o[k], pre ? `${pre}.${k}` : k, depth + 1); }
return;
}
if (!pre || lseen.has(pre)) return;
lseen.add(pre);
ld.push([pre, String(o)]);
};
mossadPageLdNodes(d, null).forEach(o => walk(o, '', 0));
return { meta, ld };
}
window.mossadPageTagCatalog = mossadPageTagCatalog;
function mossadTemplateTagIssues(tpl, vars) {
const out = [], cache = {};
const vv = vars || buildFilenameVars({});
for (const p of mossadTplScan(tpl)) {
if (p.raw == null || out.some(x => x.raw === p.raw)) continue;
const r = mossadTplEvalTag(p.inner, vv, cache);
if (r.err) out.push({ raw: p.raw, err: r.err });
}
return out;
}
function mossadTemplateUnknownTags(tpl, vars) {
return mossadTemplateTagIssues(tpl, vars).map(x => x.raw);
}
function renderFilenameTemplate(rawTpl, vars, isDup = false, dblSuffix = '', defaultExt = 'mp4') {
const tplStr = (rawTpl && rawTpl.trim()) ? rawTpl.trim() : getDefaultFilenameTemplate();
const hasDblVar = /\{dbl\}/i.test(tplStr);
const cache = {};
let filename = mossadTplScan(tplStr).map(p => p.raw == null ? p.text : mossadTplEvalTag(p.inner, vars, cache).val).join('').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_');
filename = filename
.replace(/-{2,}/g, '-')
.replace(/_{2,}/g, '_')
.replace(/~{2,}/g, '~')
.replace(/^[-_~\s]+/, '')
.replace(/[-_~\s]+(?=\.[a-zA-Z0-9]+$)/, '')
.replace(/[-_~.\s]+$/, '');
const ext = vars.ext || defaultExt;
const extRe = new RegExp('\\.(' + MOSSAD_MEDIA_EXTS.join('|') + ')$', 'i');
let base = filename, extPart = '';
if (extRe.test(filename)) {
const i = filename.lastIndexOf('.');
base = filename.slice(0, i);
extPart = filename.slice(i);
} else {
extPart = `.${ext}`;
}
if (!base) base = String(vars.id || '').slice(0, 8) || 'media';
if (base.length > MOSSAD_NAME_MAX) base = base.slice(0, MOSSAD_NAME_MAX).replace(/[-_~.\s]+$/, '');
const dom = String(vars.domain || (typeof rootDomain !== 'undefined' ? rootDomain : '')).trim();
const hasDomVar = /\{(domain|site|domainfull)\b/i.test(tplStr);
if (dom && !hasDomVar && !base.toLowerCase().includes(dom.toLowerCase())) {
base = `${dom}-${base}`;
}
if (vars.input) {
const hasInputVar = /\{(input|in)\b/i.test(tplStr);
if (!hasInputVar && !/\binput\b/i.test(base)) {
if (dom && base.toLowerCase().includes(dom.toLowerCase())) {
const domRe = new RegExp(`(${dom})([-_~.]|$)`, 'i');
if (domRe.test(base)) {
base = base.replace(domRe, '$1-input$2');
} else {
base = `${base}-input`;
}
} else {
base = `${base}-input`;
}
}
}
if (isDup) {
const effectiveDbl = dblSuffix || ` DBL${vars.dupnum || 1}`;
if (!hasDblVar || !/DBL/i.test(base)) {
base = (typeof formatDblMark === "function")
? formatDblMark(base, effectiveDbl, vars.oldname, vars.dupnum, config.dblPosition || "end")
: `${base}${effectiveDbl}`;
}
}
return `${base}${extPart}`;
}
window.renderFilenameTemplate = renderFilenameTemplate;
function sendPromptToVault(prompt, model = '', source = '', url = '') {
if (!prompt || !prompt.trim()) return;
const payload = JSON.stringify({
prompt: prompt.trim(),
model: model || '',
source: source || location.hostname,
url: url || location.href
});
try {
if (typeof GM_xmlhttpRequest === 'function') {
GM_xmlhttpRequest({
method: 'POST',
url: 'http://127.0.0.1:5999/api/save_prompt',
headers: { 'Content-Type': 'application/json' },
data: payload,
timeout: 3000,
onload: () => {},
onerror: () => {}
});
} else if (typeof fetch === 'function') {
fetch('http://127.0.0.1:5999/api/save_prompt', {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: payload,
mode: 'cors'
}).catch(() => {});
}
} catch (e) {}
}
window.sendPromptToVault = sendPromptToVault;
const MOSSAD_ACCOUNT_LS_KEY = 'mossad_account';
const MOSSAD_ACCOUNT_SKIP_KEY = 'mossad_account_skipped';
const MOSSAD_LEGACY_GROK_ACCOUNT_KEY = 'mossad_grok_account';
const _mossadEmailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
function mossadHashString12(str) {
if (!str) return '';
let h1 = 0xdeadbeef, h2 = 0x41c64e6d;
for (let i = 0; i < str.length; i++) {
const ch = str.charCodeAt(i);
h1 = Math.imul(h1 ^ ch, 2654435761);
h2 = Math.imul(h2 ^ ch, 1597334677);
}
h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(12, '0').slice(-12);
}
function mossadExtractUrlFilenameStem(url) {
if (!url || typeof url !== 'string' || url.startsWith('blob:') || url.startsWith('data:')) return '';
try {
const u = new URL(url, location.origin);
const seg = u.pathname.split('/').filter(Boolean).pop() || '';
const decoded = decodeURIComponent(seg);
return decoded.replace(/\.[a-z0-9]{2,5}$/i, '').trim();
} catch (e) {
return '';
}
}
function mossadAccountFromDom() {
try {
const nodes = document.querySelectorAll('[aria-label*="@"], [title*="@"], img[alt*="@"], header, nav, aside, [data-testid*="account" i], [data-testid*="user" i]');
for (const el of nodes) {
if (el.closest && el.closest('[id^="mossad"]')) continue;
const probe = [
el.getAttribute && el.getAttribute('aria-label'),
el.getAttribute && el.getAttribute('title'),
el.getAttribute && el.getAttribute('alt'),
(el.tagName === 'HEADER' || el.tagName === 'NAV' || el.tagName === 'ASIDE') ? (el.textContent || '').slice(0, 400) : ''
].filter(Boolean).join(' ');
const m = probe.match(_mossadEmailRe);
if (m) return m[0];
}
} catch (e) {}
return '';
}
function mossadGuessAccountHandle() {
const email = mossadAccountFromDom();
if (email) return email;
try {
if (rootDomain.includes('instagram.com')) {
const prof = document.querySelector('nav a[href^="/"][role="link"] span, a[href^="/"][aria-label*="Profile" i]');
const href = prof && prof.closest ? (prof.closest('a')?.getAttribute('href') || '') : '';
const m = href.match(/^\/([A-Za-z0-9_.]{2,30})\/?$/);
if (m && !['explore', 'reels', 'direct', 'accounts', 'stories'].includes(m[1])) return m[1];
}
if (rootDomain.includes('huggingface.co')) {
const a = document.querySelector('header a[href^="/"][title], header img[alt][src*="avatars"]');
const alt = a ? (a.getAttribute('alt') || a.getAttribute('title') || '').trim() : '';
if (alt && alt.length < 40) return alt;
}
} catch (e) {}
return '';
}
function mossadGetAccount() {
let v = '';
try { v = (localStorage.getItem(MOSSAD_ACCOUNT_LS_KEY) || '').trim(); } catch (e) {}
if (!v && rootDomain === 'grok.com') {
try {
const legacy = (localStorage.getItem(MOSSAD_LEGACY_GROK_ACCOUNT_KEY) || '').trim();
if (legacy) {
v = legacy;
localStorage.setItem(MOSSAD_ACCOUNT_LS_KEY, v);
}
} catch (e) {}
}
if (!v) {
const domAcc = mossadAccountFromDom();
if (domAcc) {
v = domAcc;
try {
localStorage.setItem(MOSSAD_ACCOUNT_LS_KEY, v);
if (rootDomain === 'grok.com') localStorage.setItem(MOSSAD_LEGACY_GROK_ACCOUNT_KEY, v);
} catch (e) {}
}
}
return v;
}
function mossadSetAccount(val) {
const clean = String(val == null ? '' : val).trim();
try {
if (clean) {
localStorage.setItem(MOSSAD_ACCOUNT_LS_KEY, clean);
localStorage.removeItem(MOSSAD_ACCOUNT_SKIP_KEY);
if (rootDomain === 'grok.com') localStorage.setItem(MOSSAD_LEGACY_GROK_ACCOUNT_KEY, clean);
} else {
localStorage.removeItem(MOSSAD_ACCOUNT_LS_KEY);
if (rootDomain === 'grok.com') localStorage.removeItem(MOSSAD_LEGACY_GROK_ACCOUNT_KEY);
}
} catch (e) {}
document.querySelectorAll('#mossad-site-account').forEach(el => {
if (el !== document.activeElement) el.value = clean;
});
document.querySelectorAll('#mossad-panel-account-btn').forEach(btn => {
btn.textContent = clean ? `👤 ${clean.length > 18 ? clean.slice(0, 17) + '…' : clean}` : '👤 Задать';
btn.title = clean ? `Аккаунт контейнера ({account}): ${clean} (клик — изменить)` : 'Задать аккаунт контейнера ({account})';
});
return clean;
}
function mossadIsAccountSkipped() {
try { return localStorage.getItem(MOSSAD_ACCOUNT_SKIP_KEY) === '1'; } catch (e) { return false; }
}
function mossadSetAccountSkipped(skipped) {
try {
if (skipped) localStorage.setItem(MOSSAD_ACCOUNT_SKIP_KEY, '1');
else localStorage.removeItem(MOSSAD_ACCOUNT_SKIP_KEY);
} catch (e) {}
}
async function mossadAutoDetectAccountAsync() {
const cur = mossadGetAccount();
if (cur) return cur;
if (rootDomain === 'grok.com' && typeof grokRefreshAccount === 'function') {
try {
const email = await grokRefreshAccount(false);
if (email) return mossadSetAccount(email);
} catch (e) {}
}
return mossadGetAccount();
}
let _mossadAccountPromptPromise = null;
function mossadOpenAccountPromptModal(opts = {}) {
const forceAsk = !!opts.force;
if (!forceAsk && _mossadAccountPromptPromise) return _mossadAccountPromptPromise;
const existing = document.getElementById('mossad-account-modal');
if (existing) existing.remove();
const p = new Promise((resolve) => {
const current = mossadGetAccount();
const guess = current || mossadGuessAccountHandle();
const overlay = document.createElement('div');
overlay.id = 'mossad-account-modal';
overlay.style.cssText = `
                position: fixed; inset: 0; z-index: 2147483647;
                background: rgba(0, 0, 0, 0.65); backdrop-filter: blur(4px);
                display: flex; align-items: center; justify-content: center;
                font-family: system-ui, -apple-system, sans-serif; color: #e5e7eb;
            `;
const box = document.createElement('div');
box.style.cssText = `
                width: min(390px, calc(100vw - 32px));
                background: #111827; border: 1px solid #374151; border-radius: 12px;
                padding: 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.75);
                display: flex; flex-direction: column; gap: 10px;
            `;
box.innerHTML = `
                <div style="display:flex;align-items:center;justify-content:space-between;">
                    <span style="font-size:14px;font-weight:700;color:#f3f4f6;">👤 Аккаунт для ${rootDomain}</span>
                    <button id="mossad-acc-close" type="button" style="background:none;border:none;color:#9ca3af;cursor:pointer;font-size:16px;padding:0 4px;">✕</button>
                </div>
                <div style="font-size:12px;color:#9ca3af;line-height:1.4;">
                    Укажите e-mail или имя аккаунта этого контейнера для тега <code style="color:#93c5fd;">{account}</code> в имени файла. Сохраняется отдельно для текущего контейнера.
                </div>
                <input id="mossad-acc-input" type="text" placeholder="например: name@gmail.com"
                    style="width:100%;box-sizing:border-box;background:#1f2937;border:1px solid #4b5563;border-radius:6px;color:#fff;padding:8px 10px;font-size:13px;outline:none;">
                <div id="mossad-acc-hint" style="font-size:11px;color:#60a5fa;display:none;"></div>
                <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:2px;">
                    <button id="mossad-acc-skip" type="button" style="background:#1f2937;border:1px solid #374151;border-radius:6px;color:#9ca3af;padding:6px 10px;cursor:pointer;font-size:12px;" title="Не задавать аккаунт и больше не спрашивать в этом контейнере">Пропустить</button>
                    <button id="mossad-acc-save" type="button" style="background:#10b981;border:none;border-radius:6px;color:#fff;padding:6px 14px;cursor:pointer;font-size:12px;font-weight:700;">💾 Сохранить</button>
                </div>
            `;
overlay.appendChild(box);
(document.body || document.documentElement).appendChild(overlay);
const inp = box.querySelector('#mossad-acc-input');
const hint = box.querySelector('#mossad-acc-hint');
if (guess) {
inp.value = guess;
if (!current) {
hint.textContent = `Подсказка со страницы: ${guess}`;
hint.style.display = 'block';
}
}
let settled = false;
const finish = (status) => {
if (settled) return;
settled = true;
overlay.remove();
_mossadAccountPromptPromise = null;
resolve(status);
};
const onSave = () => {
const val = inp.value.trim();
if (!val) {
inp.style.borderColor = '#ef4444';
inp.focus();
return;
}
mossadSetAccount(val);
showToast(`👤 Аккаунт сохранён: ${val}`);
finish('saved');
};
box.querySelector('#mossad-acc-save').onclick = onSave;
box.querySelector('#mossad-acc-skip').onclick = () => {
mossadSetAccount('');
mossadSetAccountSkipped(true);
showToast('👤 Без аккаунта для этого контейнера');
finish('skipped');
};
box.querySelector('#mossad-acc-close').onclick = () => finish('cancelled');
overlay.onclick = (e) => { if (e.target === overlay) finish('cancelled'); };
inp.addEventListener('keydown', (e) => {
e.stopPropagation();
if (e.key === 'Enter') { e.preventDefault(); onSave(); }
else if (e.key === 'Escape') { e.preventDefault(); finish('cancelled'); }
});
setTimeout(() => { try { inp.focus(); inp.select(); } catch (e) {} }, 20);
});
if (!forceAsk) _mossadAccountPromptPromise = p;
return p;
}
async function mossadEnsureAccountForDownload() {
if (!config || !config.askAccountIfMissing) return true;
if (mossadGetAccount() || mossadIsAccountSkipped()) return true;
const detected = await mossadAutoDetectAccountAsync();
if (detected) return true;
const res = await mossadOpenAccountPromptModal();
return res !== 'cancelled';
}
window.mossadGetAccount = mossadGetAccount;
window.mossadSetAccount = mossadSetAccount;
window.mossadOpenAccountPromptModal = mossadOpenAccountPromptModal;
window.mossadEnsureAccountForDownload = mossadEnsureAccountForDownload;

// ── src/core/tracker.js ──
(function initMossadTracker() {
const TRACKER_STORAGE_KEY = 'mossad_usage_stats';
let _statsCache = null;
let _saveTimer = null;
function getStats() {
if (!_statsCache) {
try {
if (typeof GM_getValue === 'function') {
_statsCache = GM_getValue(TRACKER_STORAGE_KEY, {});
} else {
const raw = localStorage.getItem(TRACKER_STORAGE_KEY);
_statsCache = raw ? JSON.parse(raw) : {};
}
} catch (e) {
_statsCache = {};
}
}
return _statsCache;
}
function saveStats() {
if (!_statsCache) return;
try {
if (typeof GM_setValue === 'function') {
GM_setValue(TRACKER_STORAGE_KEY, _statsCache);
} else {
localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(_statsCache));
}
} catch (e) {}
}
function scheduleSave() {
if (_saveTimer) return;
_saveTimer = setTimeout(() => {
_saveTimer = null;
saveStats();
}, 5000);
}
window.mossadTrackEvent = function(category, id) {
if (!category || !id) return;
const stats = getStats();
if (!stats[category]) stats[category] = {};
if (!stats[category][id]) stats[category][id] = { count: 0, firstUsed: Date.now() };
stats[category][id].count = (stats[category][id].count || 0) + 1;
stats[category][id].lastUsed = Date.now();
scheduleSave();
};
window.mossadGetStats = function() {
return getStats();
};
document.addEventListener('click', (e) => {
const btn = e.target.closest('button, [data-mossad-track], .mossad-trackable');
if (!btn) return;
const id = btn.id || btn.getAttribute('data-mossad-label') || btn.title || btn.textContent.trim().slice(0, 20);
if (id && (btn.closest('#mossad-widget-container') || btn.closest('#mossad-hk-modal') || (btn.id && btn.id.startsWith('mossad-')))) {
window.mossadTrackEvent('click', id);
}
}, true);
window.addEventListener('beforeunload', saveStats);
})();

// ── src/engines/registry.js ──
window.MOSSAD_ENGINES = window.MOSSAD_ENGINES || {};
const MossadEngineRegistry = {
register(id, engineDef) {
if (!id || !engineDef) return;
window.MOSSAD_ENGINES[id] = engineDef;
if (!engineDef.id) engineDef.id = id;
},
get(id) {
return window.MOSSAD_ENGINES[id] || null;
},
getActiveEngine() {
for (const key of Object.keys(window.MOSSAD_ENGINES)) {
const eng = window.MOSSAD_ENGINES[key];
if (eng && typeof eng.isSupported === 'function') {
try {
if (eng.isSupported()) return eng;
} catch (e) {
console.warn(`[MOSSAD/Registry] Ошибка isSupported в движке ${key}:`, e);
}
}
}
return null;
},
initActiveEngine() {
const active = this.getActiveEngine();
if (active) {
if (typeof active.init === 'function') {
try {
active.init();
console.log(`%c[MOSSAD/Engine] Инициализирован движок: ${active.id || 'unnamed'}`, 'color:#3b82f6;font-weight:bold;');
} catch (err) {
console.error(`[MOSSAD/Engine] Ошибка инициализации движка ${active.id}:`, err);
}
}
}
}
};

// ── src/ui/labels.js ──
const LABELS_GM_KEY = 'mossad_labels';
const LABEL_DEFS = [
['#', 'Верхняя полоса виджета'],
['start', '🚀', 'кнопка запуска слайд-шоу (Insert)'],
['download', '⭳', 'кнопка «Скачать»'],
['update', '🔄', 'кнопка «Обновить скрипт»'],
['togglePanel', '▼', 'кнопка «Меню настроек» (развернуть/свернуть)'],
['hideWidget', '✕', 'кнопка «Скрыть виджет»'],
['#', 'Полоса Grok (верхний ряд)'],
['collect', 'Собрать', 'кнопка сбора ссылок на странице Saved (потом там число)'],
['slideshow', 'Слайдшоу', 'кнопка запуска большого слайд-шоу'],
['pause', '❚❚', 'кнопка «Пауза» (во время слайд-шоу)'],
['resume', '▶', 'кнопка «Продолжить» (на паузе)'],
['stop', '■', 'кнопка «Остановить слайд-шоу»'],
['grPrefix', 'Gr', 'кнопка порядка групп (к ней добавляется ↓ ↑ ↺ −)'],
['mdPrefix', 'Md', 'кнопка порядка файлов (к ней добавляется ↓ ↑ ↺ −)'],
['random', '🔀', 'кнопка «Случайно»'],
['settingsHk', '⌨', 'кнопка окна настроек (горячие клавиши)'],
['#', 'Меню настроек виджета'],
['dpadUp', '▲', 'D-pad: листать вверх'],
['dpadLeft', '◀', 'D-pad: листать влево'],
['dpadRight', '▶', 'D-pad: листать вправо'],
['dpadDown', '▼', 'D-pad: листать вниз'],
['dpadLoop', 'R', 'D-pad: повторять ленту'],
['loopSingle', 'R', 'верхняя панель: повторять видео по кругу'],
['loopsLabel', 'Видео (↺):', 'надпись у поля «кругов видео»'],
['photoLabel', 'Фото (сек):', 'надпись у поля «показ фото»'],
['pauseLabel', 'Пауза (сек):', 'надпись у поля «пауза после видео»'],
['exportList', '⭳ Список', 'кнопка «Скачать список ссылок (.txt)»'],
['zoomDec', '−', 'кнопка «Уменьшить масштаб»'],
['zoomInc', '+', 'кнопка «Увеличить масштаб»'],
['tplLabel', 'Шаблон:', 'надпись у шаблона имени файла'],
['saveTplGlobal', '💾', 'кнопка «Сохранить шаблон для всех вкладок»'],
['settings', '⚙', 'кнопка открытия окна настроек'],
['importDb', '📥 База', 'кнопка «Импорт базы хешей дедупликации»'],
['rewind', '↺ Перемотка', 'кнопка перемотки видео / ленты'],
['#', 'Список (плейлист)'],
['playlistTitle', '📋 Список', 'заголовок списка (к нему добавляется число)'],
['fontDec', 'A−', 'кнопка «Шрифт меньше»'],
['fontInc', 'A+', 'кнопка «Шрифт больше»'],
['clearLoops', 'R ✕', 'кнопка «Отключить все зацикленные»'],
['resetSize', '⤢', 'кнопка «Сбросить размер списка»'],
['closeList', '×', 'кнопка «Закрыть список»'],
['loopItem', 'R', 'кнопка «Зациклить» у строки'],
['groupCount', 'ген.', 'подпись числа генераций в группе'],
['#', 'Окно настроек'],
['settingsTitle', '⚙ Настройки MOSSAD', 'заголовок окна'],
['tabGeneral', '⚙ Общие', 'вкладка «Общие»'],
['tabHotkeys', '⌨ Горячие клавиши', 'вкладка «Горячие клавиши»'],
['tabQuota', '📊 Лимит', 'вкладка настроек расхода лимита Grok (v1.3.87)'],
['tabDefaults', '🌐 По умолчанию', 'вкладка общих умолчаний'],
['tabLabels', '✏ Подписи', 'вкладка подписей (эта)'],
['close', 'Закрыть', 'кнопка закрытия окна'],
['hkDefaultsLabel', 'По умолчанию', 'надпись над кнопками сброса на вкладке клавиш (в рамке)'],
['hkResetKeys', 'Клавиши', 'кнопка «Сбросить клавиши к умолчаниям» (🔒 не меняются)'],
['hkResetOrder', 'Порядок', 'кнопка «Сбросить порядок строк» (🔒 остаются на месте)'],
['hkApplyAll', 'Применить на всех сайтах', 'кнопка «Клавиши этого сайта — на все сайты» (умолчания сброса не меняет)'],
['hkForDomain', 'Для всех', 'розовая кнопка «Для всех {домен}»: все клавиши — «только для этого сайта» (после надписи — домен)'],
['hkSaveDefaults', 'Сохранить как умолчание', 'красная кнопка «Сохранить как умолчание» (окно выбора: {домен} / общие / не закреплённые / всё)'],
['hkTop', '⤒', 'кнопка строки клавиши: в самый верх'],
['hkBottom', '⤓', 'кнопка строки клавиши: в самый низ'],
['hkPin', '🔒', 'кнопка строки клавиши: закрепить'],
['hkUnpin', '🔓', 'кнопка закреплённой строки: открепить'],
['debugCopy', '📋 лог', 'кнопка копирования debug-лога'],
['updateLink', '🔄 Обновить', 'ссылка «Обновить скрипт»'],
['#', 'Тудушки (задачи для ассистента)'],
['todoBtn', '2DO', 'кнопка на верхней полосе: открыть тудушки'],
['tabTodos', '📝 Тудушки', 'вкладка тудушек в окне настроек'],
['todoAdd', '➕ Добавить', 'кнопка «Добавить задачу»'],
['todoAttach', '📎', 'кнопка «Прикрепить фото»'],
['todoDelete', '🗑', 'кнопка «Удалить задачу»'],
['todoCopy', '📋 Копировать для ассистента', 'кнопка копирования открытых задач текстом'],
['todoGitHub', '📤 На GitHub', 'кнопка отправки задач в issue на GitHub'],
['todoExport', '💾 Экспорт', 'кнопка экспорта в HTML-файл с фото'],
['todoClearDone', 'Удалить выполненные', 'кнопка удаления выполненных задач'],
['#', 'Сайты (v1.3.50)'],
['tabSites', '🌍 Сайты', 'вкладка списка сайтов в окне настроек'],
['sitesAdd', 'Добавить', 'кнопка «Добавить сайт из поля»'],
['sitesAddCurrent', '➕ Этот сайт', 'кнопка «Добавить текущий сайт»'],
['sitesRemove', '✕', 'кнопка «Убрать сайт» у строки'],
['sitesBuiltin', 'Встроенные', 'заголовок списка встроенных сайтов'],
['sitesUser', 'Свои', 'заголовок списка своих сайтов'],
['#', 'Pinterest (v1.3.51)'],
['pinModeLabel', 'Пин:', 'надпись у выбора следующего пина'],
['pinRand', 'rand', 'режим «случайный похожий пин»'],
['pinPlus1', '+1', 'режим «по очереди: 1-й, 2-й, 3-й…»'],
['pinNum', '№', 'режим «всегда N-й похожий пин» (рядом поле с числом)'],
['pinDirBack', '◀', 'направление слайдшоу: назад по истории'],
['pinAutoFS', '⛶ FS', 'авто «Показать в полном масштабе» (галочка в блоке Pinterest)'],
['pinJumpLabel', 'Клавиши:', 'переход к похожему пину по клавише'],
['pinJumpOff', 'Выкл', 'режим клавиш: выключено'],
['pinJumpFocus', 'Фокус', 'режим клавиш: фокус на N-й похожий пин (открыть — Пробел/Enter)'],
['pinJumpKeys', 'Переход', 'режим клавиш: сразу открыть N-й похожий, без номеров'],
['pinJumpBadges', 'Переход + номера', 'режим клавиш: переход, номера на пинах всегда'],
['pinJumpShift', 'Переход, номера по Shift', 'режим клавиш: переход, номера пока зажат Shift или включён CapsLock'],
['pinJumpSkipped', 'Заняты хоткеями MOSSAD (пропущены):', 'список пропущенных клавиш в настройках'],
['pinJumpNoSkipped', 'Все клавиши свободны', 'нет пропущенных клавиш'],
['pinDirFwd', '▶', 'направление слайдшоу: вперёд по новым пинам'],
['#', 'Горячие клавиши: занятые сочетания (v1.3.60)'],
['hkConflict', 'Эта клавиша уже занята:', 'начало предупреждения о занятом сочетании'],
['hkConflictAsk', 'Переназначить?', 'вопрос в предупреждении'],
['hkYes', 'Да', 'кнопка: переназначить (у другого действия клавиша очищается)'],
['hkCancel', 'Отмена', 'кнопка: оставить как было'],
['hkCleared', 'очищено:', 'тост после переназначения'],
['hkDupHint', 'Дубликат — та же клавиша у:', 'подсказка на красной (дублирующейся) клавише'],
['hkResetCleared', 'Сброс: клавиша уже занята — очищено:', 'тост, если сброс очистил клавишу из-за дубликата'],
['hkSecSite', 'Только для этого сайта', 'вкладка клавиш: заголовок секции клавиш этого сайта (v1.3.63)'],
['hkSecSiteEmpty', 'Перетащите сюда строку (или ⤒ с верха общих) — клавиша будет своя для этого сайта', 'вкладка клавиш: подсказка в пустой секции сайта'],
['hkSecGlobal', 'Общие для всех сайтов', 'вкладка клавиш: заголовок общей секции (разделитель)'],
['hkPinJumpNote', 'На Pinterest эта клавиша будет пропущена в «Клавиши» похожих пинов', 'заметка: клавиша совпадает с клавишами похожих пинов'],
['#', 'После скачивания (v1.3.56)'],
['pdLabel', 'После скачивания:', 'надпись у выбора действия после скачивания'],
['pdNone', '—', 'ничего не делать'],
['pdUpNoSs', 'Не СШ +1', 'следующий, только когда слайдшоу не запущено'],
['pdUpAlways', '+1 всегда', 'следующий всегда (кроме скачивания самим слайдшоу)'],
['pdDel', 'Delete', 'удалить пост (только Grok)'],
['#', 'Шаблон имени файла (v1.3.53)'],
['noPromptLabel', 'Клавиши, которые не кидают в промт:', 'Grok, «Общие»: поле клавиш, после которых Grok не переводит фокус в промт (v1.3.64)'],
['promptHkLabel', 'Кнопки скачивания работают даже в поле промпта', '«Общие»: галочка — выбранные хоткеи работают и при фокусе в поле ввода (v1.3.72)'],
['promptHkHelpTitle', 'Хоткеи — клик добавляет в список', 'окно «?» у поля «работают даже в поле промпта»'],
['keyHelpTitle', 'Клавиши — клик дописывает в поле', 'окно «?» у поля клавиш'],
['keyHelpNote', 'Буква/цифра/знак — сама клавиша в любой раскладке (К = R). Пробел = Space. Остальные — {Имя}: {Enter}, {F5}, {ArrowUp}. Ctrl/Alt не учитываются (с ними Grok фокус не забирает).', 'окно «?» у поля клавиш: пояснение формата'],
['tplSepLabel', 'Разделитель при вставке:', 'окно тегов шаблона: поле разделителя (v1.3.65)'],
['tabVideo', '🎬 Видео', 'вкладка окна настроек: DND-скачивание и скорость видео (лёгкий слой, v1.3.66)'],
['tplHelpBtn', '?', 'кнопка у поля шаблона: окно тегов'],
['tplHelpTitle', '🏷 Теги шаблона имени файла', 'заголовок окна «?»'],
['tplHelpNow', 'Сейчас скачается как:', 'строка с итоговым именем в окне «?»'],
['tplHelpUnknown', '⚠ Неизвестные теги — в имени файла пропадут:', 'предупреждение в окне «?»'],
['tplSiteLabel', 'Шаблон имени:', 'поле шаблона сайта во вкладке «Общие»'],
['tplJunkLabel', 'Минус-слова (title, desc):', 'v1.3.74: поле минус-слов сайта во вкладке «Общие»'],
['#', 'Уведомления'],
['toastClose', '×', 'крестик на тосте звука'],
['#', 'Панель, переключатели и плашка-слушатель (v1.4.50)'],
['masterBtn', 'Master', 'кнопка мастера первичной настройки (нижний ряд панели)'],
['tplF2Btn', 'F2', 'кнопка-подсказка F2 над полем шаблона имени файла'],
['checkHistLabel', 'Проверка', 'чекбокс проверки истории скачиваний'],
['allowDupLabel', 'Дубли', 'чекбокс скачивания дубликатов без подтверждения'],
['tabLabel', 'Tab', 'чекбокс паузы при переключении вкладки'],
['brsrLabel', 'Brsr', 'чекбокс паузы при потере фокуса браузера'],
['fsLabel', 'FS', 'чекбокс авто Full Screen'],
['dblLabel', 'DBL:', 'подпись выбора позиции метки дубликата'],
['holdPostLabel', 'hold post', 'чекбокс удержания позиции и автоподтверждения удаления'],
['uiModeLabel', 'UI:', 'подпись переключателя режима интерфейса Grok'],
['watchDownload', '↓ Download', 'синяя кнопка скачивания на плашке-слушателе'],
['watchFolder', '📁…', 'кнопка временной подпапки на плашке-слушателе'],
['watchTag', '<tag>', 'кнопка временного тега на плашке-слушателе'],
['hfTopAutoDl', '🤖', 'значок селектора HF Авто-DL в верхней полосе'],
];
const LABEL_DEFAULTS = {};
const LABEL_COMMENTS = {};
for (const d of LABEL_DEFS) { if (d[0] !== '#') { LABEL_DEFAULTS[d[0]] = d[1]; LABEL_COMMENTS[d[0]] = d[2]; } }
const LABEL_PALETTE = [
['В MOSSAD', '⤒ ⤓ 🔒 🔓 🚀 💾 🔄 🔀 ⌨ 📋 👁 ⚙ 🌐 ⇄ ⤤ ⤢ × ✕ 📹 🖼 🎬 ❔ 📥 📌 🔍 ⏳ ⏱ 🗑 ✅ ❌ ⚠️ 💡 🔊 🔇 ↺ ↕ ▲ ▼ ◀ ▶ ■ ❚❚ ✏ 🩺 🗂 🔁'],
['Плеер', '▶ ⏸ ⏹ ⏺ ⏯ ⏭ ⏮ ⏩ ⏪ 🔁 🔂 🔀 🔈 🔉 🔊 🔇 🎵 🎞 📺 🎥'],
['Стрелки', '← → ↑ ↓ ↔ ↕ ↖ ↗ ↘ ↙ ⇐ ⇒ ⇑ ⇓ ⤴ ⤵ ↩ ↪ ⟲ ⟳ ➜ ➤ ⮕'],
['Действия', '🗑 ⬇ ⬆ 📤 📥 📂 📁 🗃 🔗 📎 ✂ 🖊 🔒 🔓 🔑 🧹 🛠 🔧 ⚡ 🔥'],
['Отметки', '✔ ✓ ✗ ✘ ☐ ☑ ★ ☆ ⭐ ❤ 💔 👍 👎 ⚑ 🏁 ● ○ ◆ ◇ •'],
['Разное', '👁 🕒 ⏰ ⌛ 📅 🔔 🔕 💬 ℹ ❓ ❗ ➕ ➖ ✖ ➗ 🎯 🧭 🌙 ☀ 🌀'],
];
let _mossadLabelOverrides = null;
function mossadReadLabelOverrides() {
let raw = null;
try { if (typeof GM_getValue === 'function') raw = GM_getValue(LABELS_GM_KEY, null); } catch (e) {}
let obj = null;
try { obj = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { obj = null; }
return mossadSanitizeLabelOverrides(obj);
}
function mossadSanitizeLabelOverrides(obj) {
const out = {};
if (!obj || typeof obj !== 'object') return out;
for (const k of Object.keys(obj)) {
if (!Object.prototype.hasOwnProperty.call(LABEL_DEFAULTS, k)) continue;
const v = typeof obj[k] === 'string' ? obj[k].trim().slice(0, 200) : '';
if (v && v !== LABEL_DEFAULTS[k]) out[k] = v;
}
return out;
}
function L(key) {
if (_mossadLabelOverrides === null) _mossadLabelOverrides = mossadReadLabelOverrides();
const o = _mossadLabelOverrides[key];
if (o) return o;
return Object.prototype.hasOwnProperty.call(LABEL_DEFAULTS, key) ? LABEL_DEFAULTS[key] : '';
}
function mossadLabelIcon(s) { return String(s || '').trim().split(/\s+/)[0] || ''; }
function LH(key) {
return String(L(key)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function mossadLabelEl(el, key, pre = '', suf = '') {
if (!el) return el;
el.dataset.mossadLabel = key;
if (pre) el.dataset.mossadPre = pre; else delete el.dataset.mossadPre;
if (suf) el.dataset.mossadSuf = suf; else delete el.dataset.mossadSuf;
el.textContent = pre + L(key) + suf;
return el;
}
function mossadUnlabelEl(el) {
if (el && el.dataset) { delete el.dataset.mossadLabel; delete el.dataset.mossadPre; delete el.dataset.mossadSuf; }
return el;
}
function mossadApplyLabels(root) {
const r = root || document;
let n = 0;
r.querySelectorAll('[data-mossad-label]').forEach(el => {
if (el.dataset.mossadIcon) { const full = L(el.dataset.mossadLabel); el.title = full + (el.dataset.mossadTip ? ' — ' + el.dataset.mossadTip : ''); const ic = mossadLabelIcon(full); if (el.textContent !== ic) { el.textContent = ic; n++; } return; }
const t = (el.dataset.mossadPre || '') + L(el.dataset.mossadLabel) + (el.dataset.mossadSuf || '');
if (el.textContent !== t) { el.textContent = t; n++; }
});
return n;
}
function mossadGetLabelOverrides() {
if (_mossadLabelOverrides === null) _mossadLabelOverrides = mossadReadLabelOverrides();
return Object.assign({}, _mossadLabelOverrides);
}
function mossadSetLabelOverrides(obj) {
_mossadLabelOverrides = mossadSanitizeLabelOverrides(obj);
try {
if (typeof GM_setValue === 'function') GM_setValue(LABELS_GM_KEY, JSON.stringify(_mossadLabelOverrides));
} catch (e) {}
mossadApplyLabels();
return Object.keys(_mossadLabelOverrides).length;
}
function mossadLabelsToText(overrides) {
const ov = overrides || mossadGetLabelOverrides();
const lines = ['# Подписи MOSSAD: «ключ = подпись». Строки с # — комментарии.',
'# Пустая подпись или удалённая строка = по умолчанию. Неизвестные ключи игнорируются.', ''];
for (const d of LABEL_DEFS) {
if (d[0] === '#') { if (lines[lines.length - 1] !== '') lines.push(''); lines.push(`# ── ${d[1]} ──`); continue; }
lines.push(`# ${d[2]}` + (ov[d[0]] ? ` (по умолчанию: ${d[1]})` : ''));
lines.push(`${d[0]} = ${ov[d[0]] || d[1]}`);
}
return lines.join('\n') + '\n';
}
function mossadParseLabelsText(text) {
const raw = {};
const unknown = [];
String(text || '').split(/\r?\n/).forEach(line => {
const s = line.trim();
if (!s || s.startsWith('#')) return;
const i = s.indexOf('=');
if (i <= 0) return;
const k = s.slice(0, i).trim();
const v = s.slice(i + 1).trim();
if (!Object.prototype.hasOwnProperty.call(LABEL_DEFAULTS, k)) { unknown.push(k); return; }
raw[k] = v;
});
return { overrides: mossadSanitizeLabelOverrides(raw), unknown };
}
if (typeof GM_addValueChangeListener === 'function') {
try {
GM_addValueChangeListener(LABELS_GM_KEY, (name, oldVal, newVal, remote) => {
if (!remote) return;
_mossadLabelOverrides = null;
try { mossadApplyLabels(); } catch (e) {}
});
} catch (e) {}
}

// ── src/ui/win.js ──
const MOSSAD_WIN_EDGE = 6;
function _winStoreKey(key, site) { return 'mossad_win_' + key + (site ? '@' + rootDomain : ''); }
function _winRead(k) {
let v = null;
try { if (typeof GM_getValue === 'function') v = GM_getValue(k, null); } catch (e) {}
if (v == null || v === '') { try { v = localStorage.getItem(k); } catch (e) {} }
if (!v) return null;
try { const g = typeof v === 'string' ? JSON.parse(v) : v; return g && g.w > 0 ? g : null; } catch (e) { return null; }
}
function mossadWinLoad(key) {
const s = _winRead(_winStoreKey(key, true));
if (s) return Object.assign({ scope: 'site' }, s);
const a = _winRead(_winStoreKey(key, false));
return a ? Object.assign({ scope: 'all' }, a) : null;
}
function mossadWinSave(key, g, site) {
const k = _winStoreKey(key, site), v = g ? JSON.stringify(g) : '';
try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch (e) {}
try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {}
}
function mossadWinClamp(g) {
const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
const w = Math.max(120, Math.min(Math.round(g.w || 0), vw - 8));
const h = g.h > 0 ? Math.max(60, Math.min(Math.round(g.h), vh - 8)) : 0;
const out = { w, h };
if (g.l != null && g.t != null) {
out.l = Math.max(0, Math.min(Math.round(g.l), vw - w));
out.t = Math.max(0, Math.min(Math.round(g.t), vh - (h || 60)));
}
return out;
}
function _winEnsureStyle() {
if (document.getElementById('mossad-win-style')) return;
const st = document.createElement('style');
st.id = 'mossad-win-style';
st.textContent = '[data-mossad-edge="n"],[data-mossad-edge="s"]{cursor:ns-resize!important}' +
'[data-mossad-edge="e"],[data-mossad-edge="w"]{cursor:ew-resize!important}' +
'[data-mossad-edge="ne"],[data-mossad-edge="sw"]{cursor:nesw-resize!important}' +
'[data-mossad-edge="nw"],[data-mossad-edge="se"]{cursor:nwse-resize!important}' +
'.mossad-win-geo button{opacity:.22;transition:opacity .15s}.mossad-win-geo[data-dirty="1"] button,.mossad-win-geo button:hover{opacity:1}';
(document.head || document.documentElement).appendChild(st);
}
function _winEdgeAt(el, x, y) {
const r = el.getBoundingClientRect();
if (!r.width || x < r.left - 1 || x > r.right + 1 || y < r.top - 1 || y > r.bottom + 1) return '';
let e = '';
if (y - r.top <= MOSSAD_WIN_EDGE) e += 'n'; else if (r.bottom - y <= MOSSAD_WIN_EDGE) e += 's';
if (x - r.left <= MOSSAD_WIN_EDGE) e += 'w'; else if (r.right - x <= MOSSAD_WIN_EDGE) e += 'e';
return e;
}
const MOSSAD_WIN_ICON = '<svg width="9" height="9" viewBox="0 0 10 10" style="vertical-align:-1px;margin-right:1px;"><rect x=".5" y=".5" width="9" height="9" rx="1" fill="none" stroke="currentColor"/><line x1=".5" y1="3" x2="9.5" y2="3" stroke="currentColor"/></svg>';
function mossadWinAttach(el, key, opts) {
const o = Object.assign({ handle: null, resize: true, move: true, onGeom: null }, opts || {});
_winEnsureStyle();
const geo = document.createElement('div');
geo.className = 'mossad-win-geo';
const scroller = /auto|scroll/.test((getComputedStyle(el).overflowY || '') + (el.style.overflowY || el.style.overflow || ''));
geo.style.cssText = scroller
? 'position:sticky;bottom:0;height:0;display:flex;justify-content:flex-end;pointer-events:none;z-index:3;overflow:visible;'
: 'position:absolute;right:10px;bottom:1px;display:flex;pointer-events:none;z-index:3;';
if (scroller) el.style.paddingBottom = '20px';
else if (!/fixed|absolute|relative/.test(el.style.position)) el.style.position = 'relative';
const bcss = 'pointer-events:auto;border:none;border-radius:3px;padding:0 3px;margin-left:2px;font:700 9px/13px system-ui,sans-serif;cursor:pointer;color:#fff;';
const what = o.move ? 'размер и положение' : 'размер';
geo.innerHTML = `<span style="display:flex;${scroller ? 'position:relative;top:-16px;right:-6px;' : ''}">` +
`<button type="button" data-win="site" style="${bcss}background:#15803d;" title="Запомнить ${what} ЭТОГО ОКНА на сайте ${rootDomain}.\nСохраняется только геометрия окна — не настройки.\nНа этом сайте важнее общего (A). Shift+клик — забыть.">${MOSSAD_WIN_ICON}S</button>` +
`<button type="button" data-win="all" style="${bcss}background:#b91c1c;" title="Запомнить ${what} ЭТОГО ОКНА для всех сайтов.\nСохраняется только геометрия окна — не настройки.\nСайт со своим размером (S) использует свой. Shift+клик — забыть.">${MOSSAD_WIN_ICON}A</button></span>`;
el.appendChild(geo);
const dirty = (v) => { geo.dataset.dirty = v ? '1' : '0'; };
dirty(false);
el._mossadWinDirty = () => dirty(true);
const current = () => {
const r = el.getBoundingClientRect();
const g = { w: Math.round(r.width), h: Math.round(r.height) };
if (o.move) { g.l = Math.round(r.left); g.t = Math.round(r.top); }
return g;
};
geo.addEventListener('mousedown', (e) => e.stopPropagation(), true);
geo.querySelectorAll('[data-win]').forEach(b => {
b.onclick = (e) => {
e.preventDefault(); e.stopPropagation();
const site = b.dataset.win === 'site';
if (e.shiftKey) {
mossadWinSave(key, null, site);
if (typeof showToast === 'function') showToast(site ? `🗗 Размер окна для ${rootDomain} забыт` : '🗗 Общий размер окна забыт');
return;
}
const g = current();
if (!(g.w > 0)) return;
mossadWinSave(key, g, site);
dirty(false);
if (typeof showToast === 'function') showToast(site ? `🗗 Размер окна запомнен для ${rootDomain}` : '🗗 Размер окна запомнен для всех сайтов');
};
});
let restored = false;
const saved = mossadWinLoad(key);
if (saved) {
const g = mossadWinClamp(o.move ? saved : { w: saved.w, h: saved.h });
el.style.width = g.w + 'px'; el.style.maxWidth = 'none';
if (g.h) { el.style.height = g.h + 'px'; el.style.maxHeight = 'none'; }
if (o.move && g.l != null) {
el.style.left = g.l + 'px'; el.style.top = g.t + 'px';
el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
}
el.dataset.winRestored = saved.scope;
restored = true;
if (o.onGeom) { try { o.onGeom(el); } catch (e) {} }
}
const freeze = () => {
const r = el.getBoundingClientRect();
el.style.left = Math.round(r.left) + 'px'; el.style.top = Math.round(r.top) + 'px';
el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
el.style.width = Math.round(r.width) + 'px'; el.style.height = Math.round(r.height) + 'px';
el.style.maxWidth = 'none'; el.style.maxHeight = 'none';
return r;
};
if (o.resize) {
el.addEventListener('mousemove', (e) => {
if (el._mossadWinDrag) return;
const ed = _winEdgeAt(el, e.clientX, e.clientY);
if (ed) el.dataset.mossadEdge = ed; else delete el.dataset.mossadEdge;
});
el.addEventListener('mouseleave', () => { if (!el._mossadWinDrag) delete el.dataset.mossadEdge; });
}
el.addEventListener('mousedown', (e) => {
if (e.button !== 0) return;
const ed = o.resize ? _winEdgeAt(el, e.clientX, e.clientY) : '';
const t = e.target;
const onHandle = !ed && o.handle && o.handle.contains(t) &&
!(t.closest && t.closest('button,input,select,textarea,a,summary,label,code,[data-th-ins],[contenteditable]'));
if (!ed && !onHandle) return;
e.preventDefault(); e.stopPropagation();
const r = freeze();
const d = el._mossadWinDrag = { ed, x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height, moved: false };
const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
const onMove = (ev) => {
const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
if (!d.ed) {
el.style.left = Math.round(Math.max(0, Math.min(vw - d.w, d.l + dx))) + 'px';
el.style.top = Math.round(Math.max(0, Math.min(vh - 30, d.t + dy))) + 'px';
} else {
if (d.ed.includes('e')) el.style.width = Math.round(Math.max(160, Math.min(vw - d.l, d.w + dx))) + 'px';
if (d.ed.includes('s')) el.style.height = Math.round(Math.max(80, Math.min(vh - d.t, d.h + dy))) + 'px';
if (d.ed.includes('w')) {
const nw = Math.max(160, Math.min(d.l + d.w, d.w - dx));
el.style.width = Math.round(nw) + 'px'; el.style.left = Math.round(d.l + d.w - nw) + 'px';
}
if (d.ed.includes('n')) {
const nh = Math.max(80, Math.min(d.t + d.h, d.h - dy));
el.style.height = Math.round(nh) + 'px'; el.style.top = Math.round(d.t + d.h - nh) + 'px';
}
}
d.moved = true;
};
const onUp = () => {
document.removeEventListener('mousemove', onMove, true);
document.removeEventListener('mouseup', onUp, true);
el._mossadWinDrag = null;
delete el.dataset.mossadEdge;
if (!d.moved) return;
dirty(true);
el.dataset.winMoved = '1';
if (o.onGeom) { try { o.onGeom(el); } catch (err) {} }
};
document.addEventListener('mousemove', onMove, true);
document.addEventListener('mouseup', onUp, true);
}, true);
return restored;
}
window.mossadWinAttach = mossadWinAttach;

// ── src/engines/noodle.js ──
if (rootDomain === 'noodlemagazine.com') {
const noodleCSS = `
            .c_video > div[data-noscript], .c_video > div:not(.video_player), .fh-button,
            a[href*="faphouse.com"], a[href*="join"], .join-now, div:has(> a[href*="faphouse"]) {
                display: none !important; visibility: hidden !important; width: 0 !important; height: 0 !important;
                margin: 0 !important; padding: 0 !important; overflow: hidden !important; opacity: 0 !important; pointer-events: none !important;
            }
            .c_video { width: 100% !important; max-width: 100% !important; display: block !important; height: auto !important; flex: 1 1 100% !important; }
            .c_video > .video_player { width: 100% !important; max-width: 100% !important; aspect-ratio: 16 / 9 !important; height: auto !important; min-height: 420px !important; margin: 0 auto !important; }
            .c_video .player_wrap, .c_video .video_player iframe, .c_video .video_player video, .c_video .video_player #player, .c_video .video_player .plyr {
                width: 100% !important; height: 100% !important; min-height: 100% !important; padding-bottom: 0 !important;
            }
        `;
let style = document.createElement('style');
style.textContent = noodleCSS;
document.head.appendChild(style);
function cleanupJoinNow() {
document.querySelectorAll('.fh-button, a[href*="faphouse.com"], .c_video > div[data-noscript]').forEach(el => { el.style.setProperty('display', 'none', 'important'); el.remove(); });
}
setInterval(cleanupJoinNow, 500);
}
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.register('noodle', {
id: 'noodle',
isSupported: () => rootDomain === 'noodlemagazine.com'
});
}

// ── src/download/blob.js ──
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
if (url && typeof url === 'string' && url.startsWith('blob:')) {
fetchBlobFallback(url, filename, postUrl, onSuccess);
return;
}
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

// ── src/download/history.js ──
const MOSSAD_DB_NAME = 'mossad_media_db';
const MOSSAD_DB_VERSION = 1;
const MOSSAD_STORE_NAME = 'downloads';
let _mossadDBPromise = null;
let _pendingDuplicateConfirm = null;
let _dupTimerInterval = null;
function cleanMediaUrl(url) {
if (!url || typeof url !== 'string') return '';
if (url.startsWith('blob:') || url.startsWith('data:')) return url;
try {
const u = new URL(url);
const transientParams = new Set([
'token', 'expires', 'expire', 'exp', 'sig', 'signature', 'h', 'ttl',
'validfrom', 'validto', 'ip', 't', 'st', 'e', 'auth', 'sessionid',
'session', 'ts', 'time', '_', 'hash', 'v', 'download'
]);
const sp = new URLSearchParams(u.search);
let changed = false;
for (const key of Array.from(sp.keys())) {
if (transientParams.has(key.toLowerCase())) {
sp.delete(key);
changed = true;
}
}
if (changed) {
u.search = sp.toString() ? `?${sp.toString()}` : '';
}
return u.origin + u.pathname + (u.search || '');
} catch (_) {
return url.split('?')[0];
}
}
window.cleanMediaUrl = cleanMediaUrl;
function isPostUrlSpecific(url) {
if (!url || typeof url !== 'string') return false;
try {
const u = new URL(url);
const host = u.hostname.toLowerCase();
if (host.includes('huggingface') || host.includes('hf.space')) return false;
if (u.pathname === '/' || u.pathname === '') return false;
if (host.includes('grok.com') && u.pathname.includes('/imagine/post/')) return true;
if (host.includes('pinterest.') && u.pathname.includes('/pin/')) return true;
if (host.includes('instagram.com') && /\/(?:p|reel)\//.test(u.pathname)) return true;
if (host.includes('redgifs.com') && u.pathname.includes('/watch/')) return true;
if (/(?:xvideos|xnxx|xv-ru|faphouse|xhamster|noodlemagazine)/i.test(host) && /\/video/i.test(u.pathname)) return true;
return false;
} catch (e) {
return false;
}
}
window.isPostUrlSpecific = isPostUrlSpecific;
const _sessionMediaMetaCache = new Map();
const META_SS_KEY = 'mossad_meta_cache_v1';
const META_SS_TTL_MS = 3600 * 1000;
function _getPersistedMeta(mediaUrl) {
if (!mediaUrl || mediaUrl.startsWith('blob:') || mediaUrl.startsWith('data:')) return null;
try {
const cu = cleanMediaUrl(mediaUrl);
if (!cu) return null;
const raw = sessionStorage.getItem(META_SS_KEY);
if (!raw) return null;
const map = JSON.parse(raw);
const item = map && map[cu];
if (item && item.h && (Date.now() - (item.ts || 0)) < META_SS_TTL_MS) {
return { hash: item.h, size: item.s || 0 };
}
} catch (_) {}
return null;
}
function _setPersistedMeta(mediaUrl, meta) {
if (!mediaUrl || !meta || !meta.hash || mediaUrl.startsWith('blob:') || mediaUrl.startsWith('data:')) return;
try {
const cu = cleanMediaUrl(mediaUrl);
if (!cu) return;
const raw = sessionStorage.getItem(META_SS_KEY);
const map = (raw ? JSON.parse(raw) : {}) || {};
map[cu] = { h: meta.hash, s: meta.size || 0, ts: Date.now() };
const keys = Object.keys(map);
if (keys.length > 400) {
for (let i = 0; i < keys.length - 400; i++) delete map[keys[i]];
}
sessionStorage.setItem(META_SS_KEY, JSON.stringify(map));
} catch (_) {}
}
function _parseTotalSizeFromHeaders(headersStr, fallbackLen) {
try {
const hs = String(headersStr || '');
const cr = hs.match(/content-range\s*:\s*bytes\s+\d+-\d+\/(\d+)/i);
if (cr && cr[1]) return parseInt(cr[1], 10) || 0;
const cl = hs.match(/content-length\s*:\s*(\d+)/i);
if (cl && cl[1]) return parseInt(cl[1], 10) || 0;
} catch (_) {}
return fallbackLen || 0;
}
async function resolveMediaMeta(mediaUrl) {
if (!mediaUrl || typeof mediaUrl !== 'string') return { hash: null, size: 0 };
if (_sessionMediaMetaCache.has(mediaUrl)) {
return _sessionMediaMetaCache.get(mediaUrl);
}
const persisted = _getPersistedMeta(mediaUrl);
if (persisted) {
_sessionMediaMetaCache.set(mediaUrl, persisted);
return persisted;
}
try {
if (mediaUrl.startsWith('data:') || mediaUrl.startsWith('blob:')) {
const res = await fetch(mediaUrl);
if (res.ok || mediaUrl.startsWith('data:')) {
const blob = await res.blob();
const hash = await computeSHA256(blob.slice(0, 65536));
const meta = { hash, size: blob.size || 0 };
if (hash) _sessionMediaMetaCache.set(mediaUrl, meta);
return meta;
}
}
if (/^https?:\/\//i.test(mediaUrl)) {
return await new Promise((resolve) => {
if (typeof GM_xmlhttpRequest !== 'function') return resolve({ hash: null, size: 0 });
let settled = false;
const timer = setTimeout(() => {
if (!settled) { settled = true; resolve({ hash: null, size: 0 }); }
}, 6000);
GM_xmlhttpRequest({
method: 'GET',
url: mediaUrl,
headers: { 'Range': 'bytes=0-65535' },
responseType: 'blob',
onload: async (res) => {
if (settled) return;
settled = true;
clearTimeout(timer);
if ((res.status === 200 || res.status === 206) && res.response) {
try {
const sliceBlob = res.response.slice(0, 65536);
const hash = await computeSHA256(sliceBlob);
const size = _parseTotalSizeFromHeaders(res.responseHeaders, res.status === 200 ? res.response.size : 0);
const meta = { hash, size };
if (hash) {
_sessionMediaMetaCache.set(mediaUrl, meta);
_setPersistedMeta(mediaUrl, meta);
}
resolve(meta);
} catch (_) {
resolve({ hash: null, size: 0 });
}
} else {
resolve({ hash: null, size: 0 });
}
},
onerror: () => {
if (!settled) { settled = true; clearTimeout(timer); resolve({ hash: null, size: 0 }); }
},
ontimeout: () => {
if (!settled) { settled = true; clearTimeout(timer); resolve({ hash: null, size: 0 }); }
}
});
});
}
} catch (e) {}
return { hash: null, size: 0 };
}
window.resolveMediaMeta = resolveMediaMeta;
async function resolveMediaHash(mediaUrl) {
const meta = await resolveMediaMeta(mediaUrl);
return meta ? meta.hash : null;
}
window.resolveMediaHash = resolveMediaHash;
function findOriginalRecordInfo(matchRecord) {
if (!matchRecord) return { originalRecord: null, originalName: '', rootBase: '', count: 1, allRoots: '' };
const root = matchRecord.rootFilename || extractRootFilename(matchRecord.filename);
const hash = matchRecord.hash || '';
const matches = [];
for (const r of _cachedHashes.values()) {
if ((hash && r.hash && r.hash === hash) || (root && r.rootFilename && r.rootFilename === root)) {
matches.push(r);
}
}
if (matches.length === 0) matches.push(matchRecord);
matches.sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.id || '').localeCompare(b.id || ''));
const earliest = matches[0];
const originalFilename = earliest.filename || matchRecord.filename || 'original';
const originalRoot = earliest.rootFilename || extractRootFilename(originalFilename);
const uniqueRoots = Array.from(new Set(matches.map(m => m.rootFilename || extractRootFilename(m.filename)).filter(Boolean)));
let allRoots = uniqueRoots.join(', ');
if (allRoots.length > 50) allRoots = allRoots.slice(0, 50).trim() + '…';
const count = matches.length;
return {
originalRecord: earliest,
originalName: originalFilename,
rootBase: originalRoot || 'original',
count: count,
allRoots: allRoots || originalRoot || 'original'
};
}
window.findOriginalRecordInfo = findOriginalRecordInfo;
function getPendingDuplicateInfo() {
if (!_pendingDuplicateConfirm) return null;
if (Date.now() > _pendingDuplicateConfirm.expiresAt) return null;
return _pendingDuplicateConfirm;
}
window.getPendingDuplicateInfo = getPendingDuplicateInfo;
const _cachedHashes = new Map();
const _cachedUrls = new Map();
const _cachedCleanUrls = new Map();
const _videoHashes = new Set();
const _photoHashes = new Set();
let _isCacheLoaded = false;
function addRecordToMemoryCache(record) {
if (!record) return;
const isVid = record.type === 'video' || (record.filename && /\.(mp4|webm|mov|mkv)$/i.test(record.filename));
if (record.hash) {
_cachedHashes.set(record.hash, record);
if (isVid) {
_videoHashes.add(record.hash);
} else {
_photoHashes.add(record.hash);
}
}
if (record.diskHash && record.diskHash !== record.hash) {
_cachedHashes.set(record.diskHash, record);
if (isVid) _videoHashes.add(record.diskHash);
else _photoHashes.add(record.diskHash);
}
const isHfDomain = (d) => d && (d.includes('huggingface') || d.includes('hf.space'));
const isEphemeralUrl = (u) => !u || u.startsWith('blob:') || u.startsWith('data:');
const isGenericPageUrl = record.url && record.postUrl && record.url === record.postUrl && !isPostUrlSpecific(record.url);
if (record.url && !isHfDomain(record.domain) && !isEphemeralUrl(record.url) && !isGenericPageUrl) {
_cachedUrls.set(record.url, record);
const cu = cleanMediaUrl(record.url);
if (cu) _cachedCleanUrls.set(cu, record);
}
if (record.postUrl && isPostUrlSpecific(record.postUrl)) {
_cachedUrls.set(record.postUrl, record);
const cpu = cleanMediaUrl(record.postUrl);
if (cpu) _cachedCleanUrls.set(cpu, record);
}
}
const GM_HISTORY_KEY = 'mossad_recent_history_v1';
const GM_HASH_INDEX_LEGACY_KEY = 'mossad_hash_index_v1';
const GM_HASH_INDEX_VIDEO_KEY = 'mossad_hash_index_video_v1';
const GM_HASH_INDEX_PHOTO_KEY = 'mossad_hash_index_photo_v1';
const GM_HASH_INDEX_LIMIT = 100000;
const SIZE_TOLERANCE_BYTES = 65536;
function _isSizeCompatible(szA, szB) {
if (!szA || szA <= 0 || !szB || szB <= 0) return true;
return Math.abs(szA - szB) <= SIZE_TOLERANCE_BYTES;
}
function _loadHashMapFromGmKey(key, forcedType = null) {
if (typeof GM_getValue !== 'function') return;
try {
const raw = GM_getValue(key, null);
if (!raw) return;
const obj = (typeof raw === 'string' ? JSON.parse(raw) : raw);
if (!obj || typeof obj !== 'object') return;
for (const [h, v] of Object.entries(obj)) {
if (!h || !Array.isArray(v)) continue;
addRecordToMemoryCache({
id: h,
hash: h,
date: v[0] || '',
filename: v[1] || 'unknown',
rootFilename: extractRootFilename(v[1] || ''),
size: v[2] || 0,
diskHash: v[3] || '',
diskSize: v[4] || 0,
domain: v[5] || '',
type: forcedType || v[6] || (/\.(mp4|webm|mov|mkv)$/i.test(v[1] || '') ? 'video' : 'photo')
});
}
} catch (_) {}
}
function _loadGmHashIndex() {
_loadHashMapFromGmKey(GM_HASH_INDEX_VIDEO_KEY, 'video');
_loadHashMapFromGmKey(GM_HASH_INDEX_PHOTO_KEY, 'photo');
_loadHashMapFromGmKey(GM_HASH_INDEX_LEGACY_KEY, null);
}
function _syncRecordsToGmHashIndex(records) {
if (typeof GM_getValue !== 'function' || typeof GM_setValue !== 'function') return 0;
if (!Array.isArray(records) || !records.length) return 0;
try {
const loadObj = (k) => {
const raw = GM_getValue(k, null);
return (raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {}) || {};
};
const vidObj = loadObj(GM_HASH_INDEX_VIDEO_KEY);
const phoObj = loadObj(GM_HASH_INDEX_PHOTO_KEY);
let addedVid = 0, addedPho = 0;
for (const r of records) {
if (!r || !r.hash) continue;
const isVid = r.type === 'video' || /\.(mp4|webm|mov|mkv)$/i.test(r.filename || '');
const target = isVid ? vidObj : phoObj;
if (target[r.hash]) continue;
target[r.hash] = [
r.date || '',
r.filename || '',
r.size || 0,
r.diskHash || '',
r.diskSize || 0,
r.domain || '',
isVid ? 'video' : 'photo'
];
if (isVid) addedVid++; else addedPho++;
}
const saveTrimmed = (k, obj) => {
const keys = Object.keys(obj);
if (keys.length > GM_HASH_INDEX_LIMIT) {
const excess = keys.length - GM_HASH_INDEX_LIMIT;
for (let i = 0; i < excess; i++) delete obj[keys[i]];
}
GM_setValue(k, JSON.stringify(obj));
};
if (addedVid) saveTrimmed(GM_HASH_INDEX_VIDEO_KEY, vidObj);
if (addedPho) saveTrimmed(GM_HASH_INDEX_PHOTO_KEY, phoObj);
return addedVid + addedPho;
} catch (_) {
return 0;
}
}
function _saveToGmHashIndex(record) {
if (!record || !record.hash) return;
_syncRecordsToGmHashIndex([record]);
}
function loadGmRecentHistory() {
_loadGmHashIndex();
if (typeof GM_getValue !== 'function') return;
try {
const raw = GM_getValue(GM_HISTORY_KEY, null);
if (raw) {
const arr = (typeof raw === 'string' ? JSON.parse(raw) : raw);
if (Array.isArray(arr)) {
for (const r of arr) {
addRecordToMemoryCache(r);
}
}
}
} catch (_) {}
}
let _gmCacheLoaded = false;
async function loadHistoryCache() {
if (typeof config !== 'undefined' && config && config.checkHistory === false) return;
if (!_gmCacheLoaded) {
_gmCacheLoaded = true;
loadGmRecentHistory();
}
if (_isCacheLoaded) return;
try {
const db = await getDownloadDB();
const tx = db.transaction(MOSSAD_STORE_NAME, 'readonly');
const store = tx.objectStore(MOSSAD_STORE_NAME);
const req = store.getAll();
req.onsuccess = () => {
const records = req.result || [];
for (const r of records) {
addRecordToMemoryCache(r);
}
_isCacheLoaded = true;
const migKey = 'mossad_hash_migrated_v2_' + (typeof canonicalDomain !== 'undefined' ? canonicalDomain : rootDomain);
const alreadyMigrated = (typeof GM_getValue === 'function') ? GM_getValue(migKey, false) : true;
if (!alreadyMigrated && records.length > 0) {
setTimeout(() => {
try {
const synced = _syncRecordsToGmHashIndex(records);
if (typeof GM_setValue === 'function') GM_setValue(migKey, true);
if (synced) console.log(`[MOSSAD DB] Мигрировано в GM-индекс: ${synced}`);
} catch (_) {}
}, 1500);
}
console.log(`[MOSSAD DB] In-memory кеш загружен: ${records.length} записей (видео: ${_videoHashes.size}, фото: ${_photoHashes.size})`);
};
} catch (e) {
console.warn('[MOSSAD DB] Ошибка предзагрузки кеша истории:', e);
}
}
window.mossadLoadHistoryCache = loadHistoryCache;
function getDownloadDB() {
if (_mossadDBPromise) return _mossadDBPromise;
_mossadDBPromise = new Promise((resolve, reject) => {
const req = indexedDB.open(MOSSAD_DB_NAME, MOSSAD_DB_VERSION);
req.onupgradeneeded = (e) => {
const db = e.target.result;
if (!db.objectStoreNames.contains(MOSSAD_STORE_NAME)) {
const store = db.createObjectStore(MOSSAD_STORE_NAME, { keyPath: 'id' });
store.createIndex('hash', 'hash', { unique: false });
store.createIndex('url', 'url', { unique: false });
store.createIndex('filename', 'filename', { unique: false });
store.createIndex('date', 'date', { unique: false });
}
};
req.onsuccess = (e) => {
const db = e.target.result;
resolve(db);
loadHistoryCache();
};
req.onerror = (e) => {
console.error('[MOSSAD DB] Ошибка открытия IndexedDB:', e);
reject(e);
};
});
return _mossadDBPromise;
}
setTimeout(() => {
try {
if (typeof config === 'undefined' || !config || config.checkHistory !== false) {
getDownloadDB();
}
} catch (e) {}
}, 500);
async function computeSHA256(data) {
try {
let buffer;
if (data instanceof Blob) {
buffer = await data.arrayBuffer();
} else if (data instanceof ArrayBuffer) {
buffer = data;
} else if (typeof data === 'string') {
buffer = new TextEncoder().encode(data).buffer;
} else {
return null;
}
const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
const hashArray = Array.from(new Uint8Array(hashBuffer));
return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
} catch (e) {
console.error('[MOSSAD DB] Ошибка вычисления SHA-256:', e);
return null;
}
}
let _bridgeDeadUntil = 0;
async function checkMediaOnBridge({ hash, diskHash, size, diskSize, filename, mediaType } = {}) {
if (typeof GM_xmlhttpRequest !== 'function') return null;
if (Date.now() < _bridgeDeadUntil) return null;
if (!hash && !diskHash && !filename) return null;
return await new Promise((resolve) => {
let settled = false;
const timer = setTimeout(() => {
if (!settled) { settled = true; _bridgeDeadUntil = Date.now() + 30000; resolve(null); }
}, 800);
GM_xmlhttpRequest({
method: 'POST',
url: 'http://127.0.0.1:5998/api/check_media',
headers: { 'Content-Type': 'application/json' },
data: JSON.stringify({
hash: hash || '',
diskHash: diskHash || '',
size: size || 0,
diskSize: diskSize || 0,
filename: filename || '',
mediaType: mediaType || ''
}),
timeout: 800,
onload: (res) => {
if (settled) return;
settled = true;
clearTimeout(timer);
try {
const data = JSON.parse(res.responseText || '{}');
if (res.status >= 200 && res.status < 300 && data.ok && data.record && (data.found || data.deleted_on_disk)) {
const r = data.record;
const rec = {
id: hash || r.full_path || String(Date.now()),
hash: hash || '',
filename: r.filename || filename || 'unknown',
path: r.full_path || '',
size: r.size_bytes || size || 0,
date: r.date || '',
domain: data.source || 'library',
deletedOnDisk: Boolean(data.deleted_on_disk)
};
if (hash && !rec.deletedOnDisk) addRecordToMemoryCache(rec);
return resolve(rec);
}
} catch (_) {}
resolve(null);
},
onerror: () => {
if (!settled) { settled = true; clearTimeout(timer); _bridgeDeadUntil = Date.now() + 30000; resolve(null); }
},
ontimeout: () => {
if (!settled) { settled = true; clearTimeout(timer); _bridgeDeadUntil = Date.now() + 30000; resolve(null); }
}
});
});
}
window.checkMediaOnBridge = checkMediaOnBridge;
async function _enrichDeletedStatusIfBridgeAlive(rec, resolvedSize, mediaType) {
if (!rec || Date.now() < _bridgeDeadUntil) return rec;
const bh = await checkMediaOnBridge({
hash: rec.hash || '',
diskHash: rec.diskHash || '',
size: resolvedSize || rec.size || 0,
diskSize: rec.diskSize || 0,
filename: rec.filename || '',
mediaType: mediaType || rec.type || ''
});
if (bh && bh.deletedOnDisk) {
return { ...rec, deletedOnDisk: true };
}
return rec;
}
async function checkFileInHistory(hash, mediaUrl, postUrl, mediaType = null) {
if (typeof config !== 'undefined' && config && config.checkHistory === false) return null;
let resolvedSize = 0;
let memoryMatch = null;
const pickHash = (h, sz) => {
if (!h) return null;
let rec = null;
if (mediaType === 'video' && _videoHashes.has(h)) rec = _cachedHashes.get(h);
else if (mediaType === 'photo' && _photoHashes.has(h)) rec = _cachedHashes.get(h);
else if (!mediaType && _cachedHashes.has(h)) rec = _cachedHashes.get(h);
else if (_cachedHashes.has(h) && !mediaType) rec = _cachedHashes.get(h);
if (rec && !_isSizeCompatible(sz, rec.size)) return null;
return rec;
};
if (hash) memoryMatch = pickHash(hash, 0);
if (!memoryMatch && mediaUrl) {
if (_cachedUrls.has(mediaUrl)) memoryMatch = _cachedUrls.get(mediaUrl);
else {
const cu = cleanMediaUrl(mediaUrl);
if (cu && _cachedCleanUrls.has(cu)) memoryMatch = _cachedCleanUrls.get(cu);
}
}
if (!memoryMatch && postUrl && isPostUrlSpecific(postUrl)) {
if (_cachedUrls.has(postUrl)) memoryMatch = _cachedUrls.get(postUrl);
else {
const cpu = cleanMediaUrl(postUrl);
if (cpu && _cachedCleanUrls.has(cpu)) memoryMatch = _cachedCleanUrls.get(cpu);
}
}
if (!memoryMatch && !hash && mediaUrl) {
try {
const meta = await resolveMediaMeta(mediaUrl);
if (meta && meta.hash) {
hash = meta.hash;
resolvedSize = meta.size || 0;
memoryMatch = pickHash(hash, resolvedSize);
}
} catch (_) {}
}
if (memoryMatch) {
return await _enrichDeletedStatusIfBridgeAlive(memoryMatch, resolvedSize, mediaType);
}
if (hash) {
const bridgeHit = await checkMediaOnBridge({ hash, size: resolvedSize, mediaType });
if (bridgeHit) return bridgeHit;
}
if (_isCacheLoaded) {
return null;
}
try {
const db = await getDownloadDB();
return new Promise((resolve) => {
const tx = db.transaction(MOSSAD_STORE_NAME, 'readonly');
const store = tx.objectStore(MOSSAD_STORE_NAME);
if (hash) {
const hashIdx = store.index('hash');
const hashReq = hashIdx.get(hash);
hashReq.onsuccess = () => {
if (hashReq.result) {
addRecordToMemoryCache(hashReq.result);
return resolve(hashReq.result);
}
checkUrls();
};
hashReq.onerror = () => checkUrls();
} else {
checkUrls();
}
function checkUrls() {
const urlIdx = store.index('url');
const targetUrl = (!isHf && mediaUrl) || (isPostUrlSpecific(postUrl) ? postUrl : null);
if (targetUrl) {
const urlReq = urlIdx.get(targetUrl);
urlReq.onsuccess = () => {
const res = urlReq.result || null;
if (res) {
if (!res.rootFilename) {
res.rootFilename = extractRootFilename(res.filename);
}
addRecordToMemoryCache(res);
}
resolve(res);
};
urlReq.onerror = () => resolve(null);
} else {
resolve(null);
}
}
});
} catch (e) {
console.warn('[MOSSAD DB] Ошибка проверки истории:', e);
return null;
}
}
async function saveFileToHistory({ hash, diskHash, diskSize, filename, url, postUrl, path, size, type, rootFilename }) {
try {
const db = await getDownloadDB();
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const dateStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
const isVid = type === 'video' || (filename && /\.(mp4|webm|mov|mkv)$/i.test(filename));
const cleanRoot = rootFilename || (extractRootFilename(filename));
const record = {
id: hash || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
hash: hash || '',
diskHash: diskHash || '',
diskSize: diskSize || 0,
filename: filename || 'unknown',
rootFilename: cleanRoot,
type: isVid ? 'video' : 'photo',
url: url || postUrl || location.href,
postUrl: postUrl || location.href,
path: path || '',
size: size || 0,
date: dateStr,
domain: (typeof canonicalDomain !== 'undefined' ? canonicalDomain : rootDomain)
};
addRecordToMemoryCache(record);
_saveToGmHashIndex(record);
try { window.dispatchEvent(new CustomEvent('mossad:history-updated', { detail: record })); } catch (_) {}
addRecordToMemoryCache(record);
if (typeof GM_getValue === 'function' && typeof GM_setValue === 'function') {
try {
const raw = GM_getValue(GM_HISTORY_KEY, null);
const list = (raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : []) || [];
list.unshift({
id: record.id,
hash: record.hash,
filename: record.filename,
rootFilename: record.rootFilename,
type: record.type,
url: record.url,
postUrl: record.postUrl,
size: record.size,
date: record.date,
domain: record.domain
});
if (list.length > 500) list.length = 500;
GM_setValue(GM_HISTORY_KEY, JSON.stringify(list));
} catch (_) {}
}
const tx = db.transaction(MOSSAD_STORE_NAME, 'readwrite');
tx.objectStore(MOSSAD_STORE_NAME).put(record);
return new Promise((resolve) => {
tx.oncomplete = () => {
console.log(`[MOSSAD DB] Файл сохранен в историю: ${filename} [${record.type}] (hash: ${hash ? hash.slice(0, 8) : 'none'})`);
resolve(true);
};
tx.onerror = () => resolve(false);
});
} catch (e) {
console.error('[MOSSAD DB] Ошибка сохранения в IndexedDB:', e);
return false;
}
}
function revealFileViaBridge(recordOrName) {
const rec = (typeof recordOrName === 'string') ? { filename: recordOrName } : (recordOrName || {});
const fname = String(rec.filename || '').trim();
const copyText = String(rec.path || fname || '').trim();
try { if (copyText && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(copyText).catch(() => {}); } catch (_) {}
const fallbackNotify = () => {
try { if (typeof GM_openInTab === 'function') GM_openInTab('chrome://downloads/' + (fname ? '?q=' + encodeURIComponent(fname) : ''), { active: true }); } catch (_) {}
showToast(copyText ? `📋 Скопировано: ${copyText} (мост 5998 не запущен)` : `📂 Запустите tools/START_REVEAL_SERVER.bat`, true, 3500);
};
if (typeof GM_xmlhttpRequest === 'function') {
GM_xmlhttpRequest({
method: 'POST',
url: 'http://127.0.0.1:5998/api/reveal_file',
headers: { 'Content-Type': 'application/json' },
data: JSON.stringify({
filename: fname,
hash: rec.hash || '',
diskHash: rec.diskHash || '',
size: rec.size || 0,
diskSize: rec.diskSize || 0,
path: rec.path || ''
}),
timeout: 2500,
onload: (res) => {
try {
const data = JSON.parse(res.responseText || '{}');
if (res.status >= 200 && res.status < 300 && data.ok) {
if (data.path) {
try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(data.path).catch(() => {}); } catch (_) {}
}
showToast(data.found ? `📂 Открыто: ${data.path || fname}` : `📂 Папка загрузок (файл не найден, имя скопировано)`, false, 3000);
return;
}
} catch (_) {}
fallbackNotify();
},
onerror: fallbackNotify,
ontimeout: fallbackNotify
});
} else {
fallbackNotify();
}
}
window.revealFileViaBridge = revealFileViaBridge;
function showDuplicateDownloadNotice(record, onConfirmDownload, lockedPostUrl, lockedMediaUrl, onTimeout) {
try { mossadBeep('dup'); } catch (e) {}
if (config.allowDuplicates) {
showToast(`⚠️ Дубликат: ${record.filename || 'файл'} (${record.date || 'ранее'})`, false, 3000);
if (typeof onConfirmDownload === 'function') {
onConfirmDownload();
}
return;
}
const existing = document.getElementById('mossad-dup-warning');
if (existing) existing.remove();
if (_dupTimerInterval) clearInterval(_dupTimerInterval);
const container = document.fullscreenElement || document.body;
const notice = document.createElement('div');
notice.id = 'mossad-dup-warning';
notice.style.cssText = `
            position: fixed; top: 24px; left: 50%; transform: translateX(-50%);
            z-index: 2147483647; pointer-events: auto;
            background: rgba(20, 18, 24, 0.96); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
            border: 1px solid rgba(239, 68, 68, 0.55); border-radius: 12px; padding: 10px 14px;
            box-shadow: 0 12px 36px rgba(0,0,0,0.75), 0 0 15px rgba(239, 68, 68, 0.25);
            font-family: system-ui, -apple-system, sans-serif; color: #e5e7eb; font-size: 12px;
            display: flex; flex-direction: column; gap: 6px; animation: mossadFadeIn 0.2s ease;
        `;
let secondsLeft = 6;
const dupInfo = findOriginalRecordInfo(record);
const previewUrl = lockedMediaUrl || record.url;
const isVid = record.type === 'video' || (record.filename && /\.(mp4|webm|mov|mkv)$/i.test(record.filename));
const thumbHtml = previewUrl && !previewUrl.startsWith('data:') ? `
            <div style="flex-shrink:0;width:56px;height:42px;border-radius:4px;overflow:hidden;border:1px solid #374151;background:#0b1220;display:flex;align-items:center;justify-content:center;">
                ${isVid ? `<video src="${previewUrl}" style="width:100%;height:100%;object-fit:cover;" muted autoplay loop playsinline></video>` : `<img src="${previewUrl}" style="width:100%;height:100%;object-fit:cover;" onerror="this.parentElement.style.display='none'">`}
            </div>
        ` : '';
const targetFilename = (dupInfo && dupInfo.originalName) || record.filename || '';
notice.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <span style="font-weight:bold; color:#f87171; display:flex; align-items:center; gap:4px;">
                    ⚠️ Уже скачивался
                </span>
                <div style="display:flex; align-items:center; gap:4px;">
                    <button id="mossad-dup-open-folder" title="Открыть папку с файлом (Enter)" style="background:rgba(59,130,246,0.16); border:1px solid rgba(59,130,246,0.45); color:#93c5fd; border-radius:6px; cursor:pointer; font-size:13px; line-height:1; padding:3px 6px; display:inline-flex; align-items:center; justify-content:center;">📂</button>
                    <button id="mossad-dup-close" style="background:transparent; border:none; color:#9ca3af; cursor:pointer; font-size:12px; padding:0 4px;">✕</button>
                </div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; margin-top:2px;">
                ${thumbHtml}
                <div style="display:flex; flex-direction:column; gap:2px; min-width:0; flex:1;">
                    <div style="color:#f3f4f6; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:200px;" title="${targetFilename}">
                        📄 ${targetFilename}
                    </div>
                    <div style="color:#9ca3af; font-size:10px;">
                        📅 ${dupInfo.originalRecord?.date || record.date || 'ранее'} · Копия #${dupInfo.count} (след. DBL${dupInfo.count})
                    </div>
                </div>
            </div>
            <div id="mossad-dup-timer-txt" style="color:#facc15; font-size:11px; font-weight:bold; margin-top:2px;">
                ⏱ Повтор — та же кнопка за ${secondsLeft}с · Enter — 📂
            </div>
        `;
container.appendChild(notice);
const revealDownloadedFile = () => revealFileViaBridge({ ...record, filename: targetFilename });
const onDupKeyDown = (e) => {
if (e.key !== 'Enter' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
const ae = document.activeElement;
if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
e.preventDefault();
e.stopPropagation();
if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
closeNotice();
revealDownloadedFile();
};
window.addEventListener('keydown', onDupKeyDown, { capture: true });
const closeNotice = () => {
window.removeEventListener('keydown', onDupKeyDown, { capture: true });
if (_dupTimerInterval) clearInterval(_dupTimerInterval);
_pendingDuplicateConfirm = null;
if (notice && notice.parentNode) notice.remove();
};
notice.querySelector('#mossad-dup-close').onclick = closeNotice;
const btnOpenFolder = notice.querySelector('#mossad-dup-open-folder');
if (btnOpenFolder) {
btnOpenFolder.onclick = (e) => {
e.preventDefault();
e.stopPropagation();
closeNotice();
revealDownloadedFile();
};
}
const lockedId = record.id || record.hash || lockedMediaUrl || lockedPostUrl || '';
_pendingDuplicateConfirm = {
id: lockedId,
record,
dupInfo,
rootBase: dupInfo.rootBase,
count: dupInfo.count,
lockedPostUrl: lockedPostUrl || '',
lockedMediaUrl: lockedMediaUrl || '',
expiresAt: Date.now() + 6000,
confirm: () => {
closeNotice();
if (typeof onConfirmDownload === 'function') onConfirmDownload();
}
};
_dupTimerInterval = setInterval(() => {
secondsLeft--;
const timerTxt = notice.querySelector('#mossad-dup-timer-txt');
if (timerTxt) timerTxt.textContent = `⏱ Повтор — та же кнопка за ${secondsLeft}с · Enter — 📂`;
if (secondsLeft <= 0) {
closeNotice();
if (typeof onTimeout === 'function') {
try { onTimeout(); } catch (err) {}
}
}
}, 1000);
}
function isDuplicateConfirmed(fileIdentifier) {
if (!_pendingDuplicateConfirm) return false;
if (Date.now() > _pendingDuplicateConfirm.expiresAt) return false;
if (fileIdentifier) {
const lp = _pendingDuplicateConfirm.lockedPostUrl;
const lm = _pendingDuplicateConfirm.lockedMediaUrl;
if (lp && fileIdentifier === lp) return true;
if (lm && fileIdentifier === lm) return true;
if (_pendingDuplicateConfirm.id && fileIdentifier === _pendingDuplicateConfirm.id) return true;
return false;
}
return false;
}
async function importDownloadHistory(records) {
if (!Array.isArray(records) || records.length === 0) return 0;
try {
const db = await getDownloadDB();
const tx = db.transaction(MOSSAD_STORE_NAME, 'readwrite');
const store = tx.objectStore(MOSSAD_STORE_NAME);
let imported = 0;
for (const r of records) {
if (r.hash || r.filename) {
const isVid = r.type === 'video' || (r.filename && /\.(mp4|webm|mov|mkv)$/i.test(r.filename));
const item = {
id: r.hash || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
hash: r.hash || '',
filename: r.filename || 'unknown',
type: isVid ? 'video' : 'photo',
path: r.path || '',
size: r.size || 0,
date: r.date || new Date().toISOString().slice(0, 19).replace('T', ' '),
url: r.url || '',
postUrl: r.postUrl || '',
domain: r.domain || 'local_import'
};
store.put(item);
addRecordToMemoryCache(item);
imported++;
}
}
return new Promise((resolve) => {
tx.oncomplete = () => {
_isCacheLoaded = true;
console.log(`[MOSSAD DB] Импортировано ${imported} записей в базу и кеш.`);
resolve(imported);
};
tx.onerror = () => resolve(0);
});
} catch (e) {
console.error('[MOSSAD DB] Ошибка импорта истории:', e);
return 0;
}
}
async function exportDownloadHistoryJSON() {
try {
const db = await getDownloadDB();
const records = await new Promise((resolve) => {
const tx = db.transaction(MOSSAD_STORE_NAME, 'readonly');
const store = tx.objectStore(MOSSAD_STORE_NAME);
const req = store.getAll();
req.onsuccess = () => resolve(req.result || []);
req.onerror = () => resolve([]);
});
const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
const a = document.createElement('a');
a.href = URL.createObjectURL(blob);
a.download = `mossad-hashes-${new Date().toISOString().slice(0, 10)}.json`;
a.click();
setTimeout(() => URL.revokeObjectURL(a.href), 1000);
if (typeof showToast === 'function') showToast(`💾 Экспортировано ${records.length} записей базы хешей!`);
} catch (e) {
console.error('[MOSSAD] Export history error:', e);
if (typeof showToast === 'function') showToast('❌ Ошибка экспорта базы', true);
}
}
window.exportDownloadHistoryJSON = exportDownloadHistoryJSON;
async function syncHashesWithGitHub() {
if (!config.githubToken) {
if (typeof showToast === 'function') showToast('⚠️ GitHub Token не указан в настройках', false, 3000);
return false;
}
const token = config.githubToken;
const path = 'mossad-hashes.json';
const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${path}`;
if (typeof showToast === 'function') showToast('☁️ Синхронизация базы хешей...', false, 2500);
try {
const db = await getDownloadDB();
const localRecords = await new Promise((resolve) => {
const tx = db.transaction(MOSSAD_STORE_NAME, 'readonly');
const store = tx.objectStore(MOSSAD_STORE_NAME);
const req = store.getAll();
req.onsuccess = () => resolve(req.result || []);
req.onerror = () => resolve([]);
});
let remoteRecords = [];
let sha = null;
try {
const res = await new Promise((resolve, reject) => {
GM_xmlhttpRequest({
method: 'GET',
url: `${apiUrl}?t=${Date.now()}`,
headers: {
'Authorization': `token ${token}`,
'Accept': 'application/vnd.github.v3+json'
},
onload: resolve,
onerror: reject
});
});
if (res.status === 200) {
const data = JSON.parse(res.responseText);
sha = data.sha;
const decoded = JSON.parse(decodeURIComponent(escape(atob(data.content.replace(/\n/g, '')))));
if (Array.isArray(decoded)) remoteRecords = decoded;
}
} catch (e1) {
console.warn('[MOSSAD DB Sync] Remote file not found or empty:', e1);
}
const map = new Map();
for (const r of remoteRecords) {
const key = r.hash || r.url || r.filename;
if (key) map.set(key, r);
}
for (const r of localRecords) {
const key = r.hash || r.url || r.filename;
if (key) {
const existing = map.get(key);
map.set(key, existing ? Object.assign({}, existing, r) : r);
}
}
const merged = Array.from(map.values());
await importDownloadHistory(merged);
const exportData = merged.map(r => ({
hash: r.hash || '',
filename: r.filename || '',
type: r.type || 'photo',
date: r.date || '',
url: r.url || '',
domain: r.domain || ''
}));
const content = btoa(unescape(encodeURIComponent(JSON.stringify(exportData, null, 2))));
const body = JSON.stringify({
message: `mossad: sync hash database (${merged.length} items)`,
content,
branch: GITHUB_BRANCH,
...(sha ? { sha } : {})
});
await new Promise((resolve, reject) => {
GM_xmlhttpRequest({
method: 'PUT',
url: apiUrl,
headers: {
'Authorization': `token ${token}`,
'Content-Type': 'application/json',
'Accept': 'application/vnd.github.v3+json'
},
data: body,
onload: (res) => {
if (res.status >= 200 && res.status < 300) resolve();
else reject(new Error(`HTTP ${res.status}: ${res.responseText}`));
},
onerror: reject
});
});
if (typeof showToast === 'function') showToast(`✅ База хешей синхронизирована: ${merged.length} записей!`, true, 3500);
return true;
} catch (err) {
console.error('[MOSSAD DB Sync] Error:', err);
if (typeof showToast === 'function') showToast(`⚠️ Ошибка синхронизации базы: ${err.message}`, false, 4000);
return false;
}
}
window.syncHashesWithGitHub = syncHashesWithGitHub;
function mossadPlayChime() {
try {
const AudioCtx = window.AudioContext || window.webkitAudioContext;
if (!AudioCtx) return;
const ctx = new AudioCtx();
const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51];
const times = [0, 0.12, 0.24, 0.38, 0.54];
const durs = [0.10, 0.10, 0.12, 0.14, 0.28];
notes.forEach((freq, idx) => {
const osc = ctx.createOscillator();
const gain = ctx.createGain();
osc.type = 'sine';
osc.frequency.setValueAtTime(freq, ctx.currentTime + times[idx]);
gain.gain.setValueAtTime(0.18, ctx.currentTime + times[idx]);
gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + times[idx] + durs[idx]);
osc.connect(gain);
gain.connect(ctx.destination);
osc.start(ctx.currentTime + times[idx]);
osc.stop(ctx.currentTime + times[idx] + durs[idx]);
});
} catch (e) {}
}
window.mossadPlayChime = mossadPlayChime;

// ── src/download/beeps.js ──
const BEEPS_GM_KEY = 'mossad_beeps';
const BEEP_DEFAULTS = {
on: true, volume: 40,
dup: { on: true, hz: 330, count: 2, ms: 90 },
start: { on: true, hz: 1320, count: 1, ms: 90 },
};
const BEEP_LIMITS = { hz: [50, 8000], count: [1, 5], ms: [20, 1000], volume: [0, 100] };
const BEEP_DEDUP_MS = 400;
const _beepLast = {};
const _beepLog = [];
function _beepNum(v, lim, dflt) {
const n = parseFloat(String(v == null ? '' : v).replace(',', '.'));
if (!isFinite(n)) return dflt;
return Math.max(lim[0], Math.min(lim[1], Math.round(n)));
}
function mossadBeepsNormalize(b) {
const src = (b && typeof b === 'object') ? b : {};
const out = { on: src.on !== false, volume: _beepNum(src.volume, BEEP_LIMITS.volume, BEEP_DEFAULTS.volume) };
['dup', 'start'].forEach(k => {
const s = (src[k] && typeof src[k] === 'object') ? src[k] : {};
const d = BEEP_DEFAULTS[k];
out[k] = { on: s.on !== false, hz: _beepNum(s.hz, BEEP_LIMITS.hz, d.hz), count: _beepNum(s.count, BEEP_LIMITS.count, d.count), ms: _beepNum(s.ms, BEEP_LIMITS.ms, d.ms) };
});
return out;
}
function mossadBeepsRead() {
let raw = null;
try { if (typeof GM_getValue === 'function') raw = GM_getValue(BEEPS_GM_KEY, null); } catch (e) {}
if (raw == null) { try { raw = localStorage.getItem(BEEPS_GM_KEY); } catch (e) {} }
let obj = null;
try { obj = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) {}
return mossadBeepsNormalize(obj);
}
function mossadBeepsWrite(b) {
const n = mossadBeepsNormalize(b);
const s = JSON.stringify(n);
try { if (typeof GM_setValue === 'function') GM_setValue(BEEPS_GM_KEY, s); } catch (e) {}
try { localStorage.setItem(BEEPS_GM_KEY, s); } catch (e) {}
return n;
}
function mossadBeepLog() { return _beepLog.slice(); }
function mossadBeep(kind, opts = {}) {
const b = opts.cfg ? mossadBeepsNormalize(opts.cfg) : mossadBeepsRead();
const s = b[kind];
if (!s) return false;
if (!opts.test) {
if (!b.on || !s.on) return false;
const now = Date.now();
if (_beepLast[kind] && now - _beepLast[kind] < BEEP_DEDUP_MS) return false;
_beepLast[kind] = now;
}
const vol = b.volume / 100;
_beepLog.push({ kind, hz: s.hz, count: s.count, ms: s.ms, volume: b.volume, t: Date.now() });
if (_beepLog.length > 20) _beepLog.shift();
if (vol <= 0) return false;
try {
const ctx = getCircleAudioCtx();
if (!ctx) return false;
if (ctx.state === 'suspended' && typeof ctx.resume === 'function') { try { ctx.resume().catch(() => {}); } catch (e) {} }
const dur = s.ms / 1000;
const gap = Math.max(0.04, dur * 0.8);
for (let i = 0; i < s.count; i++) {
const osc = ctx.createOscillator();
const g = ctx.createGain();
osc.connect(g); g.connect(ctx.destination);
osc.type = 'sine';
osc.frequency.value = s.hz;
const t0 = ctx.currentTime + 0.01 + i * (dur + gap);
g.gain.setValueAtTime(0.0001, t0);
g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.5 * vol), t0 + Math.min(0.01, dur / 4));
g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
osc.start(t0); osc.stop(t0 + dur + 0.02);
osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (e) {} };
}
return true;
} catch (e) { return false; }
}
function mossadPlayChime(melodyName) {
const MELODIES = {
titanic: [
{ hz: 349.23, ms: 300 }, { hz: 392.00, ms: 300 }, { hz: 392.00, ms: 300 },
{ hz: 440.00, ms: 350 }, { hz: 392.00, ms: 300 }, { hz: 349.23, ms: 500 }
],
starwars: [
{ hz: 392.00, ms: 350 }, { hz: 392.00, ms: 350 }, { hz: 392.00, ms: 350 },
{ hz: 311.13, ms: 250 }, { hz: 466.16, ms: 150 }, { hz: 392.00, ms: 500 }
],
terminator: [
{ hz: 130.81, ms: 120 }, { hz: 130.81, ms: 120 }, { hz: 130.81, ms: 200 },
{ hz: 155.56, ms: 250 }, { hz: 146.83, ms: 350 }
],
godfather: [
{ hz: 261.63, ms: 250 }, { hz: 311.13, ms: 250 }, { hz: 392.00, ms: 350 },
{ hz: 369.99, ms: 250 }, { hz: 392.00, ms: 250 }, { hz: 311.13, ms: 450 }
],
mission: [
{ hz: 392.00, ms: 200 }, { hz: 392.00, ms: 200 }, { hz: 466.16, ms: 200 },
{ hz: 523.25, ms: 250 }, { hz: 392.00, ms: 350 }
]
};
const keys = Object.keys(MELODIES);
const chosen = MELODIES[melodyName] || MELODIES[keys[Math.floor(Math.random() * keys.length)]];
try {
const ctx = getCircleAudioCtx();
if (!ctx) return false;
if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
try { ctx.resume().catch(() => {}); } catch (_) {}
}
let curTime = ctx.currentTime + 0.05;
chosen.forEach(note => {
const osc = ctx.createOscillator();
const g = ctx.createGain();
osc.connect(g);
g.connect(ctx.destination);
osc.type = 'triangle';
osc.frequency.value = note.hz;
const dur = note.ms / 1000;
g.gain.setValueAtTime(0.0001, curTime);
g.gain.exponentialRampToValueAtTime(0.2, curTime + 0.02);
g.gain.exponentialRampToValueAtTime(0.0001, curTime + dur);
osc.start(curTime);
osc.stop(curTime + dur + 0.05);
osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
curTime += dur + 0.04;
});
return true;
} catch (_) { return false; }
}
window.mossadPlayChime = mossadPlayChime;

// ── src/download/metadata.js ──
let _crcTable = null;
function getCrcTable() {
if (_crcTable) return _crcTable;
const table = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
let c = i;
for (let k = 0; k < 8; k++) {
c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
}
table[i] = c >>> 0;
}
_crcTable = table;
return table;
}
function calculateCrc32(bytes) {
const table = getCrcTable();
let crc = 0xFFFFFFFF;
for (let i = 0; i < bytes.length; i++) {
crc = table[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
}
return (crc ^ 0xFFFFFFFF) >>> 0;
}
function injectPngMetadata(buffer, prompt, url, model = '', promptHash = '') {
try {
const u8 = new Uint8Array(buffer);
if (u8.length < 33 || u8[0] !== 0x89 || u8[1] !== 0x50 || u8[2] !== 0x4E || u8[3] !== 0x47) {
return buffer;
}
const insertPos = 33;
const textEncoder = new TextEncoder();
function makeTextChunk(keyword, text) {
const kwBytes = textEncoder.encode(keyword);
const valBytes = textEncoder.encode(text);
const chunkData = new Uint8Array(kwBytes.length + 1 + valBytes.length);
chunkData.set(kwBytes, 0);
chunkData[kwBytes.length] = 0;
chunkData.set(valBytes, kwBytes.length + 1);
const chunkLen = chunkData.length;
const chunk = new Uint8Array(8 + chunkLen + 4);
const view = new DataView(chunk.buffer);
view.setUint32(0, chunkLen, false);
chunk[4] = 0x74; chunk[5] = 0x45; chunk[6] = 0x58; chunk[7] = 0x74;
chunk.set(chunkData, 8);
const crcBytes = chunk.subarray(4, 8 + chunkLen);
const crc = calculateCrc32(crcBytes);
view.setUint32(8 + chunkLen, crc, false);
return chunk;
}
const commentText = `Prompt: ${prompt}\nURL: ${url}${model ? `\nModel: ${model}` : ''}${promptHash ? `\nHash: ${promptHash}` : ''}`;
const chunks = [
makeTextChunk('Description', prompt),
makeTextChunk('Comment', commentText),
makeTextChunk('Source', url),
makeTextChunk('prompt', prompt),
makeTextChunk('parameters', prompt)
];
if (model) {
chunks.push(makeTextChunk('source', model));
chunks.push(makeTextChunk('model', model));
}
if (promptHash) {
chunks.push(makeTextChunk('prompt_hash', promptHash));
}
chunks.push(makeTextChunk('timestamp', new Date().toISOString().replace('T', ' ').slice(0, 19)));
const totalChunksLen = chunks.reduce((acc, c) => acc + c.length, 0);
const result = new Uint8Array(u8.length + totalChunksLen);
result.set(u8.subarray(0, insertPos), 0);
let offset = insertPos;
for (const ch of chunks) {
result.set(ch, offset);
offset += ch.length;
}
result.set(u8.subarray(insertPos), offset);
return result.buffer;
} catch (e) {
console.warn('[MOSSAD] injectPngMetadata error:', e);
return buffer;
}
}
function injectJpegMetadata(buffer, prompt, url, model = '', promptHash = '') {
try {
const u8 = new Uint8Array(buffer);
if (u8.length < 4 || u8[0] !== 0xFF || u8[1] !== 0xD8) {
return buffer;
}
const textEncoder = new TextEncoder();
const comText = `Prompt: ${prompt}\nURL: ${url}${model ? `\nModel: ${model}` : ''}${promptHash ? `\nHash: ${promptHash}` : ''}`;
const comBytes = textEncoder.encode(comText);
const comLen = Math.min(comBytes.length, 65530);
const comMarker = new Uint8Array(4 + comLen);
comMarker[0] = 0xFF; comMarker[1] = 0xFE;
const comView = new DataView(comMarker.buffer);
comView.setUint16(2, comLen + 2, false);
comMarker.set(comBytes.subarray(0, comLen), 4);
const escapeXml = (s) => (s || '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '\'': '&apos;', '"': '&quot;' }[c]));
const cleanXmlPrompt = escapeXml(prompt);
const cleanXmlUrl = escapeXml(url);
const cleanXmlModel = escapeXml(model || 'Grok');
const cleanXmlTitle = escapeXml((prompt || '').slice(0, 60));
const cleanXmlHash = escapeXml(promptHash);
const xmpXml = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:description><rdf:Alt><rdf:li xml:lang="x-default">${cleanXmlPrompt}</rdf:li></rdf:Alt></dc:description><dc:source>${cleanXmlUrl}</dc:source><dc:creator><rdf:Seq><rdf:li>${cleanXmlModel}</rdf:li></rdf:Seq></dc:creator><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${cleanXmlTitle}</rdf:li></rdf:Alt></dc:title><dc:identifier>${cleanXmlHash}</dc:identifier></rdf:Description></rdf:RDF></x:xmpmeta>`;
const xmpHeader = textEncoder.encode('http://ns.adobe.com/xap/1.0/\0');
const xmpXmlBytes = textEncoder.encode(xmpXml);
const xmpPayloadLen = xmpHeader.length + xmpXmlBytes.length;
let xmpMarker = null;
if (xmpPayloadLen + 2 < 65535) {
xmpMarker = new Uint8Array(4 + xmpPayloadLen);
xmpMarker[0] = 0xFF; xmpMarker[1] = 0xE1;
const xmpView = new DataView(xmpMarker.buffer);
xmpView.setUint16(2, xmpPayloadLen + 2, false);
xmpMarker.set(xmpHeader, 4);
xmpMarker.set(xmpXmlBytes, 4 + xmpHeader.length);
}
let insertPos = 2;
if (u8.length > 4 && u8[2] === 0xFF && u8[3] === 0xE0) {
const app0Len = (u8[4] << 8) | u8[5];
insertPos = 4 + app0Len;
}
const extraLen = comMarker.length + (xmpMarker ? xmpMarker.length : 0);
const result = new Uint8Array(u8.length + extraLen);
result.set(u8.subarray(0, insertPos), 0);
let curPos = insertPos;
result.set(comMarker, curPos);
curPos += comMarker.length;
if (xmpMarker) {
result.set(xmpMarker, curPos);
curPos += xmpMarker.length;
}
result.set(u8.subarray(insertPos), curPos);
return result.buffer;
} catch (e) {
console.warn('[MOSSAD] injectJpegMetadata error:', e);
return buffer;
}
}
function injectMp4Metadata(buffer, prompt, url, model = '', promptHash = '') {
try {
const u8 = new Uint8Array(buffer);
const view = new DataView(buffer);
const len = u8.length;
let pos = 0;
let moovStart = -1, moovLen = 0;
let mdatStart = -1;
while (pos + 8 <= len) {
let boxSize = view.getUint32(pos, false);
const bType = String.fromCharCode(u8[pos+4], u8[pos+5], u8[pos+6], u8[pos+7]);
let headerLen = 8;
if (boxSize === 1 && pos + 16 <= len) {
const hi = view.getUint32(pos + 8, false);
const lo = view.getUint32(pos + 12, false);
boxSize = hi * 4294967296 + lo;
headerLen = 16;
} else if (boxSize === 0) {
boxSize = len - pos;
}
if (boxSize < headerLen || pos + boxSize > len) break;
if (bType === 'moov') {
moovStart = pos;
moovLen = boxSize;
} else if (bType === 'mdat') {
mdatStart = pos;
}
pos += boxSize;
}
if (moovStart === -1 || moovLen === 0) {
return buffer;
}
const textEncoder = new TextEncoder();
function makeMp4Box(typeStr, payloadBytes) {
const box = new Uint8Array(8 + payloadBytes.length);
const bView = new DataView(box.buffer);
bView.setUint32(0, box.length, false);
for (let i = 0; i < 4; i++) {
box[4 + i] = typeStr.charCodeAt(i);
}
box.set(payloadBytes, 8);
return box;
}
function makeIlstItem(tagBytes, text) {
const textBytes = textEncoder.encode(text);
const dataBox = new Uint8Array(16 + textBytes.length);
const dView = new DataView(dataBox.buffer);
dView.setUint32(0, dataBox.length, false);
dataBox[4] = 0x64; dataBox[5] = 0x61; dataBox[6] = 0x74; dataBox[7] = 0x61;
dataBox[8] = 0; dataBox[9] = 0; dataBox[10] = 0; dataBox[11] = 1;
dView.setUint32(12, 0, false);
dataBox.set(textBytes, 16);
const itemBox = new Uint8Array(8 + dataBox.length);
const iView = new DataView(itemBox.buffer);
iView.setUint32(0, itemBox.length, false);
itemBox.set(tagBytes, 4);
itemBox.set(dataBox, 8);
return itemBox;
}
const tagDes = new Uint8Array([0xA9, 0x64, 0x65, 0x73]);
const tagCmt = new Uint8Array([0xA9, 0x63, 0x6D, 0x74]);
const tagUrl1 = new Uint8Array([0x70, 0x75, 0x72, 0x6C]);
const tagUrl2 = new Uint8Array([0xA9, 0x75, 0x72, 0x6C]);
const tagArt = new Uint8Array([0xA9, 0x41, 0x52, 0x54]);
const tagNam = new Uint8Array([0xA9, 0x6E, 0x61, 0x6D]);
const commentText = `Prompt: ${prompt}\nURL: ${url}${model ? `\nModel: ${model}` : ''}${promptHash ? `\nHash: ${promptHash}` : ''}`;
const items = [
makeIlstItem(tagDes, prompt),
makeIlstItem(tagCmt, commentText),
makeIlstItem(tagUrl1, url),
makeIlstItem(tagUrl2, url)
];
if (model) {
items.push(makeIlstItem(tagArt, model));
}
if (prompt) {
items.push(makeIlstItem(tagNam, prompt.slice(0, 60)));
}
const totalItemsLen = items.reduce((acc, it) => acc + it.length, 0);
const ilstPayload = new Uint8Array(totalItemsLen);
let ilstOff = 0;
for (const it of items) {
ilstPayload.set(it, ilstOff);
ilstOff += it.length;
}
const ilstBox = makeMp4Box('ilst', ilstPayload);
const hdlrBox = new Uint8Array(33);
const hView = new DataView(hdlrBox.buffer);
hView.setUint32(0, 33, false);
hdlrBox[4] = 0x68; hdlrBox[5] = 0x64; hdlrBox[6] = 0x6C; hdlrBox[7] = 0x72;
hView.setUint32(8, 0, false);
hView.setUint32(12, 0, false);
hdlrBox[16] = 0x6D; hdlrBox[17] = 0x64; hdlrBox[18] = 0x69; hdlrBox[19] = 0x72;
hdlrBox[20] = 0x61; hdlrBox[21] = 0x70; hdlrBox[22] = 0x70; hdlrBox[23] = 0x6C;
hView.setUint32(24, 0, false);
hView.setUint32(28, 0, false);
hdlrBox[32] = 0;
const metaPayload = new Uint8Array(4 + hdlrBox.length + ilstBox.length);
metaPayload[0] = 0; metaPayload[1] = 0; metaPayload[2] = 0; metaPayload[3] = 0;
metaPayload.set(hdlrBox, 4);
metaPayload.set(ilstBox, 4 + hdlrBox.length);
const metaBox = makeMp4Box('meta', metaPayload);
const udtaBox = makeMp4Box('udta', metaBox);
let oldUdtaStart = -1, oldUdtaLen = 0;
let mPos = moovStart + 8;
const moovEnd = moovStart + moovLen;
while (mPos + 8 <= moovEnd) {
const subSize = view.getUint32(mPos, false);
const subType = String.fromCharCode(u8[mPos+4], u8[mPos+5], u8[mPos+6], u8[mPos+7]);
if (subSize < 8 || mPos + subSize > moovEnd) break;
if (subType === 'udta') {
oldUdtaStart = mPos;
oldUdtaLen = subSize;
break;
}
mPos += subSize;
}
const delta = udtaBox.length - oldUdtaLen;
let moovBodyBeforeUdta, moovBodyAfterUdta;
if (oldUdtaStart !== -1) {
moovBodyBeforeUdta = u8.slice(moovStart + 8, oldUdtaStart);
moovBodyAfterUdta = u8.slice(oldUdtaStart + oldUdtaLen, moovEnd);
} else {
moovBodyBeforeUdta = u8.slice(moovStart + 8, moovEnd);
moovBodyAfterUdta = new Uint8Array(0);
}
const newMoovLen = moovLen + delta;
const newMoovBytes = new Uint8Array(newMoovLen);
const newMoovView = new DataView(newMoovBytes.buffer);
newMoovView.setUint32(0, newMoovLen, false);
newMoovBytes[4] = 0x6D; newMoovBytes[5] = 0x6F; newMoovBytes[6] = 0x6F; newMoovBytes[7] = 0x76;
let writeOffset = 8;
newMoovBytes.set(moovBodyBeforeUdta, writeOffset);
writeOffset += moovBodyBeforeUdta.length;
newMoovBytes.set(moovBodyAfterUdta, writeOffset);
writeOffset += moovBodyAfterUdta.length;
newMoovBytes.set(udtaBox, writeOffset);
if (mdatStart !== -1 && moovStart < mdatStart && delta !== 0) {
let scanPos = 0;
while (scanPos + 8 <= newMoovBytes.length) {
const bSize = newMoovView.getUint32(scanPos, false);
if (bSize < 8 || scanPos + bSize > newMoovBytes.length) {
scanPos++;
continue;
}
const tag = String.fromCharCode(
newMoovBytes[scanPos+4], newMoovBytes[scanPos+5],
newMoovBytes[scanPos+6], newMoovBytes[scanPos+7]
);
if (tag === 'stco') {
const entryCount = newMoovView.getUint32(scanPos + 12, false);
for (let i = 0; i < entryCount; i++) {
const curOff = newMoovView.getUint32(scanPos + 16 + i * 4, false);
newMoovView.setUint32(scanPos + 16 + i * 4, curOff + delta, false);
}
} else if (tag === 'co64') {
const entryCount = newMoovView.getUint32(scanPos + 12, false);
for (let i = 0; i < entryCount; i++) {
const curOffHi = newMoovView.getUint32(scanPos + 16 + i * 8, false);
const curOffLo = newMoovView.getUint32(scanPos + 20 + i * 8, false);
let off = BigInt(curOffHi) * 4294967296n + BigInt(curOffLo);
off += BigInt(delta);
newMoovView.setUint32(scanPos + 16 + i * 8, Number(off / 4294967296n), false);
newMoovView.setUint32(scanPos + 20 + i * 8, Number(off % 4294967296n), false);
}
}
scanPos += 4;
}
}
const result = new Uint8Array(len + delta);
result.set(u8.subarray(0, moovStart), 0);
result.set(newMoovBytes, moovStart);
result.set(u8.subarray(moovStart + moovLen), moovStart + newMoovLen);
return result.buffer;
} catch (e) {
console.warn('[MOSSAD] injectMp4Metadata error:', e);
return buffer;
}
}
function injectWebpMetadata(buffer, prompt, url, model = '', promptHash = '') {
try {
const u8 = new Uint8Array(buffer);
const view = new DataView(buffer);
if (u8.length < 12) return buffer;
const riff = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
const webp = String.fromCharCode(u8[8], u8[9], u8[10], u8[11]);
if (riff !== 'RIFF' || webp !== 'WEBP') return buffer;
const textEncoder = new TextEncoder();
const escapeXml = (s) => (s || '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '\'': '&apos;', '"': '&quot;' }[c]));
const cleanXmlPrompt = escapeXml(prompt);
const cleanXmlUrl = escapeXml(url);
const cleanXmlModel = escapeXml(model || 'Grok');
const cleanXmlTitle = escapeXml((prompt || '').slice(0, 60));
const cleanXmlHash = escapeXml(promptHash);
const xmpXml = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:description><rdf:Alt><rdf:li xml:lang="x-default">${cleanXmlPrompt}</rdf:li></rdf:Alt></dc:description><dc:source>${cleanXmlUrl}</dc:source><dc:creator><rdf:Seq><rdf:li>${cleanXmlModel}</rdf:li></rdf:Seq></dc:creator><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${cleanXmlTitle}</rdf:li></rdf:Alt></dc:title><dc:identifier>${cleanXmlHash}</dc:identifier></rdf:Description></rdf:RDF></x:xmpmeta>`;
const xmpBytes = textEncoder.encode(xmpXml);
const pad = (xmpBytes.length % 2 === 1) ? 1 : 0;
const chunkLen = 8 + xmpBytes.length + pad;
const xmpChunk = new Uint8Array(chunkLen);
const chView = new DataView(xmpChunk.buffer);
xmpChunk[0] = 0x58; xmpChunk[1] = 0x4D; xmpChunk[2] = 0x50; xmpChunk[3] = 0x20;
chView.setUint32(4, xmpBytes.length, true);
xmpChunk.set(xmpBytes, 8);
const result = new Uint8Array(u8.length + chunkLen);
result.set(u8, 0);
result.set(xmpChunk, u8.length);
const resView = new DataView(result.buffer);
resView.setUint32(4, result.length - 8, true);
return result.buffer;
} catch (e) {
console.warn('[MOSSAD] injectWebpMetadata error:', e);
return buffer;
}
}
async function injectGrokMetadataToBlob(rawBlob, prompt, url, model = '', promptHash = '') {
if (!rawBlob) return rawBlob;
const cleanPrompt = (prompt || '').trim();
const cleanUrl = (url || location.href || '').trim();
if (!cleanPrompt && !cleanUrl && !model) return rawBlob;
try {
const arrayBuffer = await rawBlob.arrayBuffer();
const u8 = new Uint8Array(arrayBuffer);
if (u8.length < 12) return rawBlob;
let enrichedBuffer = arrayBuffer;
if (u8[4] === 0x66 && u8[5] === 0x74 && u8[6] === 0x79 && u8[7] === 0x70) {
enrichedBuffer = injectMp4Metadata(arrayBuffer, cleanPrompt, cleanUrl, model, promptHash);
}
else if (u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47) {
enrichedBuffer = injectPngMetadata(arrayBuffer, cleanPrompt, cleanUrl, model, promptHash);
}
else if (u8[0] === 0xFF && u8[1] === 0xD8) {
enrichedBuffer = injectJpegMetadata(arrayBuffer, cleanPrompt, cleanUrl, model, promptHash);
}
else if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 &&
u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50) {
enrichedBuffer = injectWebpMetadata(arrayBuffer, cleanPrompt, cleanUrl, model, promptHash);
}
return new Blob([enrichedBuffer], { type: rawBlob.type || 'application/octet-stream' });
} catch (err) {
console.warn('[MOSSAD] injectGrokMetadataToBlob error:', err);
return rawBlob;
}
}

// ── src/engines/grok/constants.js ──
const GALLERY_COLLECTION_KEY = 'mossad_grok_imagine_collection';
const GALLERY_SS_KEY = 'mossad_grok_imagine_ss';
const GALLERY_LOOP_KEY = 'mossad_grok_loop_set';
const GALLERY_COLLECT_ACTIVE_KEY = 'mossad_grok_collect_active';
const _gSS = sessionStorage;
const GROK_FILMSTRIP_SEL = '[data-filmstrip-item="true"], button[aria-label*="Thumbnail"], button[aria-label*="thumbnail"]';
function isGrokPostPage() {
return rootDomain === 'grok.com' && /\/imagine\/post\//.test(location.pathname);
}
function isGrokSavedPage() {
return rootDomain === 'grok.com' && /\/imagine\/saved/.test(location.pathname);
}
function isGrokLibraryPage() {
return rootDomain === 'grok.com' && /^\/library(?:\/|$)/.test(location.pathname);
}
const GROK_UI_MODE_LS_KEY = 'mossad_grok_ui_mode';
const GROK_UI_DETECTED_LS_KEY = 'mossad_grok_ui_detected';
const GROK_UI_DWELL_MS = 2000;
let _grokPathTracker = location.pathname;
let _grokPathEnteredAt = Date.now();
let _grokDwellTimer = null;
function _grokTouchPathTracker() {
if (location.pathname !== _grokPathTracker) {
_grokPathTracker = location.pathname;
_grokPathEnteredAt = Date.now();
if (_grokDwellTimer) { clearTimeout(_grokDwellTimer); _grokDwellTimer = null; }
if (rootDomain === 'grok.com' && (/^\/library(?:\/|$)/.test(_grokPathTracker) || /^\/imagine(?:\/|$)/.test(_grokPathTracker))) {
_grokDwellTimer = setTimeout(() => {
_grokDwellTimer = null;
grokDetectAutoUiMode();
grokRefreshUiModeBadges();
}, GROK_UI_DWELL_MS + 100);
}
}
}
function grokGetUiMode() {
try {
const v = localStorage.getItem(GROK_UI_MODE_LS_KEY);
if (v === 'old' || v === 'new' || v === 'auto') return v;
} catch (e) {}
return 'auto';
}
function grokRefreshUiModeBadges() {
const manual = grokGetUiMode();
const eff = grokEffectiveUiMode();
document.querySelectorAll('.mossad-grok-ui-btn').forEach(btn => {
const on = btn.dataset.mode === manual;
btn.style.background = on ? (manual === 'new' ? '#059669' : manual === 'old' ? '#d97706' : '#2563eb') : '#1f2937';
btn.style.color = on ? '#ffffff' : '#9ca3af';
btn.style.borderColor = on ? '#93c5fd' : '#374151';
btn.style.fontWeight = on ? '700' : '500';
});
document.querySelectorAll('.mossad-grok-ui-eff').forEach(el => {
el.textContent = eff === 'new' ? 'New (/library)' : 'Old (/imagine)';
el.style.color = eff === 'new' ? '#34d399' : '#fbbf24';
});
}
function grokSetUiMode(mode) {
const m = (mode === 'old' || mode === 'new') ? mode : 'auto';
try { localStorage.setItem(GROK_UI_MODE_LS_KEY, m); } catch (e) {}
grokRefreshUiModeBadges();
return m;
}
function grokDomNavSignals() {
let hasImagine = false;
let hasLibrary = false;
try {
const links = document.querySelectorAll('a[href], nav button, aside button, [role="navigation"] button');
for (const el of links) {
if (el.closest && el.closest('[id^="mossad"]')) continue;
if (el.offsetWidth === 0 && el.offsetHeight === 0 && (!el.getClientRects || !el.getClientRects().length)) continue;
const href = (el.getAttribute('href') || '').trim();
const label = ((el.getAttribute('aria-label') || '') + ' ' + (el.textContent || '')).trim();
if (/^\/imagine(?:\/|$|\?)/.test(href) || /^(?:imagine|воображение)$/i.test(label)) {
hasImagine = true;
}
if (/^\/library(?:\/|$|\?)/.test(href) || /^(?:library|библиотека)$/i.test(label)) {
hasLibrary = true;
}
}
} catch (e) {}
return { hasImagine, hasLibrary };
}
function _grokCacheDetectedMode(mode) {
try { localStorage.setItem(GROK_UI_DETECTED_LS_KEY, mode); } catch (e) {}
}
function grokDetectAutoUiMode() {
if (rootDomain !== 'grok.com') return 'old';
_grokTouchPathTracker();
const dwellMs = Date.now() - _grokPathEnteredAt;
const path = location.pathname;
if (/^\/imagine\/(?:post|saved)/.test(path)) {
if (dwellMs >= GROK_UI_DWELL_MS) _grokCacheDetectedMode('old');
return 'old';
}
if (/^\/imagine(?:\/|$)/.test(path)) {
if (dwellMs >= GROK_UI_DWELL_MS) _grokCacheDetectedMode('old');
return 'old';
}
if (/^\/library(?:\/|$)/.test(path)) {
if (dwellMs >= GROK_UI_DWELL_MS) _grokCacheDetectedMode('new');
return 'new';
}
const sig = grokDomNavSignals();
if (sig.hasImagine) {
_grokCacheDetectedMode('old');
return 'old';
}
if (sig.hasLibrary && !sig.hasImagine) {
_grokCacheDetectedMode('new');
return 'new';
}
try {
const cached = localStorage.getItem(GROK_UI_DETECTED_LS_KEY);
if (cached === 'new' || cached === 'old') return cached;
} catch (e) {}
return 'old';
}
function grokEffectiveUiMode() {
const manual = grokGetUiMode();
if (manual === 'old' || manual === 'new') return manual;
return grokDetectAutoUiMode();
}
if (rootDomain === 'grok.com' && typeof window !== 'undefined') {
if (/^\/library(?:\/|$)/.test(location.pathname) || /^\/imagine(?:\/|$)/.test(location.pathname)) {
_grokDwellTimer = setTimeout(() => {
_grokDwellTimer = null;
grokDetectAutoUiMode();
grokRefreshUiModeBadges();
}, GROK_UI_DWELL_MS + 100);
}
try {
const wrapHist = (orig) => function (...args) {
const res = orig.apply(this, args);
_grokTouchPathTracker();
return res;
};
if (history && history.pushState) history.pushState = wrapHist(history.pushState);
if (history && history.replaceState) history.replaceState = wrapHist(history.replaceState);
window.addEventListener('popstate', _grokTouchPathTracker);
} catch (e) {}
}
window.isGrokLibraryPage = isGrokLibraryPage;
window.grokGetUiMode = grokGetUiMode;
window.grokSetUiMode = grokSetUiMode;
window.grokEffectiveUiMode = grokEffectiveUiMode;
window.grokRefreshUiModeBadges = grokRefreshUiModeBadges;
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.register('grok', {
id: 'grok',
isSupported: () => rootDomain === 'grok.com'
});
}

// ── src/engines/grok/helpers.js ──
function findGrokButton(keywords, rootEl = document) {
if (!Array.isArray(keywords)) keywords = [keywords];
const lowerKeywords = keywords.map(k => k.toLowerCase().trim());
const candidates = Array.from(rootEl.querySelectorAll('button, [role="button"], [role="menuitem"], a'));
return candidates.find(el => {
if (el.offsetWidth === 0 && el.offsetHeight === 0 && (!el.getClientRects || !el.getClientRects().length)) return false;
const aria = (el.getAttribute('aria-label') || '').toLowerCase();
const title = (el.getAttribute('title') || '').toLowerCase();
const txt = (el.textContent || '').trim().toLowerCase();
return lowerKeywords.some(k => aria.includes(k) || title.includes(k) || txt.includes(k));
}) || null;
}
function findGrok3DotsMenuButton() {
const byLabel = findGrokButton([
'действия с постом', 'post actions', 'more options', 'more', 'ещё', 'три точки'
]);
if (byLabel) return byLabel;
return Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
const aria = (b.getAttribute('aria-label') || '').toLowerCase();
if (aria.includes('post') || aria.includes('действи') || aria.includes('more')) return true;
const svgs = b.querySelectorAll('svg');
for (const svg of svgs) {
if (svg.querySelectorAll('circle').length >= 3) return true;
const path = svg.querySelector('path');
const d = path ? (path.getAttribute('d') || '') : '';
if (d.includes('M12') && d.includes('C12')) return true;
}
return false;
}) || null;
}
function triggerGrokSubmit() {
if (rootDomain !== 'grok.com') return false;
const buttons = Array.from(document.querySelectorAll('button, [role="button"]'));
let submitBtn = buttons.find(b => {
if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
if (b.querySelector('g#name\\=arrow-up, g[id*="arrow-up"]')) return true;
const path = b.querySelector('path');
const d = path ? (path.getAttribute('d') || '') : '';
return (d.includes('M6 11L12 5') || d.includes('5V19')) && (b.closest('div.query-bar') || b.closest('div.relative.z-10') || (b.className && b.className.includes('rounded-full')));
});
if (!submitBtn) {
submitBtn = buttons.find(b => {
if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
const aria = (b.getAttribute('aria-label') || '').toLowerCase();
const type = (b.getAttribute('type') || '').toLowerCase();
if (type === 'submit' && (b.closest('div.query-bar') || b.closest('form') || b.closest('div.relative.z-10'))) return true;
return (aria === 'submit' || aria === 'make video' || aria === 'edit' || aria.includes('send') || aria.includes('отправить')) &&
(b.closest('div.query-bar') || b.closest('div.relative.z-10') || (b.className && b.className.includes('rounded-full')));
});
}
if (!submitBtn) {
submitBtn = document.querySelector('div.query-bar button[type="submit"], div.query-bar div.relative.z-10 button');
}
if (!submitBtn && typeof window.grokFindPromptInput === 'function') {
const ta = window.grokFindPromptInput(true);
const comp = ta && ta.closest ? (ta.closest('form') || ta.parentElement?.parentElement?.parentElement) : null;
if (comp) {
const cands = Array.from(comp.querySelectorAll('button, [role="button"]')).filter(b => b.offsetWidth > 0 || b.offsetHeight > 0);
submitBtn = cands.find(b => b.getAttribute('type') === 'submit' || (b.className && /rounded-full/.test(b.className) && b.querySelector('svg'))) || null;
}
}
if (submitBtn) {
if (submitBtn.disabled || submitBtn.getAttribute('aria-disabled') === 'true') {
showToast('⚠️ Кнопка отправки Grok неактивна (введите промпт)', true);
return true;
}
if (typeof window.grokCaptureCurrentPrompt === 'function') {
window.grokCaptureCurrentPrompt();
}
triggerClick(submitBtn, 'Grok Universal Submit (Enter / Ctrl+Enter)');
showToast('🚀 Запрос Grok отправлен!');
return true;
}
return false;
}
window.triggerGrokSubmit = triggerGrokSubmit;

// ── src/engines/grok/sound.js ──
const GROK_MUTE_WORDS = [
'mute', 'unmute', 'заглушить', 'включить звук', 'выключить звук', 'отключить звук', 'без звука', 'со звуком'
];
const GROK_SOUND_WORDS = ['звук', 'sound', 'volume', 'громкость'];
const GROK_MUSIC_WORDS = [
'music', 'музык', 'song', 'песн', 'track', 'трек', 'дорожк', 'melod', 'мелод', 'soundtrack',
'add sound', 'add audio', 'добавить звук', 'добавить аудио', 'choose', 'select', 'выбрать', 'generate', 'сгенерир'
];
const GROK_MUSIC_GLYPHS = /^[\s]*[\u266A\u266B\u266C\u{1F3B5}\u{1F3B6}\u{1F3BC}]/u;
function isGrokMusicNoteButton(el) {
const label = ((el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '')).toLowerCase();
if (GROK_MUSIC_WORDS.some(w => label.includes(w))) return true;
const txt = (el.textContent || '').trim();
if (GROK_MUSIC_GLYPHS.test(txt)) return true;
if (GROK_MUSIC_WORDS.some(w => txt.toLowerCase().includes(w))) return true;
const icon = el.querySelector('img, svg');
if (icon) {
const iconSig = [
icon.getAttribute('alt'), icon.getAttribute('src'), icon.getAttribute('aria-label'),
icon.getAttribute('data-icon'), icon.getAttribute('class')
].map(s => (s || '').toLowerCase()).join(' ');
if (/music|note|nota|нота|музык|audio-lines|audio_track|song/.test(iconSig)) return true;
}
return false;
}
function findGrokSoundToggleButton(opts = {}) {
const includeHidden = !!opts.includeHidden;
const video = (typeof getActiveVideo === 'function') ? getActiveVideo() : null;
const playerRoots = [];
if (video) {
let n = video.parentElement;
for (let i = 0; i < 4 && n; i++, n = n.parentElement) playerRoots.push(n);
}
let best = null, bestScore = 0;
const candidates = document.querySelectorAll('button, [role="button"]');
for (const el of candidates) {
if (!includeHidden && el.offsetWidth === 0 && el.offsetHeight === 0 && (!el.getClientRects || !el.getClientRects().length)) continue;
if (el.closest('#mossad-widget, [id^="mossad-"]')) continue;
if (el.closest(GROK_FILMSTRIP_SEL)) continue;
if (isGrokMusicNoteButton(el)) continue;
if (/make\s*video/i.test([el.getAttribute('aria-label'), el.getAttribute('title'), el.textContent].map(x => x || '').join(' '))) continue;
if (el.hasAttribute('aria-haspopup')) continue;
const label = ((el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '')).toLowerCase().trim();
const txt = (el.textContent || '').trim().toLowerCase();
const svgCls = Array.from(el.querySelectorAll('svg')).map(s => (s.getAttribute('class') || '').toLowerCase()).join(' ');
let score = 0;
if (GROK_MUTE_WORDS.some(w => label.includes(w))) score += 10;
else if (GROK_MUTE_WORDS.some(w => txt === w)) score += 8;
else if (txt === '' && GROK_SOUND_WORDS.some(w => label.includes(w))) score += 4;
if (txt === '' && /volume|speaker|mute/.test(svgCls)) score += 4;
if (score === 0) continue;
const nearPlayer = playerRoots.some(r => r.contains(el));
if (score < 8 && !nearPlayer) continue;
if (nearPlayer) score += 3;
if (score > bestScore) { best = el; bestScore = score; }
}
return best;
}
let _soundToastTimer = null;
function showSoundToast(message) {
if (config.showSoundToast === false) return;
const host = document.fullscreenElement || document.body;
let t = document.getElementById('mossad-sound-toast');
if (!t) {
t = document.createElement('div');
t.id = 'mossad-sound-toast';
t.style.cssText = `
                position: fixed; bottom: 64px; left: 50%; transform: translateX(-50%); z-index: 2147483646;
                display: flex; align-items: center; gap: 10px;
                padding: 8px 10px 8px 16px; background: rgba(20, 20, 20, 0.92); backdrop-filter: blur(10px);
                border: 1px solid #10b981; border-radius: 10px; color: #6ee7b7;
                font-family: system-ui, -apple-system, sans-serif; font-size: 13px; font-weight: 600;
                box-shadow: 0 10px 25px rgba(0,0,0,0.5); pointer-events: auto;
                transition: opacity 0.2s ease; opacity: 0;
            `;
const txt = document.createElement('span');
txt.className = 'mossad-sound-toast-text';
const x = document.createElement('button');
mossadLabelEl(x, 'toastClose');
x.title = 'Закрыть (только это уведомление)';
x.style.cssText = 'background:none;border:none;color:#9ca3af;font-size:16px;line-height:1;cursor:pointer;padding:0 4px;';
x.onclick = (e) => {
e.preventDefault();
e.stopPropagation();
if (_soundToastTimer) { clearTimeout(_soundToastTimer); _soundToastTimer = null; }
t.style.opacity = '0';
setTimeout(() => { if (t.style.opacity === '0') t.remove(); }, 250);
};
t.append(txt, x);
}
if (t.parentNode !== host) host.appendChild(t);
t.querySelector('.mossad-sound-toast-text').textContent = message;
t.style.opacity = '1';
if (_soundToastTimer) clearTimeout(_soundToastTimer);
_soundToastTimer = setTimeout(() => {
_soundToastTimer = null;
t.style.opacity = '0';
setTimeout(() => { if (t.style.opacity === '0') t.remove(); }, 250);
}, 5000);
}
function toggleGrokSound() {
if (rootDomain !== 'grok.com') return;
blurActiveInput();
const btn = findGrokSoundToggleButton();
if (btn) {
const video = (typeof getActiveVideo === 'function') ? getActiveVideo() : null;
const labelBefore = (btn.getAttribute('aria-label') || btn.getAttribute('title') || btn.textContent || '').toLowerCase();
if (video && video.isConnected) grokSaveSoundPref({ muted: !video.muted, volume: video.volume });
_soundGestureAt = Date.now();
triggerClick(btn, 'Grok Sound Toggle');
setTimeout(() => {
let nowMuted;
if (video && video.isConnected) nowMuted = video.muted;
else nowMuted = !(labelBefore.includes('включить') || labelBefore.includes('unmute'));
showSoundToast(nowMuted ? '🔇 Звук выключен' : '🔊 Звук включен');
if (video && video.isConnected) grokSaveSoundPref(video);
}, 150);
return;
}
const video = getActiveVideo();
if (video) {
video.muted = !video.muted;
grokSaveSoundPref(video);
showSoundToast(video.muted ? '🔇 Звук выключен' : '🔊 Звук включен');
} else {
showToast('⚠️ Видео не найдено', true);
}
}
const GROK_SOUND_PREF_KEY = 'mossad_grok_sound_pref';
const _soundVideoBorn = new WeakMap();
let _soundGestureAt = 0, _soundApplyingUntil = 0;
function grokReadSoundPref() {
try { const p = JSON.parse(sessionStorage.getItem(GROK_SOUND_PREF_KEY) || 'null'); return (p && typeof p.muted === 'boolean') ? p : null; } catch (e) { return null; }
}
function grokSaveSoundPref(v) {
if (!v) return;
try { sessionStorage.setItem(GROK_SOUND_PREF_KEY, JSON.stringify({ muted: !!v.muted, volume: (typeof v.volume === 'number' && isFinite(v.volume)) ? v.volume : 1, t: Date.now() })); } catch (e) {}
}
function _grokSoundPersistOn() {
return rootDomain === 'grok.com' && config.grokKeepSound !== false
&& typeof isSlideshowActiveOrPaused === 'function' && isSlideshowActiveOrPaused();
}
function grokApplySoundPref(v) {
const p = grokReadSoundPref();
if (!p || !v || !v.isConnected) return false;
let changed = false;
if (typeof p.volume === 'number' && p.volume >= 0 && p.volume <= 1 && Math.abs((v.volume || 0) - p.volume) > 0.01) { _soundApplyingUntil = Date.now() + 600; try { v.volume = p.volume; changed = true; } catch (e) {} }
if (!!v.muted !== p.muted) {
changed = true;
_soundApplyingUntil = Date.now() + 600;
const active = (typeof getActiveVideo === 'function') ? getActiveVideo() : null;
const btn = (active === v) ? findGrokSoundToggleButton({ includeHidden: true }) : null;
if (btn) triggerClick(btn);
setTimeout(() => {
if (v.isConnected && !!v.muted !== p.muted) { _soundApplyingUntil = Date.now() + 300; v.muted = p.muted; }
}, 150);
}
return changed;
}
function grokSoundMarkGesture(e) { if (!e || e.isTrusted !== false) _soundGestureAt = Date.now(); }
function _grokSoundOnVideoStart(e) {
const v = e.target;
if (!v || v.tagName !== 'VIDEO') return;
if (!_soundVideoBorn.has(v)) _soundVideoBorn.set(v, Date.now());
if (!_grokSoundPersistOn()) return;
if (v._mossadSoundApplied) return;
const at = Date.now();
v._mossadSoundApplied = at;
grokApplySoundPref(v);
[350, 1000].forEach(ms => setTimeout(() => { if (_grokSoundPersistOn() && _soundGestureAt <= at) grokApplySoundPref(v); }, ms));
}
if (rootDomain === 'grok.com') {
document.addEventListener('pointerdown', grokSoundMarkGesture, true);
document.addEventListener('keydown', grokSoundMarkGesture, true);
try { document.querySelectorAll('video').forEach(v => _soundVideoBorn.set(v, 0)); } catch (e) {}
document.addEventListener('play', _grokSoundOnVideoStart, true);
document.addEventListener('loadeddata', _grokSoundOnVideoStart, true);
document.addEventListener('volumechange', (e) => {
const v = e.target;
if (!v || v.tagName !== 'VIDEO') return;
const now = Date.now();
if (now < _soundApplyingUntil) return;
if (now - _soundGestureAt > 800) return;
const born = _soundVideoBorn.get(v);
if (born === undefined) { _soundVideoBorn.set(v, now); return; }
if (now - born < 700) return;
grokSaveSoundPref(v);
}, true);
}

// ── src/engines/grok/upscale.js ──
function runGrokUpscale() {
if (rootDomain !== 'grok.com' || !isGrokPostPage()) return;
blurActiveInput();
const upscaleKeywords = ['upscale', 'enhance', 'improve quality', 'повысить качество', 'улучшить качество', 'увеличить'];
const triggerPhase2Submenu = () => {
const target720pKeywords = ['увеличить до 720p', 'upscale to 720p', '720p'];
retryAction((attempt) => {
const subItem = findGrokButton(target720pKeywords);
if (subItem) {
triggerClick(subItem, 'Upscale to 720p');
showToast('✅ Увеличение до 720p запущено');
return true;
}
if (attempt === 3) {
showToast('ℹ️ Меню 720p не появилось', true);
}
return false;
}, [100, 300, 500]);
};
const directBtn = findGrokButton(upscaleKeywords);
if (directBtn) {
triggerClick(directBtn, 'Upscale Phase 1');
triggerPhase2Submenu();
return;
}
const dotsBtn = findGrok3DotsMenuButton();
if (dotsBtn) {
triggerClick(dotsBtn, 'Post actions (for Upscale)');
retryAction((attempt) => {
const menuBtn = findGrokButton(upscaleKeywords);
if (menuBtn) {
triggerClick(menuBtn, 'Upscale Phase 1 from 3-dots');
triggerPhase2Submenu();
return true;
}
return false;
}, [100, 300, 500]);
} else {
showToast('⚠️ Кнопка Upscale не найдена', true);
}
}

// ── src/engines/grok/media.js ──
function getGrokCurrentPrompt() {
const ta = document.querySelector('textarea, div[contenteditable="true"]');
if (ta) {
const val = (ta.value !== undefined ? ta.value : (ta.innerText || ta.textContent || '')).trim();
if (val) return val;
}
const mainImg = document.querySelector('main img, div[role="dialog"] img, [data-filmstrip-item="true"] img');
if (mainImg) {
const alt = (mainImg.getAttribute('alt') || '').trim();
if (alt && alt.length > 2 && !/^(pfp|profile|avatar|logo|image)$/i.test(alt)) {
return alt;
}
}
const metaDesc = document.querySelector('meta[property="og:description"], meta[name="description"]');
if (metaDesc) {
const content = (metaDesc.getAttribute('content') || '').trim();
if (content && !content.toLowerCase().includes('grok is an ai') && !content.toLowerCase().includes('imagine anything')) {
return content;
}
}
const promptBlock = document.querySelector('[data-testid*="prompt"], .prose');
if (promptBlock && promptBlock.textContent.trim()) {
return promptBlock.textContent.trim();
}
return '';
}
function _grokIsVisibleEl(el) {
if (!el || !el.isConnected) return false;
try {
const st = getComputedStyle(el);
if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
const r = el.getBoundingClientRect();
return r.width > 20 && r.height > 20;
} catch (e) { return false; }
}
function _grokViewportArea(el) {
try {
const r = el.getBoundingClientRect();
const vh = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0));
const vw = Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0));
return vh * vw;
} catch (e) { return 0; }
}
function _grokCenterProximityBonus(el) {
try {
const r = el.getBoundingClientRect();
const cx = r.left + r.width / 2;
const cy = r.top + r.height / 2;
const dx = cx - window.innerWidth / 2;
const dy = cy - window.innerHeight / 2;
const maxDist = Math.hypot(window.innerWidth, window.innerHeight) / 2 || 1;
const norm = Math.min(1, Math.hypot(dx, dy) / maxDist);
return Math.max(0, 1 - norm);
} catch (e) { return 0; }
}
function _grokExtractVideoSrc(video) {
if (!video) return '';
let src = '';
const sources = Array.from(video.querySelectorAll('source'));
for (const s of sources) {
if (s.src) { src = s.src; break; }
}
if (!src && video.currentSrc) src = video.currentSrc;
if (!src && video.src) src = video.src;
return src;
}
function _grokIsValidMediaImg(img) {
if (!img || !img.isConnected) return false;
if (img.closest(GROK_FILMSTRIP_SEL) || img.closest('#mossad-widget, [id^="mossad-"]')) return false;
const src = img.currentSrc || img.src || '';
if (!src) return false;
const s = src.toLowerCase();
if (s.includes('avatar') || s.includes('profile') || s.includes('pfp') || s.includes('icon') || s.includes('logo') || s.includes('favicon') || s.endsWith('.svg')) return false;
const w = img.naturalWidth || img.width || 0;
const h = img.naturalHeight || img.height || 0;
return (w >= 150 && h >= 150) || s.includes('share-images') || s.includes('imagine-public') || s.includes('assets.grok.com') || s.includes('/generated/');
}
function _grokImgMediaObj(img) {
const src = img.currentSrc || img.src || '';
let ext = 'jpg';
const srcLower = src.toLowerCase();
if (srcLower.includes('.png')) ext = 'png';
else if (srcLower.includes('.webp')) ext = 'webp';
else if (srcLower.includes('.gif')) ext = 'gif';
return { url: src, type: 'photo', ext };
}
function _grokFindActiveMediaInContainer(root, preferVisibleOnly = true) {
const vids = Array.from(root.querySelectorAll('video')).filter(v =>
v.isConnected && !v.closest(GROK_FILMSTRIP_SEL) && !v.closest('#mossad-widget, [id^="mossad-"]') && !!_grokExtractVideoSrc(v));
const imgs = Array.from(root.querySelectorAll('img')).filter(_grokIsValidMediaImg);
const candidates = [];
for (const v of vids) {
if (!_grokIsVisibleEl(v)) continue;
const area = _grokViewportArea(v);
if (preferVisibleOnly && area <= 0) continue;
const prox = _grokCenterProximityBonus(v);
const score = area * (1 + prox * 0.5) * ((!v.paused && !v.ended) ? 1.35 : 1.2);
candidates.push({ score, media: { url: _grokExtractVideoSrc(v), type: 'video', ext: 'mp4' } });
}
for (const img of imgs) {
if (!_grokIsVisibleEl(img)) continue;
const area = _grokViewportArea(img);
if (preferVisibleOnly && area <= 0) continue;
const prox = _grokCenterProximityBonus(img);
const score = area * (1 + prox * 0.5);
candidates.push({ score, media: _grokImgMediaObj(img) });
}
candidates.sort((a, b) => b.score - a.score);
return candidates.length > 0 ? candidates[0].media : null;
}
function getGrokMedia() {
if (!isGrokPostPage()) {
const dialogs = Array.from(document.querySelectorAll('div[role="dialog"], [aria-modal="true"]'))
.filter(d => !d.closest('[id^="mossad"]') && _grokIsVisibleEl(d));
for (let i = dialogs.length - 1; i >= 0; i--) {
const inDlg = _grokFindActiveMediaInContainer(dialogs[i], false);
if (inDlg) return inDlg;
}
const inViewport = _grokFindActiveMediaInContainer(document, true);
if (inViewport) return inViewport;
}
const video = getActiveVideo() || document.querySelector('main video, div[role="dialog"] video, video');
if (video) {
const src = _grokExtractVideoSrc(video);
if (src) return { url: src, type: 'video', ext: 'mp4' };
}
const candidates = Array.from(document.querySelectorAll('main img, div[role="dialog"] img, [data-filmstrip-item="true"] img, img'));
const validImgs = candidates.filter(_grokIsValidMediaImg).sort((a, b) => {
const areaA = (a.naturalWidth || a.width || 0) * (a.naturalHeight || a.height || 0);
const areaB = (b.naturalWidth || b.width || 0) * (b.naturalHeight || b.height || 0);
return areaB - areaA;
});
if (validImgs.length > 0) {
return _grokImgMediaObj(validImgs[0]);
}
return null;
}
function getGrokCurrentModel() {
const selectors = [
'button[aria-haspopup="menu"] span',
'button[data-testid*="model"]',
'[aria-label*="model" i]',
'[aria-label*="режим" i]'
];
for (const sel of selectors) {
const el = document.querySelector(sel);
if (el && el.textContent) {
const txt = el.textContent.trim();
if (/grok|flux|aurora|imagine/i.test(txt)) {
return txt;
}
}
}
return 'Grok Imagine';
}
function computeGrokPromptHash(str) {
if (!str) return '';
let h1 = 0xdeadbeef, h2 = 0x41c64e6d;
for (let i = 0; i < str.length; i++) {
const ch = str.charCodeAt(i);
h1 = Math.imul(h1 ^ ch, 2654435761);
h2 = Math.imul(h2 ^ ch, 1597334677);
}
h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(12, '0').slice(-12);
}
function fallbackGrokNativeClick(onSuccess) {
let directBtn = Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
const aria = (b.getAttribute('aria-label') || '').trim().toLowerCase();
return aria === 'download';
});
if (directBtn) {
triggerClick(directBtn, 'Grok Direct Download (Fallback)');
if (onSuccess) onSuccess();
return;
}
const dotsBtn = findGrok3DotsMenuButton();
if (dotsBtn) {
triggerClick(dotsBtn, 'Post actions (for Fallback Download)');
retryAction((attempt) => {
const innerDl = Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
const aria = (b.getAttribute('aria-label') || '').trim().toLowerCase();
return aria === 'download';
});
if (innerDl) {
triggerClick(innerDl, 'Grok Download from 3-dots (Fallback)');
if (onSuccess) onSuccess();
return true;
}
return false;
}, [100, 300, 500]);
}
}
function grokGetViewerVideos() {
return Array.from(document.querySelectorAll('video')).filter(v =>
v.isConnected && !v.closest(GROK_FILMSTRIP_SEL) && !v.closest('#mossad-widget, [id^="mossad-"]'));
}
function grokIsForeignVideo(v) {
const uuid = grokExtractUuid(location.pathname);
if (!uuid || !v) return false;
const src = (v.currentSrc || v.src || '').toLowerCase();
const m = src.match(/(?:generated|post)\/([a-f0-9-]{36})/);
return !!(m && m[1] !== uuid);
}
function grokPickBestVideo(videos) {
if (!videos || !videos.length) return null;
if (videos.length === 1) return videos[0];
const uuid = grokExtractUuid(location.pathname);
let best = null, bestScore = -1;
for (const v of videos) {
const src = (v.currentSrc || v.src || '').toLowerCase();
let area = 0;
try {
const r = v.getBoundingClientRect();
const vh = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0));
const vw = Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0));
area = vh * vw;
} catch (e) {}
let score = 0;
if (v.closest && v.closest('div[role="dialog"], [aria-modal="true"]') && _grokIsVisibleEl(v)) score += 20;
if (uuid && src.includes(uuid)) score += 8;
else if (grokIsForeignVideo(v)) score -= 8;
if (!v.paused && !v.ended) score += 4;
if (v.readyState >= 2) score += 1;
if (area > 0) score += 2 + _grokCenterProximityBonus(v) * 2;
score += Math.min(1, area / Math.max(1, window.innerWidth * window.innerHeight));
if (score > bestScore) { best = v; bestScore = score; }
}
return best;
}
function grokFindMainImage() {
const uuid = grokExtractUuid(location.pathname);
let best = null, bestScore = 0;
for (const img of document.querySelectorAll('img')) {
if (img.closest(GROK_FILMSTRIP_SEL) || img.closest('#mossad-widget, [id^="mossad-"]')) continue;
const src = (img.currentSrc || img.src || '').toLowerCase();
if (!src) continue;
if (/avatar|profile|pfp|icon|logo|favicon/.test(src)) continue;
const w = img.naturalWidth || img.width || 0;
const h = img.naturalHeight || img.height || 0;
let score = 0;
if (uuid && src.includes(uuid)) score += 10;
if (/assets\.grok\.com|imagine-public|share-images|\/generated\//.test(src)) score += 5;
if (w >= 150 && h >= 150) score += 3;
if (score < 3) continue;
if (score > bestScore) { best = img; bestScore = score; }
}
return best;
}
function grokDetectSlideMedia(staleSrc = '') {
const vids = grokGetViewerVideos();
let video = null, staleVideo = null;
const isOld = (v) => {
const src = v.currentSrc || v.src || '';
if (staleSrc && src && src === staleSrc) return true;
return grokIsForeignVideo(v);
};
const fresh = [];
for (const v of vids) {
if (isOld(v)) { staleVideo = staleVideo || v; continue; }
fresh.push(v);
}
video = fresh.length > 1 ? grokPickBestVideo(fresh) : (fresh[0] || null);
let soundBtn = null;
try { soundBtn = findGrokSoundToggleButton({ includeHidden: true }); } catch (e) {}
const imageBtn = Array.from(document.querySelectorAll('button, [role="button"], [role="menuitem"]')).some(el => {
if (el.closest('#mossad-widget, [id^="mossad-"]')) return false;
const t = (el.textContent || '').trim();
const a = (el.getAttribute('aria-label') || '').trim();
return t === 'Удалить изображение' || t === 'Delete image' || a === 'Удалить изображение' || a === 'Delete image';
});
let settled = document.readyState === 'complete';
if (settled) {
try {
const ss = JSON.parse(_gSS.getItem(GALLERY_SS_KEY) || '{}');
const cur = grokExtractUuid(location.pathname);
if (ss.active && ss.targetUuid && cur && cur !== String(ss.targetUuid).toLowerCase()) settled = false;
} catch (e) {}
}
let makeVideoBtn = null;
try {
makeVideoBtn = Array.from(document.querySelectorAll('button, [role="button"], a')).find(el =>
!el.closest(GROK_FILMSTRIP_SEL) && !el.closest('#mossad-widget, [id^="mossad-"]') &&
GROK_MAKE_VIDEO_RE.test([el.getAttribute('aria-label'), el.getAttribute('title'), el.textContent].map(x => x || '').join(' '))) || null;
} catch (e) {}
return { video, staleVideo, soundBtn, mainImg: grokFindMainImage(), imageBtn, makeVideoBtn, settled };
}
if (rootDomain === 'grok.com' && typeof document !== 'undefined') {
const _syncEv = (e) => {
const v = e && e.target;
if (!v || v.tagName !== 'VIDEO') return;
if (typeof slideshowActive !== 'undefined' && slideshowActive) return;
const src = v.currentSrc || v.src || '';
if (e.type === 'play' || e.type === 'loadeddata') {
if (v._mossadStandaloneSrc !== src || (v._mossadStandaloneDone && v.currentTime < 0.5)) {
v._mossadStandaloneLoops = 0;
v._mossadStandaloneDone = false;
v._mossadStandaloneSrc = src;
}
}
};
document.addEventListener('play', _syncEv, true);
document.addEventListener('loadeddata', _syncEv, true);
document.addEventListener('ended', (e) => {
const v = e && e.target;
if (!v || v.tagName !== 'VIDEO') return;
if (typeof slideshowActive !== 'undefined' && slideshowActive) return;
if (v._mossadUserPaused) return;
if (typeof mossadGetLoopSingle === 'function' && mossadGetLoopSingle()) return;
const needLoops = Math.max(1, parseInt(config && config.videoLoops, 10) || 1);
if (needLoops > 1) {
const src = v.currentSrc || v.src || '';
if (v._mossadStandaloneSrc !== src) {
v._mossadStandaloneSrc = src;
v._mossadStandaloneLoops = 0;
}
v._mossadStandaloneLoops = (v._mossadStandaloneLoops || 0) + 1;
if (v._mossadStandaloneLoops < needLoops) {
v._mossadStandaloneDone = false;
try { v.currentTime = 0; v.play().catch(() => {}); } catch (err) {}
} else {
v._mossadStandaloneDone = true;
}
}
}, true);
}

// ── src/engines/grok/download.js ──
function grokCurrentConvId(postId) {
let convId = '';
try {
const u = new URL(location.href);
convId = u.searchParams.get('conversation') || u.searchParams.get('conv') || '';
} catch(e) {}
if (!convId && postId) {
try {
const raw = sessionStorage.getItem('grok_gallery_collection');
if (raw) {
const data = JSON.parse(raw);
const found = (data.items || []).find(it => it.url && it.url.includes(postId));
if (found && found.convId) convId = found.convId;
}
} catch(e) {}
}
if (!convId && postId) {
const a = document.querySelector(`a[href*="${postId}"][href*="conversation="]`);
if (a) {
try { convId = new URL(a.href, location.origin).searchParams.get('conversation') || ''; } catch(e) {}
}
}
return convId;
}
const GROK_ACCOUNT_SS_FLAG = 'mossad_grok_account_checked';
const _emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
function _grokFindEmailDeep(obj, depth = 0) {
if (!obj || depth > 4) return '';
if (typeof obj === 'string') return '';
if (typeof obj.email === 'string' && _emailRe.test(obj.email)) return obj.email.trim();
for (const k of Object.keys(obj)) {
const v = obj[k];
if (v && typeof v === 'object') { const r = _grokFindEmailDeep(v, depth + 1); if (r) return r; }
}
return '';
}
function grokAccountFromDom() {
return typeof mossadAccountFromDom === 'function' ? mossadAccountFromDom() : '';
}
function grokAccountEmail() {
if (rootDomain !== 'grok.com') return '';
return typeof mossadGetAccount === 'function' ? mossadGetAccount() : '';
}
function grokRefreshAccount(force = false) {
if (rootDomain !== 'grok.com' || typeof fetch !== 'function') return Promise.resolve(grokAccountEmail());
if (!force && sessionStorage.getItem(GROK_ACCOUNT_SS_FLAG)) return Promise.resolve(grokAccountEmail());
try { sessionStorage.setItem(GROK_ACCOUNT_SS_FLAG, '1'); } catch (e) {}
return fetch('/rest/user', { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
.then(r => r.ok ? r.json() : null)
.then(j => {
const email = _grokFindEmailDeep(j);
if (email && typeof mossadSetAccount === 'function') mossadSetAccount(email);
return email || grokAccountEmail();
})
.catch(() => grokAccountEmail());
}
window.grokRefreshAccount = grokRefreshAccount;
if (rootDomain === 'grok.com') {
setTimeout(() => {
if (!grokAccountEmail()) grokRefreshAccount(false);
}, 4000);
}
function grokDeriveIdFromMediaUrl(url) {
if (!url || typeof url !== 'string') return '';
const genM = url.match(/\/(?:generated|post)\/([a-f0-9-]{36})/i);
if (genM) return genM[1];
const uuids = url.match(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi);
if (uuids && uuids.length > 0) return uuids[uuids.length - 1];
if (!url.startsWith('blob:') && !url.startsWith('data:') && typeof mossadHashString12 === 'function') {
const cleaned = typeof cleanMediaUrl === 'function' ? cleanMediaUrl(url) : url.split('?')[0];
return mossadHashString12(cleaned);
}
return '';
}
function grokFilenameContext(media) {
let postId = (location.pathname.match(/\/imagine\/post\/([^/?#]+)/) || [])[1] || '';
if (!postId && media && media.postId) postId = media.postId;
if (!postId && media && media.url) postId = grokDeriveIdFromMediaUrl(media.url);
const hasVid = media ? (media.type === 'video') : (getActiveVideo() !== null);
let prompt = '';
try { prompt = getGrokCurrentPrompt() || ''; } catch (e) {}
const srcname = (media && media.url && typeof mossadExtractUrlFilenameStem === 'function')
? mossadExtractUrlFilenameStem(media.url)
: '';
const inLib = (typeof isGrokLibraryPage === 'function' && isGrokLibraryPage());
return {
postId,
convId: grokCurrentConvId(postId),
type: hasVid ? 'video' : 'photo',
ext: media ? media.ext : (hasVid ? 'mp4' : 'jpg'),
authorName: 'grok',
title: inLib ? 'Library - Grok' : 'Imagine - Grok',
desc: prompt,
srcname,
account: grokAccountEmail(),
};
}
function triggerGrokDownload(bypassDuplicateCheck = false, duplicateRecord = null, onDoneCallback = null) {
if (rootDomain !== 'grok.com') return false;
const onPost = isGrokPostPage();
const onLib = (typeof isGrokLibraryPage === 'function' && isGrokLibraryPage());
const isNewMode = (typeof grokEffectiveUiMode === 'function' && grokEffectiveUiMode() === 'new');
if (!onPost && !onLib && !isNewMode) return false;
const media = getGrokMedia();
if (!onPost && !media) {
if (onLib) {
showToast('❌ Медиа не найдено', true);
if (onDoneCallback) onDoneCallback();
return true;
}
return false;
}
blurActiveInput();
if (typeof mossadEnsureAccountForDownload === 'function' && !mossadGetAccount() && !mossadIsAccountSkipped()) {
mossadEnsureAccountForDownload().then(ok => {
if (ok) triggerGrokDownload(bypassDuplicateCheck, duplicateRecord, onDoneCallback);
else if (onDoneCallback) onDoneCallback();
});
return true;
}
if (config && config.checkHistory === false) {
bypassDuplicateCheck = true;
}
const fctxPre = grokFilenameContext(media);
const currentPostUrl = (media && media.postUrl) || location.href;
const currentPostId = fctxPre.postId || '';
const currentConvId = fctxPre.convId || '';
const hasVid = media ? (media.type === 'video') : (getActiveVideo() !== null);
const currentMediaType = hasVid ? 'video' : 'photo';
const lockedMediaUrl = media ? media.url : null;
if (!bypassDuplicateCheck && !isDuplicateConfirmed(currentPostUrl) && !isDuplicateConfirmed(lockedMediaUrl)) {
checkFileInHistory(null, lockedMediaUrl, currentPostUrl, currentMediaType).then(record => {
if (record && record.deletedOnDisk) {
showToast(`🗑 Скачивался (${record.date || 'ранее'}), но удалён с диска — качаю заново`, false, 3500);
triggerGrokDownload(true, null, onDoneCallback);
} else if (record) {
const onTimeout = () => {
if (!config.allowDuplicates) {
const act = mossadPdAction();
if (act === 'upns' || act === 'always') {
performPostDownloadAction();
}
}
};
showDuplicateDownloadNotice(record, () => triggerGrokDownload(true, record, onDoneCallback), currentPostUrl, lockedMediaUrl, onTimeout);
} else {
triggerGrokDownload(true, null, onDoneCallback);
}
});
return true;
}
const prompt = getGrokCurrentPrompt();
const model = getGrokCurrentModel();
const promptHash = computeGrokPromptHash(prompt);
if (prompt) {
sendPromptToVault(prompt, model, 'grok.com', currentPostUrl);
}
const shortId = currentPostId ? currentPostId.slice(0, 8) : String(Date.now()).slice(-8);
const shortId4 = currentPostId ? currentPostId.slice(0, 4) : '';
const shortConv4 = currentConvId ? currentConvId.slice(0, 4) : '';
const ext2 = media ? media.ext : (hasVid ? 'mp4' : 'jpg');
const pendingConfirm = (typeof getPendingDuplicateInfo === 'function') ? getPendingDuplicateInfo() : null;
const currentDup = duplicateRecord || (pendingConfirm && pendingConfirm.record ? pendingConfirm.record : null);
const dupInfo = currentDup ? (typeof findOriginalRecordInfo === 'function' ? findOriginalRecordInfo(currentDup) : null) : null;
const isDup = Boolean(currentDup && (currentDup.filename || currentDup.rootFilename));
const rootBase = dupInfo ? dupInfo.rootBase : (isDup ? (currentDup.rootFilename || extractRootFilename(currentDup.filename)) : '');
const dupNum = dupInfo ? (dupInfo.count || 1) : 1;
const dblSuffix = isDup ? ` DBL${dupNum}` : '';
const siteCount = (typeof mossadIncSiteDlCount === 'function') ? mossadIncSiteDlCount('grok.com') : 1;
const defaultPrefix = shortConv4 ? `${shortConv4}-${shortId4 || shortId}` : (shortId || 'media');
const accSuffix = fctxPre.account ? `~${typeof mossadSafeNamePart === 'function' ? mossadSafeNamePart(fctxPre.account) : fctxPre.account}` : '';
let defaultBase = `${defaultPrefix}-grok${accSuffix}`;
if (isDup) {
defaultBase = (typeof formatDblMark === 'function')
? formatDblMark(defaultBase, dblSuffix, rootBase, dupNum, config.dblPosition || 'end')
: `${defaultBase}${dblSuffix}`;
}
let grokFilename = `${defaultBase}.${ext2}`;
if (config.filenameTemplateEnabled) {
const vars = buildFilenameVars(Object.assign(grokFilenameContext(media), { dblSuffix, rootBase, siteCount, dupNum }));
grokFilename = renderFilenameTemplate(config.filenameTemplate, vars, isDup, dblSuffix, ext2);
}
let postActionTriggered = false;
const triggerImmediatePostAction = () => {
if (postActionTriggered) return;
const act = mossadPdAction();
if (act === 'upns' || act === 'always') {
postActionTriggered = true;
performPostDownloadAction();
}
};
const onDownloadFinalized = () => {
if (!postActionTriggered) {
postActionTriggered = true;
performPostDownloadAction();
}
if (onDoneCallback) onDoneCallback();
};
if (media && media.url) {
showToast(`⏳ Загрузка: ${grokFilename}...`);
try { mossadBeep('start'); } catch (e) {}
const isBlobUrl = media.url.startsWith('blob:');
const handleBlobResponse = async (rawBlob) => {
try {
showToast('⏳ Запись метаданных...');
const enrichedBlob = await injectGrokMetadataToBlob(rawBlob, prompt, currentPostUrl, model, promptHash);
saveBlobToDisk(enrichedBlob, grokFilename, media.url, currentPostUrl, rawBlob);
onDownloadFinalized();
} catch (err) {
console.error('[MOSSAD] Metadata injection failed, saving raw blob:', err);
saveBlobToDisk(rawBlob, grokFilename, media.url, currentPostUrl, rawBlob);
onDownloadFinalized();
}
};
const finalizeFallback = () => {
console.warn('[MOSSAD] Media fetch failed, using native Grok download button fallback');
fallbackGrokNativeClick(onDownloadFinalized);
};
if (isBlobUrl) {
fetch(media.url)
.then(res => {
if (!res.ok) throw new Error('HTTP ' + res.status);
return res.blob();
})
.then(handleBlobResponse)
.catch(finalizeFallback);
triggerImmediatePostAction();
return true;
}
if (typeof GM_xmlhttpRequest === 'function') {
GM_xmlhttpRequest({
method: 'GET',
url: media.url,
responseType: 'blob',
onprogress: (p) => {
if (p.total > 0) {
const pct = Math.round((p.loaded / p.total) * 100);
showToast(`⏳ Скачивание: ${pct}%`);
}
},
onload: (res) => {
if (res.status === 200 && res.response) {
handleBlobResponse(res.response);
} else {
finalizeFallback();
}
},
onerror: () => finalizeFallback()
});
triggerImmediatePostAction();
} else {
fetch(media.url)
.then(res => {
if (!res.ok) throw new Error('HTTP ' + res.status);
return res.blob();
})
.then(handleBlobResponse)
.catch(finalizeFallback);
triggerImmediatePostAction();
}
return true;
}
try { mossadBeep('start'); } catch (e) {}
fallbackGrokNativeClick(onDownloadFinalized);
triggerImmediatePostAction();
return true;
}
if (rootDomain === 'grok.com' && typeof document !== 'undefined') {
document.addEventListener('keydown', function handleGrokPromptSubmit(e) {
if (e.key === 'Enter' && !e.shiftKey) {
const ta = document.querySelector('textarea, div[contenteditable="true"]');
if (ta && (ta === e.target || ta.contains(e.target))) {
const txt = (ta.value !== undefined ? ta.value : (ta.innerText || ta.textContent || '')).trim();
if (txt && txt.length > 2) {
const model = getGrokCurrentModel();
sendPromptToVault(txt, model, 'grok.com', location.href);
}
}
}
}, true);
}

// ── src/engines/grok/filmstrip.js ──
function grokExtractUuid(urlOrStr) {
if (!urlOrStr) return '';
const m = urlOrStr.match(/(?:post|generated)\/([a-f0-9-]{36})/i);
return m ? m[1].toLowerCase() : '';
}
function grokGetFilmstripItems() {
return Array.from(document.querySelectorAll('[data-filmstrip-item="true"], button[aria-label*="Thumbnail"], button[aria-label*="thumbnail"]'));
}
function grokFindFilmstripItemByUuid(uuid) {
if (!uuid) return null;
const items = grokGetFilmstripItems();
if (items.length === 0) return null;
const cleanUuid = uuid.toLowerCase();
return items.find(btn => {
const img = btn.querySelector('img, video, source');
if (img && img.src && img.src.toLowerCase().includes(cleanUuid)) return true;
const aria = (btn.getAttribute('aria-label') || '').toLowerCase();
if (aria.includes(cleanUuid)) return true;
const dataId = (btn.dataset.id || btn.dataset.uuid || '').toLowerCase();
if (dataId && dataId.includes(cleanUuid)) return true;
return false;
}) || null;
}
function grokGetActiveFilmstripIndex() {
const items = grokGetFilmstripItems();
if (items.length === 0) return -1;
const activeByClass = items.findIndex(btn => {
if (btn.getAttribute('aria-selected') === 'true') return true;
const cls = btn.className || '';
const tokens = cls.split(/\s+/);
return tokens.some(t => /^(ring-white|border-white|ring-2|ring-4|active)$/i.test(t));
});
if (activeByClass !== -1) return activeByClass;
const curUuid = grokExtractUuid(location.pathname);
if (curUuid) {
const activeByMatch = items.findIndex(btn => {
const imgSrc = btn.querySelector('img, video, source')?.src || '';
const genMatch = imgSrc.match(/generated\/([a-f0-9-]+)\//)?.[1];
if (genMatch && curUuid.includes(genMatch.toLowerCase())) return true;
if (imgSrc.toLowerCase().includes(curUuid)) return true;
const dataId = (btn.dataset.id || btn.dataset.uuid || '').toLowerCase();
if (dataId && dataId.includes(curUuid)) return true;
return false;
});
if (activeByMatch !== -1) return activeByMatch;
}
return -1;
}
function grokStepFilmstrip(isNext = true) {
const items = grokGetFilmstripItems();
if (items.length <= 1) return false;
const curIdx = grokGetActiveFilmstripIndex();
const safeCurIdx = curIdx !== -1 ? curIdx : 0;
const loop = !!config.loopFeed;
let nextIdx;
let reachedEnd = false;
if (isNext) {
if (safeCurIdx + 1 < items.length) {
nextIdx = safeCurIdx + 1;
} else {
reachedEnd = true;
if (loop) {
nextIdx = 0;
} else {
return 'end';
}
}
} else {
if (safeCurIdx > 0) {
nextIdx = safeCurIdx - 1;
} else {
reachedEnd = true;
if (loop) {
nextIdx = items.length - 1;
} else {
return 'end';
}
}
}
if (nextIdx >= 0 && nextIdx < items.length) {
if (reachedEnd && loop && typeof window.resetSlideTrackingState === 'function') window.resetSlideTrackingState('wrap-filmstrip');
items[nextIdx].click();
if (reachedEnd && loop) {
showToast('🔄 Конец киноплёнки: повтор (R)...');
}
setTimeout(() => {
grokHighlightActivePlaylistItem();
}, 120);
return true;
}
return false;
}

// ── src/engines/grok/navigation.js ──
function _grokScrollTopSmooth() {
window.scrollTo({ top: 0, behavior: 'smooth' });
if (document.documentElement) document.documentElement.scrollTo({ top: 0, behavior: 'smooth' });
if (document.body) document.body.scrollTo({ top: 0, behavior: 'smooth' });
const scrollables = document.querySelectorAll('main, [role="main"], [data-scroll-container], div[class*="overflow-y"]');
scrollables.forEach(el => {
if (el.scrollTop > 0) el.scrollTo({ top: 0, behavior: 'smooth' });
});
}
function grokNavigateToLibrary() {
if (typeof isGrokLibraryPage === 'function' && isGrokLibraryPage()) {
_grokScrollTopSmooth();
showToast('🔝 В начало Library Grok');
return;
}
showToast('📂 Переход в Library Grok...');
const libLink = Array.from(document.querySelectorAll('a[href="/library"], a[href^="/library"]'))
.find(a => !a.closest || !a.closest('[id^="mossad"]'));
if (libLink) {
try {
libLink.click();
setTimeout(() => {
if (typeof isGrokLibraryPage === 'function' && !isGrokLibraryPage()) {
window.location.href = 'https://grok.com/library';
}
}, 250);
return;
} catch (e) {}
}
window.location.href = 'https://grok.com/library';
}
window.grokNavigateToLibrary = grokNavigateToLibrary;
function grokNavigateToSaved() {
const mode = (typeof grokEffectiveUiMode === 'function') ? grokEffectiveUiMode() : 'old';
if (mode === 'new') {
grokNavigateToLibrary();
return;
}
if (isGrokSavedPage()) {
_grokScrollTopSmooth();
showToast('🔝 В начало Saved Grok');
return;
}
showToast('📂 Переход в Saved Grok...');
const savedLink = Array.from(document.querySelectorAll('a[href="/imagine/saved"], a[href*="/imagine/saved"]'))
.find(a => !a.closest || !a.closest('[id^="mossad"]'));
if (savedLink) {
try {
savedLink.click();
setTimeout(() => {
if (!isGrokSavedPage()) {
window.location.href = 'https://grok.com/imagine/saved';
}
}, 250);
return;
} catch(e) {}
}
window.location.href = 'https://grok.com/imagine/saved';
}
window.grokNavigateToSaved = grokNavigateToSaved;

// ── src/engines/grok/delete.js ──
function getGrokNeighborPostUrl(dirOverride = null, isDelete = false) {
const cards = Array.from(document.querySelectorAll('a[href*="/imagine/post/"]'));
const currentIdMatch = location.pathname.match(/\/imagine\/post\/([^/?#]+)/);
const currentId = currentIdMatch ? currentIdMatch[1] : null;
const dirs = config.slideshowDirections;
const dir = dirOverride || ((dirs && dirs.length) ? dirs[0] : 'down');
const isFwd = (dir === 'down' || dir === 'right');
const loop = !!config.loopFeed;
if (cards.length > 0 && currentId) {
const urls = cards.map(c => c.href || c.getAttribute('href') || '').filter(Boolean);
const seen = new Map();
for (const u of urls) {
const m = u.match(/\/imagine\/post\/([^/?#]+)/);
if (m && !seen.has(m[1])) seen.set(m[1], u);
}
const unique = Array.from(seen.keys());
const idx = unique.indexOf(currentId);
let targetId = null;
let wrapped = false;
if (isFwd) {
if (idx >= 0 && idx < unique.length - 1) {
targetId = unique[idx + 1];
} else if (loop && unique.length > 0) {
targetId = unique[0];
wrapped = true;
} else if (isDelete && !loop && idx > 0) {
targetId = unique[idx - 1];
}
} else {
if (idx > 0) {
targetId = unique[idx - 1];
} else if (loop && unique.length > 0) {
targetId = unique[unique.length - 1];
wrapped = true;
} else if (isDelete && !loop && idx < unique.length - 1) {
targetId = unique[idx + 1];
}
}
if (wrapped && targetId && typeof window.resetSlideTrackingState === 'function') window.resetSlideTrackingState('wrap-neighbor');
if (targetId && seen.get(targetId)) return seen.get(targetId);
}
try {
const raw = _gSS.getItem(GALLERY_COLLECTION_KEY);
if (raw && currentId) {
const items = (JSON.parse(raw).items || []).map(i => i.url || i);
const idx = items.findIndex(u => u.includes(currentId));
if (idx !== -1) {
let nextIdx = -1;
if (isFwd) {
if (idx + 1 < items.length) {
nextIdx = idx + 1;
} else if (loop) {
nextIdx = 0;
} else if (isDelete && !loop && idx > 0) {
nextIdx = idx - 1;
}
} else {
if (idx > 0) {
nextIdx = idx - 1;
} else if (loop) {
nextIdx = items.length - 1;
} else if (isDelete && !loop && idx + 1 < items.length) {
nextIdx = idx + 1;
}
}
if (nextIdx !== -1 && items[nextIdx]) return items[nextIdx];
}
}
} catch (e) {}
return null;
}
const GROK_DIALOG_SELECTOR = '[role="alertdialog"], [role="dialog"], [aria-modal="true"]';
const GROK_CANCEL_WORDS = ['отмена', 'отменить', 'cancel', 'закрыть', 'close', 'нет', 'no'];
const GROK_CONFIRM_RE = /удалить|delete|подтвердить|confirm/;
const GROK_CONFIRM_EXACT = ['да', 'yes', 'ok', 'ок'];
const GROK_CONFIRM_PRIORITY = [
'delete video', 'delete image', 'delete post', 'delete',
'удалить видео', 'удалить изображение', 'удалить пост', 'удалить'
];
function _btnLabel(btn) {
const aria = (btn.getAttribute('aria-label') || '').trim().toLowerCase();
const txt = (btn.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
return { aria, txt };
}
function grokDeleteClickOnce(el, label) {
if (!el) return;
['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(type => {
try { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, buttons: 1 })); } catch(e) {}
});
try { el.click(); } catch(e) {}
mossadDebug('delete', `клик: ${label}`, { text: (el.textContent || '').trim().slice(0, 40), aria: el.getAttribute('aria-label') || '' });
}
function _isVisibleEl(el) {
return !!el && el.isConnected && !(el.offsetWidth === 0 && el.offsetHeight === 0 &&
(!el.getClientRects || !el.getClientRects().length));
}
function listGrokDialogs() {
return Array.from(document.querySelectorAll(GROK_DIALOG_SELECTOR))
.filter(d => _isVisibleEl(d) && !(d.id || '').startsWith('mossad-') && !d.closest('[id^="mossad-"]'));
}
function isGrokConfirmButton(btn, excludeBtn = null) {
if (!btn || btn === excludeBtn) return false;
const label = ((btn.getAttribute('aria-label') || '') + ' ' + (btn.textContent || '')).trim().toLowerCase();
if (!label) return false;
if (GROK_CANCEL_WORDS.some(w => label === w || label.startsWith(w + ' '))) return false;
return GROK_CONFIRM_RE.test(label) || GROK_CONFIRM_EXACT.includes(label);
}
function findGrokConfirmButtonIn(dialog, excludeBtn = null) {
if (!dialog || !dialog.isConnected) return null;
const btns = Array.from(dialog.querySelectorAll('button, [role="button"]'))
.filter(b => _isVisibleEl(b) && b !== excludeBtn && !b.disabled);
for (const want of GROK_CONFIRM_PRIORITY) {
const exact = btns.find(b => { const l = _btnLabel(b); return l.txt === want || l.aria === want; });
if (exact && isGrokConfirmButton(exact, excludeBtn)) return exact;
}
return btns.find(b => isGrokConfirmButton(b, excludeBtn)) || null;
}
function findGrokConfirmDialog(preDialogs, excludeBtn = null) {
const fresh = listGrokDialogs().filter(d => !preDialogs.has(d) && findGrokConfirmButtonIn(d, excludeBtn));
if (fresh.length) return fresh[fresh.length - 1];
const alerts = listGrokDialogs().filter(d => d.getAttribute('role') === 'alertdialog' && findGrokConfirmButtonIn(d, excludeBtn));
return alerts.length ? alerts[alerts.length - 1] : null;
}
function isGrokDialogOpen(dialog) {
return _isVisibleEl(dialog) && dialog.getAttribute('data-state') !== 'closed';
}
let _grokDeleteInProgress = false;
async function runSmartDelete() {
if (rootDomain !== 'grok.com' || !isGrokPostPage()) return;
if (_grokDeleteInProgress) return;
_grokDeleteInProgress = true;
try {
blurActiveInput();
const initialUrl = location.href;
mossadDebug('delete', 'старт удаления', { holdpost: !!config.deleteHoldpost, autoconfirm: !!config.deleteAutoconfirm });
let finalTargetUrl = null;
let targetFilmstripBtn = null;
let targetFilmstripUuid = null;
if (config.deleteHoldpost) {
const items = grokGetFilmstripItems();
if (items.length > 1) {
const currentIdx = items.findIndex(btn =>
btn.className.includes('ring-white') ||
location.pathname.includes(btn.querySelector('img')?.src.match(/generated\/([a-f0-9-]+)\//)?.[1] || '---')
);
const safeCurIdx = currentIdx !== -1 ? currentIdx : (grokGetActiveFilmstripIndex());
const dirs = config.slideshowDirections;
const dPadDir = (dirs && dirs.length) ? dirs[0] : 'down';
const isFwd = (dPadDir === 'down' || dPadDir === 'right');
const loop = !!config.loopFeed;
let nextIdx;
if (isFwd) {
if (safeCurIdx + 1 < items.length) {
nextIdx = safeCurIdx + 1;
} else if (loop) {
nextIdx = 0;
} else {
nextIdx = safeCurIdx > 0 ? safeCurIdx - 1 : 0;
}
} else {
if (safeCurIdx > 0) {
nextIdx = safeCurIdx - 1;
} else if (loop) {
nextIdx = items.length - 1;
} else {
nextIdx = items.length > 1 ? 1 : 0;
}
}
targetFilmstripBtn = items[nextIdx];
const nextImgSrc = targetFilmstripBtn?.querySelector('img, video, source')?.src || '';
const m = nextImgSrc.match(/generated\/([a-f0-9-]+)\//);
targetFilmstripUuid = m ? m[1] : (grokExtractUuid(nextImgSrc));
if (targetFilmstripUuid) {
finalTargetUrl = `/imagine/post/${targetFilmstripUuid}`;
}
mossadDebug('delete', 'hold post: цель по киноплёнке', { from: safeCurIdx + 1, to: nextIdx + 1, uuid: targetFilmstripUuid || '' });
console.log(`[MOSSAD] hold post: DPad=${dPadDir} (${isFwd ? 'вниз' : 'вверх'}), целевой кадр: ${safeCurIdx + 1} -> ${nextIdx + 1} (UUID: ${targetFilmstripUuid || 'н/д'}, loop=${loop})`);
} else {
const dirs = config.slideshowDirections;
const dPadDir = (dirs && dirs.length) ? dirs[0] : 'down';
finalTargetUrl = getGrokNeighborPostUrl(dPadDir, true);
console.log('[MOSSAD] hold post: киноплёнка одиночная/отсутствует, fallback URL соседа:', finalTargetUrl);
mossadDebug('delete', 'hold post: цель — сосед по коллекции/DOM', { url: finalTargetUrl || '' });
}
if (!targetFilmstripBtn && !finalTargetUrl) {
const dirs = config.slideshowDirections;
const dPadDir = (dirs && dirs.length) ? dirs[0] : 'down';
const forwardKey = getArrowKey(dPadDir);
const oppDir = dPadDir === 'up' ? 'down' : (dPadDir === 'down' ? 'up' : (dPadDir === 'left' ? 'right' : 'left'));
const backKey = getArrowKey(oppDir);
showToast('🔍 Фиксация позиции...');
const sendKey = (k) => {
if (typeof sendDpadKeyEvent === 'function') {
sendDpadKeyEvent(k);
} else {
document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
document.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true }));
}
};
sendKey(forwardKey);
const peekStart = Date.now();
while (Date.now() - peekStart < 1500) {
await new Promise(r => setTimeout(r, 40));
if (location.href !== initialUrl && isGrokPostPage()) {
finalTargetUrl = location.href;
break;
}
if (Date.now() - peekStart > 350 && location.href === initialUrl && !finalTargetUrl) {
sendKey(forwardKey);
}
}
if (finalTargetUrl) {
console.log(`[MOSSAD] hold post: найден целевой финишный пост (fallback peek): ${finalTargetUrl}`);
sendKey(backKey);
const backStart = Date.now();
while (Date.now() - backStart < 1500) {
await new Promise(r => setTimeout(r, 40));
if (location.href === initialUrl) break;
if (Date.now() - backStart > 350 && location.href !== initialUrl) {
sendKey(backKey);
}
}
await new Promise(r => setTimeout(r, 250));
}
}
}
const deleteBtnLabels = [
'удалить видео', 'delete video',
'удалить изображение', 'delete image',
'удалить', 'delete'
];
const preDialogs = new Set(listGrokDialogs());
let directDelBtn = findGrokButton(deleteBtnLabels);
let deleteClicked = false;
let clickedDelBtn = null;
mossadDebug('delete', directDelBtn ? 'кнопка удаления найдена' : 'кнопки удаления нет — пробуем меню «⋯»', { preDialogs: preDialogs.size });
if (directDelBtn) {
grokDeleteClickOnce(directDelBtn, 'Delete Button');
clickedDelBtn = directDelBtn;
showToast('✕ Удаление...');
deleteClicked = true;
} else {
const dotsBtn = findGrok3DotsMenuButton();
if (dotsBtn) {
grokDeleteClickOnce(dotsBtn, 'Post actions (for Delete)');
const innerDel = await waitForCondition(() => findGrokButton(deleteBtnLabels), 1500, 100);
if (innerDel) {
grokDeleteClickOnce(innerDel, 'Delete Button (from menu)');
clickedDelBtn = innerDel;
showToast('✕ Удаление...');
deleteClicked = true;
}
}
}
if (!deleteClicked) {
mossadDebug('delete', 'СТОП: кнопка удаления не найдена');
showToast('⚠️ Кнопка удаления не найдена', true);
return;
}
const filmstripCountBefore = grokGetFilmstripItems().length;
const confirmDialog = await waitForCondition(
() => findGrokConfirmDialog(preDialogs, clickedDelBtn), 3000, 50);
mossadDebug('delete', confirmDialog ? 'диалог подтверждения найден' : 'диалог подтверждения НЕ появился за 3 с', confirmDialog ? {
role: confirmDialog.getAttribute('role') || '',
btn: ((findGrokConfirmButtonIn(confirmDialog, clickedDelBtn) || {}).textContent || '').trim().slice(0, 30)
} : undefined);
let deleteConfirmed = false;
if (!confirmDialog) {
const removed = await waitForCondition(() =>
location.href !== initialUrl ||
(filmstripCountBefore > 1 && grokGetFilmstripItems().length < filmstripCountBefore), 2000, 100);
if (removed) {
deleteConfirmed = true;
mossadDebug('delete', 'удалено без диалога (есть признаки удаления)');
} else {
console.warn('[MOSSAD] Delete: диалог подтверждения не найден, переход отменён');
showToast('⚠️ Диалог подтверждения не найден — переход отменён', true);
}
} else {
let userChoice = null;
const onDialogClick = (ev) => {
const b = ev.target && ev.target.closest && ev.target.closest('button, [role="button"]');
if (!b || !confirmDialog.contains(b)) return;
userChoice = isGrokConfirmButton(b, clickedDelBtn) ? 'confirm' : 'cancel';
};
const onDialogKey = (ev) => {
if (ev.key === 'Escape') userChoice = 'cancel';
if (ev.key === 'Enter' && document.activeElement && confirmDialog.contains(document.activeElement) &&
isGrokConfirmButton(document.activeElement, clickedDelBtn)) userChoice = 'confirm';
};
document.addEventListener('click', onDialogClick, true);
document.addEventListener('keydown', onDialogKey, true);
const isClosed = () => !isGrokDialogOpen(confirmDialog);
try {
if (config.deleteAutoconfirm) {
const confirmBtn = await waitForCondition(
() => findGrokConfirmButtonIn(confirmDialog, clickedDelBtn), 2000, 50);
if (confirmBtn) {
await new Promise(r => setTimeout(r, 120));
grokDeleteClickOnce(confirmBtn, 'Confirm Delete');
console.log('[MOSSAD] Delete: подтверждение нажато, ждём закрытия диалога');
if (await waitForCondition(isClosed, 5000, 50)) deleteConfirmed = true;
if (!deleteConfirmed && !isClosed()) {
mossadDebug('delete', 'диалог не закрылся за 5 с — повторное подтверждение');
const again = findGrokConfirmButtonIn(confirmDialog, clickedDelBtn);
if (again) {
try { again.focus({ preventScroll: true }); } catch(e) {}
grokDeleteClickOnce(again, 'Confirm Delete (retry)');
if (await waitForCondition(isClosed, 3000, 50)) deleteConfirmed = true;
}
}
mossadDebug('delete', deleteConfirmed ? 'подтверждено, диалог закрыт' : 'автоподтверждение не удалось');
} else {
mossadDebug('delete', 'кнопка подтверждения в диалоге не найдена');
}
if (!deleteConfirmed && !isClosed()) {
showToast('⚠️ Не удалось подтвердить автоматически — подтвердите вручную', true);
}
} else {
const focusConfirm = () => {
if (isClosed() || userChoice) return;
const b = findGrokConfirmButtonIn(confirmDialog, clickedDelBtn);
if (b && document.activeElement !== b) {
try { b.focus({ preventScroll: true }); } catch(e) {}
}
};
focusConfirm();
[60, 200, 450].forEach(ms => setTimeout(focusConfirm, ms));
mossadDebug('delete', 'ручной режим: фокус на кнопке подтверждения (Enter = удалить)');
showToast('🗑 Enter — удалить, Esc — отмена');
}
if (!deleteConfirmed && !isClosed()) {
await waitForCondition(isClosed, 60000, 100);
deleteConfirmed = isClosed() && userChoice === 'confirm';
mossadDebug('delete', 'ручной режим: диалог закрыт', { userChoice, deleteConfirmed });
if (isClosed() && userChoice !== 'confirm') {
console.log('[MOSSAD] Delete: диалог закрыт без подтверждения — остаёмся на посту');
}
}
} finally {
document.removeEventListener('click', onDialogClick, true);
document.removeEventListener('keydown', onDialogKey, true);
}
}
let grokNavigatedItself = false;
if (deleteConfirmed && config.deleteHoldpost) {
const removedSignal = await waitForCondition(() => {
if (location.href !== initialUrl) return 'url';
if (filmstripCountBefore > 1 && grokGetFilmstripItems().length < filmstripCountBefore) return 'filmstrip';
return null;
}, 4000, 100);
grokNavigatedItself = removedSignal === 'url';
mossadDebug('delete', removedSignal ? `удаление подтверждено признаком: ${removedSignal}` : 'нет явного признака за 4 с (диалог закрыт после подтверждения — продолжаем)', { url: location.pathname });
}
if (config.deleteHoldpost && deleteConfirmed) {
const executeTransition = () => {
if (targetFilmstripBtn) {
console.log('[MOSSAD] hold post: переключаем кадр по киноплёнке (SPA, без перезагрузки)...');
showToast('🎯 Переход к следующему кадру...');
if (targetFilmstripBtn.isConnected && !grokNavigatedItself) {
mossadDebug('delete', 'hold post: клик по целевому кадру');
targetFilmstripBtn.click();
return;
}
if (targetFilmstripUuid) {
const refetched = grokFindFilmstripItemByUuid(targetFilmstripUuid);
if (refetched) {
mossadDebug('delete', 'hold post: клик по целевому кадру (найден заново по UUID)');
refetched.click();
return;
}
}
if (!finalTargetUrl) {
const currentItems = grokGetFilmstripItems();
if (currentItems.length > 0 && !grokNavigatedItself) {
mossadDebug('delete', 'hold post: цель не найдена — первый кадр киноплёнки');
currentItems[0].click();
return;
}
}
}
if (finalTargetUrl) {
const curU = (grokExtractUuid(location.pathname) || '').toLowerCase();
const tgtU = (grokExtractUuid(finalTargetUrl) || '').toLowerCase();
if (curU && tgtU && curU === tgtU) {
mossadDebug('delete', 'hold post: Grok уже открыл целевой пост — переход не нужен');
return;
}
mossadDebug('delete', 'hold post: переход по URL цели', { url: finalTargetUrl });
console.log(`[MOSSAD] hold post: переход на сохранённый URL: ${finalTargetUrl}`);
showToast('🎯 Переход к соседнему посту...');
if (typeof grokSpaNavigate === 'function') {
grokSpaNavigate(finalTargetUrl);
} else {
window.location.href = finalTargetUrl;
}
}
};
await new Promise(r => setTimeout(r, 150));
executeTransition();
} else if (config.deleteHoldpost) {
mossadDebug('delete', 'hold post: переход отменён (удаление не подтверждено)');
}
} finally {
setTimeout(() => {
_grokDeleteInProgress = false;
}, 1200);
}
}

// ── src/engines/grok/collect.js ──
function grokExtractEmail() {
const re = /email[^a-zA-Z0-9]+([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})/;
for (const s of document.querySelectorAll('script')) {
const m = s.textContent.match(re);
if (m) return m[1];
}
try {
const m = document.documentElement.innerHTML.match(re);
if (m) return m[1];
} catch(e) {}
return 'unknown';
}
const GROK_MAKE_VIDEO_RE = /make\s*video/i;
const GROK_RETYPE_DELAY_MS = 500;
const GROK_RETYPE_MAX = 4;
function grokFindMakeVideoButton(root) {
if (!root || !root.querySelectorAll) return null;
const els = root.querySelectorAll('button, [role="button"], a');
for (const el of els) {
if (el.closest('#mossad-widget, [id^="mossad-"]')) continue;
const sig = [el.getAttribute('aria-label'), el.getAttribute('title'), el.textContent].map(x => x || '').join(' ');
if (GROK_MAKE_VIDEO_RE.test(sig)) return el;
}
return null;
}
function grokSavedViewMode() {
const anchors = Array.from(document.querySelectorAll('a[href*="/imagine/post/"]'));
let full = false;
for (const a of anchors) {
const card = a.closest('[role="listitem"], [data-masonry-key]') || a.parentElement;
if (!card) continue;
if (card.querySelector('span.tabular-nums')) return 'compact';
if (!full && (grokFindMakeVideoButton(card) || card.querySelector('video'))) full = true;
}
return full ? 'full' : 'unknown';
}
function grokClassifySavedTile(card, view) {
if (!card) return null;
if (card.querySelector('span.tabular-nums')) return 'video';
if (grokFindMakeVideoButton(card)) return 'photo';
if (card.querySelector('video')) return 'video';
const img = card.querySelector('img');
const rendered = !!(img && (img.currentSrc || img.getAttribute('src')) && img.complete !== false);
if (!rendered) return null;
if (view === 'compact') return 'photo';
if (view === 'full') return 'video';
return null;
}
function grokCollectLinks() {
const seen = new Set();
const items = [];
const view = grokSavedViewMode();
const anchors = Array.from(document.querySelectorAll('a[href*="/imagine/post/"]'));
for (let i = anchors.length - 1; i >= 0; i--) {
const a = anchors[i];
const href = a.getAttribute('href') || '';
if (!href) continue;
const url = href.startsWith('http') ? href : 'https://grok.com' + href;
const baseUrl = stripUrlQuery(url);
if (seen.has(baseUrl)) continue;
seen.add(baseUrl);
const card = a.closest('[role="listitem"], [data-masonry-key]') || a.parentElement;
const type = grokClassifySavedTile(card, view);
let convId = null;
try {
const urlObj = new URL(url, 'https://grok.com');
convId = urlObj.searchParams.get('conversation') || null;
} catch(e) {}
items.push({ url, type, convId });
}
const untyped = items.filter(it => !it.type).length;
mossadDebug('collect', 'типы плиток', { view, total: items.length, untyped });
return items;
}
function grokFillMissingTypes(existingItems, foundItems) {
const byBase = new Map();
foundItems.forEach(it => { if (it.type) byBase.set(normUrlKey(it.url), it.type); });
let fixed = 0;
existingItems.forEach(it => {
if (it.type) return;
const t = byBase.get(normUrlKey(it.url));
if (t) { it.type = t; fixed++; }
});
return fixed;
}
let _retypeTimer = null;
function grokScheduleRetype(attempt = 1) {
if (_retypeTimer) return;
if (attempt > GROK_RETYPE_MAX) return;
_retypeTimer = setTimeout(() => {
_retypeTimer = null;
if (!isGrokSavedPage()) return;
let data;
try { data = JSON.parse(_gSS.getItem(GALLERY_COLLECTION_KEY) || 'null'); } catch(e) { return; }
if (!data || !Array.isArray(data.items)) return;
const before = data.items.filter(it => !it.type).length;
if (!before) return;
const fixed = grokFillMissingTypes(data.items, grokCollectLinks());
const left = before - fixed;
if (fixed) {
_gSS.setItem(GALLERY_COLLECTION_KEY, JSON.stringify(data));
const panel = document.getElementById('mossad-playlist-panel');
if (panel) { panel.remove(); grokTogglePlaylistPanel(true); }
}
mossadDebug('collect', 'перепроверка типов', { attempt, fixed, untyped: left });
if (left > 0) grokScheduleRetype(attempt + 1);
}, GROK_RETYPE_DELAY_MS);
}
function grokTypeCounts(items) {
const videos = items.filter(i => i.type === 'video').length;
const photos = items.filter(i => i.type === 'photo').length;
return { videos, photos, unknown: items.length - videos - photos };
}
function grokSaveCollection(btnEl) {
const foundItems = grokCollectLinks();
grokStartCollectWatch(config.collectWatchSec, 'click');
if (foundItems.length === 0) {
showToast(`⚠️ Ссылки пока не найдены — скролльте ленту, досбор ${config.collectWatchSec || 30} с`, true);
return;
}
let existingData = {};
try {
const raw = _gSS.getItem(GALLERY_COLLECTION_KEY);
if (raw) existingData = JSON.parse(raw);
} catch(e) {}
const existingItems = existingData.items || [];
const seenUrls = new Set();
const mergedItems = [];
for (const it of existingItems) {
const base = normUrlKey(it.url);
if (!seenUrls.has(base)) {
seenUrls.add(base);
mergedItems.push(it);
}
}
let addedCount = 0;
for (const it of foundItems) {
const base = normUrlKey(it.url);
if (!seenUrls.has(base)) {
seenUrls.add(base);
mergedItems.push(it);
addedCount++;
}
}
grokFillMissingTypes(mergedItems, foundItems);
const grpMode = existingData.grpMode || 'seq';
const itemMode = existingData.itemMode || 'fwd';
const date = new Date().toISOString().slice(0, 10);
const { videos, photos, unknown } = grokTypeCounts(mergedItems);
const unkTxt = unknown ? `, ❔${unknown}` : '';
_gSS.setItem(GALLERY_COLLECTION_KEY, JSON.stringify({
date,
items: mergedItems,
grpMode,
itemMode,
...(existingData.preRandom ? { preRandom: existingData.preRandom } : {})
}));
if (btnEl) {
mossadUnlabelEl(btnEl).textContent = String(mergedItems.length);
btnEl.title = `Коллекция (${mergedItems.length}): открыть список`;
btnEl.style.background = '#065f46';
btnEl.style.color = '#e5e7eb';
btnEl.dataset.collectedCount = String(mergedItems.length);
const dlBtn = document.getElementById('mossad-gallery-dl') || document.getElementById('mossad-btn-export-list');
if (dlBtn) dlBtn.style.display = 'inline-block';
}
const playlistPanel = document.getElementById('mossad-playlist-panel');
if (playlistPanel) {
playlistPanel.remove();
grokTogglePlaylistPanel(true);
}
sessionStorage.setItem(GALLERY_COLLECT_ACTIVE_KEY, 'true');
if (addedCount > 0) {
showToast(`✅ Добавлено +${addedCount}! Всего в списке: ${mergedItems.length} (📹${videos}, 🖼${photos}${unkTxt})`);
} else {
showToast(`ℹ️ Новых ссылок нет. В списке: ${mergedItems.length} (📹${videos}, 🖼${photos}${unkTxt})`);
}
mossadDebug('collect', 'сбор: типы', { total: mergedItems.length, videos, photos, untyped: unknown });
if (unknown) grokScheduleRetype(1);
}
function grokAutoCollectNewLinks() {
if (!isGrokSavedPage()) return;
const raw = _gSS.getItem(GALLERY_COLLECTION_KEY);
const watching = grokIsCollectWatching();
if (!raw && !watching) return;
let existingData = {};
if (raw) {
try { existingData = JSON.parse(raw); } catch(e) { return; }
} else {
existingData = { date: new Date().toISOString().slice(0, 10), items: [], grpMode: 'seq', itemMode: 'fwd' };
}
const existingItems = existingData.items || [];
if (!existingItems.length && !watching && !sessionStorage.getItem(GALLERY_COLLECT_ACTIVE_KEY)) return;
const seenUrls = new Set();
existingItems.forEach(it => {
const base = normUrlKey(it.url);
if (base) seenUrls.add(base);
});
const foundItems = grokCollectLinks();
let addedCount = 0;
for (const it of foundItems) {
const base = normUrlKey(it.url);
if (!seenUrls.has(base)) {
seenUrls.add(base);
existingItems.push(it);
addedCount++;
}
}
const typedNow = grokFillMissingTypes(existingItems, foundItems);
if (typedNow && !addedCount && raw) {
existingData.items = existingItems;
_gSS.setItem(GALLERY_COLLECTION_KEY, JSON.stringify(existingData));
}
if (existingItems.some(it => !it.type)) grokScheduleRetype(1);
const btnCollect = document.getElementById('mossad-gallery-collect');
if (addedCount > 0) {
const date = new Date().toISOString().slice(0, 10);
existingData.date = date;
existingData.items = existingItems;
_gSS.setItem(GALLERY_COLLECTION_KEY, JSON.stringify(existingData));
sessionStorage.setItem(GALLERY_COLLECT_ACTIVE_KEY, 'true');
mossadDebug('collect', 'досбор: добавлены ссылки', { added: addedCount, total: existingItems.length });
if (btnCollect) {
mossadUnlabelEl(btnCollect).textContent = String(existingItems.length);
btnCollect.title = `Коллекция (${existingItems.length}): открыть список`;
btnCollect.style.background = '#065f46';
btnCollect.style.color = '#e5e7eb';
btnCollect.dataset.collectedCount = String(existingItems.length);
const dlBtn = document.getElementById('mossad-gallery-dl') || document.getElementById('mossad-btn-export-list');
if (dlBtn) dlBtn.style.display = 'inline-block';
}
const playlistPanel = document.getElementById('mossad-playlist-panel');
if (playlistPanel) {
playlistPanel.remove();
grokTogglePlaylistPanel(true);
}
} else if (btnCollect && existingItems.length > 0) {
mossadUnlabelEl(btnCollect).textContent = String(existingItems.length);
btnCollect.title = `Коллекция (${existingItems.length}): открыть список`;
btnCollect.style.background = '#065f46';
btnCollect.style.color = '#e5e7eb';
btnCollect.dataset.collectedCount = String(existingItems.length);
}
}
const _collectWatch = { until: 0, observer: null, tickId: null, debounce: null, source: '' };
function grokIsCollectWatching() {
return !!_collectWatch.observer && Date.now() < _collectWatch.until;
}
function _collectWatchTrigger() {
if (!isGrokSavedPage()) return;
if (_collectWatch.debounce) clearTimeout(_collectWatch.debounce);
_collectWatch.debounce = setTimeout(() => {
_collectWatch.debounce = null;
grokAutoCollectNewLinks();
}, 300);
}
function _collectWatchIndicator(secLeft) {
const btn = document.getElementById('mossad-gallery-collect');
let ind = document.getElementById('mossad-collect-watch');
if (secLeft <= 0 || !btn) { if (ind) ind.remove(); return; }
if (!ind) {
ind = document.createElement('span');
ind.id = 'mossad-collect-watch';
ind.title = 'Досбор новых ссылок при скролле (клик — остановить)';
ind.style.cssText = 'font-size:10px;color:#6ee7b7;padding:0 3px;cursor:pointer;white-space:nowrap;font-variant-numeric:tabular-nums;';
ind.onclick = (e) => { e.stopPropagation(); grokStopCollectWatch('user'); };
btn.insertAdjacentElement('afterend', ind);
}
ind.textContent = `👁${secLeft}с`;
}
function _isAnySlideshowRunning() {
try {
if (window._mossadGalleryActive) return true;
if (typeof slideshowActive !== 'undefined' && slideshowActive) return true;
} catch(e) {}
return false;
}
function grokStartCollectWatch(sec, source = 'click') {
if (rootDomain !== 'grok.com' || !isGrokSavedPage()) return false;
const dur = Math.max(5, Math.min(600, Number(sec || config.collectWatchSec || 30)));
_collectWatch.until = Date.now() + dur * 1000;
_collectWatch.source = source;
mossadDebug('collect', 'окно досбора открыто/продлено', { sec: dur, source });
if (!_collectWatch.observer) {
_collectWatch.observer = new MutationObserver((mutations) => {
for (let i = 0; i < mutations.length; i++) {
if (mutations[i].addedNodes && mutations[i].addedNodes.length) { _collectWatchTrigger(); return; }
}
});
_collectWatch.observer.observe(document.body, { childList: true, subtree: true });
window.addEventListener('scroll', _collectWatchTrigger, { passive: true, capture: true });
_collectWatch.tickId = setInterval(() => {
if (!isGrokSavedPage()) { grokStopCollectWatch('left-page'); return; }
if (_isAnySlideshowRunning()) { grokStopCollectWatch('slideshow'); return; }
const left = Math.ceil((_collectWatch.until - Date.now()) / 1000);
if (left <= 0) { grokStopCollectWatch('timeout'); return; }
_collectWatchIndicator(left);
_collectWatchTrigger();
}, 1000);
}
_collectWatchIndicator(dur);
return true;
}
function grokStopCollectWatch(reason = 'stop') {
if (!_collectWatch.observer) { _collectWatchIndicator(0); return; }
_collectWatch.observer.disconnect();
_collectWatch.observer = null;
window.removeEventListener('scroll', _collectWatchTrigger, { passive: true, capture: true });
if (_collectWatch.tickId) { clearInterval(_collectWatch.tickId); _collectWatch.tickId = null; }
if (_collectWatch.debounce) { clearTimeout(_collectWatch.debounce); _collectWatch.debounce = null; }
if (reason === 'timeout' || reason === 'user') { try { grokAutoCollectNewLinks(); } catch(e) {} }
_collectWatch.until = 0;
_collectWatchIndicator(0);
mossadDebug('collect', 'окно досбора закрыто', { reason });
}
function grokDownloadCollection() {
const raw = _gSS.getItem(GALLERY_COLLECTION_KEY);
if (!raw) { showToast('⚠️ Сначала нажмите «Собрать»', true); return; }
let data;
try { data = JSON.parse(raw); } catch { showToast('⚠️ Ошибка чтения', true); return; }
const items = data.items || [];
const email = grokExtractEmail();
const date = data.date || new Date().toISOString().slice(0, 10);
const filename = `${email}_${date}_${items.length}_links.txt`;
const blob = new Blob([items.map(i => `${i.url}\t${i.type || 'unknown'}`).join('\n')], { type: 'text/plain' });
const bUrl = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = bUrl; a.download = filename;
document.body.appendChild(a); a.click();
setTimeout(() => { a.remove(); URL.revokeObjectURL(bUrl); }, 2000);
showToast(`📥 Скачано: ${filename}`);
}

// ── src/engines/grok/queue.js ──
let _plStructCacheRaw = null;
let _plStructCache = null;
function grokGetPlaylistStructure() {
const raw = _gSS.getItem(GALLERY_COLLECTION_KEY);
if (!raw) return null;
if (raw === _plStructCacheRaw) return _plStructCache;
const built = grokBuildPlaylistStructure(raw);
_plStructCacheRaw = raw;
_plStructCache = built;
return built;
}
function grokBuildPlaylistStructure(raw) {
let data;
try { data = JSON.parse(raw); } catch { return null; }
const items = data.items || [];
if (!items.length) return null;
const grpMode = data.grpMode || 'seq';
const itemMode = data.itemMode || 'fwd';
const groups = [];
const groupMap = new Map();
for (const item of items) {
const gid = item.convId || '__noconv__';
let grp = groupMap.get(gid);
if (!grp) {
grp = { id: gid, items: [] };
groupMap.set(gid, grp);
groups.push(grp);
}
grp.items.push(item);
}
return { items, groups, grpMode, itemMode };
}
function grokFindCurrentPosition(structure, url = null) {
if (!structure || !structure.items.length) return null;
const targetUrl = url || location.href;
const curUuid = grokExtractUuid(targetUrl);
const cleanTarget = normUrlKey(targetUrl);
const isMatch = (item) => {
if (!item || !item.url) return false;
if (curUuid) {
const itemUuid = grokExtractUuid(item.url);
if (itemUuid && itemUuid.toLowerCase() === curUuid.toLowerCase()) return true;
}
return (normUrlKey(item.url) === cleanTarget);
};
let flatIndex = structure.items.findIndex(isMatch);
let grpIndex = -1;
let itemInGrpIndex = -1;
for (let g = 0; g < structure.groups.length; g++) {
const idx = structure.groups[g].items.findIndex(isMatch);
if (idx !== -1) {
grpIndex = g;
itemInGrpIndex = idx;
break;
}
}
return {
flatIndex,
grpIndex,
itemInGrpIndex,
currentItem: flatIndex !== -1 ? structure.items[flatIndex] : null
};
}
const GALLERY_HISTORY_MAX = 200;
function grokReadSS() {
try { return JSON.parse(_gSS.getItem(GALLERY_SS_KEY) || '{}') || {}; } catch(e) { return {}; }
}
function grokIsRandomMode(struct) {
return !!struct && (struct.grpMode === 'rnd' || struct.itemMode === 'rnd' || struct.itemMode === 'off');
}
function grokHistoryPushInto(ss, url) {
if (!url) return;
const hist = Array.isArray(ss.history) ? ss.history : [];
const key = normUrlKey(url);
if (!hist.length || normUrlKey(hist[hist.length - 1]) !== key) hist.push(url);
if (hist.length > GALLERY_HISTORY_MAX) hist.splice(0, hist.length - GALLERY_HISTORY_MAX);
ss.history = hist;
}
function grokSyncSlidePosition(item, opts = {}) {
if (!item || !item.url) return;
const struct = opts.struct || grokGetPlaylistStructure();
const ss = opts.ss || grokReadSS();
if (!ss.active && !opts.force) return;
const base = normUrlKey(item.url);
ss.targetUrl = item.url;
ss.targetUuid = grokExtractUuid(item.url);
if (struct) {
for (let g = 0; g < struct.groups.length; g++) {
const i = struct.groups[g].items.findIndex(it => normUrlKey(it.url) === base);
if (i !== -1) {
if (ss.curGrpIdx !== g) ss.visitedInCurGroup = [];
ss.curGrpIdx = g;
ss.curItemIdx = i;
const vg = Array.isArray(ss.visitedGroupsInCircle) ? ss.visitedGroupsInCircle : [];
if (!vg.includes(struct.groups[g].id)) vg.push(struct.groups[g].id);
ss.visitedGroupsInCircle = vg;
break;
}
}
}
const vcg = Array.isArray(ss.visitedInCurGroup) ? ss.visitedInCurGroup : [];
if (!vcg.includes(base)) vcg.push(base);
ss.visitedInCurGroup = vcg;
const vc = Array.isArray(ss.visitedInCircle) ? ss.visitedInCircle : [];
if (!vc.includes(base)) vc.push(base);
ss.visitedInCircle = vc;
if (opts.pushHistory !== false) grokHistoryPushInto(ss, item.url);
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ss));
mossadDebug('pos', 'позиция синхронизирована', { source: opts.source, g: ss.curGrpIdx, i: ss.curItemIdx, hist: (ss.history || []).length });
}
function grokGetNextSlideItem(direction = 'auto', overrideUrl = null) {
const struct = grokGetPlaylistStructure();
if (!struct || !struct.items.length) return null;
if (!overrideUrl) {
const ssPos = grokReadSS();
if (ssPos.active && ssPos.targetUrl &&
struct.items.some(it => normUrlKey(it.url) === normUrlKey(ssPos.targetUrl))) {
overrideUrl = ssPos.targetUrl;
}
}
const curPos = grokFindCurrentPosition(struct, overrideUrl);
const loopSet = getGrokLoopSet();
const loopUrls = loopSet.urls;
const loopGroupIds = loopSet.groupIds;
if (loopUrls.length > 0 || loopGroupIds.length > 0) {
const loopItems = struct.items.filter(item => {
const base = normUrlKey(item.url);
const inUrls = loopUrls.some(u => normUrlKey(u) === base);
const inGrps = loopGroupIds.includes(item.convId || '__noconv__');
return inUrls || inGrps;
});
if (loopItems.length > 0) {
const curLoopIdx = loopItems.findIndex(item => {
if (!curPos || !curPos.currentItem) return false;
return normUrlKey(item.url) === normUrlKey(curPos.currentItem.url);
});
let targetIdx = 0;
if (curLoopIdx !== -1) {
if (direction === 'up' || (direction === 'auto' && struct.itemMode === 'rev')) {
targetIdx = (curLoopIdx - 1 + loopItems.length) % loopItems.length;
} else {
targetIdx = (curLoopIdx + 1) % loopItems.length;
}
}
const circleCompleted = (curLoopIdx === loopItems.length - 1 && targetIdx === 0);
return { item: loopItems[targetIdx], circleCompleted };
}
}
if (direction === 'next_grp' || direction === 'prev_grp') {
if (!struct.groups.length) return null;
const curG = (curPos && curPos.grpIndex !== -1) ? curPos.grpIndex : 0;
const nextG = direction === 'next_grp'
? (curG + 1) % struct.groups.length
: (curG - 1 + struct.groups.length) % struct.groups.length;
const targetGrp = struct.groups[nextG];
const targetItem = struct.itemMode === 'rev'
? targetGrp.items[targetGrp.items.length - 1]
: targetGrp.items[0];
return { item: targetItem, circleCompleted: false };
}
if (direction === 'down') {
if (!curPos || curPos.flatIndex === -1) {
return { item: struct.items[0], circleCompleted: false };
}
if (struct.grpMode === 'off' || !struct.groups.length) {
const nextFlat = (curPos.flatIndex + 1) % struct.items.length;
return { item: struct.items[nextFlat], circleCompleted: nextFlat === 0 };
}
const g = curPos.grpIndex;
const curGrp = struct.groups[g];
const i = curPos.itemInGrpIndex;
if (curGrp && i + 1 < curGrp.items.length) {
return { item: curGrp.items[i + 1], circleCompleted: false };
}
const nextG = (g + 1) % struct.groups.length;
const nextGrp = struct.groups[nextG];
return { item: nextGrp.items[0], circleCompleted: nextG === 0 };
}
if (direction === 'up' && grokIsRandomMode(struct)) {
const ssH = grokReadSS();
const hist = Array.isArray(ssH.history) ? ssH.history.slice() : [];
const curKey = normUrlKey((curPos && curPos.currentItem && curPos.currentItem.url) || overrideUrl || location.href);
while (hist.length && normUrlKey(hist[hist.length - 1]) === curKey) hist.pop();
while (hist.length) {
const prevKey = normUrlKey(hist[hist.length - 1]);
const prevItem = struct.items.find(it => normUrlKey(it.url) === prevKey);
if (prevItem) {
ssH.history = hist;
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ssH));
mossadDebug('pos', 'назад по истории', { left: hist.length });
return { item: prevItem, circleCompleted: false, fromHistory: true };
}
hist.pop();
}
}
if (direction === 'up') {
if (!curPos || curPos.flatIndex === -1) {
return { item: struct.items[struct.items.length - 1], circleCompleted: false };
}
if (struct.grpMode === 'off' || !struct.groups.length) {
const prevFlat = (curPos.flatIndex - 1 + struct.items.length) % struct.items.length;
return { item: struct.items[prevFlat], circleCompleted: prevFlat === struct.items.length - 1 };
}
const g = curPos.grpIndex;
const curGrp = struct.groups[g];
const i = curPos.itemInGrpIndex;
if (curGrp && i - 1 >= 0) {
return { item: curGrp.items[i - 1], circleCompleted: false };
}
const prevG = (g - 1 + struct.groups.length) % struct.groups.length;
const prevGrp = struct.groups[prevG];
return { item: prevGrp.items[prevGrp.items.length - 1], circleCompleted: prevG === struct.groups.length - 1 };
}
let ss = {};
try { ss = JSON.parse(_gSS.getItem(GALLERY_SS_KEY) || '{}'); } catch(e) {}
let visitedInCurGroup = ss.visitedInCurGroup || [];
let visitedGroups = ss.visitedGroupsInCircle || [];
let visitedInCircle = ss.visitedInCircle || [];
if (struct.grpMode === 'off' || !struct.groups.length) {
if (!curPos || curPos.flatIndex === -1) {
return { item: struct.items[0], circleCompleted: false };
}
if (struct.itemMode === 'rev') {
const prevIdx = curPos.flatIndex - 1;
if (prevIdx < 0) {
return { item: struct.items[struct.items.length - 1], circleCompleted: true };
}
return { item: struct.items[prevIdx], circleCompleted: false };
}
if (struct.itemMode === 'rnd' || struct.itemMode === 'off') {
const curBase = normUrlKey(curPos.currentItem?.url);
if (!visitedInCircle.includes(curBase)) visitedInCircle.push(curBase);
const unvisited = struct.items.filter(it => !visitedInCircle.includes(normUrlKey(it.url)));
if (unvisited.length === 0) {
ss.visitedInCircle = [];
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ss));
const rndItem = struct.items[Math.floor(Math.random() * struct.items.length)];
return { item: rndItem, circleCompleted: true };
}
const rndItem = unvisited[Math.floor(Math.random() * unvisited.length)];
visitedInCircle.push(normUrlKey(rndItem.url));
ss.visitedInCircle = visitedInCircle;
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ss));
return { item: rndItem, circleCompleted: false };
}
const nextIdx = curPos.flatIndex + 1;
if (nextIdx >= struct.items.length) {
return { item: struct.items[0], circleCompleted: true };
}
return { item: struct.items[nextIdx], circleCompleted: false };
}
let g, i;
const hasSsPos = typeof ss.curGrpIdx === 'number' && ss.curGrpIdx >= 0 &&
typeof ss.curItemIdx === 'number' && ss.curItemIdx >= 0 &&
ss.curGrpIdx < struct.groups.length;
if (hasSsPos) {
g = ss.curGrpIdx;
i = Math.min(ss.curItemIdx, struct.groups[g].items.length - 1);
} else {
g = (curPos && curPos.grpIndex !== -1) ? curPos.grpIndex : 0;
i = (curPos && curPos.itemInGrpIndex !== -1) ? curPos.itemInGrpIndex : 0;
}
let curGrp = struct.groups[g];
const curItemForVisited = curGrp.items[i];
const curBase = normUrlKey(curItemForVisited?.url);
if (!visitedInCurGroup.includes(curBase)) visitedInCurGroup.push(curBase);
if (!visitedGroups.includes(curGrp.id)) visitedGroups.push(curGrp.id);
let nextItemInGrp = null;
let groupDone = false;
if (struct.itemMode === 'fwd') {
if (i + 1 < curGrp.items.length) {
nextItemInGrp = curGrp.items[i + 1];
} else {
groupDone = true;
}
} else if (struct.itemMode === 'rev') {
if (i - 1 >= 0) {
nextItemInGrp = curGrp.items[i - 1];
} else {
groupDone = true;
}
} else {
const unvisitedInGrp = curGrp.items.filter(it => !visitedInCurGroup.includes(normUrlKey(it.url)));
if (unvisitedInGrp.length > 0) {
nextItemInGrp = unvisitedInGrp[Math.floor(Math.random() * unvisitedInGrp.length)];
} else {
groupDone = true;
}
}
if (!groupDone && nextItemInGrp) {
const newItemIdx = curGrp.items.indexOf(nextItemInGrp);
visitedInCurGroup.push(normUrlKey(nextItemInGrp.url));
ss.visitedInCurGroup = visitedInCurGroup;
ss.curGrpIdx = g;
ss.curItemIdx = newItemIdx >= 0 ? newItemIdx : i + 1;
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ss));
return { item: nextItemInGrp, circleCompleted: false };
}
ss.visitedInCurGroup = [];
let nextG = -1;
let circleCompleted = false;
if (struct.grpMode === 'rev') {
nextG = g - 1;
if (nextG < 0) {
nextG = struct.groups.length - 1;
circleCompleted = true;
}
} else if (struct.grpMode === 'rnd') {
const unvisitedGrps = struct.groups.filter(grp => !visitedGroups.includes(grp.id));
if (unvisitedGrps.length === 0) {
circleCompleted = true;
visitedGroups = [];
const rndGrp = struct.groups[Math.floor(Math.random() * struct.groups.length)];
nextG = struct.groups.indexOf(rndGrp);
} else {
const rndGrp = unvisitedGrps[Math.floor(Math.random() * unvisitedGrps.length)];
nextG = struct.groups.indexOf(rndGrp);
}
visitedGroups.push(struct.groups[nextG].id);
} else {
nextG = g + 1;
if (nextG >= struct.groups.length) {
nextG = 0;
circleCompleted = true;
}
}
ss.visitedGroupsInCircle = visitedGroups;
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ss));
const targetGrp = struct.groups[nextG];
let targetItem = null;
if (struct.itemMode === 'rev') {
targetItem = targetGrp.items[targetGrp.items.length - 1];
} else if (struct.itemMode === 'rnd' || struct.itemMode === 'off') {
targetItem = targetGrp.items[Math.floor(Math.random() * targetGrp.items.length)];
} else {
targetItem = targetGrp.items[0];
}
ss.visitedInCurGroup = [normUrlKey(targetItem.url)];
ss.curGrpIdx = nextG;
ss.curItemIdx = targetGrp.items.indexOf(targetItem);
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ss));
return { item: targetItem, circleCompleted };
}

// ── src/engines/grok/loop.js ──
function getGrokLoopSet() {
const raw = _gSS.getItem(GALLERY_LOOP_KEY);
if (!raw) return { urls: [], groupIds: [] };
try {
const parsed = JSON.parse(raw);
return {
urls: Array.isArray(parsed.urls) ? parsed.urls : [],
groupIds: Array.isArray(parsed.groupIds) ? parsed.groupIds : []
};
} catch {
return { urls: [], groupIds: [] };
}
}
function saveGrokLoopSet(loopSet) {
_gSS.setItem(GALLERY_LOOP_KEY, JSON.stringify(loopSet));
}

// ── src/engines/grok/slideshow.js ──
const GALLERY_NAV_LOCK_MS = 4000;
const GALLERY_MIN_DWELL_MS = 600;
const _galleryNav = { inFlight: false, targetUuid: '', startedAt: 0, source: '', seq: 0, arrivedAt: 0 };
function grokNavInFlight() {
if (!_galleryNav.inFlight) return false;
if (Date.now() - _galleryNav.startedAt > GALLERY_NAV_LOCK_MS) {
mossadDebug('nav', 'таймаут блокировки перехода — снимаем', { source: _galleryNav.source, target: _galleryNav.targetUuid });
_galleryNav.inFlight = false;
return false;
}
return true;
}
function grokBeginNav(url, source, force = false) {
if (!force && grokNavInFlight()) {
mossadDebug('nav', 'шаг ОТКЛОНЁН: предыдущий переход ещё в полёте', { source, inFlightFrom: _galleryNav.source, target: _galleryNav.targetUuid });
return false;
}
_galleryNav.inFlight = true;
_galleryNav.targetUuid = (grokExtractUuid(url || '') || '').toLowerCase();
_galleryNav.startedAt = Date.now();
_galleryNav.source = source || '?';
_galleryNav.seq++;
const mySeq = _galleryNav.seq;
setTimeout(() => {
if (_galleryNav.inFlight && _galleryNav.seq === mySeq) {
mossadDebug('nav', 'сторож: переход не завершился — снимаем блокировку', { source: _galleryNav.source });
_galleryNav.inFlight = false;
if (slideshowActive && !slideshowPaused) requestSlideCycle(0, 'nav-watchdog');
}
}, GALLERY_NAV_LOCK_MS + 100);
mossadDebug('nav', 'переход начат', { source, target: _galleryNav.targetUuid, seq: _galleryNav.seq, force: !!force });
return true;
}
function grokEndNav(reason) {
if (!_galleryNav.inFlight) return;
mossadDebug('nav', 'переход завершён', { reason, source: _galleryNav.source, ms: Date.now() - _galleryNav.startedAt });
_galleryNav.inFlight = false;
_galleryNav.arrivedAt = Date.now();
}
function grokSpaNavigate(url) {
if (!url) return;
if (typeof grokResetCycleState === 'function') grokResetCycleState();
const wasPaused = window._mossadGalleryPaused ||
sessionStorage.getItem('mossad_gallery_paused') === 'true' ||
(typeof SESSION_PAUSED_KEY !== 'undefined' && sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true');
if (wasPaused) {
sessionStorage.setItem('mossad_gallery_paused', 'true');
if (typeof SESSION_PAUSED_KEY !== 'undefined') sessionStorage.setItem(SESSION_PAUSED_KEY, 'true');
} else {
sessionStorage.removeItem('mossad_gallery_paused');
if (typeof SESSION_PAUSED_KEY !== 'undefined') sessionStorage.removeItem(SESSION_PAUSED_KEY);
}
sessionStorage.setItem('mossad_navigating_group', 'true');
try {
const urlObj = new URL(url, location.origin);
const path = urlObj.pathname + urlObj.search;
const targetUuid = grokExtractUuid(urlObj.pathname);
const struct = grokGetPlaylistStructure();
const isPostPage = isGrokPostPage();
if (isPostPage && struct) {
const targetPos = grokFindCurrentPosition(struct, url);
const currentPos = grokFindCurrentPosition(struct);
const isSameGroup = targetPos && currentPos &&
targetPos.grpIndex !== -1 &&
targetPos.grpIndex === currentPos.grpIndex;
if (isSameGroup) {
let filmstripBtn = null;
if (targetUuid) {
filmstripBtn = grokFindFilmstripItemByUuid(targetUuid);
}
if (!filmstripBtn) {
const filmItems = grokGetFilmstripItems();
if (targetPos.itemInGrpIndex >= 0 && targetPos.itemInGrpIndex < filmItems.length) {
filmstripBtn = filmItems[targetPos.itemInGrpIndex];
}
}
if (filmstripBtn) {
console.log('[MOSSAD] grokSpaNavigate: та же conversation → filmstrip click');
mossadDebug('nav', 'filmstrip click (та же conversation)', { target: targetUuid });
const navSeq = _galleryNav.seq;
filmstripBtn.click();
try { history.replaceState(null, '', path); } catch(e) {}
waitForCondition(() => {
const curUuid = grokExtractUuid(location.pathname);
return !!(curUuid && targetUuid && curUuid.toLowerCase() === targetUuid.toLowerCase());
}, 240, 40).then(() => {
if (navSeq !== _galleryNav.seq) {
mossadDebug('nav', 'тик пропущен: устаревший переход', { navSeq, cur: _galleryNav.seq });
return;
}
grokGallerySlideshowTick('spa-arrived');
});
return;
}
}
}
} catch(e) {
console.error('[MOSSAD] grokSpaNavigate error:', e);
}
console.log('[MOSSAD] grokSpaNavigate: другая conversation → location.href', url);
mossadDebug('nav', 'location.href (другая conversation)', { url });
window.location.href = url;
}
let _circleAudioCtx = null;
let _circleSoundLastAt = 0;
const CIRCLE_SOUND_MIN_GAP_MS = 2000;
function getCircleAudioCtx() {
if (_circleAudioCtx && _circleAudioCtx.state !== 'closed') return _circleAudioCtx;
const Ctor = window.AudioContext || window.webkitAudioContext;
if (!Ctor) return null;
_circleAudioCtx = new Ctor();
return _circleAudioCtx;
}
function playCircleDoneSound() {
const now = Date.now();
if (now - _circleSoundLastAt < CIRCLE_SOUND_MIN_GAP_MS) return;
_circleSoundLastAt = now;
try {
const ctx = getCircleAudioCtx();
if (!ctx) return;
if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
try { ctx.resume().catch(() => {}); } catch(e) {}
}
[523, 659, 784].forEach((freq, i) => {
const osc = ctx.createOscillator();
const g = ctx.createGain();
osc.connect(g); g.connect(ctx.destination);
osc.frequency.value = freq;
osc.type = 'sine';
const t0 = ctx.currentTime + i * 0.18;
g.gain.setValueAtTime(0.25, t0);
g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
osc.start(t0); osc.stop(t0 + 0.35);
osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch(e) {} };
});
} catch(e) { }
}
function grokInsertCollectOrStart() {
const struct = grokGetPlaylistStructure();
const hasLinks = !!(struct && struct.items && struct.items.length);
if (hasLinks || grokIsCollectWatching() || !isGrokSavedPage()) {
mossadDebug('insert', 'старт слайдшоу', { hasLinks, watching: grokIsCollectWatching() });
grokStartGallerySlideshow();
return 'start';
}
grokSaveCollection(document.getElementById('mossad-gallery-collect'));
const sec = config.collectWatchSec || 30;
const hkPP = config.hk && config.hk.galleryPlayPause;
const hk0 = Array.isArray(hkPP) ? hkPP[0] : hkPP;
const label = hk0 && hk0.key ? formatHotkey(hk0) : 'Insert';
showToast(`📋 Сбор начат (${sec} с) — скролльте ленту. ${label} ещё раз — старт слайдшоу`);
mossadDebug('insert', 'первое нажатие: сбор + окно досбора', { sec });
return 'collect';
}
function grokHandleGalleryPlayPause(source = 'hotkey') {
const row = document.getElementById('mossad-gallery-row');
const isRowVisible = row && row.style.display !== 'none';
const isSsActive = !!(window._mossadGalleryActive || (typeof slideshowActive !== 'undefined' && slideshowActive));
if (isSsActive) {
toggleGalleryPause();
if (typeof window.updateSlideshowHud === 'function') window.updateSlideshowHud();
if (typeof updateGrokHistoryPill === 'function') updateGrokHistoryPill();
return 'toggle-pause';
}
let savedCount = 0;
try {
const cRaw = _gSS.getItem(GALLERY_COLLECTION_KEY);
if (cRaw) savedCount = (JSON.parse(cRaw).items || []).length;
} catch(e) {}
if (!isRowVisible) {
if (row) {
row.style.display = 'flex';
row.style.pointerEvents = 'auto';
_gSS.setItem('mossad_gallery_row_visible', 'true');
}
showToast('📋 Панель сбора открыта');
return 'show-bar';
}
if (savedCount === 0 && !grokIsCollectWatching()) {
const btnCollect = document.getElementById('mossad-gallery-collect');
if (btnCollect) btnCollect.click();
showToast('📋 Сбор ссылок запущен');
return 'collect';
}
grokStartGallerySlideshow();
if (typeof window.updateSlideshowHud === 'function') window.updateSlideshowHud();
if (typeof updateGrokHistoryPill === 'function') updateGrokHistoryPill();
return 'start';
}
function grokStartGallerySlideshow() {
const struct = grokGetPlaylistStructure();
if (!struct || !struct.items.length) {
showToast('⚠️ Сначала соберите коллекцию (кнопка 📋)', true);
return;
}
let startItem = null;
const curPos = grokFindCurrentPosition(struct);
if (curPos && curPos.currentItem) {
startItem = curPos.currentItem;
} else {
if (struct.grpMode === 'off' && (struct.itemMode === 'off' || struct.itemMode === 'rnd')) {
startItem = struct.items[Math.floor(Math.random() * struct.items.length)];
}
let startGrp = null;
if (struct.grpMode === 'rev') {
startGrp = struct.groups[struct.groups.length - 1];
} else if (struct.grpMode === 'rnd') {
startGrp = struct.groups[Math.floor(Math.random() * struct.groups.length)];
} else {
startGrp = struct.groups[0];
}
if (startItem) {
} else if (startGrp && startGrp.items.length) {
if (struct.itemMode === 'rev') {
startItem = startGrp.items[startGrp.items.length - 1];
} else if (struct.itemMode === 'rnd' || struct.itemMode === 'off') {
startItem = startGrp.items[Math.floor(Math.random() * startGrp.items.length)];
} else {
startItem = startGrp.items[0];
}
} else {
startItem = struct.items[0];
}
}
if (!startItem) return;
grokStartGallerySlideshowFrom(startItem);
}
function grokStartGallerySlideshowFrom(startItem) {
if (!startItem) return;
const struct = grokGetPlaylistStructure();
if (!struct || !struct.items.length) {
showToast('⚠️ Коллекция не собрана', true);
return;
}
grokStopCollectWatch('slideshow');
cancelSlideTimers();
const prevSS = grokReadSS();
const startBase = normUrlKey(startItem.url);
const startGid = startItem.convId || '__noconv__';
const startUuid = grokExtractUuid(startItem.url);
let startGrpIdx = 0, startItemIdx = 0;
for (let _g = 0; _g < struct.groups.length; _g++) {
const _i = struct.groups[_g].items.findIndex(it =>
normUrlKey(it.url) === startBase);
if (_i !== -1) { startGrpIdx = _g; startItemIdx = _i; break; }
}
const ss = {
active: true,
circle: 1,
total: struct.items.length,
targetUrl: startItem.url,
targetUuid: startUuid,
curGrpIdx: startGrpIdx,
curItemIdx: startItemIdx,
visitedInCurGroup: [startBase],
visitedGroupsInCircle: [startGid],
visitedInCircle: [startBase],
history: Array.isArray(prevSS.history) ? prevSS.history : []
};
grokHistoryPushInto(ss, startItem.url);
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ss));
mossadDebug('pos', 'старт с выбранного элемента', { g: startGrpIdx, i: startItemIdx });
const wasPaused = window._mossadGalleryPaused || sessionStorage.getItem('mossad_gallery_paused') === 'true' ||
(typeof SESSION_PAUSED_KEY !== 'undefined' && sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true');
if (wasPaused) {
sessionStorage.setItem('mossad_gallery_paused', 'true');
window._mossadGalleryPaused = true;
} else {
sessionStorage.removeItem('mossad_gallery_paused');
window._mossadGalleryPaused = false;
}
window.widgetState = 'bar';
if (window.updateWidgetUI) window.updateWidgetUI();
const grIcon = { seq: '↓', rev: '↑', rnd: '↺', off: '−' };
const modeLabel = `Gr${grIcon[struct.grpMode]||'↓'} Md${grIcon[struct.itemMode]||'↓'}`;
showToast(`▶ Слайдшоу [${modeLabel}]: ${struct.items.length} ген.`);
grokTogglePlaylistPanel(true);
grokHighlightActivePlaylistItem(startItem.url);
if (startItem.type) sessionStorage.setItem('mossad_expected_type', startItem.type);
else sessionStorage.removeItem('mossad_expected_type');
grokBeginNav(startItem.url, 'manual-pick', true);
const navSeq = _galleryNav.seq;
const curClean = normUrlKey(location.href);
if (curClean === startBase) {
grokGallerySlideshowTick('start-here');
} else {
setTimeout(() => {
if (navSeq !== _galleryNav.seq) return;
grokSpaNavigate(startItem.url);
}, 150);
}
}
function grokStopGallerySlideshow() {
_gSS.removeItem(GALLERY_SS_KEY);
sessionStorage.removeItem('mossad_gallery_paused');
window._mossadGalleryActive = false;
if (typeof window.updateSlideshowHud === 'function') window.updateSlideshowHud();
window._mossadGalleryNextFn = null;
window._mossadGalleryPaused = false;
const ind = document.getElementById('mossad-gallery-indicator');
if (ind) ind.remove();
updateGalleryStatusBtn('idle');
showToast('⏹ Gallery слайдшоу остановлено');
}
function updateGalleryStatusBtn(state) {
const btn = document.getElementById('mossad-gallery-status');
const btnStop = document.getElementById('mossad-gallery-stop');
if (!btn) return;
if (state === 'playing') {
mossadLabelEl(btn, 'pause');
btn.title = 'Пауза';
btn.style.background = '#059669';
btn.style.color = '#ffffff';
btn.style.fontSize = '12px';
btn.style.letterSpacing = '1px';
if (btnStop) btnStop.style.display = 'inline-block';
} else if (state === 'paused') {
mossadLabelEl(btn, 'resume');
btn.title = 'Продолжить';
btn.style.background = '#d97706';
btn.style.color = '#ffffff';
btn.style.fontSize = '12px';
if (btnStop) btnStop.style.display = 'inline-block';
} else {
mossadLabelEl(btn, 'slideshow');
btn.title = 'Запустить слайдшоу по генерациям';
btn.style.background = '#1e3a5f';
btn.style.color = '#93c5fd';
btn.style.fontSize = '12px';
btn.style.letterSpacing = 'normal';
if (btnStop) btnStop.style.display = 'none';
}
}
function toggleGalleryPause() {
if (!window._mossadGalleryActive) return;
window._mossadGalleryPaused = !window._mossadGalleryPaused;
if (window._mossadGalleryPaused) {
setSlideshowPaused(true);
sessionStorage.setItem('mossad_gallery_paused', 'true');
updateGalleryStatusBtn('paused');
showToast('⏸ Пауза');
} else {
setSlideshowPaused(false);
sessionStorage.removeItem('mossad_gallery_paused');
updateGalleryStatusBtn('playing');
showToast('▶ Продолжаем');
requestSlideCycle(0, 'gallery-resume');
}
}
function grokGalleryStepNext(source = 'auto') {
if (grokNavInFlight()) {
mossadDebug('nav', 'автошаг ОТКЛОНЁН: переход в полёте', { source, inFlightFrom: _galleryNav.source });
return false;
}
if (_galleryNav.arrivedAt && Date.now() - _galleryNav.arrivedAt < GALLERY_MIN_DWELL_MS) {
const elapsed = Date.now() - _galleryNav.arrivedAt;
mossadDebug('nav', 'автошаг ОТКЛОНЁН: слишком рано после прибытия', { source, ms: elapsed });
requestSlideCycle(GALLERY_MIN_DWELL_MS - elapsed + 50, 'dwell-retry');
return false;
}
const nextRes = grokGetNextSlideItem('auto');
if (!nextRes || !nextRes.item) {
mossadDebug('step', 'следующий элемент не найден', { source });
return false;
}
if (!grokBeginNav(nextRes.item.url, 'auto:' + source)) return false;
if (nextRes.circleCompleted) {
mossadPerfSnapshot('circle');
playCircleDoneSound();
resetSlideTrackingState('circle');
let ss = {};
try { ss = JSON.parse(_gSS.getItem(GALLERY_SS_KEY) || '{}'); } catch(e) {}
ss.circle = (ss.circle || 1) + 1;
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ss));
showToast(`🔄 Круг ${ss.circle} начался!`);
}
let ss = {};
try { ss = JSON.parse(_gSS.getItem(GALLERY_SS_KEY) || '{}'); } catch(e) {}
ss.targetUrl = nextRes.item.url;
ss.targetUuid = grokExtractUuid(nextRes.item.url);
grokHistoryPushInto(ss, nextRes.item.url);
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ss));
mossadDebug('step', 'автошаг', { source, circle: !!nextRes.circleCompleted, target: ss.targetUuid });
if (nextRes.item.type) sessionStorage.setItem('mossad_expected_type', nextRes.item.type);
else sessionStorage.removeItem('mossad_expected_type');
grokSpaNavigate(nextRes.item.url);
return true;
}
function grokGallerySlideshowTick(source = 'tick') {
if (!isGrokPostPage()) return;
const _pt = performance.now();
try { return _grokGallerySlideshowTick(source); } finally { mossadPerfStep('galleryTick', _pt); }
}
function _grokGallerySlideshowTick(source) {
grokEndNav(source);
const raw = _gSS.getItem(GALLERY_SS_KEY);
if (!raw) return;
let ss;
try { ss = JSON.parse(raw); } catch { return; }
if (!ss.active) return;
cancelSlideTimers();
if (sessionStorage.getItem('mossad_navigating_group') === 'true') {
sessionStorage.removeItem('mossad_navigating_group');
}
const isPaused = sessionStorage.getItem('mossad_gallery_paused') === 'true' ||
(typeof SESSION_PAUSED_KEY !== 'undefined' && sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true');
window._mossadGalleryPaused = isPaused;
setSlideshowPaused(isPaused);
let indicator = document.getElementById('mossad-gallery-indicator');
if (!indicator) {
indicator = document.createElement('div');
indicator.id = 'mossad-gallery-indicator';
indicator.style.cssText = `
                position:fixed; bottom:16px; left:50%; transform:translateX(-50%);
                z-index:999999; background:rgba(15,15,15,0.88); backdrop-filter:blur(12px);
                border:1px solid rgba(255,255,255,0.1); border-radius:10px;
                padding:5px 14px; font-family:system-ui,sans-serif; font-size:11px;
                color:#9ca3af; display:flex; align-items:center; gap:8px;
                box-shadow:0 4px 20px rgba(0,0,0,0.5);
            `;
document.body.appendChild(indicator);
}
const struct = grokGetPlaylistStructure();
const grpMode = struct?.grpMode || 'seq';
const itemMode = struct?.itemMode || 'fwd';
const grIcon = { seq: '↓', rev: '↑', rnd: '↺', off: '−' };
const modeTag = `Gr${grIcon[grpMode]||'↓'} Md${grIcon[itemMode]||'↓'}`;
const statusPrefix = isPaused ? '⏸' : '▶';
let posText = '';
if (struct) {
const ssG = typeof ss.curGrpIdx === 'number' ? ss.curGrpIdx : -1;
const ssI = typeof ss.curItemIdx === 'number' ? ss.curItemIdx : -1;
if (ssG >= 0 && ssI >= 0 && ssG < struct.groups.length) {
const grp = struct.groups[ssG];
let flatIdx = ssI;
for (let _g = 0; _g < ssG; _g++) flatIdx += struct.groups[_g].items.length;
posText = `${flatIdx + 1}/${struct.items.length}`;
if (struct.groups.length > 1) posText += ` (гр. ${ssG + 1}/${struct.groups.length})`;
} else {
posText = `${struct.items.length}`;
}
}
indicator.innerHTML = `<span id="mgi-status">${statusPrefix} ${modeTag} · ${posText} · Круг ${ss.circle || 1}</span>`;
updateGalleryStatusBtn(isPaused ? 'paused' : 'playing');
grokHighlightActivePlaylistItem(ss.targetUrl || null);
window._mossadGalleryActive = true;
if (typeof window.updateSlideshowHud === 'function') window.updateSlideshowHud();
window._mossadGalleryNextFn = (stepSource) => {
const statusEl = document.getElementById('mgi-status');
if (statusEl) statusEl.textContent = '⏳ Переход...';
grokGalleryStepNext(stepSource || 'next-fn');
};
slideshowActive = true;
slideshowPaused = isPaused;
sessionStorage.setItem(SESSION_ACTIVE_KEY, 'true');
window.widgetState = 'bar';
if (window.updateWidgetUI) window.updateWidgetUI();
if (!isPaused) {
requestSlideCycle(300, 'tick:' + source);
}
}
window.MOSSAD_GALLERY = {
isActive: () => !!window._mossadGalleryActive,
isPaused: () => !!window._mossadGalleryPaused,
next: () => {
if (typeof window._mossadGalleryNextFn === 'function') {
window._mossadGalleryNextFn('facade');
}
},
pause: toggleGalleryPause,
stop: grokStopGallerySlideshow,
start: grokStartGallerySlideshow,
highlightActive: (url) => (grokHighlightActivePlaylistItem(url)),
togglePlaylist: (force) => (grokTogglePlaylistPanel(force))
};

// ── src/engines/grok/ui-bar.js ──
function initGrokGalleryBar() {
if (rootDomain !== 'grok.com') return;
if (document.getElementById('mossad-gallery-row')) return;
const container = document.getElementById('mossad-widget-container');
if (!container) return;
const row = document.createElement('div');
row.id = 'mossad-gallery-row';
const _isBarSavedOpen = _gSS.getItem('mossad_gallery_row_visible') === 'true';
row.style.cssText = `
            background: rgba(20,20,20,0.7); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; padding: 5px 8px;
            display: ${_isBarSavedOpen ? 'flex' : 'none'}; align-items: center; gap: 4px; box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            font-family: system-ui,-apple-system,sans-serif; cursor: grab; flex-wrap: nowrap; pointer-events: ${_isBarSavedOpen ? 'auto' : 'none'};
            width: 100%; box-sizing: border-box;
        `;
const mkBtn = (id, text, title, css) => {
const b = document.createElement('button');
b.id = id; b.title = title;
if (Object.prototype.hasOwnProperty.call(LABEL_DEFAULTS, text)) mossadLabelEl(b, text); else b.textContent = text;
b.style.cssText = `cursor:pointer;border:1px solid rgba(255,255,255,0.1);border-radius:6px;padding:3px 6px;font-weight:700;font-size:11px;transition:all 0.2s;${css}`;
return b;
};
const btnCollect = document.createElement('button');
btnCollect.id = 'mossad-gallery-collect';
let savedCount = 0;
try {
const cRaw = _gSS.getItem(GALLERY_COLLECTION_KEY);
if (cRaw) savedCount = (JSON.parse(cRaw).items || []).length;
} catch(e) {}
if (savedCount > 0) btnCollect.textContent = String(savedCount); else mossadLabelEl(btnCollect, 'collect');
btnCollect.title = savedCount > 0 ? `Коллекция (${savedCount}): открыть список` : 'Собрать коллекцию ссылок';
btnCollect.style.cssText = `cursor:pointer;border:none;border-radius:6px;padding:3px 7px;font-weight:700;font-size:11px;background:#1f2937;color:#e5e7eb;transition:all 0.2s;`;
btnCollect.onclick = () => {
if (isGrokSavedPage()) {
grokSaveCollection(btnCollect);
} else if (savedCount > 0 || parseInt(btnCollect.dataset.collectedCount || '0') > 0) {
grokTogglePlaylistPanel();
} else {
if (typeof grokNavigateToSaved === 'function') {
grokNavigateToSaved();
} else {
window.location.href = 'https://grok.com/imagine/saved';
}
}
};
btnCollect.oncontextmenu = (e) => {
e.preventDefault();
if (confirm('Очистить собранную коллекцию?')) {
_gSS.removeItem(GALLERY_COLLECTION_KEY);
sessionStorage.removeItem(GALLERY_COLLECT_ACTIVE_KEY);
mossadLabelEl(btnCollect, 'collect');
btnCollect.dataset.collectedCount = '0';
btnCollect.style.background = '#1f2937';
btnCollect.style.color = '#e5e7eb';
const pl = document.getElementById('mossad-playlist-panel');
if (pl) pl.remove();
showToast('🗑 Коллекция очищена');
}
};
const _ssActive = (() => {
if (isGrokSavedPage()) return false;
try {
const item = JSON.parse(_gSS.getItem(GALLERY_SS_KEY) || '{}');
return !!item.active && (slideshowActive || sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true');
} catch { return false; }
})();
const _isPaused = sessionStorage.getItem('mossad_gallery_paused') === 'true' ||
(typeof SESSION_PAUSED_KEY !== 'undefined' && sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true');
const btnStatus = document.createElement('button');
btnStatus.id = 'mossad-gallery-status';
btnStatus.style.cssText = `cursor:pointer;border:none;border-radius:6px;padding:3px 7px;font-weight:700;font-size:11px;transition:all 0.2s;`;
if (_ssActive) {
mossadLabelEl(btnStatus, _isPaused ? 'resume' : 'pause');
btnStatus.title = _isPaused ? 'Продолжить' : 'Пауза';
btnStatus.style.background = _isPaused ? '#d97706' : '#059669';
btnStatus.style.color = '#ffffff';
} else {
mossadLabelEl(btnStatus, 'slideshow');
btnStatus.title = 'Запустить слайдшоу по генерациям';
btnStatus.style.background = '#1e3a5f';
btnStatus.style.color = '#93c5fd';
}
btnStatus.onclick = () => {
const active = window._mossadGalleryActive || (() => {
try { return !!(JSON.parse(_gSS.getItem(GALLERY_SS_KEY) || '{}').active); } catch { return false; }
})();
if (active) {
toggleGalleryPause();
} else {
grokStartGallerySlideshow();
}
};
const btnStop = mkBtn('mossad-gallery-stop', 'stop', 'Остановить слайдшоу', 'background:#1f2937;color:#f87171;');
btnStop.style.display = _ssActive ? 'inline-block' : 'none';
btnStop.onclick = () => {
grokStopGallerySlideshow();
stopSlideshow();
};
const GR_STATES = ['seq', 'rev', 'rnd', 'off'];
const GR_ICONS = { seq: '↓', rev: '↑', rnd: '↺', off: '−' };
const GR_TIPS = {
seq: 'Gr↓ — группы по порядку',
rev: 'Gr↑ — группы в обратном порядке',
rnd: 'Gr↺ — случайный порядок групп (без повторов за круг)',
off: 'Gr− — без учёта групп (режим Md применяется ко всей коллекции)',
};
const MD_STATES = ['fwd', 'rev', 'rnd', 'off'];
const MD_ICONS = { fwd: '↓', rev: '↑', rnd: '↺', off: '−' };
const MD_TIPS = {
fwd: 'Md↓ — файлы в прямом порядке',
rev: 'Md↑ — файлы в обратном порядке',
rnd: 'Md↺ — случайный порядок файлов (без повторов за круг)',
off: 'Md− — файлы в случайном порядке (оба − = полный хаос)',
};
let grpModeCfg = 'seq', itemModeCfg = 'fwd';
try {
const colRaw = _gSS.getItem(GALLERY_COLLECTION_KEY);
if (colRaw) {
const colData = JSON.parse(colRaw);
grpModeCfg = colData.grpMode || 'seq';
itemModeCfg = colData.itemMode || 'fwd';
}
} catch(e) {}
const saveModeToCollection = (key, val) => {
try {
const raw = _gSS.getItem(GALLERY_COLLECTION_KEY);
const data = raw ? JSON.parse(raw) : {};
data[key] = val;
_gSS.setItem(GALLERY_COLLECTION_KEY, JSON.stringify(data));
} catch(e) {}
};
const grBtnCss = (state) => state === 'off' ? 'background:#1a1a2e;color:#4b5563;' : 'background:#1a2e3a;color:#7dd3fc;';
const mdBtnCss = (state) => state === 'off' ? 'background:#1a1a2e;color:#4b5563;' : 'background:#1e1a3a;color:#c4b5fd;';
const BASE_BTN = 'cursor:pointer;border:1px solid rgba(255,255,255,0.1);border-radius:6px;padding:3px 6px;font-weight:700;font-size:11px;transition:all 0.2s;';
const btnGr = mkBtn('mossad-gallery-grmode',
'grPrefix',
GR_TIPS[grpModeCfg] || '',
grBtnCss(grpModeCfg));
btnGr.onclick = () => {
const idx = GR_STATES.indexOf(grpModeCfg);
grpModeCfg = GR_STATES[(idx + 1) % GR_STATES.length];
saveModeToCollection('grpMode', grpModeCfg);
refreshModeButtons();
};
const btnMd = mkBtn('mossad-gallery-mdmode',
'mdPrefix',
MD_TIPS[itemModeCfg] || '',
mdBtnCss(itemModeCfg));
btnMd.onclick = () => {
const idx = MD_STATES.indexOf(itemModeCfg);
itemModeCfg = MD_STATES[(idx + 1) % MD_STATES.length];
saveModeToCollection('itemMode', itemModeCfg);
refreshModeButtons();
};
const isRandomOn = () => grpModeCfg === 'off' && itemModeCfg === 'off';
const RND_TIPS = {
on: '🔀 Случайно: ВКЛ — весь список вперемешку, группы не учитываются. Нажмите, чтобы вернуть прежние Gr/Md',
off: '🔀 Случайно: весь список вперемешку без учёта групп (Gr и Md → «−»)',
};
const rndBtnCss = (on) => (on
? 'background:#3a2a05;color:#fbbf24;border-color:rgba(251,191,36,0.6);'
: 'background:#1a1a2e;color:#6b7280;') + 'margin-right:6px;';
const btnRnd = mkBtn('mossad-gallery-rndmode', 'random', RND_TIPS.off, rndBtnCss(false));
function refreshModeButtons() {
mossadLabelEl(btnGr, 'grPrefix', '', GR_ICONS[grpModeCfg]);
btnGr.title = GR_TIPS[grpModeCfg];
btnGr.style.cssText = BASE_BTN + grBtnCss(grpModeCfg);
mossadLabelEl(btnMd, 'mdPrefix', '', MD_ICONS[itemModeCfg]);
btnMd.title = MD_TIPS[itemModeCfg];
btnMd.style.cssText = BASE_BTN + mdBtnCss(itemModeCfg);
const on = isRandomOn();
btnRnd.title = on ? RND_TIPS.on : RND_TIPS.off;
btnRnd.style.cssText = BASE_BTN + rndBtnCss(on);
btnRnd.dataset.active = on ? '1' : '0';
}
btnRnd.onclick = () => {
let data = {};
try { data = JSON.parse(_gSS.getItem(GALLERY_COLLECTION_KEY) || '{}') || {}; } catch (e) {}
if (isRandomOn()) {
const prev = data.preRandom || {};
grpModeCfg = (prev.grpMode && prev.grpMode !== 'off') ? prev.grpMode : 'seq';
itemModeCfg = (prev.itemMode && prev.itemMode !== 'off') ? prev.itemMode : 'fwd';
delete data.preRandom;
showToast(`🔀 Случайно: выкл (Gr${GR_ICONS[grpModeCfg]} Md${MD_ICONS[itemModeCfg]})`);
} else {
data.preRandom = { grpMode: grpModeCfg, itemMode: itemModeCfg };
grpModeCfg = 'off';
itemModeCfg = 'off';
showToast('🔀 Случайно: весь список вперемешку (без групп)');
}
data.grpMode = grpModeCfg;
data.itemMode = itemModeCfg;
try { _gSS.setItem(GALLERY_COLLECTION_KEY, JSON.stringify(data)); } catch (e) {}
mossadDebug('mode', 'случайный режим', { on: isRandomOn(), grpMode: grpModeCfg, itemMode: itemModeCfg });
refreshModeButtons();
};
refreshModeButtons();
row.append(btnCollect, btnStatus, btnStop, btnGr, btnMd, btnRnd);
const btnHk = mkBtn('mossad-gallery-hk', 'settingsHk', 'Настройки: горячие клавиши (Ctrl+F1)', 'background:#1f2937;color:#9ca3af;font-size:12px;padding:2px 6px;margin-left:auto;');
btnHk.onclick = (e) => { e.stopPropagation(); toggleSettingsWindow('hotkeys'); };
row.append(btnHk);
const closeRowBtn = document.createElement('button');
closeRowBtn.id = 'mossad-gallery-row-close';
closeRowBtn.textContent = '✕';
closeRowBtn.title = 'Скрыть панель сбора';
closeRowBtn.style.cssText = `background: transparent; border: none; color: #6b7280; cursor: pointer; font-size: 13px; padding: 0 4px; line-height: 1; transition: color 0.2s; margin-left: 4px;`;
closeRowBtn.onmouseenter = () => { closeRowBtn.style.color = '#f87171'; };
closeRowBtn.onmouseleave = () => { closeRowBtn.style.color = '#6b7280'; };
closeRowBtn.onclick = () => {
row.style.display = 'none';
_gSS.removeItem('mossad_gallery_row_visible');
showToast('📋 Панель сбора скрыта');
};
row.append(closeRowBtn);
container.insertBefore(row, container.firstChild);
if (typeof window.makeWidgetDraggable === 'function') {
window.makeWidgetDraggable(row);
}
if (_gSS.getItem('mossad_playlist_open') === 'true' && (savedCount > 0 || parseInt(btnCollect.dataset.collectedCount || '0') > 0)) {
setTimeout(() => {
grokTogglePlaylistPanel(true);
}, 60);
}
}

// ── src/engines/grok/ui-playlist.js ──
function grokUpdatePlaylistBtnState(isOpen) {
const btn = document.getElementById('mossad-gallery-collect');
if (!btn) return;
if (isOpen) {
btn.style.boxShadow = '0 0 0 1px #3b82f6, 0 0 8px rgba(59,130,246,0.5)';
} else {
btn.style.boxShadow = 'none';
}
}
function grokHighlightActivePlaylistItem(overrideUrl = null) {
const panel = document.getElementById('mossad-playlist-panel');
if (!panel) return;
if (!overrideUrl) {
const struct = grokGetPlaylistStructure();
const curPos = grokFindCurrentPosition(struct);
if (curPos && curPos.currentItem && curPos.currentItem.url) {
overrideUrl = curPos.currentItem.url;
}
}
let activeUuid = '';
if (overrideUrl) {
activeUuid = grokExtractUuid(overrideUrl);
} else {
activeUuid = grokExtractUuid(location.pathname);
if (!activeUuid && location.search) {
activeUuid = grokExtractUuid(location.search);
}
}
const currentCleanUrl = normUrlKey(overrideUrl || location.href);
let currentPath = '';
try {
currentPath = (overrideUrl ? new URL(overrideUrl, location.origin).pathname : location.pathname).toLowerCase();
} catch(e) {
currentPath = location.pathname.toLowerCase();
}
const isActiveEl = (el) => {
const itemUrl = (el.dataset.url || '').toLowerCase();
const itemUuid = (el.dataset.uuid || '').toLowerCase();
if (activeUuid && itemUuid) return activeUuid.toLowerCase() === itemUuid;
const cleanItemUrl = stripUrlQuery(itemUrl);
return !!cleanItemUrl && (cleanItemUrl === currentCleanUrl || (currentPath && cleanItemUrl.endsWith(currentPath)));
};
const paintEl = (el, isActive) => {
const label = el.querySelector('.mossad-playlist-label');
const origText = el.dataset.origText || (label ? label.textContent.replace(/^▶\s*/, '') : '');
if (!el.dataset.origText && origText) el.dataset.origText = origText;
if (isActive) {
el.style.background = 'rgba(59, 130, 246, 0.28)';
el.style.border = '1px solid rgba(96, 165, 250, 0.6)';
el.style.borderRadius = '4px';
el.style.boxShadow = '0 0 8px rgba(59, 130, 246, 0.3)';
if (label) {
label.style.color = '#ffffff';
label.style.fontWeight = '700';
label.textContent = '▶ ' + origText;
}
const grpEl = el.closest('.mossad-playlist-group');
if (grpEl) {
grpEl.style.borderColor = 'rgba(96, 165, 250, 0.4)';
const gh = grpEl.querySelector('.mossad-playlist-grp-header');
if (gh) gh.style.background = 'rgba(59, 130, 246, 0.12)';
}
} else {
el.style.background = 'transparent';
el.style.border = '1px solid transparent';
el.style.boxShadow = 'none';
if (label) {
label.style.color = '#9ca3af';
label.style.fontWeight = 'normal';
label.textContent = origText;
}
}
el.dataset.active = isActive ? 'true' : 'false';
};
let matchedEl = null;
const items = panel.querySelectorAll('.mossad-playlist-item');
for (const el of items) {
if (isActiveEl(el)) { matchedEl = el; break; }
}
panel.querySelectorAll('.mossad-playlist-item[data-active="true"]').forEach(el => {
if (el !== matchedEl) paintEl(el, false);
});
if (matchedEl && matchedEl.dataset.active !== 'true') paintEl(matchedEl, true);
panel.querySelectorAll('.mossad-playlist-group').forEach(grp => {
const hasActive = !!grp.querySelector('.mossad-playlist-item[data-active="true"]');
if (!hasActive) {
grp.style.borderColor = 'rgba(255, 255, 255, 0.07)';
const gh = grp.querySelector('.mossad-playlist-grp-header');
if (gh) gh.style.background = 'rgba(255, 255, 255, 0.04)';
}
});
if (matchedEl) {
try {
matchedEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
} catch(e) {}
}
}
const PLAYLIST_EDGE_PX = 6;
function grokPlaylistRows() {
const n = parseInt(config.playlistRows, 10);
return Math.max(5, Math.min(200, isNaN(n) ? 30 : n));
}
function grokPlaylistMeasuredRowHeight(panel) {
for (const sel of ['.mossad-playlist-item', '.mossad-playlist-grp-header']) {
const row = panel.querySelector(sel);
const h = row ? row.getBoundingClientRect().height : 0;
if (h > 4) return h + 1;
}
return 0;
}
function grokPlaylistRowHeight(panel) {
const m = grokPlaylistMeasuredRowHeight(panel);
if (m) return m;
const font = parseFloat(getComputedStyle(panel).getPropertyValue('--mossad-pl-font-size')) || 11;
return Math.round(font * 1.15 + 5);
}
function grokPlaylistRowCount(panel) {
return panel.querySelectorAll('.mossad-playlist-item, .mossad-playlist-grp-header').length;
}
function grokApplyPlaylistAutoHeight(panel) {
if (!panel) return;
const body = panel.querySelector('.mossad-playlist-body');
if (panel.style.display && panel.style.display !== 'none' && panel.style.display !== 'flex') panel.style.display = 'flex';
if (panel.dataset.autoHeight !== '1') { if (body) body.style.maxHeight = ''; return; }
const rows = grokPlaylistRows();
if (grokPlaylistRowCount(panel) <= rows) {
panel.style.height = 'auto';
panel.dataset.rowsTarget = 'auto';
if (body) body.style.maxHeight = '';
return;
}
const header = panel.firstElementChild;
const headerH = (header && header.getBoundingClientRect().height) || 33;
const rowH = grokPlaylistRowHeight(panel);
const bodyChrome = body ? 4 : 0;
const target = Math.round(headerH + bodyChrome + rows * rowH + 2);
panel.style.height = `${target}px`;
panel.dataset.rowsTarget = String(target);
if (body) body.style.maxHeight = `${Math.round(bodyChrome + rows * rowH)}px`;
if (!grokPlaylistMeasuredRowHeight(panel)) grokSchedulePlaylistReMeasure(panel);
}
function grokPlaylistWheel(e) {
const body = e.currentTarget;
const max = body.scrollHeight - body.clientHeight;
if (max <= 0 || !e.deltaY) return;
const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * body.clientHeight : e.deltaY;
const top = body.scrollTop;
if ((dy < 0 && top <= 0) || (dy > 0 && top >= max - 0.5)) { e.preventDefault(); e.stopPropagation(); return; }
body.scrollTop = Math.max(0, Math.min(max, top + dy));
e.preventDefault();
e.stopPropagation();
}
function grokSchedulePlaylistReMeasure(panel) {
if (panel._mossadReMeasure) return;
let tries = 0;
const tick = () => {
if (!panel.isConnected || panel.dataset.autoHeight !== '1') { panel._mossadReMeasure = null; return; }
if (grokPlaylistMeasuredRowHeight(panel)) { panel._mossadReMeasure = null; grokApplyPlaylistAutoHeight(panel); return; }
if (++tries > 25) { panel._mossadReMeasure = null; return; }
panel._mossadReMeasure = setTimeout(tick, 200);
};
panel._mossadReMeasure = setTimeout(tick, 50);
}
function grokPlaylistEdgeAt(panel, x, y) {
const r = panel.getBoundingClientRect();
if (x < r.left - 1 || x > r.right + 1 || y < r.top - 1 || y > r.bottom + 1) return '';
let edge = '';
if (y - r.top <= PLAYLIST_EDGE_PX) edge += 'n';
else if (r.bottom - y <= PLAYLIST_EDGE_PX) edge += 's';
if (x - r.left <= PLAYLIST_EDGE_PX) edge += 'w';
else if (r.right - x <= PLAYLIST_EDGE_PX) edge += 'e';
return edge;
}
const PLAYLIST_EDGE_CURSOR = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' };
function grokEnsurePlaylistResizeStyle() {
if (document.getElementById('mossad-playlist-resize-style')) return;
const st = document.createElement('style');
st.id = 'mossad-playlist-resize-style';
st.textContent = Object.keys(PLAYLIST_EDGE_CURSOR).map(k =>
`#mossad-playlist-panel[data-edge="${k}"], #mossad-playlist-panel[data-edge="${k}"] * { cursor: ${PLAYLIST_EDGE_CURSOR[k]} !important; }`
).join('\n');
(document.head || document.documentElement).appendChild(st);
}
function grokAttachPlaylistEdgeResize(panel, container) {
grokEnsurePlaylistResizeStyle();
const inWidget = !!(container && panel.parentNode === container);
let drag = null;
panel.addEventListener('mousemove', (e) => {
if (drag) return;
const edge = grokPlaylistEdgeAt(panel, e.clientX, e.clientY);
if (edge) panel.dataset.edge = edge; else delete panel.dataset.edge;
});
panel.addEventListener('mouseleave', () => { if (!drag) delete panel.dataset.edge; });
panel.addEventListener('mouseenter', () => { if (!drag) grokApplyPlaylistAutoHeight(panel); });
panel.addEventListener('mousedown', (e) => {
if (e.button !== 0) return;
const edge = grokPlaylistEdgeAt(panel, e.clientX, e.clientY);
if (!edge) return;
e.preventDefault();
e.stopPropagation();
const r = panel.getBoundingClientRect();
const moveEl = inWidget ? container : panel;
const mr = moveEl.getBoundingClientRect();
drag = { edge, x: e.clientX, y: e.clientY, w: r.width, h: r.height, left: mr.left, top: mr.top, moved: false };
panel.dataset.edge = edge;
const maxW = window.innerWidth * 0.95, maxH = window.innerHeight * 0.85;
const onMove = (ev) => {
const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
if (drag.edge.includes('e')) panel.style.width = Math.round(Math.max(140, Math.min(maxW, drag.w + dx))) + 'px';
if (drag.edge.includes('s')) panel.style.height = Math.round(Math.max(90, Math.min(maxH, drag.h + dy))) + 'px';
if (drag.edge.includes('w')) {
const nw = Math.max(140, Math.min(maxW, drag.w - dx));
panel.style.width = Math.round(nw) + 'px';
if (inWidget || moveEl.style.left) {
moveEl.style.left = Math.round(Math.max(0, drag.left + (drag.w - nw))) + 'px';
moveEl.style.right = 'auto';
}
}
if (drag.edge.includes('n')) {
const nh = Math.max(90, Math.min(maxH, drag.h - dy));
panel.style.height = Math.round(nh) + 'px';
moveEl.style.top = Math.round(Math.max(0, drag.top + (drag.h - nh))) + 'px';
}
drag.moved = true;
};
const onUp = () => {
document.removeEventListener('mousemove', onMove, true);
document.removeEventListener('mouseup', onUp, true);
const d = drag; drag = null;
delete panel.dataset.edge;
if (!d || !d.moved) return;
if (panel._mossadWinDirty) panel._mossadWinDirty();
const fr = panel.getBoundingClientRect();
if (/[ew]/.test(d.edge)) {
const w = Math.round(fr.width);
localStorage.setItem('mossad_playlist_width', String(w));
if (typeof Settings !== 'undefined') Settings.setQuiet('playlistWidth', w);
}
if (/[ns]/.test(d.edge)) {
panel.dataset.autoHeight = '0';
localStorage.setItem('mossad_playlist_height', String(Math.round(fr.height)));
}
if (inWidget && /[nw]/.test(d.edge)) {
try { localStorage.setItem('mossad_widget_pos', JSON.stringify({ left: container.style.left, top: container.style.top })); } catch (err) {}
}
mossadDebug('playlist', 'ресайз', { edge: d.edge, w: Math.round(fr.width), h: Math.round(fr.height) });
};
document.addEventListener('mousemove', onMove, true);
document.addEventListener('mouseup', onUp, true);
}, true);
}
function grokTogglePlaylistPanel(forceOpen = false) {
const existing = document.getElementById('mossad-playlist-panel');
if (existing) {
if (forceOpen) {
grokApplyPlaylistAutoHeight(existing);
grokHighlightActivePlaylistItem();
return;
}
existing.remove();
_gSS.removeItem('mossad_playlist_open');
grokUpdatePlaylistBtnState(false);
return;
}
const raw = _gSS.getItem(GALLERY_COLLECTION_KEY);
if (!raw) {
if (!forceOpen) showToast('⚠️ Коллекция не собрана', true);
return;
}
let data;
try { data = JSON.parse(raw); } catch { return; }
const items = data.items || [];
if (!items.length) {
if (!forceOpen) showToast('⚠️ Коллекция пуста', true);
return;
}
_gSS.setItem('mossad_playlist_open', 'true');
let loopSet = getGrokLoopSet();
const saveLoopSet = () => saveGrokLoopSet(loopSet);
const savedCustomWidth = (typeof config !== 'undefined' && config.playlistWidth)
? config.playlistWidth
: parseInt(localStorage.getItem('mossad_playlist_width') || '0', 10);
const savedCustomHeight = parseInt(localStorage.getItem('mossad_playlist_height') || '0', 10);
let currentFontSize = parseInt(localStorage.getItem('mossad_playlist_font_size') || '11', 10);
if (isNaN(currentFontSize) || currentFontSize < 8) currentFontSize = 8;
if (currentFontSize > 20) currentFontSize = 20;
const initialWidth = savedCustomWidth > 0 ? `${savedCustomWidth}px` : '100%';
const initialHeight = savedCustomHeight > 0 ? `${savedCustomHeight}px` : 'auto';
const panel = document.createElement('div');
panel.id = 'mossad-playlist-panel';
const container = document.getElementById('mossad-widget-container');
if (container) {
panel.style.cssText = `
                box-sizing: border-box; width: ${initialWidth}; ${savedCustomHeight > 0 ? `height: ${initialHeight};` : ''}
                min-width: 140px; max-width: 95vw; min-height: 90px; max-height: 85vh;
                display: flex; flex-direction: column; overflow: hidden; position: relative;
                background: rgba(14, 14, 18, 0.96); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
                border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 12px;
                font-family: system-ui, -apple-system, sans-serif; font-size: var(--mossad-pl-font-size, 11px); color: #d1d5db;
                box-shadow: 0 12px 36px rgba(0, 0, 0, 0.65);
                scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
                pointer-events: auto;
                --mossad-pl-font-size: ${currentFontSize}px;
            `;
} else {
panel.style.cssText = `
                position: fixed; top: 70px; right: 16px; z-index: 9999999;
                width: ${savedCustomWidth > 0 ? `${savedCustomWidth}px` : '240px'}; ${savedCustomHeight > 0 ? `height: ${initialHeight};` : ''}
                min-width: 140px; max-width: 95vw; min-height: 90px; max-height: 85vh;
                display: flex; flex-direction: column; overflow: hidden;
                background: rgba(14, 14, 18, 0.96); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
                border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 12px;
                font-family: system-ui, -apple-system, sans-serif; font-size: var(--mossad-pl-font-size, 11px); color: #d1d5db;
                box-shadow: 0 12px 36px rgba(0, 0, 0, 0.65);
                scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
                --mossad-pl-font-size: ${currentFontSize}px;
            `;
}
panel.tabIndex = -1;
panel.style.outline = 'none';
panel.addEventListener('mouseenter', () => {
try { panel.focus(); } catch(e) {}
});
panel.addEventListener('click', (e) => {
if (e.target === panel || e.target === body) {
try { panel.focus(); } catch(e) {}
}
});
panel.dataset.autoHeight = savedCustomHeight > 0 ? '0' : '1';
const defaultWidthCss = container ? '100%' : '240px';
const header = document.createElement('div');
header.style.cssText = `
            display: flex; align-items: center; justify-content: space-between;
            padding: 8px 12px; border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            gap: 6px; flex: 0 0 auto; background: rgba(14, 14, 18, 0.98);
            backdrop-filter: blur(16px); z-index: 2; border-top-left-radius: 12px; border-top-right-radius: 12px;
            cursor: grab; min-width: 0; max-width: 100%; box-sizing: border-box;
        `;
if (typeof window.makeWidgetDraggable === 'function') {
window.makeWidgetDraggable(header);
}
const titleEl = document.createElement('span');
titleEl.style.cssText = `font-weight: 700; font-size: calc(var(--mossad-pl-font-size, 11px) + 2px); flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer;`;
mossadLabelEl(titleEl, 'playlistTitle', '', ` (${items.length})`);
titleEl.title = 'Двойной клик — сбросить размер списка (как кнопка ⤢)';
const resetPlaylistSize = () => {
panel.style.width = defaultWidthCss;
localStorage.removeItem('mossad_playlist_width');
localStorage.removeItem('mossad_playlist_height');
if (typeof Settings !== 'undefined') {
Settings.setQuiet('playlistWidth', 0);
}
panel.dataset.autoHeight = '1';
grokApplyPlaylistAutoHeight(panel);
showToast(`↔ Размер списка сброшен: ${grokPlaylistRows()} строк`);
};
titleEl.ondblclick = (e) => { e.stopPropagation(); resetPlaylistSize(); };
const fontControls = document.createElement('div');
fontControls.style.cssText = `display: flex; align-items: center; gap: 3px; flex-shrink: 0;`;
const btnFontDec = document.createElement('button');
mossadLabelEl(btnFontDec, 'fontDec');
btnFontDec.title = 'Уменьшить шрифт списка';
btnFontDec.style.cssText = `background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:4px;color:#9ca3af;padding:1px 5px;font-size:10px;font-weight:700;cursor:pointer;line-height:1.2;transition:all 0.15s;`;
btnFontDec.onmouseenter = () => { btnFontDec.style.color = '#ffffff'; btnFontDec.style.background = 'rgba(255,255,255,0.14)'; };
btnFontDec.onmouseleave = () => { btnFontDec.style.color = '#9ca3af'; btnFontDec.style.background = 'rgba(255,255,255,0.06)'; };
btnFontDec.onclick = (e) => {
e.stopPropagation();
if (currentFontSize > 8) {
currentFontSize--;
panel.style.setProperty('--mossad-pl-font-size', `${currentFontSize}px`);
localStorage.setItem('mossad_playlist_font_size', String(currentFontSize));
grokApplyPlaylistAutoHeight(panel);
}
};
const btnFontInc = document.createElement('button');
mossadLabelEl(btnFontInc, 'fontInc');
btnFontInc.title = 'Увеличить шрифт списка';
btnFontInc.style.cssText = `background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:4px;color:#9ca3af;padding:1px 5px;font-size:10px;font-weight:700;cursor:pointer;line-height:1.2;transition:all 0.15s;`;
btnFontInc.onmouseenter = () => { btnFontInc.style.color = '#ffffff'; btnFontInc.style.background = 'rgba(255,255,255,0.14)'; };
btnFontInc.onmouseleave = () => { btnFontInc.style.color = '#9ca3af'; btnFontInc.style.background = 'rgba(255,255,255,0.06)'; };
btnFontInc.onclick = (e) => {
e.stopPropagation();
if (currentFontSize < 20) {
currentFontSize++;
panel.style.setProperty('--mossad-pl-font-size', `${currentFontSize}px`);
localStorage.setItem('mossad_playlist_font_size', String(currentFontSize));
grokApplyPlaylistAutoHeight(panel);
}
};
fontControls.append(btnFontDec, btnFontInc);
const btnClearLoop = document.createElement('button');
mossadLabelEl(btnClearLoop, 'clearLoops');
btnClearLoop.title = 'Отключить все зацикленные';
btnClearLoop.style.cssText = `background:#7f1d1d;border:none;border-radius:4px;color:#fca5a5;padding:2px 7px;font-size:10px;font-weight:700;cursor:pointer;display:${(loopSet.urls.length + loopSet.groupIds.length) > 1 ? 'inline-block' : 'none'};`;
btnClearLoop.onclick = () => {
loopSet = { urls: [], groupIds: [] };
saveLoopSet();
panel.remove();
grokTogglePlaylistPanel(true);
};
const btnClose = document.createElement('button');
mossadLabelEl(btnClose, 'closeList');
btnClose.title = 'Закрыть список';
btnClose.style.cssText = `background:none;border:none;color:#9ca3af;font-size:18px;cursor:pointer;line-height:1;padding:0;transition:color 0.15s;`;
btnClose.onmouseenter = () => btnClose.style.color = '#f87171';
btnClose.onmouseleave = () => btnClose.style.color = '#9ca3af';
btnClose.onclick = () => {
panel.remove();
_gSS.removeItem('mossad_playlist_open');
grokUpdatePlaylistBtnState(false);
};
const btnResetSize = document.createElement('button');
btnResetSize.id = 'mossad-playlist-reset-size';
mossadLabelEl(btnResetSize, 'resetSize');
btnResetSize.title = 'Сбросить размер списка (строк по умолчанию — в настройках, вкладка «Общие»)';
btnResetSize.style.cssText = `background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);border-radius:4px;color:#9ca3af;padding:1px 5px;font-size:11px;font-weight:700;cursor:pointer;line-height:1.2;flex-shrink:0;`;
btnResetSize.onmouseenter = () => { btnResetSize.style.color = '#ffffff'; };
btnResetSize.onmouseleave = () => { btnResetSize.style.color = '#9ca3af'; };
btnResetSize.onclick = (e) => { e.stopPropagation(); resetPlaylistSize(); };
header.append(titleEl, fontControls, btnClearLoop, btnResetSize, btnClose);
panel.appendChild(header);
const body = document.createElement('div');
body.className = 'mossad-playlist-body';
body.addEventListener('wheel', grokPlaylistWheel, { passive: false });
body.style.cssText = `padding: 2px; min-width: 0; max-width: 100%; box-sizing: border-box; overflow-x: hidden; overflow-y: auto; flex: 1 1 auto; min-height: 0; scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.2) transparent;`;
const makeRBtn = (isActive, onToggle) => {
const btn = document.createElement('button');
mossadLabelEl(btn, 'loopItem');
btn.style.cssText = `
                background:none;border:none;cursor:pointer;font-weight:700;font-size:var(--mossad-pl-font-size, 10px);
                padding:0 2px;line-height:1;flex-shrink:0;transition:color 0.15s;
                color:${isActive ? '#f87171' : '#374151'};
            `;
btn.title = isActive ? 'Зациклено — клик для отмены' : 'Зациклить';
btn.onclick = (e) => {
e.stopPropagation();
onToggle(btn);
};
return btn;
};
const groups = {};
const groupOrder = [];
for (const item of items) {
const gid = item.convId || '__noconv__';
if (!groups[gid]) { groups[gid] = []; groupOrder.push(gid); }
groups[gid].push(item);
}
const hasGroups = groupOrder.length > 1 || (groupOrder.length === 1 && groupOrder[0] !== '__noconv__');
if (hasGroups) {
groupOrder.forEach((gid, gIdx) => {
const gItems = groups[gid];
const grpEl = document.createElement('div');
grpEl.className = 'mossad-playlist-group';
grpEl.style.cssText = `margin-bottom:2px;border:1px solid rgba(255,255,255,0.07);border-radius:5px;overflow:hidden;transition:border-color 0.2s;min-width:0;max-width:100%;box-sizing:border-box;`;
const grpHeader = document.createElement('div');
grpHeader.className = 'mossad-playlist-grp-header';
const shortId = gid === '__noconv__' ? 'Без группы' : `Гр. ${gIdx + 1}: ${gid.slice(0, 8)}…`;
grpHeader.style.cssText = `display:flex;align-items:center;gap:3px;padding:2px 5px;background:rgba(255,255,255,0.04);line-height:1.15;transition:background 0.2s;min-width:0;max-width:100%;box-sizing:border-box;`;
grpHeader.title = `Группа ${gIdx + 1}: ${gid}`;
const isGrpLooped = loopSet.groupIds.includes(gid);
const rGrp = makeRBtn(isGrpLooped, (btn) => {
const i = loopSet.groupIds.indexOf(gid);
if (i >= 0) { loopSet.groupIds.splice(i, 1); btn.style.color = '#374151'; btn.title = 'Зациклить'; }
else { loopSet.groupIds.push(gid); btn.style.color = '#f87171'; btn.title = 'Зациклено — клик для отмены'; }
saveLoopSet();
const total = loopSet.urls.length + loopSet.groupIds.length;
btnClearLoop.style.display = total > 1 ? 'inline-block' : 'none';
});
const grpLabel = document.createElement('span');
grpLabel.style.cssText = `flex:1;min-width:0;font-weight:600;font-size:var(--mossad-pl-font-size, 11px);color:#7dd3fc;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.15;`;
grpLabel.textContent = shortId;
grpLabel.onclick = (e) => {
e.stopPropagation();
const rawCol = _gSS.getItem(GALLERY_COLLECTION_KEY);
let itemMode = 'fwd';
if (rawCol) {
try { itemMode = JSON.parse(rawCol).itemMode || 'fwd'; } catch(err) {}
}
let startItem = gItems[0];
if (itemMode === 'rev') {
startItem = gItems[gItems.length - 1];
} else if (itemMode === 'rnd') {
startItem = gItems[Math.floor(Math.random() * gItems.length)];
}
grokStartGallerySlideshowFrom(startItem);
grokHighlightActivePlaylistItem(startItem.url);
};
const grpCount = document.createElement('span');
grpCount.style.cssText = `color:#6b7280;font-size:calc(var(--mossad-pl-font-size, 11px) - 1px);flex-shrink:0;white-space:nowrap;line-height:1.15;`;
mossadLabelEl(grpCount, 'groupCount', `${gItems.length} `);
grpHeader.onclick = (e) => {
if (e.target === grpHeader || e.target === grpCount) {
e.stopPropagation();
try { panel.focus(); } catch(err) {}
}
};
grpHeader.append(rGrp, grpLabel, grpCount);
grpEl.appendChild(grpHeader);
const listEl = document.createElement('div');
listEl.style.cssText = `padding:1px 2px;min-width:0;max-width:100%;box-sizing:border-box;overflow:hidden;`;
gItems.forEach((item, idx) => {
const li = document.createElement('div');
li.className = 'mossad-playlist-item';
li.dataset.url = item.url || '';
const itemUuid = grokExtractUuid(item.url);
li.dataset.uuid = itemUuid;
li.style.cssText = `display:flex;align-items:center;gap:3px;padding:1px 3px;margin:0 0 1px 0;border-radius:3px;font-size:var(--mossad-pl-font-size, 10px);line-height:1.15;border:1px solid transparent;cursor:pointer;transition:all 0.12s;min-width:0;max-width:100%;box-sizing:border-box;`;
const baseUrl = stripUrlQuery(item.url);
const isLooped = loopSet.urls.some(u => stripUrlQuery(u) === baseUrl);
const rItem = makeRBtn(isLooped, (btn) => {
const i = loopSet.urls.findIndex(u => stripUrlQuery(u) === baseUrl);
if (i >= 0) { loopSet.urls.splice(i, 1); btn.style.color = '#374151'; btn.title = 'Зациклить'; }
else { loopSet.urls.push(item.url); btn.style.color = '#f87171'; btn.title = 'Зациклено — клик для отмены'; }
saveLoopSet();
const total = loopSet.urls.length + loopSet.groupIds.length;
btnClearLoop.style.display = total > 1 ? 'inline-block' : 'none';
});
const label = document.createElement('span');
label.className = 'mossad-playlist-label';
label.style.cssText = `flex:1;min-width:0;cursor:pointer;color:#9ca3af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.15;transition:color 0.12s;`;
const baseText = `${idx + 1}. ${item.type === 'video' ? '📹' : (item.type ? '🖼' : '❔')} ${(item.url.split('/').pop() || '').split('?')[0].slice(0, 22)}`;
label.textContent = baseText;
li.dataset.origText = baseText;
label.title = item.url;
li.onmouseover = () => {
if (li.dataset.active !== 'true') li.style.background = 'rgba(255,255,255,0.05)';
};
li.onmouseout = () => {
if (li.dataset.active !== 'true') li.style.background = 'transparent';
};
const onPlayItem = (e) => {
e.stopPropagation();
grokStartGallerySlideshowFrom(item);
grokHighlightActivePlaylistItem(item.url);
};
label.onclick = onPlayItem;
li.onclick = (e) => {
if (e.target === li) {
e.stopPropagation();
try { panel.focus(); } catch(err) {}
}
};
li.append(rItem, label);
listEl.appendChild(li);
});
grpEl.appendChild(listEl);
body.appendChild(grpEl);
});
} else {
items.forEach((item, idx) => {
const li = document.createElement('div');
li.className = 'mossad-playlist-item';
li.dataset.url = item.url || '';
const itemUuid = grokExtractUuid(item.url);
li.dataset.uuid = itemUuid;
li.style.cssText = `display:flex;align-items:center;gap:3px;padding:1px 3px;margin:0 0 1px 0;border-radius:3px;font-size:var(--mossad-pl-font-size, 11px);line-height:1.15;border:1px solid transparent;cursor:pointer;transition:all 0.12s;min-width:0;max-width:100%;box-sizing:border-box;`;
const baseUrl = stripUrlQuery(item.url);
const isLooped = loopSet.urls.some(u => stripUrlQuery(u) === baseUrl);
const rItem = makeRBtn(isLooped, (btn) => {
const i = loopSet.urls.findIndex(u => stripUrlQuery(u) === baseUrl);
if (i >= 0) { loopSet.urls.splice(i, 1); btn.style.color = '#374151'; btn.title = 'Зациклить'; }
else { loopSet.urls.push(item.url); btn.style.color = '#f87171'; btn.title = 'Зациклено — клик для отмены'; }
saveLoopSet();
const total = loopSet.urls.length + loopSet.groupIds.length;
btnClearLoop.style.display = total > 1 ? 'inline-block' : 'none';
});
const label = document.createElement('span');
label.className = 'mossad-playlist-label';
label.style.cssText = `flex:1;min-width:0;cursor:pointer;color:#9ca3af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.15;transition:color 0.12s;`;
const baseText = `${idx + 1}. ${item.type === 'video' ? '📹' : (item.type ? '🖼' : '❔')} ${(item.url.split('/').pop() || '').split('?')[0].slice(0, 26)}`;
label.textContent = baseText;
li.dataset.origText = baseText;
label.title = item.url;
li.onmouseover = () => {
if (li.dataset.active !== 'true') li.style.background = 'rgba(255,255,255,0.06)';
};
li.onmouseout = () => {
if (li.dataset.active !== 'true') li.style.background = 'transparent';
};
const onPlayItem = (e) => {
e.stopPropagation();
grokStartGallerySlideshowFrom(item);
grokHighlightActivePlaylistItem(item.url);
};
label.onclick = onPlayItem;
li.onclick = (e) => {
if (e.target === li) {
e.stopPropagation();
try { panel.focus(); } catch(err) {}
}
};
li.append(rItem, label);
body.appendChild(li);
});
}
panel.appendChild(body);
if (container) {
const settingsPanel = document.getElementById('mossad-panel');
if (settingsPanel && settingsPanel.parentNode === container) {
container.insertBefore(panel, settingsPanel);
} else {
container.appendChild(panel);
}
} else {
document.body.appendChild(panel);
}
grokUpdatePlaylistBtnState(true);
if (mossadWinAttach(panel, 'playlist', { resize: false, move: !container }) && panel.style.height && panel.style.height !== 'auto') panel.dataset.autoHeight = '0';
grokApplyPlaylistAutoHeight(panel);
grokAttachPlaylistEdgeResize(panel, container);
grokHighlightActivePlaylistItem();
}

// ── src/engines/grok/prompt-cycle.js ──
const _gc = { step: 0, ts: 0, lastMode: '', modeNA: '', useClicked: false };
const GC_PHOTO_RE = /^(image|images|photo|photos|picture|изображени[ея]|фото|картинк[аи])$/;
const GC_VIDEO_RE = /^(video|videos|видео)$/;
const GC_DUR_LABEL_RE = /duration|length|длительн|длина/;
const GC_DUR_TEXT_RE = /^\d{1,2}\s?(s|sec|secs|seconds|с|сек)$/;
const GC_AR_LABEL_RE = /aspect|ratio|соотнош|пропорц/;
const GC_AR_TEXT_RE = /^\d{1,2}\s?:\s?\d{1,2}$/;
const GC_CTRL_SEL = 'button, [role="button"], [role="radio"], [role="tab"], [role="option"], [role="menuitemradio"], [role="combobox"], [aria-pressed], [aria-haspopup], select';
const GC_PANEL_SEL = '[role="dialog"], [role="alertdialog"], [role="complementary"], aside';
const GC_POPOVER_SEL = '[data-radix-popper-content-wrapper], [data-radix-menu-content], [role="menu"], [role="listbox"], div[role="dialog"][data-state="open"], [data-state="open"][class*="popover"], [data-state="open"][class*="content"]';
const GC_ITEM_SEL = '[role="option"], [role="menuitemradio"], [role="menuitem"], [data-radix-collection-item], button[role="radio"]';
function _gcOwn(el) { return !!(el && el.closest && el.closest('[id^="mossad"]')); }
function _gcShown(el) { return !!(el && el.isConnected && !_gcOwn(el) && (el.offsetWidth > 0 || el.offsetHeight > 0 || (el.getClientRects && el.getClientRects().length > 0))); }
function _gcVisible(el) {
if (!_gcShown(el)) return false;
return !el.closest('[hidden], [aria-hidden="true"]');
}
function _gcRealVisible(el) {
if (!_gcVisible(el)) return false;
try {
const stEl = window.getComputedStyle(el);
if (!stEl || stEl.display === 'none' || stEl.visibility === 'hidden' || stEl.visibility === 'collapse') return false;
if (parseFloat(stEl.opacity) <= 0.05 || stEl.pointerEvents === 'none') return false;
const rect = el.getBoundingClientRect();
if (!rect || rect.width <= 1 || rect.height <= 1) return false;
let cur = el.parentElement;
while (cur && cur.nodeType === 1 && cur !== document.documentElement) {
if (cur.hasAttribute('hidden') || cur.getAttribute('aria-hidden') === 'true') return false;
const st = window.getComputedStyle(cur);
if (!st || st.display === 'none' || st.visibility === 'hidden' || st.visibility === 'collapse') return false;
if (parseFloat(st.opacity) <= 0.05) return false;
cur = cur.parentElement;
}
} catch (e) { return false; }
return true;
}
function _gcUsable(el) { return !!el && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !el.hasAttribute('data-disabled'); }
function _gcLabel(el) { return String((el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title'))) || '').trim().toLowerCase(); }
function _gcText(el) { const t = String(el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase(); return t.length <= 24 ? t : ''; }
function _gcIsOn(el) {
const a = (n) => el.getAttribute(n);
return a('aria-checked') === 'true' || a('aria-selected') === 'true' || a('aria-pressed') === 'true' ||
['on', 'checked', 'active'].includes(a('data-state')) || a('data-selected') === 'true' || a('data-active') === 'true';
}
function grokFindPromptInput(lenient) {
const all = Array.from(document.querySelectorAll('textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"]'))
.filter(el => (lenient ? _gcShown(el) : _gcVisible(el)) && !(el.parentElement && el.parentElement.closest('[contenteditable="true"], [contenteditable=""]')));
const re = /imagine|prompt|промт|промпт|опиши|describe|ask|спрос|type|введите/;
return all.find(el => re.test(String(el.getAttribute('placeholder') || el.getAttribute('aria-label') || el.getAttribute('data-placeholder') || '').toLowerCase())) || all[0] || null;
}
window.grokFindPromptInput = grokFindPromptInput;
function grokIsPromptInput(el) {
if (!el || el === document.body || el === document.documentElement) return false;
const prompt = grokFindPromptInput(true);
if (prompt && (prompt === el || prompt.contains(el))) return true;
if (el.tagName === 'TEXTAREA' || el.isContentEditable || (el.getAttribute && el.getAttribute('role') === 'textbox')) {
const re = /imagine|prompt|промт|промпт|опиши|describe|ask|спрос|type|введите/;
if (re.test(String(el.getAttribute('placeholder') || el.getAttribute('aria-label') || el.getAttribute('data-placeholder') || '').toLowerCase())) {
return true;
}
}
return false;
}
window.grokIsPromptInput = grokIsPromptInput;
function _gcRect(el) { try { const r = el.getBoundingClientRect(); return r && (r.width > 0 || r.height > 0) ? r : null; } catch (e) { return null; } }
function _gcHasPanel(el, prompt) { return Array.from(el.querySelectorAll(GC_PANEL_SEL)).some(p => !p.contains(prompt)); }
function grokFindComposer(prompt) {
prompt = prompt || grokFindPromptInput(true);
if (!prompt) return null;
const form = prompt.closest('form');
if (form && !_gcHasPanel(form, prompt)) return form;
let best = prompt.parentElement || null;
let el = best;
for (let i = 0; i < 6 && el && el !== document.body && el !== document.documentElement; i++) {
if (el.tagName === 'MAIN' || _gcHasPanel(el, prompt)) break;
if (Array.from(el.querySelectorAll('textarea, [contenteditable="true"]')).some(x => x !== prompt && !prompt.contains(x) && !_gcOwn(x))) break;
const r = _gcRect(el);
if (r && window.innerHeight && r.height > window.innerHeight * 0.6) break;
best = el;
el = el.parentElement;
}
return best;
}
function _gcControls(root) {
if (!root) return [];
const prompt = grokFindPromptInput(true);
const pr = prompt && _gcRect(prompt);
return Array.from(root.querySelectorAll(GC_CTRL_SEL)).filter(el => {
if (!_gcVisible(el)) return false;
const panel = el.closest(GC_PANEL_SEL);
if (panel && root.contains(panel) && panel !== root && !(prompt && panel.contains(prompt))) return false;
const r = pr && _gcRect(el);
if (r && window.innerWidth && r.left > window.innerWidth * 0.7 && r.left > pr.right + 80) return false;
return true;
});
}
function grokFindModeSwitch(root) {
const ctrls = _gcControls(root === undefined ? grokFindComposer() : root);
const word = (el) => { const l = _gcLabel(el), t = _gcText(el); return (GC_VIDEO_RE.test(l) || GC_VIDEO_RE.test(t)) ? 'video' : (GC_PHOTO_RE.test(l) || GC_PHOTO_RE.test(t)) ? 'photo' : ''; };
const vids = ctrls.filter(el => word(el) === 'video' && !el.getAttribute('aria-haspopup') && _gcUsable(el));
const phs = ctrls.filter(el => word(el) === 'photo' && !el.getAttribute('aria-haspopup') && _gcUsable(el));
for (const v of vids) {
for (const up of [v.parentElement, v.parentElement && v.parentElement.parentElement]) {
const p = up && phs.find(x => up.contains(x));
if (p) {
const mode = _gcIsOn(v) ? 'video' : _gcIsOn(p) ? 'photo' : '';
return { photo: p, video: v, mode, trigger: null };
}
}
}
const trig = ctrls.find(el => el.getAttribute('aria-haspopup') && word(el) && _gcUsable(el));
if (trig) return { photo: null, video: null, mode: word(trig), trigger: trig };
return null;
}
function _gcParamControl(kind, root) {
const labelRe = kind === 'duration' ? GC_DUR_LABEL_RE : GC_AR_LABEL_RE;
const textRe = kind === 'duration' ? GC_DUR_TEXT_RE : GC_AR_TEXT_RE;
const ctrls = _gcControls(root === undefined ? grokFindComposer() : root);
const byLabel = ctrls.filter(el => labelRe.test(_gcLabel(el)) || (el.parentElement && el.parentElement.getAttribute('role') === 'radiogroup' && labelRe.test(_gcLabel(el.parentElement))));
const byText = ctrls.filter(el => textRe.test(_gcText(el)) || textRe.test(_gcLabel(el)));
const pool = byLabel.length ? byLabel : byText;
if (!pool.length) return null;
return pool.find(_gcIsOn) || pool[0];
}
function grokFindDurationControl(root) { return _gcParamControl('duration', root); }
function grokFindAspectControl(root) { return _gcParamControl('aspect', root); }
function _gcFocus(el) {
if (!el) return false;
try { el.focus({ preventScroll: true, focusVisible: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
return document.activeElement === el || (el.contains && el.contains(document.activeElement));
}
function _gcCaretToEnd(el) {
_gcFocus(el);
try {
if (typeof el.value === 'string' && el.setSelectionRange) { const n = el.value.length; el.setSelectionRange(n, n); return; }
const sel = window.getSelection && window.getSelection();
if (sel) { const rg = document.createRange(); rg.selectNodeContents(el); rg.collapse(false); sel.removeAllRanges(); sel.addRange(rg); }
} catch (e) {}
}
function grokResetCycleState() {
_gc.step = 0;
_gc.ts = 0;
_gc.lastStepName = null;
_gc.useClicked = false;
}
window.grokResetCycleState = grokResetCycleState;
const GC_LAST_PROMPT_SS_KEY = 'mossad_grok_last_prompt';
const GC_LAST_PROMPT_TS_SS_KEY = 'mossad_grok_last_prompt_ts';
let _gcLastSubmittedPrompt = '';
let _gcLastSubmitTs = 0;
try {
_gcLastSubmittedPrompt = sessionStorage.getItem(GC_LAST_PROMPT_SS_KEY) || '';
_gcLastSubmitTs = Number(sessionStorage.getItem(GC_LAST_PROMPT_TS_SS_KEY) || 0) || 0;
} catch (e) {}
let _gcRestoredForEmpty = false;
function grokReadPromptText(el) {
const p = el || grokFindPromptInput(true);
if (!p) return '';
const raw = typeof p.value === 'string' ? p.value : (p.innerText || p.textContent || '');
return String(raw || '').replace(/[\u200B-\u200D\uFEFF\u00A0]/g, ' ').trim();
}
function grokCaptureCurrentPrompt() {
if (rootDomain !== 'grok.com') return '';
const txt = grokReadPromptText();
if (txt) {
_gcLastSubmittedPrompt = txt;
_gcLastSubmitTs = Date.now();
_gcRestoredForEmpty = false;
try {
sessionStorage.setItem(GC_LAST_PROMPT_SS_KEY, txt);
sessionStorage.setItem(GC_LAST_PROMPT_TS_SS_KEY, String(_gcLastSubmitTs));
} catch (e) {}
mossadDebug('grokCycle', 'промт сохранён для быстрого повтора', { len: txt.length });
}
return txt;
}
window.grokCaptureCurrentPrompt = grokCaptureCurrentPrompt;
function grokInsertPromptText(el, text) {
if (!el || !text) return false;
_gcFocus(el);
try {
if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
const desc = Object.getOwnPropertyDescriptor(proto, 'value');
if (desc && desc.set) desc.set.call(el, text);
else el.value = text;
el.dispatchEvent(new Event('input', { bubbles: true }));
el.dispatchEvent(new Event('change', { bubbles: true }));
_gcCaretToEnd(el);
return true;
}
if (el.isContentEditable) {
const sel = window.getSelection && window.getSelection();
if (sel) {
const rg = document.createRange();
rg.selectNodeContents(el);
sel.removeAllRanges();
sel.addRange(rg);
}
let ok = false;
try { ok = document.execCommand('insertText', false, text); } catch (e) {}
if (!ok) {
el.textContent = text;
try {
el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText', data: text }));
} catch (e) {
el.dispatchEvent(new Event('input', { bubbles: true }));
}
}
_gcCaretToEnd(el);
return true;
}
} catch (e) {}
return false;
}
function grokComposerHasContent(comp) {
const p = grokFindPromptInput(true);
if (p) {
if (grokReadPromptText(p).length > 0) return true;
if (p.querySelector && p.querySelector('img, [contenteditable="false"], [data-chip], [data-mention]')) return true;
}
const box = comp || grokFindComposer(p);
if (box) {
const imgs = Array.from(box.querySelectorAll('img'));
for (const im of imgs) {
if (!_gcShown(im) || im.closest(GC_CTRL_SEL)) continue;
const s = (im.src || '').toLowerCase();
if (s.includes('avatar') || s.includes('pfp') || s.includes('logo')) continue;
return true;
}
const rmBtn = box.querySelector('button[aria-label*="Remove" i], button[aria-label*="Detach" i], button[aria-label*="Delete" i], button[aria-label*="Удал" i], button[aria-label*="Clear" i]');
if (rmBtn && _gcShown(rmBtn) && !rmBtn.closest('[role="menu"]')) return true;
}
return false;
}
window.grokComposerHasContent = grokComposerHasContent;
function grokDetectActiveItemState() {
const items = typeof grokGetFilmstripItems === 'function' ? grokGetFilmstripItems() : [];
const activeIdx = typeof grokGetActiveFilmstripIndex === 'function' ? grokGetActiveFilmstripIndex() : -1;
const thumb = (activeIdx >= 0 && items[activeIdx]) ? items[activeIdx] : null;
const main = document.querySelector('main, [role="main"], div[role="dialog"]');
const activeVid = (typeof getActiveVideo === 'function' ? getActiveVideo() : null) ||
(main ? main.querySelector('video') : document.querySelector('video'));
const hasProgressEl = (root, excludeFilmstrip) => {
if (!root) return false;
const sels = '.animate-spin, .animate-pulse, [role="progressbar"], [aria-busy="true"], [data-testid*="progress"], [data-state="generating"], svg circle[stroke-dashoffset], img[class*="blur-"]';
const found = Array.from(root.querySelectorAll(sels)).some(el => {
if (!_gcShown(el)) return false;
if (excludeFilmstrip && el.closest('[data-filmstrip-item="true"], button[aria-label*="Thumbnail"], button[aria-label*="thumbnail"]')) return false;
return true;
});
if (found) return true;
if (!excludeFilmstrip) {
const txt = (root.textContent || '').trim();
if (/\b\d{1,3}%/.test(txt)) return true;
if (/\b(generating|creating|rendering|preparing|queued|генерация|создание|подготовка|в очереди)\b/i.test(txt)) return true;
}
return false;
};
const genGlobal = (typeof isGrokGeneratingNow === 'function') ? isGrokGeneratingNow() : false;
const genThumb = hasProgressEl(thumb, false);
const genMain = hasProgressEl(main, !!thumb);
const isGenerating = !!(genGlobal || genThumb || genMain);
const comp = grokFindComposer(grokFindPromptInput(true));
const ms = comp ? grokFindModeSwitch(comp) : null;
const thumbHasVideo = !!(thumb && (
thumb.querySelector('video') ||
/\b\d{1,2}\s?(?:s|sec|с|сек)\b/i.test(thumb.textContent || '') ||
/video|видео/i.test(thumb.getAttribute('aria-label') || '')
));
const hasLoadedVideo = !!(activeVid && (activeVid.currentSrc || activeVid.src || activeVid.querySelector('source')));
const hasEmptyVideoTag = !!(activeVid && !activeVid.currentSrc && !activeVid.src && !activeVid.querySelector('source'));
let isVideo = !!(hasLoadedVideo || hasEmptyVideoTag || thumbHasVideo);
if (isGenerating && !isVideo && ms && ms.mode === 'video') {
isVideo = true;
}
const state = isGenerating
? (isVideo ? 'generating-video' : 'generating-image')
: (isVideo ? 'video' : 'photo');
const labels = {
'generating-video': '⏳ Генерация видео',
'generating-image': '⏳ Генерация фото',
'video': '🎬 Видео',
'photo': '🖼 Фото',
};
return { state, isGenerating, isVideo, isPhoto: !isVideo, hasActiveThumb: !!thumb, label: labels[state] };
}
window.grokDetectActiveItemState = grokDetectActiveItemState;
const USE_WORD_RE = /(?:^|[^a-zA-Zа-яА-ЯёЁ0-9])(use|использовать)(?:$|[^a-zA-Zа-яА-ЯёЁ0-9])/i;
function grokFindUseButton() {
const isFresh = (el) => !el._mossadUseClicked || (Date.now() - el._mossadUseClicked > 800);
const comp = grokFindComposer(grokFindPromptInput(true));
const compRect = comp ? _gcRect(comp) : null;
const isNearComposer = (el) => {
if (grokIsPromptInput(el)) return false;
if (el.closest('nav, header, [role="menu"], [role="listbox"]')) return false;
if (!compRect) return true;
const r = _gcRect(el);
if (!r) return false;
return r.bottom <= compRect.top + 48 && r.top >= compRect.top - 160;
};
const isUseText = (el) => {
const raw = (el.textContent || '').replace(/\s+/g, ' ').trim();
if (!raw || raw.length > 20) return false;
return USE_WORD_RE.test(raw);
};
const candidates = Array.from(document.querySelectorAll('span, button, [role="button"], div'))
.filter(el => {
if (_gcOwn(el) || !isFresh(el)) return false;
if (el.children.length > 2) return false;
if (!isUseText(el)) return false;
if (!_gcRealVisible(el)) return false;
return isNearComposer(el);
});
for (const el of candidates) {
const pill = el.closest('.absolute, [class*="bottom-full"], div[class*="ring-1"], div[class*="border-border"], div[class*="surface"]');
if (pill && pill !== comp && !pill.contains(comp) && _gcRealVisible(pill) && isFresh(pill)) {
pill._mossadUseTarget = el;
return pill;
}
if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button' || (el.classList && el.classList.contains('cursor-pointer'))) {
return el;
}
if (el.parentElement && el.parentElement !== comp && _gcRealVisible(el.parentElement) && isFresh(el.parentElement)) {
el.parentElement._mossadUseTarget = el;
return el.parentElement;
}
}
const bottomPills = Array.from(document.querySelectorAll('.absolute.bottom-full, [class*="bottom-full"]'))
.filter(el => _gcRealVisible(el) && isFresh(el) && isNearComposer(el));
for (const bp of bottomPills) {
const uSpan = Array.from(bp.querySelectorAll('span, button, div')).find(x => isUseText(x) && _gcRealVisible(x));
if (uSpan) {
bp._mossadUseTarget = uSpan;
return bp;
}
}
return null;
}
function grokClickUseButton(btn) {
if (!btn) return false;
btn._mossadUseClicked = Date.now();
if (btn._mossadUseTarget) btn._mossadUseTarget._mossadUseClicked = Date.now();
const target = btn._mossadUseTarget || btn;
mossadPressEl(target);
if (target !== btn) {
mossadPressEl(btn);
}
try {
if (typeof target.click === 'function') target.click();
if (typeof btn.click === 'function') btn.click();
} catch (e) {}
return true;
}
function grokCycleAvailableSteps() {
const comp = grokFindComposer(grokFindPromptInput(true));
const ms = comp ? grokFindModeSwitch(comp) : null;
if (!ms) {
return ['prompt', 'param'];
}
return ['prompt', 'mode', 'param'];
}
function grokCycleWhere() {
const pop = _gcOpenPopover();
if (pop) return 'param';
const ae = document.activeElement;
if (!ae) return '';
if (grokIsPromptInput(ae)) return 'prompt';
const comp = grokFindComposer(grokFindPromptInput(true));
if (comp) {
const ms = grokFindModeSwitch(comp);
if (ms && (ms.trigger === ae || ms.photo === ae || ms.video === ae || (ae && ms.trigger && ms.trigger.contains(ae)))) return 'mode';
const d = grokFindDurationControl(comp), a = grokFindAspectControl(comp);
if ((d && (d === ae || d.contains(ae))) || (a && (a === ae || a.contains(ae)))) return 'param';
}
if (ae.getAttribute && /^(radio|menuitemradio|option|menuitem|menu|listbox)$/.test(ae.getAttribute('role') || '')) {
const t = _gcText(ae) || _gcLabel(ae);
if (GC_DUR_TEXT_RE.test(t) || GC_AR_TEXT_RE.test(t)) return 'param';
}
if (_gc.lastStepName === 'param') return 'param';
return '';
}
function grokCycleNextStep() {
const steps = grokCycleAvailableSteps();
const where = grokCycleWhere();
if (where) {
const idx = steps.indexOf(where);
if (idx !== -1) {
return steps[(idx + 1) % steps.length];
}
}
if (_gc.lastStepName) {
const idx = steps.indexOf(_gc.lastStepName);
if (idx !== -1) {
return steps[(idx + 1) % steps.length];
}
}
return steps[0];
}
function _gcOpenPopover() {
const prompt = grokFindPromptInput(true);
return Array.from(document.querySelectorAll(GC_POPOVER_SEL)).find(el => el.isConnected && !_gcOwn(el) && !(prompt && el.contains(prompt)) && _gcShown(el)) || null;
}
function _gcStepPrompt() {
const pop = _gcOpenPopover();
if (pop) {
const ae = document.activeElement;
const item = (ae && pop.contains(ae)) ? ((ae.closest && ae.closest(GC_ITEM_SEL)) || ae) : null;
if (item && item.isConnected) {
try { mossadPressEl(item); } catch (e) {}
}
}
const comp = grokFindComposer(grokFindPromptInput(true));
if (!grokComposerHasContent(comp) && !_gc.useClicked && _gc.lastStepName !== 'param') {
const useBtn = grokFindUseButton();
if (useBtn) {
mossadDebug('grokCycle', 'шаг prompt: нажатие на видимую кнопку Use');
_gc.useClicked = true;
grokClickUseButton(useBtn);
showToast('✨ Use: промпт загружен');
setTimeout(() => {
const p = grokFindPromptInput(true);
if (p) _gcCaretToEnd(p);
}, 100);
return true;
}
}
const p = grokFindPromptInput(true);
if (!p) {
mossadDebug('grokCycle', 'шаг prompt: инпут не найден');
return false;
}
_gcCaretToEnd(p);
setTimeout(() => { const p2 = grokFindPromptInput(true); if (p2) _gcCaretToEnd(p2); }, 60);
setTimeout(() => { const p3 = grokFindPromptInput(true); if (p3) _gcCaretToEnd(p3); }, 150);
mossadDebug('grokCycle', 'шаг prompt: фокус в инпуте');
return true;
}
async function _gcStepMode() {
const comp = grokFindComposer(grokFindPromptInput(true));
const ms = comp && grokFindModeSwitch(comp);
if (!ms) {
mossadDebug('grokCycle', 'шаг mode: переключателя нет');
return false;
}
const cur = ms.mode || _gc.lastMode || 'photo';
const want = cur === 'video' ? 'photo' : 'video';
if (ms.trigger) {
mossadPressEl(ms.trigger);
const re = want === 'video' ? GC_VIDEO_RE : GC_PHOTO_RE;
const item = await waitForCondition(() => Array.from(document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], [data-radix-collection-item]'))
.find(el => _gcVisible(el) && _gcUsable(el) && (re.test(_gcText(el)) || re.test(_gcLabel(el)))), 800, 40);
if (!item) {
return false;
}
mossadPressEl(item);
setTimeout(() => { const t = grokFindModeSwitch(); _gcFocus((t && (t.trigger || t[want])) || ms.trigger); }, 60);
} else {
const target = ms[want];
if (target) {
mossadPressEl(target);
_gcFocus(target);
setTimeout(() => {
if (grokCycleWhere() === 'mode') return;
const t = grokFindModeSwitch();
if (t && t[want]) _gcFocus(t[want]);
}, 60);
}
}
_gc.lastMode = want;
showToast(want === 'video' ? '🎬 Видео' : '🖼 Фото');
mossadDebug('grokCycle', 'шаг mode: переключено на ' + want);
return true;
}
function _gcStepParam() {
const comp = grokFindComposer(grokFindPromptInput(true));
if (!comp) {
mossadDebug('grokCycle', 'шаг param: композер не найден');
return false;
}
const ms = grokFindModeSwitch(comp);
const d = grokFindDurationControl(comp), a = grokFindAspectControl(comp);
const mode = (ms && ms.mode) || _gc.lastMode || (d ? 'video' : 'photo');
const el = mode === 'video' ? (d || a) : (a || d);
if (!el) {
mossadDebug('grokCycle', 'шаг param: контрол не найден');
return false;
}
_gcFocus(el);
mossadDebug('grokCycle', 'шаг param: ' + (el === d ? 'секунды/длительность' : 'соотношение сторон'));
return true;
}
async function grokCycleFocus() {
const comp = grokFindComposer(grokFindPromptInput(true));
const hasContent = grokComposerHasContent(comp);
if (!hasContent) {
const useBtn = grokFindUseButton();
if (useBtn) {
mossadDebug('grokCycle', 'композер пуст: клик по видимой кнопке Use');
_gc.useClicked = true;
grokClickUseButton(useBtn);
showToast('✨ Use: промпт загружен');
setTimeout(() => {
const p = grokFindPromptInput(true);
if (p) _gcCaretToEnd(p);
}, 100);
_gc.lastStepName = 'prompt';
_gc.ts = Date.now();
return true;
}
if (!_gcRestoredForEmpty) {
const pEl = grokFindPromptInput(true);
const stateInfo = grokDetectActiveItemState();
const isRecentSubmit = _gcLastSubmittedPrompt && (Date.now() - _gcLastSubmitTs < 180000);
let restoreText = '';
if (isRecentSubmit) restoreText = _gcLastSubmittedPrompt;
else if (stateInfo.isGenerating && typeof getGrokCurrentPrompt === 'function') {
restoreText = String(getGrokCurrentPrompt() || '').trim();
}
if (pEl && restoreText) {
_gcRestoredForEmpty = true;
grokInsertPromptText(pEl, restoreText);
showToast(`📋 Промпт восстановлен (${stateInfo.label}) — Enter для запуска`);
_gc.lastStepName = 'prompt';
_gc.ts = Date.now();
return true;
}
}
}
const steps = grokCycleAvailableSteps();
const nextTarget = grokCycleNextStep();
const startIdx = steps.indexOf(nextTarget);
for (let i = 0; i < steps.length; i++) {
const stepName = steps[(startIdx + i) % steps.length];
let ok = false;
if (stepName === 'prompt') {
ok = _gcStepPrompt();
} else if (stepName === 'mode') {
ok = await _gcStepMode();
} else if (stepName === 'param') {
ok = _gcStepParam();
}
if (ok) {
_gc.lastStepName = stepName;
_gc.ts = Date.now();
return true;
}
}
return false;
}
function _gcIsParamList(list) {
const items = Array.from(list.querySelectorAll(GC_ITEM_SEL));
const n = items.filter(it => { const t = _gcText(it) || _gcLabel(it); return GC_DUR_TEXT_RE.test(t) || GC_AR_TEXT_RE.test(t); }).length;
return n > 0 && n * 2 >= items.length;
}
function grokComposerArrowCtl(e) {
if (rootDomain !== 'grok.com' || !e || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return null;
if (e.ctrlKey || e.altKey || e.metaKey) return null;
const ae = document.activeElement;
const pop = _gcOpenPopover();
if (pop) {
return { kind: 'popover', pop, cur: (ae && pop.contains(ae)) ? ae : null };
}
if (!ae || ae === document.body || ae === document.documentElement || _gcOwn(ae)) return null;
const opt = ae.closest && ae.closest(GC_ITEM_SEL);
const list = ae.closest && ae.closest('[role="listbox"], [role="menu"], [role="radiogroup"], [data-radix-menu-content], [data-radix-popper-content-wrapper]');
if (list && _gcIsParamList(list)) return { kind: 'list', list, cur: opt || ae };
const comp = grokFindComposer();
if (comp && comp.contains(ae)) {
for (const kind of ['duration', 'aspect']) {
const c = _gcParamControl(kind, comp);
if (!c) continue;
const grp = c.closest('[role="radiogroup"], [role="group"], [role="tablist"], [role="toolbar"]');
const box = grp && comp.contains(grp) ? grp : c;
if (box !== ae && !box.contains(ae)) continue;
if (/^(SELECT|INPUT)$/.test(ae.tagName)) return { kind: 'native', box, cur: ae };
if (ae === c && c.getAttribute('aria-haspopup')) return { kind: 'trigger', box, cur: c };
return { kind: 'group', box, cur: ae, re: kind === 'duration' ? GC_DUR_TEXT_RE : GC_AR_TEXT_RE };
}
}
if (typeof grokCycleWhere === 'function' && grokCycleWhere() === 'param') {
return { kind: 'param_fallback', cur: ae };
}
return null;
}
function _gcArrowStep(list, cur, down) {
if (!list.length) return null;
let i = -1;
if (cur) {
i = list.indexOf(cur);
if (i < 0) {
i = list.findIndex(item => item === cur || item.contains(cur));
}
}
if (i < 0) i = list.findIndex(_gcIsOn);
if (i < 0) return list[down ? 0 : list.length - 1];
return list[(i + (down ? 1 : -1) + list.length) % list.length];
}
if (rootDomain === 'grok.com') {
window.addEventListener('keydown', function grokComposerArrows(e) {
if (window.capturingFor !== null) return;
const t = grokComposerArrowCtl(e);
if (!t) return;
e.__mossadGrokCtlArrow = true;
const down = e.key === 'ArrowDown';
if (t.kind === 'native') { e.stopImmediatePropagation(); return; }
e.preventDefault();
e.stopImmediatePropagation();
if (t.kind === 'trigger') {
mossadPressEl(t.cur);
setTimeout(() => {
const pop = _gcOpenPopover();
if (pop) {
const items = Array.from(pop.querySelectorAll(GC_ITEM_SEL)).filter(x => _gcShown(x) && _gcUsable(x));
if (items.length) {
const nx = down ? items[0] : items[items.length - 1];
if (!nx.hasAttribute('tabindex')) nx.setAttribute('tabindex', '-1');
_gcFocus(nx);
try {
nx.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true }));
nx.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, cancelable: true }));
} catch (_) {}
}
}
}, 60);
return;
}
if (t.kind === 'popover' || t.kind === 'list') {
const rootEl = t.pop || t.list;
const items = Array.from(rootEl.querySelectorAll(GC_ITEM_SEL)).filter(x => _gcShown(x) && _gcUsable(x));
if (!items.length) return;
const curItem = (t.cur && (t.cur.closest(GC_ITEM_SEL) || t.cur)) || null;
const nx = _gcArrowStep(items, curItem, down);
if (nx) {
if (!nx.hasAttribute('tabindex')) nx.setAttribute('tabindex', '-1');
_gcFocus(nx);
try {
nx.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true }));
nx.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, cancelable: true }));
} catch (_) {}
}
return;
}
if (t.kind === 'group') {
let opts = Array.from(t.box.querySelectorAll('[role="radio"], [role="tab"], [role="option"], button')).filter(x => _gcShown(x) && _gcUsable(x));
if (t.box === t.cur && t.cur.parentElement) {
opts = Array.from(t.cur.parentElement.querySelectorAll('button, [role="radio"], [role="tab"]')).filter(x => _gcShown(x) && _gcUsable(x) && (t.re.test(_gcText(x)) || t.re.test(_gcLabel(x))));
}
const curOpt = opts.find(x => x === t.cur || x.contains(t.cur)) || null;
const nx = _gcArrowStep(opts, curOpt, down);
if (nx && nx !== curOpt) { mossadPressEl(nx); _gcFocus(nx); }
return;
}
if (t.kind === 'param_fallback') {
const comp = grokFindComposer();
const d = comp && grokFindDurationControl(comp);
const a = comp && grokFindAspectControl(comp);
const targetCtl = d || a;
if (targetCtl) {
mossadPressEl(targetCtl);
setTimeout(() => {
const pop = _gcOpenPopover();
if (pop) {
const items = Array.from(pop.querySelectorAll(GC_ITEM_SEL)).filter(x => _gcShown(x) && _gcUsable(x));
if (items.length) {
const nx = down ? items[0] : items[items.length - 1];
if (!nx.hasAttribute('tabindex')) nx.setAttribute('tabindex', '-1');
_gcFocus(nx);
try {
nx.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true }));
nx.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, cancelable: true }));
} catch (_) {}
}
}
}, 60);
}
return;
}
}, true);
window.addEventListener('keydown', function grokComposerEnterKey(e) {
if (rootDomain !== 'grok.com' || window.capturingFor !== null) return;
if (e.key !== 'Enter') return;
if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
const pop = _gcOpenPopover();
if (pop) {
const ae = document.activeElement;
const item = (ae && pop.contains(ae)) ? ((ae.closest && ae.closest(GC_ITEM_SEL)) || ae) : null;
if (item && item.isConnected) {
e.preventDefault();
e.stopImmediatePropagation();
mossadPressEl(item);
}
return;
}
const ae = document.activeElement;
if (grokIsPromptInput(e.target || ae)) {
grokCaptureCurrentPrompt();
return;
}
if (grokCycleWhere() === 'mode' && typeof window.triggerGrokSubmit === 'function') {
e.preventDefault();
e.stopImmediatePropagation();
grokCaptureCurrentPrompt();
window.triggerGrokSubmit();
}
}, true);
window.addEventListener('keydown', function grokCycleKey(e) {
if (rootDomain !== 'grok.com' || window.capturingFor !== null) return;
if (!config.hk || !hotkeyMatches(e, config.hk.grokCycle)) return;
if (_gcOwn(e.target) || _gcOwn(document.activeElement)) return;
e.preventDefault();
e.stopImmediatePropagation();
if (e.repeat) return;
grokCycleFocus();
}, true);
document.addEventListener('pointerdown', (e) => {
if (rootDomain !== 'grok.com' || !e.target) return;
const t = e.target;
if (t.closest && t.closest('[data-filmstrip-item], button[aria-label*="Thumbnail"], button[aria-label*="thumbnail"], a[href*="/imagine/post/"], [data-sidebar-item], #mossad-playlist-panel')) {
grokResetCycleState();
}
const btn = t.closest && t.closest('button, [role="button"]');
if (btn && !_gcOwn(btn)) {
const comp = grokFindComposer(grokFindPromptInput(true));
if (comp && comp.contains(btn)) {
const isSubmit = btn.getAttribute('type') === 'submit' ||
btn.querySelector('g[id*="arrow-up"]') ||
(/rounded-full/.test(btn.className || '') && btn.querySelector('svg')) ||
/(send|submit|make video|generate|отправить|создать)/i.test(btn.getAttribute('aria-label') || '');
if (isSubmit) grokCaptureCurrentPrompt();
}
}
}, true);
window.addEventListener('popstate', () => {
if (typeof grokResetCycleState === 'function') {
grokResetCycleState();
}
});
}

// ── src/engines/grok/key-guard.js ──
const GROK_KEYGUARD_MS = 300;
const _kg = { src: null, codes: new Set(), names: new Set(), until: 0, prev: null };
function mossadParseKeyList(str) {
const codes = new Set(), names = new Set();
const s = String(str || '');
for (let i = 0; i < s.length; i++) {
const ch = s[i];
if (ch === '{') {
const j = s.indexOf('}', i + 1);
const name = j > i + 1 ? s.slice(i + 1, j).trim() : '';
if (name && /^[A-Za-z][A-Za-z0-9]*$/.test(name)) {
const norm = name.toLowerCase() === 'space' ? 'Space' : name[0].toUpperCase() + name.slice(1);
codes.add(norm); names.add(norm === 'Space' ? ' ' : norm);
i = j; continue;
}
}
if (ch === ' ') { codes.add('Space'); continue; }
if (/\s/.test(ch)) continue;
const code = mossadCodeForKey(ch);
if (code) codes.add(code); else names.add(ch);
}
return { codes, names };
}
function _kgList() {
const src = String(config.grokNoPromptKeys == null ? '' : config.grokNoPromptKeys);
if (src !== _kg.src) { const p = mossadParseKeyList(src); _kg.src = src; _kg.codes = p.codes; _kg.names = p.names; }
return _kg;
}
function grokNoPromptKeyMatch(e) {
if (e.ctrlKey || e.altKey || e.metaKey) return false;
const l = _kgList();
return (!!e.code && l.codes.has(e.code)) || (typeof e.key === 'string' && l.names.has(e.key));
}
function _kgMossadHotkey(e, needHandled) {
if (!needHandled && mossadSpeedMatch(e)) return true;
if ((needHandled && !e.defaultPrevented) || !config.hk) return false;
if (config.hk.grokCycle && hotkeyMatches(e, config.hk.grokCycle)) return false;
for (const k of Object.keys(config.hk)) { if (hotkeyMatches(e, config.hk[k])) return true; }
if (typeof mossadExpandHotkeyMatch === 'function' && mossadExpandHotkeyMatch(e)) return true;
return false;
}
function _kgArm() { _kg.until = Date.now() + GROK_KEYGUARD_MS; _kg.prev = document.activeElement; }
if (rootDomain === 'grok.com' && config.grokNoPromptKeys === 'R') { config.grokNoPromptKeys = 'RWEZXGVC'; try { persistLocalConfig(); } catch (e) {} }
if (rootDomain === 'grok.com' && !config.npkExpandAdded) {
config.npkExpandAdded = true;
const cur = String(config.grokNoPromptKeys == null ? '' : config.grokNoPromptKeys);
if (!mossadParseKeyList(cur).codes.has('KeyF')) { config.grokNoPromptKeys = cur + 'F'; try { persistLocalConfig(); } catch (e) {} }
}
if (rootDomain === 'grok.com' && !config.npkHistNavAdded) {
config.npkHistNavAdded = true;
const cur = String(config.grokNoPromptKeys == null ? '' : config.grokNoPromptKeys);
let updated = cur;
if (!cur.includes('=')) updated += '=';
if (!cur.includes('-')) updated += '-';
if (updated !== cur) { config.grokNoPromptKeys = updated; try { persistLocalConfig(); } catch (e) {} }
}
if (rootDomain === 'grok.com') {
window.addEventListener('keydown', (e) => {
if (isEditableElement(document.activeElement)) return;
if (config.hk && config.hk.grokCycle && hotkeyMatches(e, config.hk.grokCycle)) return;
if (grokNoPromptKeyMatch(e) || _kgMossadHotkey(e, false)) _kgArm();
}, true);
const stopAtHtml = (e) => {
if (isEditableElement(document.activeElement) && !(Date.now() < _kg.until)) return;
if (grokNoPromptKeyMatch(e) || _kgMossadHotkey(e, true)) e.stopPropagation();
};
document.documentElement.addEventListener('keydown', stopAtHtml, false);
document.documentElement.addEventListener('keypress', stopAtHtml, false);
document.documentElement.addEventListener('keyup', stopAtHtml, false);
window.addEventListener('focusin', (e) => {
if (!(Date.now() < _kg.until)) return;
const t = e.target;
if (!isEditableElement(t) || isEditableElement(_kg.prev) || (t.closest && t.closest('[id^="mossad"]'))) return;
const prev = _kg.prev;
mossadDebug('hotkey', 'Grok увёл фокус в поле ввода — возвращаем', { code: t.tagName });
try { t.blur(); } catch (err) {}
if (prev && prev !== document.body && prev.isConnected && prev.focus) { try { prev.focus({ preventScroll: true }); } catch (err) {} }
}, true);
window.addEventListener('beforeinput', (e) => {
if (Date.now() < _kg.until && !isEditableElement(_kg.prev) && !(e.target.closest && e.target.closest('[id^="mossad"]'))) e.preventDefault();
}, true);
}
const MOSSAD_KEY_TOKENS = [
['{Backspace}', '⌫ Backspace'], ['{Enter}', '↵ Enter'], ['{Space}', '␣ Пробел'], ['{Tab}', '⇥ Tab'], ['{Escape}', 'Esc'],
['{ArrowUp}', '↑'], ['{ArrowDown}', '↓'], ['{ArrowLeft}', '←'], ['{ArrowRight}', '→'],
['{Delete}', 'Delete'], ['{Insert}', 'Insert'], ['{Home}', 'Home'], ['{End}', 'End'], ['{PageUp}', 'PageUp'], ['{PageDown}', 'PageDown'],
...Array.from({ length: 12 }, (_, i) => [`{F${i + 1}}`, `F${i + 1}`]),
...Array.from({ length: 10 }, (_, i) => [String(i), String(i)]),
['{Minus}', '- Minus'], ['{Equal}', '= Equal'], ['{BracketLeft}', '[ BracketLeft'], ['{BracketRight}', '] BracketRight'],
['{Backslash}', '\\ Backslash'], ['{Semicolon}', '; Semicolon'], ['{Quote}', "' Quote"], ['{Comma}', ', Comma'],
['{Period}', '. Period'], ['{Slash}', '/ Slash'], ['{Backquote}', '` Backquote'],
];
let _keyHelp = null;
function mossadCloseKeyHelp() { if (_keyHelp) { _keyHelp.cleanup(); _keyHelp.box.remove(); _keyHelp = null; } }
function mossadToggleKeyHelp(btn, input, opts) {
const o = opts || {};
const tokens = o.tokens || MOSSAD_KEY_TOKENS;
if (_keyHelp && _keyHelp.input === input) { mossadCloseKeyHelp(); return; }
mossadCloseKeyHelp();
if (!input) return;
const box = document.createElement('div');
box.id = 'mossad-key-help';
box.style.cssText = 'position:fixed;z-index:2147483646;background:rgba(17,24,39,0.97);border:1px solid #4b5563;border-radius:10px;padding:10px 12px;' +
'box-shadow:0 10px 30px rgba(0,0,0,0.6);color:#e5e7eb;font:12px system-ui,-apple-system,sans-serif;max-width:min(460px,96vw);max-height:60vh;overflow:auto;';
box.innerHTML = `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;"><b style="flex:1;">${LH(o.title || 'keyHelpTitle')}</b>` +
`<button data-kh="close" title="Закрыть (Esc)" style="background:transparent;border:none;color:#9ca3af;cursor:pointer;font-size:14px;">✕</button></div>` +
`<div style="display:flex;flex-wrap:wrap;gap:4px;">${tokens.map(([tok, lab]) =>
`<code data-kh-ins="${tok.replace(/"/g, '&quot;')}" title="Дописать ${tok.replace(/"/g, '&quot;')}" style="cursor:pointer;color:#93c5fd;background:#1f2937;border:1px solid #374151;border-radius:4px;padding:1px 5px;">${lab.replace(/</g, '&lt;')}</code>`).join('')}</div>` +
(o.note === '' ? '' : `<div style="margin-top:6px;color:#9ca3af;line-height:1.4;">${LH(o.note || 'keyHelpNote')}</div>`);
document.body.appendChild(box);
const markSel = () => {
if (!o.toggle) return;
const have = String(input.value || '').split(/[\s,;]+/).filter(Boolean);
box.querySelectorAll('[data-kh-ins]').forEach(c => {
const on = have.includes(c.getAttribute('data-kh-ins'));
c.classList.toggle('mossad-kh-on', on);
c.style.borderColor = on ? '#10b981' : '#374151';
c.style.color = on ? '#6ee7b7' : '#93c5fd';
c.title = (on ? 'Убрать ' : 'Добавить ') + c.getAttribute('data-kh-ins');
});
};
markSel();
try {
const r = (btn || input).getBoundingClientRect();
const vw = window.innerWidth || 1024;
box.style.left = Math.max(4, Math.min(r.left, vw - 470)) + 'px';
box.style.top = Math.max(4, r.bottom + 4) + 'px';
} catch (e) {}
const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); mossadCloseKeyHelp(); } };
const onDown = (e) => { const t = e.target; if (!box.contains(t) && t !== btn && t !== input) mossadCloseKeyHelp(); };
window.addEventListener('keydown', onKey, true);
document.addEventListener('pointerdown', onDown, true);
_keyHelp = { box, input, cleanup: () => { window.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onDown, true); } };
box.addEventListener('click', (e) => {
if (e.target.closest && e.target.closest('[data-kh="close"]')) { mossadCloseKeyHelp(); return; }
const ins = e.target.closest && e.target.closest('[data-kh-ins]');
if (!ins) return;
const tok = ins.getAttribute('data-kh-ins'), cur = String(input.value || '');
if (o.sep) {
const have = cur.split(/[\s,;]+/).filter(Boolean);
if (have.includes(tok)) {
if (!o.toggle) return;
input.value = have.filter(x => x !== tok).join(o.sep);
} else input.value = have.concat(tok).join(o.sep);
markSel();
} else input.value = cur + tok;
input.dispatchEvent(new Event('input', { bubbles: true }));
input.dispatchEvent(new Event('change', { bubbles: true }));
});
}

// ── src/engines/grok/quota.js ──
let _cachedGrokQuota = null;
let _lastGrokQuotaFetchAt = 0;
let _grokQuotaPillEl = null;
let _grokQuotaTickTimer = null;
let _grokQuotaFetchTimer = null;
try {
const _saved = sessionStorage.getItem('mossad_grok_quota');
if (_saved) _cachedGrokQuota = JSON.parse(_saved);
} catch (e) {}
function _grokHostWindow() {
try {
if (typeof unsafeWindow !== 'undefined' && unsafeWindow && unsafeWindow.document) return unsafeWindow;
} catch (e) {}
return window;
}
const _grokEsc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function _decodeVarint(buf, offset) {
let result = 0;
let shift = 0;
let pos = offset;
while (pos < buf.length) {
const byte = buf[pos++];
result |= (byte & 0x7f) << shift;
if ((byte & 0x80) === 0) break;
shift += 7;
}
return { value: result, next: pos };
}
function _parseProtobufTimestamp(buf, offset, length) {
const end = offset + length;
let pos = offset;
let seconds = 0;
let nanos = 0;
while (pos < end) {
const tag = buf[pos++];
const field = tag >> 3;
const wire = tag & 0x07;
if (wire === 0) {
const decoded = _decodeVarint(buf, pos);
pos = decoded.next;
if (field === 1) seconds = decoded.value;
else if (field === 2) nanos = decoded.value;
} else {
break;
}
}
if (!seconds) return null;
return new Date(seconds * 1000 + nanos / 1e6).toISOString();
}
function _parseGrpcWebCreditsConfig(buffer) {
const buf = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
if (buf.length < 10) return null;
let usagePercent = null;
const productUsage = [];
let periodStart = null;
let periodEnd = null;
for (let i = 0; i < buf.length - 5; i++) {
if (buf[i] === 0x0d) {
const view = new DataView(buf.buffer, buf.byteOffset + i + 1, 4);
const val = Math.round(view.getFloat32(0, true));
if (val >= 0 && val <= 100) usagePercent = val;
break;
}
}
for (let i = 0; i < buf.length - 7; i++) {
if (buf[i] === 0x3a && buf[i + 1] === 0x07 && buf[i + 2] === 0x08) {
const product = buf[i + 3];
if (buf[i + 4] === 0x15) {
const view = new DataView(buf.buffer, buf.byteOffset + i + 5, 4);
const pct = Math.round(view.getFloat32(0, true));
if (pct >= 0 && pct <= 100) {
productUsage.push({ product, usagePercent: pct });
}
}
}
}
for (let i = 0; i < buf.length - 4; i++) {
if (buf[i] === 0x42 && buf[i + 1] > 0 && buf[i + 1] < 40) {
const blockLen = buf[i + 1];
const blockStart = i + 2;
const blockEnd = blockStart + blockLen;
if (blockEnd > buf.length) continue;
let pos = blockStart;
while (pos < blockEnd - 1) {
const tag = buf[pos++];
const field = tag >> 3;
const wire = tag & 0x07;
if (wire === 2) {
const len = buf[pos++];
if (field === 2 && !periodStart) {
periodStart = _parseProtobufTimestamp(buf, pos, len);
} else if (field === 3 && !periodEnd) {
periodEnd = _parseProtobufTimestamp(buf, pos, len);
}
pos += len;
} else if (wire === 0) {
const decoded = _decodeVarint(buf, pos);
pos = decoded.next;
} else {
break;
}
}
if (periodStart || periodEnd) break;
}
}
if (usagePercent === null && productUsage.length === 0) {
if (periodStart || periodEnd) {
return {
usagePercent: 0,
currentPeriod: { type: 'weekly', start: periodStart, end: periodEnd },
productUsage: [],
};
}
return null;
}
return {
usagePercent: usagePercent ?? 0,
currentPeriod: { type: 'weekly', start: periodStart, end: periodEnd },
productUsage,
};
}
function _finiteNum(v) {
if (typeof v === 'number' && Number.isFinite(v)) return v;
if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
return null;
}
function _isoFromAny(v) {
if (!v) return null;
if (typeof v === 'string' || typeof v === 'number') {
const d = new Date(v);
return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
if (typeof v === 'object') {
const sec = _finiteNum(v.seconds);
if (sec == null) return null;
const nanos = _finiteNum(v.nanos) || 0;
return new Date(sec * 1000 + nanos / 1e6).toISOString();
}
return null;
}
function _parseCreditsJson(text) {
let obj;
try { obj = JSON.parse(text); } catch (e) { return null; }
if (!obj || typeof obj !== 'object') return null;
const cfg = obj.config && typeof obj.config === 'object' ? obj.config : obj;
const pct = _finiteNum(cfg.creditUsagePercent != null ? cfg.creditUsagePercent : cfg.credit_usage_percent);
const period = cfg.currentPeriod || cfg.current_period || {};
const end = _isoFromAny(period.end) || _isoFromAny(cfg.billingPeriodEnd || cfg.billing_period_end);
const start = _isoFromAny(period.start) || _isoFromAny(cfg.billingPeriodStart || cfg.billing_period_start);
if (pct == null && !end && !start) return null;
return {
usagePercent: pct == null ? 0 : Math.round(pct),
currentPeriod: { type: 'weekly', start, end },
};
}
const GROK_CREDIT_PATHS = [
'/grok_api_v2.GrokBuildBilling/GetGrokCreditsConfig',
'/prod_mc_billing.ConsumerUiSvc/GetGrokUsageInfo',
];
function _isWeeklyCreditsUrl(urlStr) {
return typeof urlStr === 'string' && (urlStr.includes('GetGrokCreditsConfig') || urlStr.includes('GetGrokUsageInfo'));
}
async function _readCreditsResponse(res) {
const grpcStatus = res.headers.get('grpc-status');
if (grpcStatus && grpcStatus !== '0') return null;
const ctype = (res.headers.get('content-type') || '').toLowerCase();
if (ctype.includes('json')) {
const text = await res.clone().text().catch(() => '');
return _parseCreditsJson(text);
}
const buf = await res.clone().arrayBuffer().catch(() => null);
if (!buf) return null;
const proto = _parseGrpcWebCreditsConfig(buf);
if (proto && typeof proto.usagePercent === 'number') return proto;
try {
const text = new TextDecoder().decode(buf).replace(/^\s+/, '');
if (text.startsWith('{')) return _parseCreditsJson(text);
} catch (e) {}
return null;
}
function rememberGrokQuota(parsed, source) {
if (!parsed || typeof parsed.usagePercent !== 'number') return false;
_cachedGrokQuota = { ...parsed, source: source || 'api' };
_lastGrokQuotaFetchAt = Date.now();
try {
sessionStorage.setItem('mossad_grok_quota', JSON.stringify(_cachedGrokQuota));
} catch (e) {}
updateGrokQuotaPill();
return true;
}
async function _fetchWithTimeout(url, options, timeoutMs) {
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), timeoutMs);
try {
const w = _grokHostWindow();
return await w.fetch.call(w, url, { ...options, signal: controller.signal });
} finally {
clearTimeout(timer);
}
}
async function fetchGrokCreditsConfig(maxAttempts = 1) {
const origin = _grokHostWindow().location.origin;
const protoInit = {
method: 'POST',
credentials: 'include',
headers: {
'content-type': 'application/grpc-web+proto',
'x-grpc-web': '1',
'x-user-agent': 'connect-es/2.1.1',
},
body: new Uint8Array([0, 0, 0, 0, 0]),
};
const jsonInit = {
method: 'POST',
credentials: 'include',
headers: {
'content-type': 'application/json',
accept: 'application/json',
'connect-protocol-version': '1',
},
body: '{}',
};
let lastErr = null;
for (let attempt = 1; attempt <= maxAttempts; attempt++) {
for (const path of GROK_CREDIT_PATHS) {
const url = origin + path;
for (const init of [protoInit, jsonInit]) {
try {
const res = await _fetchWithTimeout(url, init, 8000);
if (!res.ok) throw new Error('HTTP ' + res.status);
const parsed = await _readCreditsResponse(res);
if (parsed && typeof parsed.usagePercent === 'number') return parsed;
lastErr = new Error('empty credits response');
} catch (e) {
lastErr = e;
}
}
}
if (attempt < maxAttempts) await new Promise(r => setTimeout(r, 350 * attempt));
}
if (lastErr) throw lastErr;
return null;
}
async function grokFetchQuota(force = false, maxAttempts = 1) {
const now = Date.now();
if (!force && _cachedGrokQuota && typeof _cachedGrokQuota.usagePercent === 'number' && (now - _lastGrokQuotaFetchAt) < 300000) {
return _cachedGrokQuota;
}
try {
const parsed = await fetchGrokCreditsConfig(maxAttempts);
if (parsed && typeof parsed.usagePercent === 'number') {
rememberGrokQuota(parsed, 'api');
return _cachedGrokQuota;
}
} catch (e) {
}
return _cachedGrokQuota;
}
function grokGetCachedQuota() {
return _cachedGrokQuota;
}
function detectGrokSubscription(cachedUsage) {
try {
const fullText = (document.body?.innerText || '').toLowerCase();
const headerEl = document.querySelector('header, nav, [class*="header"], [data-testid*="top"]');
const headerText = headerEl ? headerEl.innerText.toLowerCase() : '';
const blob = headerText + '\n' + fullText;
const headerClean = headerText.replace(/(?:upgrade\s+to|get|try|subscribe\s+to|перейти\s+на)\s+super\s*grok/gi, '');
const blobClean = (headerClean + '\n' + fullText).replace(/(?:upgrade\s+to|get|try|subscribe\s+to|перейти\s+на)\s+super\s*grok/gi, '');
const planStr = String(cachedUsage?.subscriptionTier || cachedUsage?.plan || cachedUsage?.tier || '').toLowerCase();
if (/super/.test(planStr) || /supergrok|grok\s*heavy/.test(headerClean)) return 'super';
if (/premium/.test(planStr) || blobClean.includes('premium+') || blobClean.includes('premium plus') || /\bpremium\b/.test(headerClean)) {
return 'premium';
}
const loginBtn = document.querySelector(
'a[href*="login"], a[href*="sign-in"], button[aria-label*="sign in" i], button[aria-label*="log in" i], [data-testid*="login"]'
);
if (loginBtn && !/sign\s*out|log\s*out|выйти|выход/.test(blob)) {
return 'guest';
}
return 'free';
} catch (e) {
return 'free';
}
}
function getGrokTierLetter(tierId) {
if (tierId === 'super') return 'S';
if (tierId === 'premium') return 'P';
return 'F';
}
function getGrokTierColor(tierId) {
if (tierId === 'super') return '#34d399';
if (tierId === 'premium') return '#60a5fa';
return '#9ca3af';
}
function getGrokUsagePercentStr(cachedUsage) {
if (!cachedUsage || typeof cachedUsage.usagePercent !== 'number') {
return '—';
}
const pct = Math.max(0, Math.min(100, Math.round(cachedUsage.usagePercent)));
return pct + '%';
}
function getGrokQuotaPctColor(cachedUsage) {
if (!cachedUsage || typeof cachedUsage.usagePercent !== 'number') return '#9ca3af';
const pct = cachedUsage.usagePercent;
if (pct >= 90) return '#ef4444';
if (pct >= 70) return '#f59e0b';
return '#10b981';
}
function formatGrokResetTime(resetIso, mode = 'auto') {
if (!resetIso) return '';
const end = new Date(resetIso).getTime();
if (!Number.isFinite(end)) return '';
const sec = Math.max(0, Math.floor((end - Date.now()) / 1000));
const days = Math.floor(sec / 86400);
const remHours = Math.floor((sec % 86400) / 3600);
const totalHours = Math.floor(sec / 3600);
if (mode === 'hours') {
return totalHours + 'ч';
}
if (mode === 'both') {
if (days >= 1) {
return `${days}д ${remHours}ч`;
}
return totalHours + 'ч';
}
if (days >= 1) {
return days + 'д';
}
return totalHours + 'ч';
}
function buildGrokQuotaText(cachedUsage, cfg) {
const sep = (cfg && cfg.grokQuotaSep != null) ? cfg.grokQuotaSep : ' · ';
const mode = (cfg && cfg.grokQuotaTimeMode) || 'auto';
const pctStr = getGrokUsagePercentStr(cachedUsage);
const tierId = detectGrokSubscription(cachedUsage);
const tierLetter = getGrokTierLetter(tierId);
const resetIso = cachedUsage?.currentPeriod?.end;
const timeStr = formatGrokResetTime(resetIso, mode);
const parts = [pctStr];
if (timeStr) parts.push(timeStr);
parts.push(tierLetter);
return parts.join(sep);
}
function renderGrokQuotaHtml(cachedUsage, cfg) {
const isCompact = !!(cfg && cfg.grokPillsCompact);
const pctStr = getGrokUsagePercentStr(cachedUsage);
const pctColor = getGrokQuotaPctColor(cachedUsage);
if (isCompact) {
return `<span style="color:${pctColor};font-weight:700;">${_grokEsc(pctStr)}</span>`;
}
const sep = (cfg && cfg.grokQuotaSep != null) ? cfg.grokQuotaSep : ' · ';
const mode = (cfg && cfg.grokQuotaTimeMode) || 'auto';
const tierId = detectGrokSubscription(cachedUsage);
const tierLetter = getGrokTierLetter(tierId);
const tierColor = getGrokTierColor(tierId);
const resetIso = cachedUsage?.currentPeriod?.end;
const timeStr = formatGrokResetTime(resetIso, mode);
let html = `<span style="color:${pctColor};font-weight:700;">${_grokEsc(pctStr)}</span>`;
if (timeStr) {
html += `<span style="color:#6b7280;margin:0 2px;">${_grokEsc(sep)}</span><span style="color:#d1d5db;">${_grokEsc(timeStr)}</span>`;
}
html += `<span style="color:#6b7280;margin:0 2px;">${_grokEsc(sep)}</span><span style="color:${tierColor};font-weight:700;">${_grokEsc(tierLetter)}</span>`;
return html;
}
let _grokPillsWrapEl = null;
function getOrCreateGrokPillsWrap() {
if (!_grokPillsWrapEl || !_grokPillsWrapEl.isConnected) {
let existing = document.getElementById('mossad-grok-pills-wrap');
if (existing) {
_grokPillsWrapEl = existing;
} else {
_grokPillsWrapEl = document.createElement('div');
_grokPillsWrapEl.id = 'mossad-grok-pills-wrap';
_grokPillsWrapEl.style.cssText = `
                    position: fixed; z-index: 9999999;
                    display: inline-flex; align-items: center; gap: 8px;
                    pointer-events: auto;
                    cursor: move;
                    user-select: none;
                `;
initGrokPillsWrapDrag(_grokPillsWrapEl);
_grokPillsWrapEl.addEventListener('dblclick', (e) => {
e.preventDefault();
e.stopPropagation();
toggleGrokPillsCompact();
});
document.body.appendChild(_grokPillsWrapEl);
const updBtn = document.createElement('button');
updBtn.id = 'mossad-pills-update-btn';
updBtn.type = 'button';
updBtn.textContent = '🌐';
const curVer = (typeof SCRIPT_VERSION !== 'undefined' ? SCRIPT_VERSION : (typeof GM_info !== 'undefined' && GM_info.script ? GM_info.script.version : '')) || '';
updBtn.title = `MOSSAD v${curVer} — 1 клик: проверить/ждать · 2 клика или по красному: обновить сразу`;
updBtn.style.cssText = 'order:50; background:rgba(17,24,39,0.88); border:1px solid rgba(75,85,99,0.65); border-radius:9999px; color:#e5e7eb; cursor:pointer; font-size:11px; line-height:1; width:22px; height:22px; padding:0; display:inline-flex; align-items:center; justify-content:center; box-shadow:0 4px 16px rgba(0,0,0,0.5); transition:all 0.2s;';
updBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
let _updClickTimer = null;
updBtn.onclick = (e) => {
e.stopPropagation();
if (typeof window.mossadGetUpdateTurboActive === 'function' && window.mossadGetUpdateTurboActive()) {
if (typeof window.mossadOpenUpdateTab === 'function') window.mossadOpenUpdateTab();
return;
}
if (_updClickTimer) clearTimeout(_updClickTimer);
_updClickTimer = setTimeout(() => {
_updClickTimer = null;
if (typeof window.mossadCheckOrWaitUpdate === 'function') window.mossadCheckOrWaitUpdate();
}, 230);
};
updBtn.ondblclick = (e) => {
e.preventDefault();
e.stopPropagation();
if (_updClickTimer) { clearTimeout(_updClickTimer); _updClickTimer = null; }
if (typeof window.mossadOpenUpdateTab === 'function') window.mossadOpenUpdateTab();
};
window.addEventListener('mossad:update-state-changed', (ev) => {
const st = ev && ev.detail && ev.detail.state;
if (st === 'turbo' || st === 'update') {
updBtn.style.borderColor = '#ef4444';
updBtn.style.background = 'rgba(239,68,68,0.28)';
} else {
updBtn.style.borderColor = 'rgba(75,85,99,0.65)';
updBtn.style.background = 'rgba(17,24,39,0.88)';
}
});
_grokPillsWrapEl.appendChild(updBtn);
const triBtn = document.createElement('button');
triBtn.id = 'mossad-pills-menu-tri';
triBtn.type = 'button';
triBtn.textContent = '▶';
triBtn.title = 'Переключить меню MOSSAD (действие slideshowPanel)';
triBtn.style.cssText = 'order:999; background:rgba(17,24,39,0.88); border:1px solid rgba(75,85,99,0.65); border-radius:9999px; color:#93c5fd; cursor:pointer; font-size:10px; line-height:1; width:22px; height:22px; padding:0; display:inline-flex; align-items:center; justify-content:center; box-shadow:0 4px 16px rgba(0,0,0,0.5);';
triBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
triBtn.onclick = (e) => {
e.stopPropagation();
if (typeof window.cycleWidgetMenuState === 'function') window.cycleWidgetMenuState();
};
_grokPillsWrapEl.appendChild(triBtn);
}
}
const pos = (typeof mossadGetPillsPos === 'function') ? mossadGetPillsPos() : config.grokQuotaPos;
if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') {
_grokPillsWrapEl.style.left = pos.left + 'px';
_grokPillsWrapEl.style.top = pos.top + 'px';
_grokPillsWrapEl.style.transform = 'none';
} else {
_grokPillsWrapEl.style.left = '50%';
_grokPillsWrapEl.style.top = '10px';
_grokPillsWrapEl.style.transform = 'translateX(-50%)';
}
return _grokPillsWrapEl;
}
function toggleGrokPillsCompact() {
config.grokPillsCompact = !config.grokPillsCompact;
Settings.save();
updateGrokQuotaPill();
if (typeof updateGrokHistoryPill === 'function') {
updateGrokHistoryPill();
}
showToast(config.grokPillsCompact ? '▫ Компактный вид плашек' : '▪ Развёрнутый вид плашек');
}
function initGrokPillsWrapDrag(wrap) {
let startX = 0, startY = 0;
let initialLeft = 0, initialTop = 0;
let isDragging = false;
let dragThresholdPassed = false;
const onPointerMove = (e) => {
if (!isDragging) return;
const dx = e.clientX - startX;
const dy = e.clientY - startY;
if (!dragThresholdPassed && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
dragThresholdPassed = true;
}
if (!dragThresholdPassed) return;
let newLeft = initialLeft + dx;
let newTop = initialTop + dy;
const vw = window.innerWidth || 1024;
const vh = window.innerHeight || 768;
const rect = wrap.getBoundingClientRect();
newLeft = Math.max(4, Math.min(newLeft, vw - rect.width - 4));
newTop = Math.max(4, Math.min(newTop, vh - rect.height - 4));
wrap.style.left = newLeft + 'px';
wrap.style.top = newTop + 'px';
wrap.style.transform = 'none';
};
const onPointerUp = (e) => {
if (!isDragging) return;
isDragging = false;
window.removeEventListener('pointermove', onPointerMove, true);
window.removeEventListener('pointerup', onPointerUp, true);
if (dragThresholdPassed) {
const rect = wrap.getBoundingClientRect();
const pos = { left: Math.round(rect.left), top: Math.round(rect.top) };
if (typeof mossadSetPillsPos === 'function') mossadSetPillsPos(pos);
else { config.grokQuotaPos = pos; Settings.save(); }
}
};
wrap.addEventListener('pointerdown', (e) => {
if (e.button !== 0) return;
const rect = wrap.getBoundingClientRect();
startX = e.clientX;
startY = e.clientY;
initialLeft = rect.left;
initialTop = rect.top;
isDragging = true;
dragThresholdPassed = false;
window.addEventListener('pointermove', onPointerMove, true);
window.addEventListener('pointerup', onPointerUp, true);
});
}
function _checkGrokPillsWrapVisibility() {
if (!_grokPillsWrapEl) return;
const hidden = (typeof mossadGetPillsHidden === 'function')
? mossadGetPillsHidden()
: (sessionStorage.getItem('mossad_grok_pills_hidden') === 'true');
if (hidden) {
_grokPillsWrapEl.style.display = 'none';
return;
}
const watchVisible = Boolean(document.getElementById('mossad-watch-pill')) && (!config || config.checkHistory !== false);
const quotaVisible = rootDomain === 'grok.com' && config.grokQuotaEnabled !== false;
const histVisible = rootDomain === 'grok.com' && config.grokHistPillEnabled !== false;
_grokPillsWrapEl.style.display = (quotaVisible || histVisible || watchVisible) ? 'inline-flex' : 'none';
}
window.getOrCreateMossadPillsWrap = getOrCreateGrokPillsWrap;
window.checkMossadPillsWrapVisibility = _checkGrokPillsWrapVisibility;
function updateGrokQuotaPill() {
if (rootDomain !== 'grok.com') return;
const wrap = getOrCreateGrokPillsWrap();
if (!wrap) return;
if (config.grokQuotaEnabled === false) {
if (_grokQuotaPillEl) _grokQuotaPillEl.style.display = 'none';
_checkGrokPillsWrapVisibility();
return;
}
if (!_grokQuotaPillEl || !_grokQuotaPillEl.isConnected) {
_grokQuotaPillEl = document.createElement('div');
_grokQuotaPillEl.id = 'mossad-grok-quota-pill';
_grokQuotaPillEl.style.cssText = `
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
_grokQuotaPillEl.addEventListener('click', (e) => {
if (e.detail === 1) {
grokFetchQuota(true).then(() => {
showToast('✓ Квота Grok обновлена');
}).catch(() => {
showToast('Ошибка обновления квоты');
});
}
});
if (wrap.firstChild) {
wrap.insertBefore(_grokQuotaPillEl, wrap.firstChild);
} else {
wrap.appendChild(_grokQuotaPillEl);
}
}
_grokQuotaPillEl.style.display = 'inline-flex';
_grokQuotaPillEl.innerHTML = renderGrokQuotaHtml(_cachedGrokQuota, config);
const pctNum = (_cachedGrokQuota && typeof _cachedGrokQuota.usagePercent === 'number') ? Math.round(_cachedGrokQuota.usagePercent) : null;
const tierId = detectGrokSubscription(_cachedGrokQuota);
const tierLetter = getGrokTierLetter(tierId);
const resetIso = _cachedGrokQuota?.currentPeriod?.end;
const timeStr = formatGrokResetTime(resetIso, config.grokQuotaTimeMode || 'auto');
let tooltip = `Grok Quota: ${getGrokUsagePercentStr(_cachedGrokQuota)}`;
if (pctNum != null) {
tooltip += ` израсходовано (${Math.max(0, 100 - pctNum)}% осталось)`;
}
if (resetIso) {
tooltip += `\nСброс через: ${timeStr} (${new Date(resetIso).toLocaleString()})`;
}
tooltip += `\nТариф: ${tierId === 'super' ? 'SuperGrok' : tierId === 'premium' ? 'Premium' : 'Free'} (${tierLetter})`;
tooltip += `\n(Клик — обновить, двойной клик — компактный вид, зажатие — переместить)`;
_grokQuotaPillEl.title = tooltip;
_checkGrokPillsWrapVisibility();
}
function initGrokQuotaFetchInterceptor() {
try {
const page = _grokHostWindow();
if (page._mossadQuotaFetchHooked) return;
page._mossadQuotaFetchHooked = true;
const origFetch = page.fetch.bind(page);
page.fetch = async function (input, init) {
const res = await origFetch(input, init);
try {
const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
if (typeof urlStr === 'string' && res.ok && _isWeeklyCreditsUrl(urlStr)) {
const parsed = await _readCreditsResponse(res);
if (parsed && typeof parsed.usagePercent === 'number') {
rememberGrokQuota(parsed, 'intercepted');
}
}
} catch (e) {}
return res;
};
} catch (e) {}
}
function initGrokQuota() {
if (rootDomain !== 'grok.com') return;
initGrokQuotaFetchInterceptor();
updateGrokQuotaPill();
setTimeout(() => {
grokFetchQuota(false, 3).catch(() => {});
}, 1200);
if (!_grokQuotaTickTimer) {
_grokQuotaTickTimer = setInterval(() => {
if (rootDomain === 'grok.com' && config.grokQuotaEnabled !== false) {
updateGrokQuotaPill();
}
}, 60000);
}
if (!_grokQuotaFetchTimer) {
_grokQuotaFetchTimer = setInterval(() => {
if (rootDomain === 'grok.com' && config.grokQuotaEnabled !== false && document.visibilityState !== 'hidden') {
grokFetchQuota(true, 1).catch(() => {});
}
}, 300000);
}
}
function safeInitGrokQuota() {
try {
initGrokQuota();
} catch (err) {
console.error('[MOSSAD] initGrokQuota error:', err);
}
}
if (rootDomain === 'grok.com') {
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', safeInitGrokQuota);
} else {
safeInitGrokQuota();
}
}

// ── src/engines/grok/history-nav.js ──
const GROK_HIST_MAX_AGE_MS = 60 * 60 * 1000;
let _grokSlideHistIndex = -1;
let _grokCandidateSlide = null;
let _grokHistTickTimer = null;
let _grokIsNavigatingHistory = false;
let _grokHistoryPillEl = null;
function isGrokInsideConversation() {
if (rootDomain !== 'grok.com') return false;
if (typeof isGrokSavedPage === 'function' && isGrokSavedPage()) return false;
if (location.pathname === '/imagine' || location.pathname === '/imagine/') return false;
if (location.pathname.startsWith('/chat') || location.pathname.startsWith('/c/')) {
if (!document.querySelector('[data-filmstrip-item="true"], button[aria-label*="Thumbnail"], button[aria-label*="thumbnail"]')) {
return false;
}
}
if (typeof isGrokPostPage === 'function' && isGrokPostPage()) {
return true;
}
try {
const u = new URL(location.href);
if (u.searchParams.get('conversation') || u.searchParams.get('conv')) return true;
} catch (e) {}
return false;
}
function isGrokGeneratingNow() {
if (!isGrokInsideConversation()) return false;
const progress = document.querySelector('[role="progressbar"], [data-testid*="progress"], [aria-label*="Generating"], [aria-label*="generating"], .animate-spin');
if (progress) {
const main = document.querySelector('main, [role="main"], div[role="dialog"]');
if (main && (main.contains(progress) || progress.closest('main, [role="dialog"]'))) {
return true;
}
}
const candidateTexts = Array.from(document.querySelectorAll('main span, main p, div[role="dialog"] span, div[role="dialog"] p'));
for (const el of candidateTexts) {
const txt = (el.textContent || '').trim().toLowerCase();
if (/^(generating|creating|rendering|preparing|генерация|создание|подготовка)/i.test(txt)) {
return true;
}
}
const vid = document.querySelector('main video, div[role="dialog"] video');
if (vid && !vid.src && !vid.querySelector('source') && !vid.currentSrc) {
return true;
}
return false;
}
function isGrokGenerationFailed() {
if (rootDomain !== 'grok.com' || !isGrokInsideConversation()) return false;
const alerts = Array.from(document.querySelectorAll('[role="alert"], [data-testid*="error"], div[class*="error"]'));
for (const el of alerts) {
const txt = (el.textContent || '').trim().toLowerCase();
if (/fail|error|not found|could not|не удалось|ошибка/i.test(txt)) {
return true;
}
}
const texts = Array.from(document.querySelectorAll('main p, main h2, main h3, div[role="dialog"] p, div[role="dialog"] h2, div[role="dialog"] h3'));
for (const el of texts) {
const txt = (el.textContent || '').trim().toLowerCase();
if (txt.includes('generation failed') || txt.includes('failed to generate') || txt.includes('post not found') || txt.includes('something went wrong') || txt.includes('не удалось сгенерировать') || txt.includes('ошибка генерации')) {
return true;
}
}
return false;
}
function _handleFailedGenerationIfAny() {
if (!isGrokGenerationFailed()) return;
const curUrl = location.href;
const curUuid = typeof grokExtractUuid === 'function' ? grokExtractUuid(location.pathname) : '';
const convId = _getGrokConvKey();
let history = _loadGrokSlideHistory(convId);
const initialLen = history.length;
history = history.filter(item => {
if (curUrl && item.url === curUrl) return false;
if (curUuid && item.uuid && item.uuid.toLowerCase() === curUuid.toLowerCase()) return false;
return true;
});
if (history.length !== initialLen) {
_saveGrokSlideHistory(history, convId);
if (_grokSlideHistIndex >= history.length) {
_grokSlideHistIndex = history.length - 1;
}
updateGrokHistoryPill();
}
showToast('⚠️ Генерация не удалась — переход в Grok Image');
window.location.replace('https://grok.com/imagine');
}
function _getGrokConvKey() {
let convId = '';
try {
const u = new URL(location.href);
convId = u.searchParams.get('conversation') || u.searchParams.get('conv') || '';
if (!convId) {
const m = location.pathname.match(/\/(?:c|chat)\/([a-f0-9-]{8,})/i);
if (m) convId = m[1];
}
} catch (e) {}
if (!convId) {
const curUuid = typeof grokExtractUuid === 'function' ? grokExtractUuid(location.pathname) : '';
if (typeof grokCurrentConvId === 'function') {
convId = grokCurrentConvId(curUuid);
}
}
return (convId ? convId.toLowerCase() : 'default');
}
function _getGrokHistStorageKey(convId) {
return 'mossad_grok_hist_' + (convId || _getGrokConvKey());
}
function isGrokPromptActive() {
const el = document.activeElement;
if (!el) return false;
if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' || el.isContentEditable || el.getAttribute('role') === 'textbox') {
return true;
}
return !!el.closest('form, div.query-bar, [data-testid*="composer"]');
}
function grokCollapsePrompt() {
const prompt = typeof grokFindPromptInput === 'function' ? grokFindPromptInput(true) : document.querySelector('textarea, [contenteditable="true"]');
if (prompt) {
try { prompt.blur(); } catch (e) {}
}
const ae = document.activeElement;
if (ae && typeof ae.blur === 'function') {
try { ae.blur(); } catch (e) {}
}
if (typeof blurActiveInput === 'function') {
blurActiveInput();
}
const neutral = document.querySelector('main, [role="main"], #root, body');
if (neutral) {
try {
neutral.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, view: window }));
neutral.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
} catch (e) {}
}
}
function _loadGrokSlideHistory(convId) {
const key = _getGrokHistStorageKey(convId);
let list = [];
try {
const raw = sessionStorage.getItem(key);
if (raw) list = JSON.parse(raw);
} catch (e) { list = []; }
const now = Date.now();
const fresh = list.filter(item => item && item.url && (now - item.ts < GROK_HIST_MAX_AGE_MS));
if (fresh.length !== list.length) {
_saveGrokSlideHistory(fresh, convId);
}
return fresh;
}
function _saveGrokSlideHistory(list, convId) {
try {
const key = _getGrokHistStorageKey(convId);
sessionStorage.setItem(key, JSON.stringify(list));
} catch (e) {}
}
function updateGrokHistoryPill() {
if (rootDomain !== 'grok.com') return;
if (!isGrokInsideConversation() || config.grokHistPillEnabled === false) {
if (_grokHistoryPillEl) _grokHistoryPillEl.style.display = 'none';
if (typeof _checkGrokPillsWrapVisibility === 'function') _checkGrokPillsWrapVisibility();
return;
}
const wrap = (typeof getOrCreateGrokPillsWrap === 'function') ? getOrCreateGrokPillsWrap() : null;
if (!wrap) return;
if (!_grokHistoryPillEl || !_grokHistoryPillEl.isConnected) {
_grokHistoryPillEl = document.createElement('div');
_grokHistoryPillEl.id = 'mossad-grok-history-pill';
_grokHistoryPillEl.style.cssText = `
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
_grokHistoryPillEl.addEventListener('click', (e) => {
const hist = _loadGrokSlideHistory();
const total = hist.length;
const cur = total > 0 ? (_grokSlideHistIndex >= 0 ? _grokSlideHistIndex + 1 : total) : 0;
showToast(`🎞 Слайд в истории: ${cur || '-'} из ${total || '-'}`);
});
_grokHistoryPillEl.addEventListener('dblclick', (e) => {
e.preventDefault();
e.stopPropagation();
if (typeof window.mossadOpenUpdateTab === 'function') {
showToast('🚀 Открываем обновление скрипта...');
window.mossadOpenUpdateTab();
}
});
wrap.appendChild(_grokHistoryPillEl);
}
_grokHistoryPillEl.style.display = 'inline-flex';
const isSsRunning = !!(window._mossadGalleryActive || slideshowActive);
const isCompact = !!config.grokPillsCompact;
if (isSsRunning) {
let cur = 1, total = 0;
if (typeof grokGetPlaylistStructure === 'function' && window._mossadGalleryActive) {
const struct = grokGetPlaylistStructure();
if (struct && struct.items) {
total = struct.items.length;
const pos = (typeof grokFindCurrentPosition === 'function') ? grokFindCurrentPosition(struct) : null;
cur = (pos && pos.totalIndex >= 0) ? pos.totalIndex + 1 : 1;
}
} else {
const items = typeof grokGetFilmstripItems === 'function' ? grokGetFilmstripItems() : [];
total = items.length;
const curIdx = typeof grokGetActiveFilmstripIndex === 'function' ? grokGetActiveFilmstripIndex() : -1;
cur = curIdx >= 0 ? curIdx + 1 : 1;
}
if (isCompact) {
_grokHistoryPillEl.innerHTML = `<span style="color:#10b981;font-weight:700;">${cur || '-'}</span>`;
} else {
_grokHistoryPillEl.innerHTML = `<span style="color:#10b981;font-weight:700;">${cur || '-'}</span><span style="color:#6b7280;margin:0 2px;"> / </span><span style="color:#9ca3af;">${total || '-'}</span>`;
}
_grokHistoryPillEl.title = `Слайд-шоу:\nПозиция: ${cur || '-'} из ${total || '-'}\nAlt+1 — первый слайд плейлиста\nAlt+2 — шаг назад в показе\nAlt+3 — шаг вперёд в показе\nAlt+4 — последний слайд плейлиста\n(Двойной клик — обновить скрипт)`;
} else {
const history = _loadGrokSlideHistory();
const total = history.length;
let cur = 0;
if (total > 0) {
cur = _grokSlideHistIndex >= 0 ? _grokSlideHistIndex + 1 : total;
}
if (isCompact) {
_grokHistoryPillEl.innerHTML = `<span style="color:#60a5fa;font-weight:700;">${cur || '-'}</span>`;
} else {
_grokHistoryPillEl.innerHTML = `<span style="color:#60a5fa;font-weight:700;">${cur || '-'}</span><span style="color:#6b7280;margin:0 2px;"> / </span><span style="color:#9ca3af;">${total || '-'}</span>`;
}
_grokHistoryPillEl.title = `История слайдов диалога:\nПозиция: ${cur || '-'} из ${total || '-'}\nAlt+1 — первый слайд диалога\nAlt+2 — назад по истории\nAlt+3 — вперёд по истории\nAlt+4 — последний слайд диалога\n(Двойной клик — обновить скрипт)`;
}
if (typeof _checkGrokPillsWrapVisibility === 'function') {
_checkGrokPillsWrapVisibility();
}
}
function _checkCandidateCommit() {
if (!isGrokInsideConversation()) return;
_handleFailedGenerationIfAny();
if (!_grokCandidateSlide || _grokCandidateSlide.committed) return;
if (isGrokGeneratingNow()) {
_grokCandidateSlide.startTime = Date.now();
return;
}
const dwellSec = Math.max(1, Math.min(60, Number(config.grokHistoryDwellSec) || 5));
const elapsed = Date.now() - _grokCandidateSlide.startTime;
if (elapsed < dwellSec * 1000) return;
_grokCandidateSlide.committed = true;
const convId = _getGrokConvKey();
const history = _loadGrokSlideHistory(convId);
const currentUrl = _grokCandidateSlide.url;
if (history.length > 0 && history[history.length - 1].url === currentUrl) {
_grokSlideHistIndex = history.length - 1;
updateGrokHistoryPill();
return;
}
const newEntry = {
url: currentUrl,
path: _grokCandidateSlide.path,
uuid: _grokCandidateSlide.uuid,
ts: Date.now()
};
if (_grokSlideHistIndex >= 0 && _grokSlideHistIndex < history.length - 1) {
history.splice(_grokSlideHistIndex + 1);
}
history.push(newEntry);
_grokSlideHistIndex = history.length - 1;
_saveGrokSlideHistory(history, convId);
updateGrokHistoryPill();
}
function _onGrokSlideChanged() {
if (rootDomain !== 'grok.com' || !isGrokInsideConversation()) {
updateGrokHistoryPill();
return;
}
const url = location.href;
const path = location.pathname;
const uuid = typeof grokExtractUuid === 'function' ? grokExtractUuid(path) : '';
if (_grokCandidateSlide && _grokCandidateSlide.url === url) return;
if (typeof grokResetCycleState === 'function') grokResetCycleState();
_grokCandidateSlide = {
url,
path,
uuid,
startTime: Date.now(),
committed: false
};
updateGrokHistoryPill();
}
function grokNavigateToSlide(target) {
if (!target) return;
_grokIsNavigatingHistory = true;
setTimeout(() => { _grokIsNavigatingHistory = false; }, 800);
const targetUuid = (target.uuid || (target.url ? (typeof grokExtractUuid === 'function' ? grokExtractUuid(target.url) : '') : '')).toLowerCase();
if (targetUuid && typeof grokFindFilmstripItemByUuid === 'function') {
const btn = grokFindFilmstripItemByUuid(targetUuid);
if (btn) {
btn.click();
try { history.replaceState(null, '', target.path || target.url); } catch (e) {}
updateGrokHistoryPill();
return;
}
}
const items = typeof grokGetFilmstripItems === 'function' ? grokGetFilmstripItems() : [];
if (items.length > 0 && targetUuid) {
for (const btn of items) {
const img = btn.querySelector('img, video, source');
if (img && img.src && img.src.toLowerCase().includes(targetUuid)) {
btn.click();
try { history.replaceState(null, '', target.path || target.url); } catch (e) {}
updateGrokHistoryPill();
return;
}
}
}
showToast('⚠️ Кадр не найден на полосе кадров', true);
updateGrokHistoryPill();
}
function grokJumpToFirstSlide() {
const items = typeof grokGetFilmstripItems === 'function' ? grokGetFilmstripItems() : [];
if (items.length > 0) {
items[0].click();
showToast(`⏮ Первый слайд диалога (1/${items.length})`);
updateGrokHistoryPill();
return;
}
const history = _loadGrokSlideHistory();
if (history.length > 0) {
_grokSlideHistIndex = 0;
grokNavigateToSlide(history[0]);
showToast(`⏮ Первый слайд в истории (1/${history.length})`);
updateGrokHistoryPill();
return;
}
showToast('⏮ Слайды не найдены', true);
}
function grokJumpToLastSlide() {
const items = typeof grokGetFilmstripItems === 'function' ? grokGetFilmstripItems() : [];
if (items.length > 0) {
items[items.length - 1].click();
showToast(`⏭ Последний слайд диалога (${items.length}/${items.length})`);
updateGrokHistoryPill();
return;
}
const history = _loadGrokSlideHistory();
if (history.length > 0) {
_grokSlideHistIndex = history.length - 1;
grokNavigateToSlide(history[history.length - 1]);
showToast(`⏭ Последний слайд в истории (${history.length}/${history.length})`);
updateGrokHistoryPill();
return;
}
showToast('⏭ Слайды не найдены', true);
}
function grokHistoryBack() {
const history = _loadGrokSlideHistory();
if (history.length === 0) {
showToast('⏮ История слайдов пуста', true);
return;
}
if (_grokSlideHistIndex < 0 || _grokSlideHistIndex >= history.length) {
_grokSlideHistIndex = history.length - 1;
}
if (history[_grokSlideHistIndex] && history[_grokSlideHistIndex].url === location.href && _grokSlideHistIndex > 0) {
_grokSlideHistIndex--;
} else if (_grokSlideHistIndex <= 0) {
showToast('⏮ Начало истории слайдов', true);
return;
} else {
_grokSlideHistIndex--;
}
const target = history[_grokSlideHistIndex];
showToast(`⏮ Слайд: ${_grokSlideHistIndex + 1}/${history.length}`);
grokNavigateToSlide(target);
updateGrokHistoryPill();
}
function grokHistoryForward() {
const history = _loadGrokSlideHistory();
if (history.length === 0) {
showToast('⏭ История слайдов пуста', true);
return;
}
if (_grokSlideHistIndex >= history.length - 1) {
showToast('⏭ Конец истории слайдов', true);
return;
}
_grokSlideHistIndex++;
const target = history[_grokSlideHistIndex];
showToast(`⏭ Слайд: ${_grokSlideHistIndex + 1}/${history.length}`);
grokNavigateToSlide(target);
updateGrokHistoryPill();
}
if (rootDomain === 'grok.com') {
window.addEventListener('keydown', function handleGrokHistoryNavKeys(e) {
if (!isGrokInsideConversation()) return;
const isFirstHk = (config.hk && config.hk.grokFirstSlide && hotkeyMatches(e, config.hk.grokFirstSlide)) ||
(e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === 'Digit1' || e.key === '1'));
const isBackHk = (config.hk && config.hk.grokHistBack && hotkeyMatches(e, config.hk.grokHistBack)) ||
(e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === 'Digit2' || e.key === '2'));
const isFwdHk = (config.hk && config.hk.grokHistFwd && hotkeyMatches(e, config.hk.grokHistFwd)) ||
(e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === 'Digit3' || e.key === '3'));
const isLastHk = (config.hk && config.hk.grokLastSlide && hotkeyMatches(e, config.hk.grokLastSlide)) ||
(e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === 'Digit4' || e.key === '4'));
if (!isFirstHk && !isBackHk && !isFwdHk && !isLastHk) {
if (e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[5-9]$/.test(e.code || '')) {
if (config.grokCollapsePromptOnNav !== false && isGrokPromptActive()) {
grokCollapsePrompt();
}
}
return;
}
if (isGrokPromptActive()) {
e.preventDefault();
e.stopImmediatePropagation();
grokCollapsePrompt();
showToast('🔽 Промпт свёрнут');
return;
}
e.preventDefault();
e.stopImmediatePropagation();
if (config.grokCollapsePromptOnNav !== false) {
grokCollapsePrompt();
}
const isSsRunning = !!(window._mossadGalleryActive || slideshowActive);
if (isSsRunning) {
if (isFirstHk) {
if (typeof grokGetPlaylistStructure === 'function' && window._mossadGalleryActive) {
const struct = grokGetPlaylistStructure();
if (struct && struct.items && struct.items[0]) {
if (typeof grokSpaNavigate === 'function') grokSpaNavigate(struct.items[0].url);
else window.location.href = struct.items[0].url;
}
} else {
const items = typeof grokGetFilmstripItems === 'function' ? grokGetFilmstripItems() : [];
if (items[0]) items[0].click();
}
showToast('⏮ Первый слайд плейлиста');
} else if (isLastHk) {
if (typeof grokGetPlaylistStructure === 'function' && window._mossadGalleryActive) {
const struct = grokGetPlaylistStructure();
if (struct && struct.items && struct.items.length) {
const last = struct.items[struct.items.length - 1];
if (typeof grokSpaNavigate === 'function') grokSpaNavigate(last.url);
else window.location.href = last.url;
}
} else {
const items = typeof grokGetFilmstripItems === 'function' ? grokGetFilmstripItems() : [];
if (items.length) items[items.length - 1].click();
}
showToast('⏭ Последний слайд плейлиста');
} else if (isBackHk) {
if (rootDomain === 'grok.com' && typeof grokStepFilmstrip === 'function' && !window._mossadGalleryActive) {
grokStepFilmstrip(false);
} else if (typeof triggerRewind === 'function') {
triggerRewind();
} else if (typeof prevSlide === 'function') {
prevSlide();
}
showToast('⏮ Предыдущий слайд показа');
} else if (isFwdHk) {
if (rootDomain === 'grok.com' && typeof grokStepFilmstrip === 'function' && !window._mossadGalleryActive) {
grokStepFilmstrip(true);
} else if (typeof triggerNextSlide === 'function') {
triggerNextSlide();
} else if (typeof nextSlide === 'function') {
nextSlide();
}
showToast('⏭ Следующий слайд показа');
}
setTimeout(() => { if (typeof updateGrokHistoryPill === 'function') updateGrokHistoryPill(); }, 150);
return;
}
if (isFirstHk) {
grokJumpToFirstSlide();
} else if (isLastHk) {
grokJumpToLastSlide();
} else if (isBackHk) {
grokHistoryBack();
} else if (isFwdHk) {
grokHistoryForward();
}
}, true);
}
function initGrokSlideHistory() {
if (rootDomain !== 'grok.com') return;
_onGrokSlideChanged();
updateGrokHistoryPill();
if (!_grokHistTickTimer) {
_grokHistTickTimer = setInterval(() => {
if (rootDomain !== 'grok.com') return;
_onGrokSlideChanged();
_checkCandidateCommit();
}, 1000);
}
}
function safeInitGrokSlideHistory() {
try {
initGrokSlideHistory();
} catch (err) {
console.error('[MOSSAD] initGrokSlideHistory error:', err);
}
}
if (rootDomain === 'grok.com') {
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', safeInitGrokSlideHistory);
} else {
safeInitGrokSlideHistory();
}
}

// ── src/engines/instagram.js ──
window.MOSSAD_ENGINES = window.MOSSAD_ENGINES || {};
window.MOSSAD_ENGINES.instagram = (() => {
const _igVideoUrls = [];
function _igIsVideoUrl(url) {
if (!url || typeof url !== 'string') return false;
if (/\.(jpg|jpeg|webp|png|gif|avif|heic)(\?|$)/i.test(url)) return false;
if (/\.mp4(\?|$)/i.test(url)) return true;
if (/\/v\/|\/video|video\//i.test(url)) return true;
if (_igIsCdnUrl(url) && !/\.(jpg|jpeg|webp|png|gif)/i.test(url)) return true;
return false;
}
function _igPush(url) {
if (!url || url.startsWith('blob:')) return;
if (!_igIsVideoUrl(url)) return;
const clean = url.replace(/[?&](bytestart|byteend)=[^&]*/gi, '').replace(/[?&]$/, '');
if (!_igVideoUrls.includes(clean)) {
_igVideoUrls.unshift(clean);
if (_igVideoUrls.length > 30) _igVideoUrls.pop();
console.log('[MOSSAD/IG] Поймал URL:', clean.slice(0, 80));
}
}
function _igIsCdnUrl(url) {
if (!url || typeof url !== 'string') return false;
return /cdninstagram\.com/i.test(url) ||
/\.fbcdn\.net/i.test(url) ||
/instagram\.f[a-z0-9-]+\d+\.fna/i.test(url);
}
function _igScrapePageJson() {
const found = [];
const pageText = document.documentElement.innerHTML;
const re = /https:\/\/[^"'\s]*(?:fbcdn\.net|cdninstagram\.com)[^"'\s]*/g;
let m;
while ((m = re.exec(pageText)) !== null) {
let u = m[0].replace(/\\u0026/g, '&').replace(/\\/g, '').split('"')[0];
if (u && _igIsVideoUrl(u)) {
found.push(u);
}
}
return found;
}
function onNavigate() {
_igVideoUrls.length = 0;
console.log('[MOSSAD/IG] Навигация — очищаем кэш URL');
}
function findMedia() {
const vids = Array.from(document.querySelectorAll('video'));
for (const v of vids) {
const src = v.currentSrc || v.src || (v.querySelector('source') || {}).src || '';
if (src && _igIsCdnUrl(src) && !src.startsWith('blob:') && _igIsVideoUrl(src)) {
return { urls: [src], type: 'video' };
}
}
if (_igVideoUrls.length > 0) {
return { urls: [..._igVideoUrls], type: 'video' };
}
const scraped = _igScrapePageJson();
if (scraped.length > 0) {
scraped.forEach(u => _igPush(u));
return { urls: scraped, type: 'video' };
}
showToast('⏳ Инста: запусти видео — скрипт поймает URL', true);
return null;
}
function isSupported() {
return rootDomain.includes('instagram.com');
}
function init() {
if (!isSupported()) return;
const _origFetch = window.fetch;
window.fetch = function (...args) {
const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
if (_igIsCdnUrl(url)) _igPush(url);
const p = _origFetch.apply(this, args);
p.then && p.then(r => {
try {
if (r && r.headers && r.headers.get('content-type') &&
r.headers.get('content-type').includes('video')) {
_igPush(r.url || url);
}
} catch {}
}).catch(() => {});
return p;
};
const _origXHROpen = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (method, url, ...rest) {
if (typeof url === 'string' && _igIsCdnUrl(url)) _igPush(url);
return _origXHROpen.call(this, method, url, ...rest);
};
const _origPushState = history.pushState.bind(history);
const _origReplaceState = history.replaceState.bind(history);
history.pushState = function (...args) {
onNavigate();
return _origPushState(...args);
};
history.replaceState = function (...args) {
onNavigate();
return _origReplaceState(...args);
};
const _igObserver = new MutationObserver(() => {
document.querySelectorAll('video, video > source').forEach(el => {
const src = el.src || el.getAttribute('src') || el.currentSrc || '';
if (_igIsCdnUrl(src)) _igPush(src);
});
});
const _igStartObs = () => {
if (document.body) _igObserver.observe(document.body, {
subtree: true, childList: true, attributes: true, attributeFilter: ['src']
});
};
if (document.body) _igStartObs(); else document.addEventListener('DOMContentLoaded', _igStartObs);
}
return { id: 'instagram', isSupported, findMedia, onNavigate, init };
})();
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.register('instagram', window.MOSSAD_ENGINES.instagram);
}

// ── src/engines/redgifs.js ──
window.MOSSAD_ENGINES = window.MOSSAD_ENGINES || {};
window.MOSSAD_ENGINES.redgifs = (() => {
const REDGIFS_COLLECTION_KEY = 'mossad_redgifs_collection';
const REDGIFS_SS_KEY = 'mossad_redgifs_ss';
function isSupported() {
return rootDomain.includes('redgifs.com');
}
function getActiveItem() {
const videos = Array.from(document.querySelectorAll('video'));
const playingVideo = videos.find(v => !v.paused && v.currentTime > 0);
if (playingVideo) {
const card = playingVideo.closest('.GifPreview_isActive, [data-feed-item-id], .GifPreview, .feed-item, a[href*="/watch/"]');
if (card) return card;
}
const activeEl = document.querySelector('.GifPreview_isActive, .GifPreview.isActive, .preview_isActive, [data-feed-item-id].active');
if (activeEl) return activeEl;
const bestVideo = getActiveVideo();
if (bestVideo) {
const card = bestVideo.closest('.GifPreview_isActive, [data-feed-item-id], .GifPreview, .feed-item');
if (card) return card;
}
const modal = document.querySelector('[role="dialog"], .modal, .preview-modal, .previewModal');
if (modal) return modal;
return document.querySelector('[data-feed-item-id], .GifPreview');
}
function getActiveVideo() {
const videos = Array.from(document.querySelectorAll('video'));
if (videos.length === 0) return null;
const playing = videos.find(v => !v.paused && v.currentTime > 0);
if (playing) return playing;
const activeCard = document.querySelector('.GifPreview_isActive, .GifPreview.isActive');
if (activeCard) {
const v = activeCard.querySelector('video');
if (v) return v;
}
let bestVideo = null;
let maxArea = 0;
const vh = window.innerHeight;
const vw = window.innerWidth;
for (const v of videos) {
const rect = v.getBoundingClientRect();
const visibleHeight = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
const visibleWidth = Math.max(0, Math.min(rect.right, vw) - Math.max(rect.left, 0));
const area = visibleHeight * visibleWidth;
if (area > maxArea) {
maxArea = area;
bestVideo = v;
}
}
if (bestVideo && maxArea > 0) return bestVideo;
const modal = document.querySelector('[role="dialog"], .modal, .preview-modal, .PlayerWrapper');
if (modal) {
const modalVid = modal.querySelector('video');
if (modalVid) return modalVid;
}
return videos[0];
}
function getUserName(targetEl = null) {
const active = targetEl || getActiveItem();
let name = '';
const searchRoots = [];
if (active) {
searchRoots.push(active);
const cardContainer = active.closest('[data-feed-item-id], .feed-item, .GifPreview, .PlayerWrapper, [role="dialog"], .previewModal, .preview-modal');
if (cardContainer && cardContainer !== active) searchRoots.push(cardContainer);
if (active.parentElement) searchRoots.push(active.parentElement);
if (active.parentElement?.parentElement) searchRoots.push(active.parentElement.parentElement);
}
const modal = document.querySelector('[role="dialog"], .PlayerWrapper, .previewModal, .preview-modal');
if (modal && !searchRoots.includes(modal)) searchRoots.push(modal);
searchRoots.push(document);
for (const root of searchRoots) {
if (!root) continue;
const uSpan = root.querySelector('.userName, [class*="userName"]');
if (uSpan && uSpan.textContent && uSpan.textContent.trim()) {
name = uSpan.textContent.trim();
break;
}
const uLink = root.querySelector('a.userAvatar, a[href*="/users/"], a[aria-label*="profile" i]');
if (uLink) {
const href = uLink.getAttribute('href') || '';
const mHref = href.match(/\/users\/([^/?#]+)/);
if (mHref) {
name = decodeURIComponent(mHref[1]).trim();
break;
}
const aria = uLink.getAttribute('aria-label') || '';
const mAria = aria.match(/Link to\s+(.+?)\s+profile/i) || aria.match(/profile of\s+(.+)/i);
if (mAria) {
name = mAria[1].trim();
break;
}
}
}
if (!name) {
const urlMatch = location.pathname.match(/\/users\/([^/?#]+)/);
if (urlMatch) {
name = decodeURIComponent(urlMatch[1]).trim();
}
}
if (!name) {
const metaAuthor = document.querySelector('meta[name="author"], meta[property="article:author"], meta[property="og:author"]');
if (metaAuthor && metaAuthor.content) {
name = metaAuthor.content.trim();
}
}
if (name) {
name = name.replace(/^@+/, '').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_').trim();
}
return name || '';
}
function getTitleFilename(itemId) {
const uName = getUserName();
const dPart = 'redg';
if (uName) {
return `${uName}-${dPart}.mp4`;
}
let rawTitle = (document.title || '').trim();
if (rawTitle.startsWith('"') && rawTitle.endsWith('"')) {
rawTitle = rawTitle.slice(1, -1).trim();
}
if (rawTitle) {
const safeTitle = rawTitle.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim();
if (safeTitle.length > 0) return `${safeTitle}.mp4`;
}
return `redgifs_${itemId || 'video'}_${Date.now()}.mp4`;
}
function findMedia() {
const v = getActiveVideo();
let active = null;
if (v) {
active = v.closest('.GifPreview_isActive, [data-feed-item-id], .GifPreview');
}
if (!active) {
active = getActiveItem();
}
let itemId = (active && active.getAttribute('data-feed-item-id')) || null;
if (!itemId) {
const activeCard = document.querySelector('.GifPreview_isActive[data-feed-item-id], .GifPreview.isActive[data-feed-item-id]');
if (activeCard) itemId = activeCard.getAttribute('data-feed-item-id');
}
if (!itemId && v) {
const nearCard = v.closest('[data-feed-item-id]');
if (nearCard) itemId = nearCard.getAttribute('data-feed-item-id');
}
if (!itemId && active) {
const watchA = active.querySelector('a[href*="/watch/"]');
if (watchA) {
const m = (watchA.getAttribute('href') || '').match(/\/watch\/([^/?#]+)/);
if (m) itemId = m[1];
}
}
if (!itemId) {
const urlMatch = location.pathname.match(/\/watch\/([^/?#]+)/);
if (urlMatch) itemId = urlMatch[1];
}
if (itemId && location.pathname.includes('/watch/')) {
const currentUrlId = (location.pathname.match(/\/watch\/([^/?#]+)/) || [])[1];
if (currentUrlId && currentUrlId.toLowerCase() !== itemId.toLowerCase()) {
try {
history.replaceState(null, '', `/watch/${itemId}`);
} catch (e) {}
}
}
const urls = [];
if (itemId) {
const capId = itemId.charAt(0).toUpperCase() + itemId.slice(1);
urls.push(`https://media.redgifs.com/${capId}.mp4`);
urls.push(`https://media.redgifs.com/${capId}-mobile.mp4`);
urls.push(`https://media.redgifs.com/${itemId}.mp4`);
urls.push(`https://media.redgifs.com/${itemId}-mobile.mp4`);
}
if (active || v) {
const posterImg = (active && active.querySelector('img.Player-Poster, img[src*="media.redgifs.com"], img[src*="thumbs"]'))
|| (itemId ? document.querySelector(`img[src*="${itemId}"]`) : null);
const posterSrc = posterImg?.src || v?.poster || (v && v.getAttribute('poster')) || '';
if (posterSrc) {
const mp4Hd = posterSrc.replace(/-(?:mobile|poster|thumbnail)\.(?:jpg|png|jpeg|webp)/i, '.mp4').replace(/\.(?:jpg|png|jpeg|webp)/i, '.mp4');
const mp4Sd = posterSrc.replace(/-(?:mobile|poster|thumbnail)\.(?:jpg|png|jpeg|webp)/i, '-mobile.mp4').replace(/\.(?:jpg|png|jpeg|webp)/i, '-mobile.mp4');
if (!urls.includes(mp4Hd)) urls.unshift(mp4Hd);
if (!urls.includes(mp4Sd)) urls.push(mp4Sd);
}
}
if (v) {
const src = v.currentSrc || v.src || (v.querySelector('source') && v.querySelector('source').src);
if (src && !src.startsWith('blob:') && !urls.includes(src)) urls.push(src);
}
const cleanUrls = Array.from(new Set(urls.filter(Boolean)));
if (cleanUrls.length > 0) {
const postUrl = itemId ? `https://www.redgifs.com/watch/${itemId}` : location.href;
return {
urls: cleanUrls,
type: 'video',
itemId: itemId || 'video',
userName: getUserName(active),
postUrl: postUrl
};
}
return null;
}
function navigate(dir = 'down') {
const isFwd = (dir === 'down' || dir === 'right');
const targetDir = isFwd ? 'down' : 'up';
const nextBtn = document.querySelector('button[aria-label="Next video"], button.nextButton, button.navButton.nextButton, button[aria-label*="Next" i], button[title*="Next" i], .PlayerNavigation-Next');
const prevBtn = document.querySelector('button[aria-label="Previous video"], button.prevButton, button.navButton.prevButton, button[aria-label*="Prev" i], button[title*="Prev" i], .PlayerNavigation-Prev');
if (isFwd && nextBtn) {
if (typeof triggerClick === 'function') triggerClick(nextBtn, 'RedGifs Next Video');
else nextBtn.click();
return true;
} else if (!isFwd && prevBtn) {
if (typeof triggerClick === 'function') triggerClick(prevBtn, 'RedGifs Prev Video');
else prevBtn.click();
return true;
}
const active = getActiveItem();
if (active) {
const container = active.parentElement || document;
const items = Array.from(container.querySelectorAll('[data-feed-item-id], .GifPreview, a[href*="/watch/"]'));
let target = null;
if (items.length > 1) {
const idx = items.indexOf(active);
if (idx !== -1) {
target = isFwd ? items[idx + 1] : items[idx - 1];
}
}
if (!target) {
target = isFwd ? active.nextElementSibling : active.previousElementSibling;
}
if (target) {
target.scrollIntoView({ behavior: 'smooth', block: 'center' });
const clickTarget = target.querySelector('.TapTracker, video, img, a') || target;
if (typeof triggerClick === 'function') triggerClick(clickTarget, 'RedGifs Target Card');
else clickTarget.click();
return true;
}
}
const key = isFwd ? 'ArrowDown' : 'ArrowUp';
const keyCode = isFwd ? 40 : 38;
const evDown = new KeyboardEvent('keydown', { key, code: key, keyCode, which: keyCode, bubbles: true, cancelable: true });
const evUp = new KeyboardEvent('keyup', { key, code: key, keyCode, which: keyCode, bubbles: true, cancelable: true });
document.dispatchEvent(evDown);
window.dispatchEvent(evDown);
setTimeout(() => {
document.dispatchEvent(evUp);
window.dispatchEvent(evUp);
}, 50);
const scrollAmount = isFwd ? (window.innerHeight * 0.85) : (-window.innerHeight * 0.85);
window.scrollBy({ top: scrollAmount, behavior: 'smooth' });
triggerUniversalFullScreen();
return true;
}
function collectLinks() {
const rawLinks = Array.from(document.querySelectorAll('a[href*="/watch/"]'));
const cards = Array.from(document.querySelectorAll('[data-feed-item-id]'));
const seen = new Set();
const items = [];
let contextName = '';
const userMatch = location.pathname.match(/\/users\/([^/?#]+)/);
const tagMatch = location.pathname.match(/\/tags\/([^/?#]+)/);
if (userMatch) contextName = `@${userMatch[1]}`;
else if (tagMatch) contextName = `#${tagMatch[1]}`;
else contextName = document.title.split('-')[0].trim();
for (const a of rawLinks) {
const href = a.href;
const m = href.match(/\/watch\/([^/?#]+)/);
if (!m) continue;
const id = m[1];
if (seen.has(id)) continue;
seen.add(id);
const img = a.querySelector('img');
const poster = img ? img.src : '';
items.push({
id,
url: `https://www.redgifs.com/watch/${id}`,
poster,
context: contextName,
type: 'video'
});
}
for (const c of cards) {
const id = c.getAttribute('data-feed-item-id');
if (!id || seen.has(id)) continue;
seen.add(id);
const img = c.querySelector('img');
items.push({
id,
url: `https://www.redgifs.com/watch/${id}`,
poster: img ? img.src : '',
context: contextName,
type: 'video'
});
}
if (items.length === 0) {
showToast('⚠️ На странице не найдено ссылок на видео', true);
return;
}
const payload = {
context: contextName,
collectedAt: new Date().toISOString(),
items
};
localStorage.setItem(REDGIFS_COLLECTION_KEY, JSON.stringify(payload));
showToast(`📋 Собрано ${items.length} видео (${contextName})`);
updateGalleryUI();
}
function togglePlaylistPanel() {
const existing = document.getElementById('mossad-rg-playlist-panel');
if (existing) { existing.remove(); return; }
const raw = localStorage.getItem(REDGIFS_COLLECTION_KEY);
if (!raw) { showToast('⚠️ Коллекция RedGifs пуста. Нажмите [📋 Собрать]', true); return; }
let data;
try { data = JSON.parse(raw); } catch { return; }
const items = data.items || [];
if (!items.length) { showToast('⚠️ Коллекция пуста', true); return; }
const panel = document.createElement('div');
panel.id = 'mossad-rg-playlist-panel';
panel.style.cssText = `
                position:fixed; top:70px; right:16px; z-index:9999999;
                width:320px; max-height:75vh; overflow-y:auto;
                background:rgba(12,12,16,0.96); backdrop-filter:blur(20px);
                border:1px solid rgba(255,255,255,0.12); border-radius:14px;
                font-family:system-ui,sans-serif; font-size:12px; color:#d1d5db;
                box-shadow:0 20px 60px rgba(0,0,0,0.7);
            `;
const header = document.createElement('div');
header.style.cssText = `display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.08);`;
header.innerHTML = `<span style="font-weight:700;font-size:13px;">📋 RedGifs Плейлист (${items.length})</span>`;
const btnClose = document.createElement('button');
btnClose.textContent = '×';
btnClose.style.cssText = `background:none;border:none;color:#9ca3af;font-size:18px;cursor:pointer;line-height:1;padding:0;`;
btnClose.onclick = () => panel.remove();
header.appendChild(btnClose);
panel.appendChild(header);
const body = document.createElement('div');
body.style.cssText = `padding:8px;`;
items.forEach((item, idx) => {
const li = document.createElement('div');
li.style.cssText = `padding:5px 8px;margin-bottom:3px;cursor:pointer;border-radius:6px;color:#9ca3af;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:6px;`;
li.innerHTML = `<span style="color:#60a5fa;">${idx + 1}.</span> <span style="flex:1;overflow:hidden;text-overflow:ellipsis;">📹 ${item.id}</span>`;
li.title = `Открыть: ${item.url}`;
li.onmouseover = () => li.style.background = 'rgba(255,255,255,0.06)';
li.onmouseout = () => li.style.background = 'transparent';
li.onclick = () => {
panel.remove();
window.location.href = item.url;
};
body.appendChild(li);
});
panel.appendChild(body);
document.body.appendChild(panel);
}
function updateGalleryUI() {
if (!isSupported()) return;
const widget = document.getElementById('mossad-main-panel') || document.getElementById('mossad-status-bar');
if (!widget) return;
let bar = document.getElementById('mossad-redgifs-bar');
if (!bar) {
bar = document.createElement('div');
bar.id = 'mossad-redgifs-bar';
bar.style.cssText = `display:flex;align-items:center;gap:6px;padding:4px 8px;border-bottom:1px solid rgba(255,255,255,0.07);margin-bottom:4px;font-size:11px;`;
const panel = document.getElementById('mossad-main-panel');
if (panel) {
panel.insertBefore(bar, panel.firstChild);
}
}
const raw = localStorage.getItem(REDGIFS_COLLECTION_KEY);
let count = 0;
if (raw) {
try { count = (JSON.parse(raw).items || []).length; } catch {}
}
bar.innerHTML = `
                <button id="mossad-rg-collect" style="padding:2px 8px;border-radius:4px;border:none;background:#2563eb;color:#fff;font-size:11px;font-weight:600;cursor:pointer;">📋 Собрать (${count})</button>
                <button id="mossad-rg-list" style="padding:2px 8px;border-radius:4px;border:none;background:#1e293b;color:#94a3b8;font-size:11px;cursor:pointer;">📋 Плейлист</button>
            `;
bar.querySelector('#mossad-rg-collect').onclick = collectLinks;
bar.querySelector('#mossad-rg-list').onclick = togglePlaylistPanel;
}
function init() {
if (!isSupported()) return;
setInterval(updateGalleryUI, 2000);
}
return {
id: 'redgifs',
isSupported,
getActiveItem,
getActiveVideo,
getUserName,
getTitleFilename,
findMedia,
navigate,
collectLinks,
togglePlaylistPanel,
init
};
})();
function getActiveRedGifsItem() {
return window.MOSSAD_ENGINES?.redgifs?.getActiveItem() ||
document.querySelector('.GifPreview_isActive') ||
document.querySelector('.GifPreview') ||
document.querySelector('[data-feed-item-id]');
}
function getRedGifsVideo() {
return window.MOSSAD_ENGINES?.redgifs?.getActiveVideo() || null;
}
function getRedGifsUserName() {
return window.MOSSAD_ENGINES?.redgifs?.getUserName() || '';
}
function getRedGifsTitleFilename(itemId) {
return window.MOSSAD_ENGINES?.redgifs?.getTitleFilename(itemId) || `redgifs_${itemId}_${Date.now()}.mp4`;
}
function redGifsNavigate(dir = 'down') {
if (window.MOSSAD_ENGINES?.redgifs?.navigate) {
return window.MOSSAD_ENGINES.redgifs.navigate(dir);
}
}
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.register('redgifs', window.MOSSAD_ENGINES.redgifs);
}

// ── src/engines/huggingface.js ──
window.MOSSAD_ENGINES = window.MOSSAD_ENGINES || {};
window.MOSSAD_ENGINES.huggingface = (() => {
let _lastDownloadedSrc = null;
let _downloadedUrls = new Set();
let _downloadedContentHashes = new Set();
let _downloadedSignatures = new Set();
let _autoSaveTimer = null;
let _isWaitingForGeneration = false;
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
}
function isMediaDownloaded(media) {
if (!media) return true;
const src = (media.urls && media.urls[0]) || '';
if (src && (_downloadedUrls.has(src) || src === _lastDownloadedSrc)) return true;
const ch = getMediaContentHash(media);
if (media.element && media.element.dataset) {
if (media.element.dataset.mossadDownloaded === 'true') return true;
if (media.element.dataset.mossadHash && ch && media.element.dataset.mossadHash === ch) return true;
}
if (ch && _downloadedContentHashes.has(ch)) return true;
const sig = getMediaSignature(media);
if (sig && _downloadedSignatures.has(sig)) return true;
return false;
}
function isSupported() {
return hostname.includes('huggingface.co') || hostname.includes('hf.space');
}
function getSpaceMetadata() {
let author = '';
let space = '';
let subtype = '';
if (hostname.includes('huggingface.co')) {
const m = location.pathname.match(/\/spaces\/([^/]+)\/([^/?#]+)/i);
if (m) {
author = m[1];
space = m[2];
}
} else if (hostname.includes('hf.space')) {
const sub = hostname.replace('.hf.space', '');
const parts = sub.split('-');
if (parts.length >= 2) {
author = parts[0];
space = parts.slice(1).join('-');
} else {
space = sub;
}
}
if (!space) {
const h1 = document.querySelector('h1, h2, title');
if (h1) space = (h1.textContent || '').trim().toLowerCase();
}
const cleanStr = (s) => (s || '').replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_{2,}/g, '_');
author = cleanStr(author);
space = cleanStr(space);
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
function findSubmitButton() {
const docRoots = [document];
try {
document.querySelectorAll('iframe').forEach(f => {
try {
if (f.contentDocument && f.contentDocument.body) docRoots.push(f.contentDocument);
} catch (_) {}
});
} catch (_) {}
for (const doc of docRoots) {
const buttons = Array.from(doc.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"]'));
const byGradioId = buttons.find(b => {
if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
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
if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
const txt = (b.textContent || '').trim().toLowerCase();
const aria = (b.getAttribute('aria-label') || '').toLowerCase();
const title = (b.getAttribute('title') || '').toLowerCase();
return submitKeywords.some(kw => txt === kw || aria === kw || title === kw || txt.startsWith(kw + ' '));
});
if (byText) return byText;
const partial = buttons.find(b => {
if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
const txt = (b.textContent || '').trim().toLowerCase();
return submitKeywords.some(kw => txt.includes(kw));
});
if (partial) return partial;
}
return null;
}
function _legacyFindSubmitButton_UNUSED() {
const buttons = [];
const byGradioId = buttons.find(b => {
if (b.offsetWidth === 0 && b.offsetHeight === 0 && (!b.getClientRects || !b.getClientRects().length)) return false;
const id = (b.id || '').toLowerCase();
const cls = (b.className || '').toLowerCase();
const variant = (b.getAttribute('variant') || '').toLowerCase();
return id === 'submit' || id === 'generate' || id === 'run' ||
variant === 'primary' || cls.includes('primary') || cls.includes('generate-btn');
});
if (byGradioId) return byGradioId;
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
if (m && m[1]) return m[1].slice(0, 12);
return String(Date.now()).slice(-8);
}
function isInputMediaElement(el) {
if (!el) return false;
if (el.closest('.input-image, .input-video, .input-container, .drop-area, .dropzone, [data-testid="upload"], [data-testid="dropzone"], [data-testid="empty-image"]')) {
return true;
}
if (el.closest('.output-image, .output-video, [data-testid="gallery"], .gallery, div[id*="output" i], div[class*="output" i], .modern-out-img, .modern-out-video')) {
return false;
}
const block = el.closest('.gradio-image, .gradio-video, div[data-testid="image"], div[data-testid="video"], .block');
if (block) {
const label = block.querySelector('[data-testid="block-label"], .block-title, label, span');
if (label) {
const txt = (label.textContent || '').toLowerCase();
if (/output|result|generated|сгенерир|выходн|результат/i.test(txt)) {
return false;
}
if (/input|source|upload|prompt\s*image|prompt\s*video|входн|исходн|загруз/i.test(txt)) {
return true;
}
}
if (block.querySelector('input[type="file"], [data-testid="upload"], .upload-button, button[aria-label*="Clear" i], button[aria-label*="Upload" i], button[title*="Clear" i]')) {
return true;
}
if (block.querySelector('a[download], button[aria-label*="Download" i], button[title*="Download" i]')) {
return false;
}
}
return false;
}
function findMedia(options = {}) {
if (!isSupported()) return null;
const allowInput = options.allowInput !== undefined ? options.allowInput : Boolean(config && config.hfDownloadInput);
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
const videos = Array.from(doc.querySelectorAll('.output-video video, #output-video-container video, .modern-out-video, .gradio-video video, div[data-testid="video"] video, video'));
for (const v of videos) {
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
const dlLinks = Array.from(doc.querySelectorAll('a[download], a.download-button, a[title*="Download" i]'));
for (const a of dlLinks) {
const href = a.href || '';
const dlAttr = a.getAttribute('download') || '';
if (isSvgMedia(href) || isSvgMedia(dlAttr)) continue;
if (a.closest('.empty, .placeholder, [data-testid="empty-image"]')) continue;
if (href && (href.startsWith('http') || href.startsWith('blob:'))) {
const isVid = /\.(mp4|webm)(\?|$)/i.test(href) || /\.(mp4|webm)$/i.test(dlAttr);
const isInput = isInputMediaElement(a);
const meta = getSpaceMetadata();
const mediaObj = {
urls: [href],
element: a,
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
const imgSelectors = [
'.output-image img',
'#output-image-container img',
'.modern-out-img',
'div[data-testid="image"]:not(.input-image) img',
'.image-preview img',
'.gallery img',
'div[data-testid="stImage"] img',
'.gradio-image:not(.input-image) img',
'div.image-container img'
];
for (const sel of imgSelectors) {
const imgs = Array.from(doc.querySelectorAll(sel));
for (const i of imgs) {
const src = i.currentSrc || i.src || '';
if (!src || isSvgMedia(src)) continue;
if (src.includes('avatar') || src.includes('icon') || src.includes('logo') || src.includes('badge')) continue;
if (i.closest('.empty, .placeholder, [data-testid="empty-image"]')) continue;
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
const allImgs = Array.from(doc.querySelectorAll('img')).filter(i => {
if (i.naturalWidth < 200 && i.width < 200) return false;
const src = i.currentSrc || i.src || '';
if (!src || isSvgMedia(src)) return false;
if (src.includes('logo') || src.includes('avatar') || src.includes('badge') || src.includes('icon')) return false;
if (i.closest('.empty, .placeholder, [data-testid="empty-image"]')) return false;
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
if (allowInput && foundInputMedia) {
return foundInputMedia;
}
return null;
}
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
if (isAutoSaveEnabled()) {
startWatcher();
}
return true;
}
return false;
}
function isAutoSaveEnabled() {
const mode = config.hfAutoSave || 'off';
if (mode === 'always') return true;
if (mode === 'page') return true;
if (mode === 'space') {
const meta = getSpaceMetadata();
const key = `mossad_hf_autosave_${meta.space}`;
return localStorage.getItem(key) === 'true';
}
return false;
}
function startWatcher() {
if (_isWaitingForGeneration) {
console.log('[MOSSAD HF] Ждун уже активен, проверка продолжается...');
return;
}
_isWaitingForGeneration = true;
showToast('⏳ Ждун HF Авто-DL активен...');
const startMedia = findMedia({ allowInput: false });
const initialSrc = startMedia && startMedia.urls ? startMedia.urls[0] : null;
let checkCount = 0;
const maxChecks = 500;
if (_autoSaveTimer) clearInterval(_autoSaveTimer);
_autoSaveTimer = setInterval(() => {
if (window._mossadPaused) return;
checkCount++;
const isGenerating = Boolean(document.querySelector('.generating, .loading, .progress-bar, div[data-testid="status-tracker"].generating, div[data-testid="status-tracker"] .progress-bar, div[data-testid="status-tracker"] .loading, [aria-busy="true"]'));
const curMedia = findMedia({ allowInput: false });
const curSrc = curMedia && curMedia.urls ? curMedia.urls[0] : null;
if (curMedia && !curMedia.isInput && (!isMediaDownloaded(curMedia) || (curSrc && curSrc !== initialSrc)) && !isGenerating) {
clearInterval(_autoSaveTimer);
_autoSaveTimer = null;
_isWaitingForGeneration = false;
markMediaDownloaded(curMedia);
showToast('🎉 Генерация завершена! HF Авто-DL...');
triggerDownload(false, null, null, curMedia);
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
let _warnModal = null;
function showUnsavedResultWarning(media, proceedCallback) {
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
const ta = document.querySelector('textarea, input[type="text"]');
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
const ta = document.querySelector('textarea, input[type="text"]');
if (ta) ta.focus();
};
}
let _hfCycleStep = 0;
function cycleHfSections() {
const targets = [
{
name: 'Промпт',
el: document.querySelector('textarea[data-testid="textbox"], textarea, input[type="text"]')
},
{
name: 'Пресеты качества',
el: document.querySelector('.gradio-dropdown input, select, fieldset, div[data-testid="radio-group"]')
},
{
name: 'Продолжительность',
el: document.querySelector('input[type="range"], div[data-testid="slider"] input, input[type="number"]')
},
{
name: '2input (в инпут)',
el: Array.from(document.querySelectorAll('button, a')).find(b => /2input|to\s*input|send\s*to|image\s*to|результат\s*в\s*инпут/i.test((b.textContent || '') + (b.id || '')))
}
].filter(t => t.el && t.el.isConnected && t.el.offsetWidth > 0);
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
let _hfAutoDlHooked = false;
function initAutoDlListeners() {
if (_hfAutoDlHooked || !isSupported()) return;
_hfAutoDlHooked = true;
document.addEventListener('click', (e) => {
const target = e.target;
if (!target) return;
const btn = target.closest('button, input[type="submit"], input[type="button"], [role="button"]');
if (!btn) return;
const submitBtn = findSubmitButton();
const isGenBtn = btn === submitBtn || /generate|submit|run|queue|render|start|create|edit|animate|process|enhance|upscale|старт|создать|запуск|изменить|обработать|анимировать|улучшить/i.test((btn.textContent || '') + ' ' + (btn.getAttribute('aria-label') || '') + ' ' + (btn.id || '') + ' ' + (btn.className || ''));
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
if (isAutoSaveEnabled()) {
setTimeout(() => startWatcher(), 200);
}
}, true);
document.addEventListener('keydown', (e) => {
if ((e.code === 'Backslash' || e.key === '\\') && !e.ctrlKey && !e.altKey && !e.metaKey) {
const tag = (e.target && e.target.tagName || '').toLowerCase();
if (tag !== 'textarea' && tag !== 'input') {
e.preventDefault();
e.stopPropagation();
cycleHfSections();
return;
}
}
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
if (isAutoSaveEnabled()) {
setTimeout(() => startWatcher(), 300);
}
}
}
}, true);
try {
const observer = new MutationObserver((mutations) => {
if (!isAutoSaveEnabled() || _isWaitingForGeneration) return;
for (const m of mutations) {
if (m.type === 'childList' || m.type === 'attributes') {
const isGen = document.querySelector('.generating, .loading, .progress-bar, div[data-testid="status-tracker"].generating, div[data-testid="status-tracker"] .progress-bar, div[data-testid="status-tracker"] .loading, [aria-busy="true"]');
if (isGen) {
if (isInputMediaElement(isGen) || (isGen.closest && isGen.closest('.input-image, .input-video, .input-container, [data-testid="upload"], .dropzone'))) {
continue;
}
startWatcher();
break;
}
}
}
});
observer.observe(document.body || document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-testid', 'aria-busy'] });
} catch(e) {}
document.addEventListener('click', (e) => {
const target = e.target;
if (!target) return;
const dlBtn = target.closest('a[download], a.download-button, a[title*="Download" i], button[title*="Download" i], button[aria-label*="Download" i]');
if (dlBtn) {
const media = findMedia({ allowInput: true });
if (media) {
markMediaDownloaded(media);
}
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
findSubmitButton,
findMedia,
triggerGenerate,
startWatcher,
isAutoSaveEnabled,
init: initAutoDlListeners
};
})();
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.register('huggingface', window.MOSSAD_ENGINES.huggingface);
}

// ── src/engines/xvideos.js ──
window.MOSSAD_ENGINES = window.MOSSAD_ENGINES || {};
window.MOSSAD_ENGINES.xvideos = (() => {
function isSupported() {
return /(?:xv-ru\.com|xvideos\d*\.com|xnxx\d*\.com)/i.test(rootDomain);
}
function _ensureXvideosStyles() {
if (document.getElementById('mossad-xv-large-style')) return;
const st = document.createElement('style');
st.id = 'mossad-xv-large-style';
st.textContent = `
                #content.player-enlarged #video-player-bg,
                #video-player-bg.player-enlarged,
                .player-enlarged #html5video,
                .player-enlarged #html5video_base {
                    width: 100% !important;
                    max-width: 100% !important;
                    height: min(85vh, 56.25vw) !important;
                    max-height: 85vh !important;
                    overflow: visible !important;
                }
                #content.player-enlarged #html5video video,
                #video-player-bg.player-enlarged video,
                .player-enlarged #html5video video,
                .player-enlarged #html5video_base video {
                    width: 100% !important;
                    height: 100% !important;
                    max-height: 85vh !important;
                    object-fit: contain !important;
                }
                #content.player-enlarged {
                    max-width: 98% !important;
                    width: 98% !important;
                    margin: 0 auto !important;
                }
            `;
(document.head || document.documentElement).appendChild(st);
}
function toggleDoubleSize() {
_ensureXvideosStyles();
let handled = false;
try {
const uWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
if (uWin.html5player && typeof uWin.html5player.toggleExpand === 'function') {
uWin.html5player.toggleExpand();
handled = true;
} else if (uWin.xvideos && uWin.xvideos.player && typeof uWin.xvideos.player.toggleSize === 'function') {
uWin.xvideos.player.toggleSize();
handled = true;
} else if (uWin.xv && uWin.xv.player && typeof uWin.xv.player.toggleSize === 'function') {
uWin.xv.player.toggleSize();
handled = true;
}
} catch (e) {}
if (!handled) {
const btn = document.querySelector('.icon-f.icf-full-width, .xv-icon-full-width, [title*="Double player size" i], [title*="player size" i], [title*="размер плеера" i]')?.closest('button, span, a, .has-clickable-effect');
if (btn) {
btn.click();
handled = true;
}
}
if (!handled) {
const content = document.getElementById('content') || document.getElementById('video-player-bg');
if (content) {
content.classList.toggle('player-enlarged');
handled = true;
}
}
setTimeout(() => {
try { window.dispatchEvent(new Event('resize')); } catch (_) {}
const isEnlarged = !!document.querySelector('#content.player-enlarged, .player-enlarged, #video-player-bg.player-enlarged');
showToast(isEnlarged ? '🔲 Двойной размер плеера' : '▫️ Обычный размер плеера');
}, 60);
return handled;
}
function findMedia() {
if (!isSupported()) return null;
let highUrl = '';
let lowUrl = '';
let hlsUrl = '';
let title = '';
try {
const uWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
const p = uWin.html5player;
if (p) {
highUrl = p.sUrlHigh || '';
lowUrl = p.sUrlLow || '';
hlsUrl = p.sUrlHls || '';
title = p.video_title || '';
}
} catch (e) {}
if (!highUrl && !lowUrl) {
const scripts = document.getElementsByTagName('script');
for (let i = 0; i < scripts.length; i++) {
const text = scripts[i].textContent || '';
if (text.includes('html5player.setVideoUrl') || text.includes('html5player.setVideoHLS')) {
const mHigh = text.match(/html5player\.setVideoUrlHigh\('([^']+)'\)/);
if (mHigh && mHigh[1]) highUrl = mHigh[1];
const mLow = text.match(/html5player\.setVideoUrlLow\('([^']+)'\)/);
if (mLow && mLow[1]) lowUrl = mLow[1];
const mHls = text.match(/html5player\.setVideoHLS\('([^']+)'\)/);
if (mHls && mHls[1]) hlsUrl = mHls[1];
const mTitle = text.match(/html5player\.setVideoTitle\('([^']+)'\)/);
if (mTitle && mTitle[1]) title = mTitle[1];
break;
}
}
}
const urls = [highUrl, lowUrl, hlsUrl].filter(u => u && typeof u === 'string');
if (urls.length === 0) return null;
if (!title) {
title = (document.querySelector('h2.page-title, .video-title, h1') || {}).textContent || document.title || '';
}
title = title.replace(/\s+/g, ' ').trim();
return {
urls,
type: 'video',
desc: title
};
}
return {
id: 'xvideos',
isSupported,
toggleDoubleSize,
toggleLargeMode: toggleDoubleSize,
findMedia
};
})();
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.register('xvideos', window.MOSSAD_ENGINES.xvideos);
}

// ── src/engines/faphouse.js ──
window.MOSSAD_ENGINES = window.MOSSAD_ENGINES || {};
window.MOSSAD_ENGINES.faphouse = (() => {
function isSupported() {
return /(?:faphouse\.com)/i.test(rootDomain) || /(?:faphouse\.com)/i.test(location.hostname);
}
const _capturedMediaUrls = new Set();
let _capturedTitle = '';
function _initNetworkSniffer() {
if (!isSupported()) return;
function _checkAndSaveUrl(url) {
if (!url || typeof url !== 'string') return;
if (/\.(?:m3u8|mp4)(?:\?|$)/i.test(url) || /\/(?:hls|stream|manifest|master)\//i.test(url)) {
_capturedMediaUrls.add(url);
}
}
try {
const uWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
const patchHls = (HlsClass) => {
if (!HlsClass || HlsClass._mossadPatched) return;
HlsClass._mossadPatched = true;
const origLoad = HlsClass.prototype.loadSource;
if (origLoad) {
HlsClass.prototype.loadSource = function(src) {
_checkAndSaveUrl(src);
return origLoad.apply(this, arguments);
};
}
};
if (uWin.Hls) patchHls(uWin.Hls);
else {
let _hlsVal = undefined;
try {
Object.defineProperty(uWin, 'Hls', {
configurable: true,
enumerable: true,
get: () => _hlsVal,
set: (val) => { _hlsVal = val; patchHls(val); }
});
} catch (_) {}
}
} catch (_) {}
try {
const targets = [typeof unsafeWindow !== 'undefined' ? unsafeWindow : null, window].filter(Boolean);
for (const win of targets) {
if (win._mossadFetchPatched) continue;
win._mossadFetchPatched = true;
const origFetch = win.fetch;
if (typeof origFetch === 'function') {
win.fetch = function(...args) {
try {
const reqUrl = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
_checkAndSaveUrl(reqUrl);
} catch (_) {}
return origFetch.apply(this, args);
};
}
}
} catch (_) {}
try {
const targets = [typeof unsafeWindow !== 'undefined' ? unsafeWindow : null, window].filter(Boolean);
for (const win of targets) {
if (!win.XMLHttpRequest || win.XMLHttpRequest._mossadXhrPatched) continue;
win.XMLHttpRequest._mossadXhrPatched = true;
const origOpen = win.XMLHttpRequest.prototype.open;
win.XMLHttpRequest.prototype.open = function(method, url, ...rest) {
try {
if (typeof url === 'string') _checkAndSaveUrl(url);
} catch (_) {}
return origOpen.call(this, method, url, ...rest);
};
}
} catch (_) {}
}
function toggleLargeMode() {
let handled = false;
const btn = document.querySelector(
'button[title*="Large" i], button[title*="Theater" i], button[title*="Wide" i], ' +
'button[title*="крупн" i], button[title*="театр" i], button[title*="размер" i], ' +
'.theater-btn, button[data-action="theater"]'
)?.closest('button, span, a, .has-clickable-effect');
if (btn) {
btn.click();
handled = true;
}
const playerCont = document.querySelector('.video-player, .player_wrap, .player-container, #player, .player, [data-player]');
if (playerCont) {
playerCont.classList.toggle('mossad-theater-active');
if (!document.getElementById('mossad-fh-theater-style')) {
const st = document.createElement('style');
st.id = 'mossad-fh-theater-style';
st.textContent = `
                        body:has(.mossad-theater-active) main,
                        body:has(.mossad-theater-active) .container,
                        body:has(.mossad-theater-active) [class*="layout"] {
                            overflow: visible !important;
                        }
                        .mossad-theater-active {
                            width: 98vw !important;
                            max-width: 98vw !important;
                            margin-left: calc(-49vw + 50%) !important;
                            height: min(85vh, 56.25vw) !important;
                            z-index: 9999 !important;
                            position: relative !important;
                            transition: all 0.3s ease !important;
                        }
                        .mossad-theater-active video {
                            width: 100% !important;
                            height: 100% !important;
                            object-fit: contain !important;
                        }
                    `;
document.head.appendChild(st);
}
const isWide = playerCont.classList.contains('mossad-theater-active');
if (isWide) {
try { playerCont.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
}
handled = true;
setTimeout(() => {
showToast(isWide ? '🔲 Большой режим (Large Mode)' : '▫️ Обычный размер плеера');
}, 50);
return handled;
}
setTimeout(() => {
showToast(handled ? '🔲 Большой режим (Large Mode)' : '⚠️ Кнопка «Большой режим» не найдена', !handled);
}, 60);
return handled;
}
function findMedia() {
if (!isSupported()) return null;
const urls = [];
let title = _capturedTitle || '';
if (_capturedMediaUrls.size > 0) {
for (const u of _capturedMediaUrls) {
if (u && !urls.includes(u)) urls.push(u);
}
}
const nuxtDataScript = document.getElementById('__NUXT_DATA__');
if (nuxtDataScript && nuxtDataScript.textContent) {
try {
const parsed = JSON.parse(nuxtDataScript.textContent);
if (Array.isArray(parsed)) {
for (const item of parsed) {
if (typeof item === 'string') {
if (/\.(?:mp4|m3u8)(?:\?|$)/i.test(item) || /\/(?:hls|stream)\//i.test(item)) {
const dec = _decodeUrl(item);
if (dec && !urls.includes(dec)) urls.push(dec);
}
}
}
}
} catch (_) {}
}
try {
const uWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
const nuxt = uWin.__NUXT__ || uWin.__nuxt__;
if (nuxt) {
const payload = nuxt.state || nuxt.data || nuxt.payload || {};
const str = JSON.stringify(payload);
_extractMp4FromStr(str, urls);
if (!title) {
const tm = str.match(/"title"\s*:\s*"([^"]{3,120})"/);
if (tm) title = tm[1];
}
}
if (Array.isArray(uWin.__NUXT_DATA__)) {
for (const item of uWin.__NUXT_DATA__) {
if (typeof item === 'string' && (/\.(?:mp4|m3u8)/i.test(item) || /\/(?:hls|stream)\//i.test(item))) {
const dec = _decodeUrl(item);
if (dec && !urls.includes(dec)) urls.push(dec);
}
}
}
const pinia = uWin.__pinia || uWin.__store;
if (pinia) {
_extractMp4FromStr(JSON.stringify(pinia), urls);
}
const candidates = [
uWin.playerConfig, uWin.videoConfig, uWin.videoData,
uWin.VIDEO_DATA, uWin.PLAYER_CONFIG, uWin.videoSources,
uWin.fhPlayerConfig, uWin.fhVideo
];
for (const obj of candidates) {
if (obj) _extractMp4FromStr(JSON.stringify(obj), urls);
}
} catch (_) {}
const scripts = document.getElementsByTagName('script');
for (let i = 0; i < scripts.length; i++) {
const text = scripts[i].textContent || '';
if (!text) continue;
if (text.includes('video_url') || text.includes('videoUrl') ||
text.includes('.mp4') || text.includes('.m3u8') || text.includes('/hls/')) {
_extractMp4FromStr(text, urls);
if (!title) {
const tm = text.match(/"title"\s*:\s*"([^"]{3,120})"/);
if (tm) title = tm[1];
}
}
}
const metaVid = document.querySelector('meta[property="og:video"], meta[property="og:video:url"], meta[name="twitter:player:stream"]');
if (metaVid && metaVid.content && !urls.includes(metaVid.content)) {
urls.push(metaVid.content);
}
const videos = Array.from(document.querySelectorAll('video'));
for (const v of videos) {
const src = v.currentSrc || v.src || '';
if (src && !src.startsWith('blob:') && !urls.includes(src)) {
urls.push(src);
}
for (const s of v.querySelectorAll('source')) {
if (s.src && !s.src.startsWith('blob:') && !urls.includes(s.src)) {
urls.push(s.src);
}
}
}
document.querySelectorAll('iframe').forEach(f => {
try {
const iDoc = f.contentDocument;
if (iDoc) {
iDoc.querySelectorAll('video').forEach(v => {
const src = v.currentSrc || v.src || '';
if (src && !src.startsWith('blob:') && !urls.includes(src)) urls.push(src);
v.querySelectorAll('source').forEach(s => {
if (s.src && !s.src.startsWith('blob:') && !urls.includes(s.src)) urls.push(s.src);
});
});
}
} catch (_) {}
});
if (!urls.length) return null;
if (!title) {
title = (document.querySelector('h1.video-title, h1, .title, [data-qa="title"]') || {}).textContent
|| document.title || '';
}
title = title.replace(/\s+/g, ' ').trim();
const expanded = [];
for (const u of urls) {
expanded.push(u);
if (u.includes('.m3u8')) {
const mp4Direct = u.replace(/\.m3u8(\?.*)?$/i, '.mp4$1').replace(/\/hls\//i, '/mp4/');
if (!expanded.includes(mp4Direct)) expanded.push(mp4Direct);
}
}
expanded.sort((a, b) => {
const aHls = a.includes('.m3u8') ? 1 : 0;
const bHls = b.includes('.m3u8') ? 1 : 0;
return aHls - bHls;
});
return {
urls: Array.from(new Set(expanded.filter(Boolean))),
type: 'video',
desc: title
};
}
function _extractMp4FromStr(str, urls) {
if (!str || typeof str !== 'string') return;
const keyPatterns = [
/["'](?:video_url|videoUrl|mp4_url|src|hlsUrl|hls_url|cdnUrl|cdn_url|streamUrl|stream_url|url_mp4|url_hls|fileUrl|file_url|mediaUrl|media_url)["']\s*:\s*["']([^"']{10,}\.(?:mp4|m3u8)[^"']*)/gi,
/["']src["']\s*:\s*["'](https?:\/\/[^"']{10,}\.(?:mp4|m3u8)[^"']*)/gi,
];
for (const re of keyPatterns) {
let m;
re.lastIndex = 0;
while ((m = re.exec(str)) !== null) {
const u = _decodeUrl(m[1]);
if (u && !urls.includes(u)) urls.push(u);
}
}
const broad = /https?:\\?\/\\?\/[^\s"'<>\\]{10,}\.(?:mp4|m3u8)[^\s"'<>\\]*/gi;
let m;
while ((m = broad.exec(str)) !== null) {
const u = _decodeUrl(m[0].replace(/\\+\//g, '/').replace(/\\n|\\r/g, ''));
if (u && !urls.includes(u)) urls.push(u);
}
}
function _decodeUrl(raw) {
if (!raw) return '';
try { return decodeURIComponent(raw.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))); } catch (e) { return raw; }
}
function _initFocusFix() {
if (!isSupported()) return;
document.addEventListener('click', (e) => {
if (e.target && e.target.tagName === 'IFRAME') return;
const ae = document.activeElement;
if (ae && ae.tagName === 'IFRAME') {
try { document.body.focus(); } catch (_) {}
}
}, true);
function _tryForwardIframeKeys(iframe) {
try {
const iWin = iframe.contentWindow;
if (!iWin || !iWin.document || iWin._mossadFwdAttached) return;
iWin._mossadFwdAttached = true;
iWin.addEventListener('keydown', (ev) => {
try {
window.dispatchEvent(new KeyboardEvent('keydown', {
key: ev.key, code: ev.code,
ctrlKey: ev.ctrlKey, altKey: ev.altKey,
shiftKey: ev.shiftKey, metaKey: ev.metaKey,
bubbles: true, cancelable: true
}));
} catch (_) {}
}, true);
} catch (_) {}
}
const _attachToIframes = () => {
document.querySelectorAll('iframe').forEach(f => _tryForwardIframeKeys(f));
};
_attachToIframes();
const obs = new MutationObserver(_attachToIframes);
obs.observe(document.body || document.documentElement, { childList: true, subtree: true });
}
function init() {
if (!isSupported()) return;
_initNetworkSniffer();
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', _initFocusFix);
} else {
_initFocusFix();
}
}
return {
id: 'faphouse',
isSupported,
toggleLargeMode,
findMedia,
init
};
})();
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.register('faphouse', window.MOSSAD_ENGINES.faphouse);
}

// ── src/engines/xhamster.js ──
window.MOSSAD_ENGINES = window.MOSSAD_ENGINES || {};
window.MOSSAD_ENGINES.xhamster = (() => {
function isSupported() {
return /(?:xhamster\d*|xh\d*)\.(?:com|desi|one|red|tube|gold)/i.test(rootDomain) ||
/(?:xhamster|xh\d*)/i.test(location.hostname);
}
function _ensureXhamsterStyles() {
if (document.getElementById('mossad-xh-large-style')) return;
const st = document.createElement('style');
st.id = 'mossad-xh-large-style';
st.textContent = `
                .page-container--wide,
                .page-container--wide main,
                .page-container--wide [data-role="player-container"],
                .page-container--wide #player-container {
                    max-width: 98% !important;
                    width: 98% !important;
                    margin: 0 auto !important;
                }
                .page-container--wide video {
                    max-height: 80vh !important;
                    width: 100% !important;
                }
            `;
(document.head || document.documentElement).appendChild(st);
}
function toggleLargeMode() {
_ensureXhamsterStyles();
let handled = false;
try {
const uWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
if (uWin.player && typeof uWin.player.toggleTheaterMode === 'function') {
uWin.player.toggleTheaterMode();
handled = true;
} else if (uWin.xhPlayer && typeof uWin.xhPlayer.toggleSize === 'function') {
uWin.xhPlayer.toggleSize();
handled = true;
}
} catch (e) {}
if (!handled) {
const btn = document.querySelector(
'[data-qa="player-size-button"], [data-role="theater-mode"], ' +
'button[title*="Large" i], button[title*="Theater" i], button[title*="Theatre" i], ' +
'button[title*="крупн" i], button[title*="театр" i], ' +
'[aria-label*="Large" i], [aria-label*="Theater" i], .player-size-toggle, .icon-theater'
)?.closest('button, span, a, .has-clickable-effect');
if (btn) {
btn.click();
handled = true;
}
}
if (!handled) {
const cont = document.querySelector('.page-container, #player-container, .player-container, main');
if (cont) {
cont.classList.toggle('page-container--wide');
handled = true;
}
}
setTimeout(() => {
const isWide = !!document.querySelector('.page-container--wide, [data-theater="true"], .player-enlarged');
showToast(isWide ? '🔲 Большой режим (Large Mode)' : '▫️ Обычный размер плеера');
}, 60);
return handled;
}
function findMedia() {
if (!isSupported()) return null;
const urls = [];
let title = '';
try {
const uWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
const inits = uWin.initials || uWin.initialData || (uWin.__INITIAL_STATE__ && uWin.__INITIAL_STATE__.initials);
if (inits && inits.videoModel) {
const vm = inits.videoModel;
title = vm.title || '';
const sources = vm.sources || {};
if (sources.mp4 && typeof sources.mp4 === 'object') {
const qKeys = ['1080p', '720p', '480p', '360p', '240p'];
for (const q of qKeys) {
if (sources.mp4[q]) urls.push(sources.mp4[q]);
}
for (const k in sources.mp4) {
if (sources.mp4[k] && !urls.includes(sources.mp4[k])) urls.push(sources.mp4[k]);
}
}
if (sources.hls && typeof sources.hls === 'object') {
if (sources.hls.hls) urls.push(sources.hls.hls);
if (sources.hls.url) urls.push(sources.hls.url);
} else if (typeof sources.hls === 'string') {
urls.push(sources.hls);
}
}
} catch (e) {}
if (!urls.length) {
const initScript = document.getElementById('initials-script') ||
Array.from(document.getElementsByTagName('script')).find(s => s.textContent && s.textContent.includes('window.initials'));
if (initScript && initScript.textContent) {
const text = initScript.textContent;
const mp4Regex = /"https?:\/\/[^"]+\.mp4[^"]*"/gi;
let m;
while ((m = mp4Regex.exec(text)) !== null) {
const clean = m[0].replace(/"/g, '').replace(/\\u0026/g, '&').replace(/\\/g, '');
if (clean && !urls.includes(clean)) urls.push(clean);
}
const hlsRegex = /"https?:\/\/[^"]+\.m3u8[^"]*"/gi;
while ((m = hlsRegex.exec(text)) !== null) {
const clean = m[0].replace(/"/g, '').replace(/\\u0026/g, '&').replace(/\\/g, '');
if (clean && !urls.includes(clean)) urls.push(clean);
}
if (!title) {
const tm = text.match(/"title"\s*:\s*"([^"]+)"/);
if (tm) title = tm[1];
}
}
}
if (!urls.length) {
const metaVid = document.querySelector('meta[property="og:video"], meta[property="og:video:url"]');
if (metaVid && metaVid.content) urls.push(metaVid.content);
const videos = Array.from(document.querySelectorAll('video'));
for (const v of videos) {
const src = v.currentSrc || v.src || '';
if (src && !src.startsWith('blob:') && !urls.includes(src)) urls.push(src);
for (const s of v.querySelectorAll('source')) {
if (s.src && !s.src.startsWith('blob:') && !urls.includes(s.src)) urls.push(s.src);
}
}
}
if (!urls.length) return null;
if (!title) {
title = (document.querySelector('h1.page-title, h1, [data-qa="video-title"]') || {}).textContent
|| document.title || '';
}
title = title.replace(/\s+/g, ' ').trim();
return {
urls: Array.from(new Set(urls.filter(Boolean))),
type: 'video',
desc: title
};
}
return {
id: 'xhamster',
isSupported,
toggleLargeMode,
findMedia
};
})();
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.register('xhamster', window.MOSSAD_ENGINES.xhamster);
}

// ── src/engines/telegram.js ──
window.MOSSAD_ENGINES = window.MOSSAD_ENGINES || {};
window.MOSSAD_ENGINES.telegram = (() => {
const _tgBlobs = new Map();
function isSupported() {
return rootDomain === 'telegram.org' || /(?:web\.telegram\.org|webk\.telegram\.org|weba\.telegram\.org)/i.test(location.hostname);
}
function _initBlobSniffer() {
if (!isSupported() || window._mossadTgBlobPatched) return;
window._mossadTgBlobPatched = true;
const origCreate = window.URL.createObjectURL;
if (typeof origCreate === 'function') {
window.URL.createObjectURL = function(obj) {
const url = origCreate.call(window.URL, obj);
if (obj instanceof Blob) {
try {
_tgBlobs.set(url, { blob: obj, type: obj.type || '', time: Date.now() });
if (_tgBlobs.size > 80) {
const oldest = _tgBlobs.keys().next().value;
_tgBlobs.delete(oldest);
}
} catch (_) {}
}
return url;
};
}
}
function getCaption(container) {
if (!container) return '';
const el = container.querySelector(
'.media-viewer-caption, .MediaViewer-caption, .caption, ' +
'.message-text, .translatable-message, .text-content, [class*="caption"]'
);
const raw = el ? (el.textContent || '') : '';
return raw.replace(/\s+/g, ' ').trim().slice(0, 80);
}
function findMedia() {
if (!isSupported()) return null;
const viewer = document.querySelector(
'.media-viewer-moal, .media-viewer, .ImageViewer, .MediaViewer, .pswp, [class*="MediaViewer"]'
);
if (viewer && viewer.offsetParent !== null) {
const v = viewer.querySelector('video');
if (v) {
const src = v.currentSrc || v.src || '';
if (src) {
return {
urls: [src],
type: 'video',
desc: getCaption(viewer) || 'telegram_video'
};
}
}
const img = viewer.querySelector(
'img.media-viewer-aspect-img, img.media-viewer-image, img.pswp__img, img[class*="full-image"], img'
);
if (img) {
const src = img.currentSrc || img.src || '';
if (src && !src.startsWith('data:image/svg')) {
return {
urls: [src],
type: 'photo',
desc: getCaption(viewer) || 'telegram_photo'
};
}
}
}
const activeMsg = document.querySelector(
'.bubble.is-selected, .bubble:hover, .Message.selected, .Message:hover, .message:hover'
);
if (activeMsg) {
const v = activeMsg.querySelector('video');
if (v && (v.currentSrc || v.src)) {
return {
urls: [v.currentSrc || v.src],
type: 'video',
desc: getCaption(activeMsg) || 'telegram_video'
};
}
const img = activeMsg.querySelector('img.media-photo, img.thumbnail, img');
if (img && (img.currentSrc || img.src) && !img.src.startsWith('data:image/svg')) {
return {
urls: [img.currentSrc || img.src],
type: 'photo',
desc: getCaption(activeMsg) || 'telegram_photo'
};
}
}
const allVideos = Array.from(document.querySelectorAll('video'));
const playing = allVideos.find(v => !v.paused && v.currentTime > 0) || allVideos[0];
if (playing && (playing.currentSrc || playing.src)) {
const parentBubble = playing.closest('.bubble, .Message, .message, [data-message-id]');
return {
urls: [playing.currentSrc || playing.src],
type: 'video',
desc: getCaption(parentBubble) || 'telegram_video'
};
}
return null;
}
function navigate(dir = 'down') {
if (!isSupported()) return false;
const isFwd = dir === 'down' || dir === 'right';
const viewer = document.querySelector(
'.media-viewer-moal, .media-viewer, .ImageViewer, .MediaViewer, .pswp'
);
if (viewer && viewer.offsetParent !== null) {
const nextBtn = viewer.querySelector(
'.media-viewer-button-next, .pswp__button--arrow--right, button[aria-label*="Next" i], .MediaViewer-next, [class*="arrow-right"]'
);
const prevBtn = viewer.querySelector(
'.media-viewer-button-prev, .pswp__button--arrow--left, button[aria-label*="Previous" i], .MediaViewer-prev, [class*="arrow-left"]'
);
const target = isFwd ? nextBtn : prevBtn;
if (target) {
target.click();
return true;
}
}
const mediaMessages = Array.from(document.querySelectorAll(
'.bubble:has(video), .bubble:has(img.media-photo), .Message:has(video), .Message:has(img)'
));
if (mediaMessages.length > 0) {
const viewCenter = window.innerHeight / 2;
let currentIdx = -1;
let minDiff = Infinity;
mediaMessages.forEach((el, idx) => {
const rect = el.getBoundingClientRect();
const diff = Math.abs((rect.top + rect.height / 2) - viewCenter);
if (diff < minDiff) {
minDiff = diff;
currentIdx = idx;
}
});
const targetIdx = isFwd
? Math.min(mediaMessages.length - 1, currentIdx + 1)
: Math.max(0, currentIdx - 1);
if (targetIdx !== currentIdx && mediaMessages[targetIdx]) {
mediaMessages[targetIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
const vid = mediaMessages[targetIdx].querySelector('video');
if (vid) {
try { vid.play().catch(() => {}); } catch (_) {}
}
return true;
}
}
return false;
}
function init() {
if (!isSupported()) return;
_initBlobSniffer();
}
return {
id: 'telegram',
isSupported,
findMedia,
navigate,
init
};
})();
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.register('telegram', window.MOSSAD_ENGINES.telegram);
}

// ── src/download/router.js ──
function findMediaForDownload() {
if (typeof MossadEngineRegistry !== 'undefined') {
const active = MossadEngineRegistry.getActiveEngine();
if (active && typeof active.findMedia === 'function') {
const m = active.findMedia();
if (m) return m;
}
}
if (window.MOSSAD_ENGINES?.huggingface?.isSupported()) {
const hfMedia = window.MOSSAD_ENGINES.huggingface.findMedia();
if (hfMedia) return hfMedia;
}
if (window.MOSSAD_ENGINES.instagram?.isSupported()) {
return window.MOSSAD_ENGINES.instagram.findMedia();
}
if (window.MOSSAD_ENGINES?.xvideos?.isSupported()) {
const xvMedia = window.MOSSAD_ENGINES.xvideos.findMedia();
if (xvMedia) return xvMedia;
}
if (window.MOSSAD_ENGINES?.faphouse?.isSupported()) {
const fhMedia = window.MOSSAD_ENGINES.faphouse.findMedia();
if (fhMedia) return fhMedia;
}
if (window.MOSSAD_ENGINES?.xhamster?.isSupported()) {
const xhMedia = window.MOSSAD_ENGINES.xhamster.findMedia();
if (xhMedia) return xhMedia;
}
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
let _activeDuplicateRecord = null;
function triggerDownload(bypassDuplicateCheck = false, duplicateRecord = null, onDoneCallback = null, presetMedia = null) {
if (typeof window.mossadShowPillsIfHidden === 'function') {
window.mossadShowPillsIfHidden();
}
if (config && config.checkHistory === false) {
bypassDuplicateCheck = true;
}
if (rootDomain.includes('pinterest.') && !presetMedia) {
const pinUrlAtStart = location.href;
pinterestResolveMedia().then(m => {
if (location.href !== pinUrlAtStart) return;
if (!m || m.error || !m.urls || !m.urls.length) {
showToast(m && m.error === 'video-not-found' ? '❌ Видео не найдено (фото вместо видео не качаю)' : '❌ Медиа не найдено', true);
if (onDoneCallback) onDoneCallback();
return;
}
triggerDownload(bypassDuplicateCheck, duplicateRecord, onDoneCallback, m);
}).catch(e => { console.error('[MOSSAD] Pinterest download resolve error:', e); showToast('❌ Медиа не найдено', true); if (onDoneCallback) onDoneCallback(); });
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
if (triggerGrokDownload(bypassDuplicateCheck, duplicateRecord || _activeDuplicateRecord, onDoneCallback)) return;
}
const media = presetMedia || findMediaForDownload();
if (!media || !media.urls || media.urls.length === 0) { showToast('❌ Медиа не найдено', true); return; }
if (typeof mossadEnsureAccountForDownload === 'function' && !mossadGetAccount() && !mossadIsAccountSkipped()) {
mossadEnsureAccountForDownload().then(ok => {
if (ok) triggerDownload(bypassDuplicateCheck, duplicateRecord, onDoneCallback, media);
else if (onDoneCallback) onDoneCallback();
});
return;
}
const primaryUrl = media.urls[0];
const canonicalPostUrl = media.postUrl || location.href;
if (!bypassDuplicateCheck && !isDuplicateConfirmed(primaryUrl) && !isDuplicateConfirmed(canonicalPostUrl)) {
checkFileInHistory(null, primaryUrl, canonicalPostUrl, media.type).then(record => {
if (record && record.deletedOnDisk) {
showToast(`🗑 Скачивался (${record.date || 'ранее'}), но удалён с диска — качаю заново`, false, 3500);
_activeDuplicateRecord = null;
triggerDownload(true, null, onDoneCallback, presetMedia);
} else if (record) {
_activeDuplicateRecord = record;
const onTimeout = () => {
if (!config.allowDuplicates) {
const act = mossadPdAction();
if (act === 'upns' || act === 'always') {
performPostDownloadAction();
}
}
};
showDuplicateDownloadNotice(record, () => triggerDownload(true, record, null, presetMedia), canonicalPostUrl, primaryUrl, onTimeout);
} else {
_activeDuplicateRecord = null;
triggerDownload(true, null, onDoneCallback, presetMedia);
}
});
return;
}
const now = Date.now();
if (config.checkHistory !== false && primaryUrl === _lastDownloadUrl && (now - _lastDownloadTime) < 5000) {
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
triggerDownload(true, rec, onDoneCallback, presetMedia);
}, canonicalPostUrl, primaryUrl);
} else {
showToast(`⚠️ Только что скачано (${Math.max(1, Math.round((now - _lastDownloadTime) / 1000))} с назад)`, false, 2500);
}
const act = mossadPdAction();
if (act === 'upns' || act === 'always') {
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
const fctx = mossadFilenameContext(media);
const postId = fctx.postId;
const convId = fctx.convId;
const shortId = postId.replace(/^grok-video-/, '').slice(0, 8);
const domainClean = rootDomain.replace(/[^a-z0-9._-]/gi, '_');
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
if (config.filenameTemplateEnabled) {
const ext2 = media.type === 'video' ? 'mp4' : 'jpg';
const vars = buildFilenameVars(Object.assign({}, fctx, { dblSuffix, rootBase, siteCount, dupNum }));
filename = renderFilenameTemplate(config.filenameTemplate, vars, isDup, dblSuffix, ext2);
} else if (isDup) {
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
if (media && window.MOSSAD_ENGINES?.huggingface?.markMediaDownloaded) {
window.MOSSAD_ENGINES.huggingface.markMediaDownloaded(media);
}
let postActionDone = false;
function tryNext() {
if (attemptedIndex >= urls.length) {
console.warn('Все ссылки не сработали, fallback на Blob...');
if (onDoneCallback) onDoneCallback();
downloadBlobMedia(urls[0], filename, canonicalPostUrl);
return;
}
const targetUrl = urls[attemptedIndex++];
showToast('⏳ Запуск скачивания...');
triggerDirectBlobDownload(targetUrl, filename, tryNext, canonicalPostUrl, onDoneCallback);
if (!postActionDone) { postActionDone = true; try { mossadBeep('start'); } catch (e) {} performPostDownloadAction(); }
}
tryNext();
}

// ── src/slideshow/engine.js ──
if (sessionStorage.getItem(SESSION_NAV_KEY) === 'true') {
sessionStorage.removeItem(SESSION_NAV_KEY);
sessionStorage.removeItem(SESSION_PAUSED_KEY);
}
slideshowActive = sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true';
slideshowPaused = sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true';
let slideshowTimeoutId = null;
let downloadTimeoutId = null;
let countdownSeconds = 0;
let isCountingDown = false;
function setSlideshowPaused(val) {
slideshowPaused = !!val;
if (slideshowPaused) {
sessionStorage.setItem(SESSION_PAUSED_KEY, 'true');
} else {
sessionStorage.removeItem(SESSION_PAUSED_KEY);
}
if (window.updateWidgetUI) window.updateWidgetUI();
}
let currentVideoNode = null;
let videoInitialDuration = 0;
let currentLoopCount = 0;
let accumulatedTime = 0;
let lastTime = 0;
let lastRAFTime = 0;
let rafId = null;
let _videoReachedEndZone = false;
let _endedConsumed = false;
let _videoDetachedSince = 0;
let _lastRebindCheck = 0;
let _lastCycleVideoSrc = '';
let _lastCycleSlideKey = '';
let _lastDownloadUrl = null;
let _lastDownloadTime = 0;
let _cycleStartTimer = null;
function requestSlideCycle(delayMs, source) {
if (_cycleStartTimer) { clearTimeout(_cycleStartTimer); _cycleStartTimer = null; }
mossadDebug('cycle', 'запрос запуска цикла', { source, delayMs });
_cycleStartTimer = setTimeout(() => {
_cycleStartTimer = null;
if (slideshowActive && !slideshowPaused) scheduleNextSlideCycle(0);
}, Math.max(0, delayMs || 0));
}
function cancelSlideTimers() {
if (_cycleStartTimer) {
clearTimeout(_cycleStartTimer);
_cycleStartTimer = null;
}
if (rafId) {
cancelAnimationFrame(rafId);
rafId = null;
}
if (slideshowTimeoutId) {
clearTimeout(slideshowTimeoutId);
slideshowTimeoutId = null;
}
if (downloadTimeoutId) {
clearTimeout(downloadTimeoutId);
downloadTimeoutId = null;
}
isCountingDown = false;
countdownSeconds = 0;
currentLoopCount = 0;
accumulatedTime = 0;
lastTime = 0;
_videoReachedEndZone = false;
_endedConsumed = false;
_videoDetachedSince = 0;
currentVideoNode = null;
}
function liveVideoDuration(v) {
const d = v ? v.duration : NaN;
return (isFinite(d) && d > 0) ? d : (videoInitialDuration || 0);
}
function rebindVideoNode(v, source) {
if (!v) return;
mossadDebug('loop', 'перепривязка к новому <video> без сброса счётчика', { source, loops: currentLoopCount });
currentVideoNode = v;
lastActiveVideo = v;
if (isFinite(v.duration) && v.duration > 0) videoInitialDuration = v.duration;
_videoReachedEndZone = false;
_endedConsumed = !!v.ended;
_videoDetachedSince = 0;
lastTime = v.currentTime;
if (v.paused) { try { v.play().catch(() => {}); } catch(e) {} }
if (!rafId && slideshowActive && !slideshowPaused && !isCountingDown) {
rafId = requestAnimationFrame(checkVideoLoops);
}
}
window.cancelSlideTimers = cancelSlideTimers;
function mossadSyncVideoLoopState(targetVideo = null) {
const v = targetVideo || (typeof getActiveVideo === 'function' ? getActiveVideo() : null);
if (!v || !v.isConnected) return;
const inSlideshow = !!(
(typeof slideshowActive !== 'undefined' && slideshowActive) ||
window._mossadGalleryActive
);
if (inSlideshow) {
if (v._mossadForcedLoop) {
v.loop = false;
v._mossadForcedLoop = false;
}
return;
}
const wantLoop = (typeof mossadGetLoopSingle === 'function') ? mossadGetLoopSingle() : true;
if (wantLoop) {
if (!v.loop) v.loop = true;
v._mossadForcedLoop = true;
if (v.ended && !v._mossadUserPaused) {
try { v.currentTime = 0; v.play().catch(() => {}); } catch (e) {}
}
} else if (v._mossadForcedLoop) {
v.loop = false;
v._mossadForcedLoop = false;
}
}
window.mossadSyncVideoLoopState = mossadSyncVideoLoopState;
window.grokSyncVideoLoopState = mossadSyncVideoLoopState;
if (typeof document !== 'undefined') {
const _mossadLoopSyncEv = (e) => {
const v = e && e.target;
if (!v || v.tagName !== 'VIDEO') return;
if (e.type === 'play' || e.type === 'playing') v._mossadUserPaused = false;
if (typeof slideshowActive !== 'undefined' && slideshowActive) return;
if (window._mossadGalleryActive) return;
mossadSyncVideoLoopState(v);
};
document.addEventListener('play', _mossadLoopSyncEv, true);
document.addEventListener('playing', _mossadLoopSyncEv, true);
document.addEventListener('loadeddata', _mossadLoopSyncEv, true);
document.addEventListener('pause', (e) => {
const v = e && e.target;
if (!v || v.tagName !== 'VIDEO') return;
if (!v.ended) v._mossadUserPaused = true;
}, true);
document.addEventListener('ended', (e) => {
const v = e && e.target;
if (!v || v.tagName !== 'VIDEO') return;
if (typeof slideshowActive !== 'undefined' && slideshowActive) return;
if (window._mossadGalleryActive) return;
if (v._mossadUserPaused) return;
const wantLoop = (typeof mossadGetLoopSingle === 'function') ? mossadGetLoopSingle() : true;
if (wantLoop) {
v.loop = true;
v._mossadForcedLoop = true;
try { v.currentTime = 0; v.play().catch(() => {}); } catch (err) {}
}
}, true);
}
function getActiveVideo() {
if (rootDomain.includes('redgifs.com') && window.MOSSAD_ENGINES?.redgifs?.getActiveVideo) {
const rgVid = window.MOSSAD_ENGINES.redgifs.getActiveVideo();
if (rgVid) return rgVid;
}
let videos = Array.from(document.querySelectorAll('video'));
if (rootDomain === 'grok.com') {
videos = videos.filter(v => !v.closest(GROK_FILMSTRIP_SEL));
if (videos.length === 0) return null;
return grokPickBestVideo(videos);
}
if (videos.length === 0) return null;
if (rootDomain.includes('pinterest.')) return pinterestMainVideo();
if (videos.length === 1) return videos[0];
let maxVisible = 0;
let bestVideo = videos[0];
for (const v of videos) {
const rect = v.getBoundingClientRect();
const visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
const visibleWidth = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
const visibleArea = visibleHeight * visibleWidth;
if (visibleArea > maxVisible) {
maxVisible = visibleArea;
bestVideo = v;
}
}
return bestVideo;
}
function _mossadBtnLabel(b) { return [b.getAttribute('aria-label'), b.getAttribute('title')].map(x => x || '').join(' ').toLowerCase(); }
function _mossadOwnUi(b) { return !!(b.closest && b.closest('[id^="mossad"]')); }
function grokFindExpandButton() {
const exact = document.querySelector('button[aria-label="Expand video"]');
if (exact) return exact;
return Array.from(document.querySelectorAll('button, [role="button"]')).find(b => !_mossadOwnUi(b) &&
(/expand video|развернуть видео/.test(_mossadBtnLabel(b)) || !!b.querySelector('svg.lucide-expand, g[id="name=expand"]'))) || null;
}
function grokFindCollapseButton() {
return Array.from(document.querySelectorAll('button, [role="button"]')).find(b => !_mossadOwnUi(b) &&
(/collapse video|minimi[sz]e video|exit full|close full|свернуть видео|выйти из полно/.test(_mossadBtnLabel(b)) || !!b.querySelector('svg.lucide-shrink, svg.lucide-minimize, g[id="name=collapse"], g[id="name=shrink"]'))) || null;
}
function mossadExpandHotkeyMatch(e) {
const hk = config.hk && config.hk.expand;
if (!hk || !hk.key) return false;
if (hotkeyMatches(e, hk)) return true;
return !hk.ctrl && !hk.alt && !hk.shift && e.shiftKey && hotkeyMatches(e, Object.assign({}, hk, { shift: true }));
}
function mossadToggleExpand() {
const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
if (fsEl) {
const ex = document.exitFullscreen || document.webkitExitFullscreen;
try { const p = ex && ex.call(document); if (p && p.catch) p.catch(() => {}); } catch (e) {}
return 'exit';
}
if (rootDomain.includes('pinterest.') && typeof pinterestFindFullScaleButton === 'function') {
const b = pinterestFindFullScaleButton();
if (b) { clickElementFull(b); return 'pinterest'; }
}
if (rootDomain === 'grok.com') {
const b = grokFindExpandButton();
if (b) { clickElementFull(b); return 'grok'; }
const c = grokFindCollapseButton();
if (c) { clickElementFull(c); return 'grok-collapse'; }
}
const g = Array.from(document.querySelectorAll('button, [role="button"], [class*="fullscreen"], [aria-label*="fullscreen" i], [aria-label*="полный экран" i]')).find(b => {
if (_mossadOwnUi(b)) return false;
const t = _mossadBtnLabel(b);
return /full\s*-?screen|во весь экран|полноэкранн/.test(t) && !/exit|выйти|выход/.test(t);
});
if (g) { clickElementFull(g); return 'button'; }
const v = (typeof getActiveVideo === 'function' ? getActiveVideo() : null) || document.querySelector('video');
const rq = v && (v.requestFullscreen || v.webkitRequestFullscreen);
if (rq) { try { const p = rq.call(v); if (p && p.catch) p.catch(() => {}); } catch (e) {} return 'video'; }
showToast('⚠️ Нечего разворачивать: нет видео и кнопки полного экрана', true);
return null;
}
function triggerUniversalFullScreen() {
const isEnabled = config.autoFS !== undefined ? config.autoFS : (config.pinterestAutoFS !== undefined ? config.pinterestAutoFS : true);
if (!isEnabled) return;
if (document.fullscreenElement) return;
retryAction((attempt) => {
if (document.fullscreenElement) return true;
if (rootDomain.includes('pinterest.')) {
const pid = pinterestCurrentPinId();
if (pid && pid === _pinFsDoneId) return true;
const btn = pinterestFindFullScaleButton();
if (btn) {
_pinFsDoneId = pid;
clickElementFull(btn);
return true;
}
}
if (rootDomain === 'grok.com') {
const fsKeywords = ['expand video', 'expand', 'во весь экран', 'полноэкран', 'full screen', 'fullscreen'];
const btn = grokFindExpandButton() || document.querySelector('button[aria-label*="Expand" i]')
|| (findGrokButton(fsKeywords))
|| Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
const aria = (b.getAttribute('aria-label') || '').toLowerCase();
const title = (b.getAttribute('title') || '').toLowerCase();
return fsKeywords.some(k => aria.includes(k) || title.includes(k)) || b.querySelector('svg.lucide-expand');
});
if (btn) {
triggerClick(btn, 'Grok FullScreen');
return true;
}
}
const genericBtn = Array.from(document.querySelectorAll('button, [role="button"]')).find(b => {
const aria = (b.getAttribute('aria-label') || '').toLowerCase();
const title = (b.getAttribute('title') || '').toLowerCase();
return aria.includes('fullscreen') || aria.includes('full screen') || aria.includes('во весь экран') ||
title.includes('fullscreen') || title.includes('full screen') || title.includes('во весь экран');
});
if (genericBtn) {
triggerClick(genericBtn, 'Universal FullScreen');
return true;
}
return false;
}, [100, 300, 500]);
}
let lastUrlForSlideshow = location.href;
let lastActiveVideo = null;
let lastLibMediaKey = '';
function grokLibraryMediaKey() {
if (rootDomain !== 'grok.com' || typeof isGrokLibraryPage !== 'function' || !isGrokLibraryPage()) return '';
if (typeof getGrokMedia !== 'function') return '';
const m = getGrokMedia();
return m && m.url ? `${m.type}:${m.url}` : '';
}
function slideKeyOf(url) {
if (rootDomain === 'grok.com') {
try {
const u = grokExtractUuid(new URL(url, location.origin).pathname);
if (u) return 'grok:' + u.toLowerCase();
} catch(e) {}
}
return url;
}
setInterval(() => {
if (!slideshowActive || _isRewinding) return;
const currentUrl = location.href;
const urlChanged = currentUrl !== lastUrlForSlideshow;
const slideChanged = urlChanged && slideKeyOf(currentUrl) !== slideKeyOf(lastUrlForSlideshow);
const isGrokLib = (rootDomain === 'grok.com' && typeof isGrokLibraryPage === 'function' && isGrokLibraryPage());
const curLibKey = isGrokLib ? grokLibraryMediaKey() : '';
const libMediaChanged = isGrokLib && !!curLibKey && curLibKey !== lastLibMediaKey;
let videoChanged = false;
let currentVideo = lastActiveVideo;
if (libMediaChanged || urlChanged || !lastActiveVideo || !document.body.contains(lastActiveVideo)) {
currentVideo = getActiveVideo();
videoChanged = currentVideo !== lastActiveVideo && (currentVideo !== null || lastActiveVideo !== null);
}
if (libMediaChanged) {
lastLibMediaKey = curLibKey;
lastUrlForSlideshow = currentUrl;
lastActiveVideo = currentVideo;
if (slideshowTimeoutId) { clearTimeout(slideshowTimeoutId); slideshowTimeoutId = null; }
if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
isCountingDown = false;
countdownSeconds = 0;
mossadPerfSnapshot('slide');
requestSlideCycle(150, 'library-media-changed');
return;
}
if (urlChanged && !slideChanged && !videoChanged) {
lastUrlForSlideshow = currentUrl;
return;
}
if (slideChanged || videoChanged || urlChanged) {
const prevUrlForSlideshow = lastUrlForSlideshow;
lastUrlForSlideshow = currentUrl;
lastActiveVideo = currentVideo;
if (!slideChanged && videoChanged && rootDomain === 'grok.com' && currentVideoNode && currentVideo && !isCountingDown) {
rebindVideoNode(currentVideo, 'url-monitor');
return;
}
if (slideshowTimeoutId) { clearTimeout(slideshowTimeoutId); slideshowTimeoutId = null; }
if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
if (urlChanged && rootDomain.includes('pinterest.')) pinterestNoteNavigation(currentUrl, prevUrlForSlideshow);
isCountingDown = false;
countdownSeconds = 0;
if (urlChanged) {
triggerUniversalFullScreen();
}
if (slideChanged) mossadPerfSnapshot('slide');
requestSlideCycle(150, slideChanged ? 'url-monitor:slide' : 'url-monitor:video');
}
}, 250);
function stopSlideshow() {
cancelSlideTimers();
if (typeof pinterestCancelWait === 'function') pinterestCancelWait();
slideshowActive = false;
setSlideshowPaused(false);
isCountingDown = false;
sessionStorage.removeItem(SESSION_ACTIVE_KEY);
sessionStorage.removeItem(SESSION_STATE_KEY);
sessionStorage.removeItem(SESSION_PAUSED_KEY);
if (rootDomain === 'grok.com') {
_gSS.removeItem(GALLERY_SS_KEY);
sessionStorage.removeItem('mossad_gallery_paused');
window._mossadGalleryActive = false;
window._mossadGalleryNextFn = null;
window._mossadGalleryPaused = false;
const ind = document.getElementById('mossad-gallery-indicator');
if (ind) ind.remove();
updateGalleryStatusBtn('idle');
lastLibMediaKey = '';
}
if (typeof mossadSyncVideoLoopState === 'function') mossadSyncVideoLoopState();
if (window.updateWidgetUI) window.updateWidgetUI();
}
function startSlideshow() {
if (!slideshowActive) {
if (rootDomain === 'grok.com') {
window._mossadGalleryActive = false;
window._mossadGalleryNextFn = null;
_gSS.removeItem(GALLERY_SS_KEY);
sessionStorage.removeItem('mossad_gallery_paused');
const ind = document.getElementById('mossad-gallery-indicator');
if (ind) ind.remove();
lastLibMediaKey = grokLibraryMediaKey();
}
slideshowActive = true;
if (typeof mossadSyncVideoLoopState === 'function') mossadSyncVideoLoopState();
setSlideshowPaused(false);
sessionStorage.setItem(SESSION_ACTIVE_KEY, 'true');
sessionStorage.setItem(SESSION_STATE_KEY, 'bar');
if (document.getElementById('mossad-hk-modal')) closeSettingsWindow(true);
window.widgetState = 'bar';
if (window.updateWidgetUI) window.updateWidgetUI();
scheduleNextSlideCycle(0);
} else {
stopSlideshow();
}
}
function triggerNextSlide(source = 'unknown') {
if (!slideshowActive || slideshowPaused || _isRewinding) {
mossadDebug('step', 'triggerNextSlide пропущен (неактивно/пауза/перемотка)', { source });
return;
}
mossadDebug('step', 'triggerNextSlide', { source });
cancelSlideTimers();
const isBigGrokSs = (rootDomain === 'grok.com') && (() => {
if (window._mossadGalleryActive) return true;
try { return !!JSON.parse(_gSS.getItem(GALLERY_SS_KEY) || '{}').active; } catch { return false; }
})();
const dirs = config.slideshowDirections;
const isPinterest = rootDomain.includes('pinterest.');
const stepHref = location.href;
if (!isBigGrokSs && !isPinterest && (!dirs || dirs.length === 0)) {
stopSlideshow();
return;
}
const advanceToNext = () => {
if (isBigGrokSs) {
if (typeof window._mossadGalleryNextFn === 'function') {
window._mossadGalleryNextFn(source);
return;
} else grokGalleryStepNext(source);
return;
}
if (isPinterest) {
if (location.href !== stepHref) {
mossadDebug('step', 'Pinterest: страница сменилась во время шага — шаг отменён', { from: stepHref, to: location.href });
return;
}
selectNextPinterestPin(pinterestSlideDir(), { isManual: false, fromSlideshow: true });
triggerUniversalFullScreen();
return;
}
const dPadDir = (dirs && dirs.length) ? dirs[0] : 'down';
const startUrl = location.href;
const isGrokLib = (rootDomain === 'grok.com' && typeof isGrokLibraryPage === 'function' && isGrokLibraryPage());
const startMediaKey = isGrokLib ? grokLibraryMediaKey() : '';
const didAdvance = () => (location.href !== startUrl) || (isGrokLib && grokLibraryMediaKey() !== startMediaKey);
const sendSlideStep = () => {
if (typeof performDpadStep === 'function') {
performDpadStep(dPadDir, true);
} else {
const key = (typeof getArrowKey === 'function') ? getArrowKey(dPadDir) : 'ArrowDown';
if (typeof sendDpadKeyEvent === 'function') {
sendDpadKeyEvent(key);
} else {
document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
document.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
}
}
triggerUniversalFullScreen();
};
sendSlideStep();
setTimeout(() => {
if (!slideshowActive || slideshowPaused || _isRewinding) return;
if (didAdvance()) return;
console.log('[MOSSAD] Конец ленты? Попытка 2 (через 1с)...');
sendSlideStep();
setTimeout(() => {
if (!slideshowActive || slideshowPaused || _isRewinding) return;
if (didAdvance()) return;
console.log('[MOSSAD] Конец ленты? Попытка 3 (на 4-й секунде)...');
sendSlideStep();
setTimeout(() => {
if (!slideshowActive || slideshowPaused || _isRewinding) return;
if (didAdvance()) return;
console.warn('[MOSSAD] Достигнут конец ленты (3 попытки без смены URL)');
if (config.loopFeed) {
showToast('🔄 Конец ленты: повтор плейлиста (R)...');
doRewind(() => {
if (slideshowActive && !slideshowPaused) {
scheduleNextSlideCycle(0);
}
});
} else {
stopSlideshow();
showToast('⏹ Слайдшоу остановлено: конец ленты', true);
}
}, 1000);
}, 3000);
}, 1000);
};
if (config.downloadType !== 'none') {
const hasVideo = getActiveVideo() !== null;
const typeMatch = !(config.downloadType === 'photo' && hasVideo) && !(config.downloadType === 'video' && !hasVideo);
if (typeMatch) {
const _dlPageUrl = normUrlKey(location.href);
const _dlLastUrl = sessionStorage.getItem('mossad_auto_dl_url');
const _dlLastTime = parseInt(sessionStorage.getItem('mossad_auto_dl_time') || '0', 10);
const _dlNow = Date.now();
const _recentDl = (_dlLastUrl === _dlPageUrl) && (_dlNow - _dlLastTime < 60000);
if (_recentDl) {
const secsAgo = Math.round((_dlNow - _dlLastTime) / 1000);
const _h = Array.isArray(config.hk?.download) ? config.hk.download[0] : config.hk?.download;
const _dlLabel = _h?.key ? `${_h.ctrl?'Ctrl+':''}${_h.alt?'Alt+':''}${_h.shift?'Shift+':''}${_h.key}` : 'DL';
showToast(`⚠️ ${secsAgo}с назад уже скачано. Повтор: ${_dlLabel}`);
try { mossadBeep('dup'); } catch (e) {}
advanceToNext();
return;
} else {
sessionStorage.setItem('mossad_auto_dl_url', _dlPageUrl);
sessionStorage.setItem('mossad_auto_dl_time', String(_dlNow));
let advanced = false;
const onDownloadComplete = () => {
if (advanced) return;
advanced = true;
mossadSlideshowDlActive = false;
if (mossadPdAction() === 'del' && rootDomain === 'grok.com') {
setTimeout(() => window.close(), 1000);
return;
}
advanceToNext();
};
const safetyTimer = setTimeout(() => {
console.warn('[MOSSAD] Auto-download wait timeout (8s), advancing slide');
onDownloadComplete();
}, 8000);
mossadSlideshowDlActive = true;
triggerDownload(false, null, () => {
clearTimeout(safetyTimer);
onDownloadComplete();
});
return;
}
}
}
advanceToNext();
}
function getPinMediaType() {
if (rootDomain.includes('redgifs.com')) return 'video';
if (rootDomain.includes('pinterest.')) {
const pinData = getPinterestMainPinData();
if (pinData.isFound && (pinData.type === 'video' || pinData.type === 'image')) return pinData.type;
const pid = pinterestCurrentPinId();
if (pid) {
const ci = pinterestCachedPinInfo(pid);
if (ci === undefined) pinterestFetchPinInfo(pid);
else if (ci) return ci.isVideo ? 'video' : 'image';
}
if (sessionStorage.getItem('mossad_expected_type') === 'video') return 'video';
if (config.pinterestFilterType === 'video') return 'video';
return 'unknown';
}
const expected = sessionStorage.getItem('mossad_expected_type');
if (expected === 'video' || expected === 'image') return expected;
if (expected === 'photo') return 'image';
if (rootDomain === 'grok.com') {
const allBtns = Array.from(document.querySelectorAll('button, [role="button"], [role="menuitem"]'))
.filter(el => !/make\s*video/i.test([el.getAttribute('aria-label'), el.getAttribute('title'), el.textContent].map(x => x || '').join(' ')));
const btnTexts = allBtns.map(el => (el.textContent || '').trim());
const btnArias = allBtns.map(el => (el.getAttribute('aria-label') || '').toLowerCase());
if (btnTexts.some(t => t === 'Удалить изображение' || t === 'Delete image')) return 'image';
if (
btnTexts.some(t => t === 'Удалить видео' || t === 'Delete video' || t === 'Продлить' || t === 'Extend') ||
btnArias.some(a => a.includes('звук') || a.includes('sound') || a.includes('mute') || a.includes('unmute')) ||
allBtns.some(el => /звук/i.test(el.textContent))
) return 'video';
}
if (document.querySelector('video, [data-test-id*="video"], [data-test-id*="story-pin"], [data-test-id*="idea-pin"], [data-test-id*="duplo-hls"], button[aria-label*="звук"], button[aria-label*="Sound"], button[aria-label*="Unmute"], .SoundButton')) {
return 'video';
}
if (document.querySelector('meta[property="og:video"], meta[name="og:video"], meta[name="twitter:card"][content="player"]')) {
return 'video';
}
const ldJsonScripts = document.querySelectorAll('script[type="application/ld+json"]');
for (const s of ldJsonScripts) {
const txt = s.textContent || '';
if (txt.includes('VideoObject') || txt.includes('video')) return 'video';
}
return 'unknown';
}
function scheduleNextSlideCycle(initSec, retryCount = 0) {
if (!slideshowActive || slideshowPaused) return;
if (_cycleStartTimer) { clearTimeout(_cycleStartTimer); _cycleStartTimer = null; }
if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
if (slideshowTimeoutId) { clearTimeout(slideshowTimeoutId); slideshowTimeoutId = null; }
let grokVideo = null;
if (rootDomain === 'grok.com' && typeof isGrokPostPage === 'function' && isGrokPostPage()) {
const _pt = performance.now();
const res = grokDecideSlideMedia(initSec, retryCount);
mossadPerfStep('grokDecideSlideMedia', _pt);
if (res === true) return;
grokVideo = res;
} else if (rootDomain === 'grok.com' && typeof isGrokLibraryPage === 'function' && isGrokLibraryPage()) {
const libMedia = (typeof getGrokMedia === 'function') ? getGrokMedia() : null;
if (libMedia) {
lastLibMediaKey = `${libMedia.type}:${libMedia.url}`;
if (libMedia.type === 'photo') {
startPhotoCountdown(initSec, 'grok-library:photo');
return;
}
if (libMedia.type === 'video') {
grokVideo = getActiveVideo();
}
}
}
const detectedType = grokVideo ? 'video' : getPinMediaType();
const video = grokVideo || getActiveVideo();
if (detectedType === 'image') {
sessionStorage.removeItem('mossad_expected_type');
countdownSeconds = (initSec > 0) ? initSec : config.slideshowDelay;
isCountingDown = true;
runPhotoTimer('photo-timer');
return;
}
if (video) {
if (video._mossadForcedLoop) {
video.loop = false;
video._mossadForcedLoop = false;
}
if (video.paused) {
try { video.play().catch(() => {}); } catch(e) {}
}
if (isNaN(video.duration) || video.duration === 0) {
if (retryCount > 40) {
triggerNextSlide('video-meta-timeout');
return;
}
slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), 200);
return;
}
const slideKey = slideKeyOf(location.href);
const vSrc = video.currentSrc || video.src || '';
if (rootDomain === 'grok.com' && _lastCycleSlideKey && slideKey !== _lastCycleSlideKey &&
vSrc && vSrc === _lastCycleVideoSrc && retryCount < 15) {
slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), 200);
return;
}
_lastCycleSlideKey = slideKey;
_lastCycleVideoSrc = vSrc;
sessionStorage.removeItem('mossad_expected_type');
isCountingDown = false;
currentVideoNode = video;
lastActiveVideo = video;
videoInitialDuration = video.duration;
currentLoopCount = 0;
accumulatedTime = 0;
lastTime = video.currentTime;
lastRAFTime = performance.now();
_videoReachedEndZone = false;
_videoDetachedSince = 0;
_endedConsumed = false;
if (!video._mossadEndedWired) {
video._mossadEndedWired = true;
video.addEventListener('ended', () => {
if (!slideshowActive || slideshowPaused) return;
if (currentVideoNode !== video) return;
mossadDebug('ended', 'видео завершилось (событие onended)');
_videoReachedEndZone = true;
if (!_endedConsumed) {
_endedConsumed = true;
currentLoopCount++;
if (currentLoopCount >= config.videoLoops) {
if (config.videoAutoAdvanceOnEnd !== false) {
countdownSeconds = config.delayAfterVideo;
if (countdownSeconds > 0) {
isCountingDown = true;
runPhotoTimer('video-onended');
} else {
triggerNextSlide('video-onended');
}
}
} else {
_endedConsumed = false;
_videoReachedEndZone = false;
lastTime = 0;
try { video.currentTime = 0; video.play().catch(() => {}); } catch (e) {}
}
}
});
}
if (video.ended) {
try { video.currentTime = 0; video.play().catch(() => {}); } catch(e) {}
}
mossadDebug('cycle', 'старт подсчёта кругов видео', { need: config.videoLoops, dur: Math.round(video.duration * 10) / 10 });
rafId = requestAnimationFrame(checkVideoLoops);
} else if (rootDomain.includes('pinterest.')) {
const mainImg = pinterestMainImage();
const signs = pinterestHasVideoSigns();
const cap = signs ? 60 : (detectedType === 'video' ? 30 : 5);
if (retryCount < cap || (!mainImg && retryCount < 60)) {
if ((signs || detectedType === 'video') && retryCount > 0 && retryCount % 10 === 0) {
showToast(`⏳ Загрузка видео-плеера... (${Math.floor(retryCount / 10)}/${Math.round(cap / 10)}с)`);
}
slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), 100);
return;
}
pinterestRememberType('image');
startPhotoCountdown(initSec, 'pinterest: нет видео у главного пина');
} else {
const stage = document.querySelector('div[data-test-id="closeup-stage"], div[data-test-id="pin-closeup"], div[role="main"]');
const mainImg = stage ? stage.querySelector('img') : null;
const hasVideoElements = document.querySelector('div[data-test-id="video-player"], div[data-test-id="story-pin-video"], button[aria-label*="звук"], button[aria-label*="Sound"], .SoundButton');
if (detectedType === 'unknown' && mainImg && !hasVideoElements && retryCount >= 5) {
sessionStorage.removeItem('mossad_expected_type');
countdownSeconds = (initSec > 0) ? initSec : config.slideshowDelay;
isCountingDown = true;
runPhotoTimer('photo-timer');
return;
}
const isVideoExpected = (detectedType === 'video' || (rootDomain.includes('pinterest.') && config.pinterestFilterType === 'video'));
const maxWaitAttempts = isVideoExpected ? 60 : 15;
if (retryCount < maxWaitAttempts) {
if (isVideoExpected && retryCount % 10 === 0) {
showToast(`⏳ Загрузка HLS видео-плеера... (${Math.floor(retryCount / 10)}/6с)`);
}
slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), 100);
return;
}
sessionStorage.removeItem('mossad_expected_type');
countdownSeconds = (initSec > 0) ? initSec : config.slideshowDelay;
isCountingDown = true;
runPhotoTimer('photo-timer');
}
}
const GROK_PHOTO_GRACE_MS = 450;
const GROK_UNKNOWN_GRACE_MS = 700;
const GROK_STALE_WAIT_MS = 3000;
const GROK_VIDEO_WAIT_MS = 6000;
const GROK_DETECT_POLL_MS = 100;
let _grokDetectStartedAt = 0;
const GROK_STALL_MS = 1500;
const GROK_STALL_SKIP_MS = 10000;
let _stallNode = null, _stallCt = -1, _stallSince = 0, _stallLastFix = 0;
function resetSlideTrackingState(reason) {
mossadDebug('cycle', 'сброс состояния слайдов (повтор)', { reason });
_lastCycleSlideKey = '';
_lastCycleVideoSrc = '';
lastLibMediaKey = '';
lastActiveVideo = null;
_stallNode = null;
_grokDetectStartedAt = 0;
}
window.resetSlideTrackingState = resetSlideTrackingState;
function startPhotoCountdown(initSec, why) {
sessionStorage.removeItem('mossad_expected_type');
countdownSeconds = (initSec > 0) ? initSec : config.slideshowDelay;
isCountingDown = true;
mossadDebug('cycle', 'фото: старт таймера', { why, sec: countdownSeconds });
runPhotoTimer('photo-timer');
}
function grokDecideSlideMedia(initSec, retryCount) {
const now = Date.now();
if (retryCount === 0 || !_grokDetectStartedAt) _grokDetectStartedAt = now;
const slideKey = slideKeyOf(location.href);
const staleSrc = (_lastCycleSlideKey && slideKey !== _lastCycleSlideKey) ? _lastCycleVideoSrc : '';
const d = grokDetectSlideMedia(staleSrc);
const expectedRaw = sessionStorage.getItem('mossad_expected_type');
const expected = expectedRaw === 'photo' ? 'image' : expectedRaw;
const curUuid = grokExtractUuid(location.pathname);
const arrived = (typeof _galleryNav !== 'undefined' && _galleryNav.arrivedAt && _galleryNav.arrivedAt <= _grokDetectStartedAt + 50 &&
now - _galleryNav.arrivedAt < 15000 && (!_galleryNav.targetUuid || _galleryNav.targetUuid === curUuid))
? _galleryNav.arrivedAt : _grokDetectStartedAt;
const sinceArrival = now - arrived;
const sinceStart = now - _grokDetectStartedAt;
const again = () => {
slideshowTimeoutId = setTimeout(() => scheduleNextSlideCycle(initSec, retryCount + 1), GROK_DETECT_POLL_MS);
return true;
};
if (d.video) {
mossadDebug('cycle', 'Grok: видео найдено', { ms: sinceStart, expected });
return d.video;
}
if (d.imageBtn) {
startPhotoCountdown(initSec, 'кнопка «Удалить изображение»');
return true;
}
if (d.makeVideoBtn && (!d.staleVideo || curImg) && expected !== 'video' && d.settled) {
startPhotoCountdown(initSec, 'кнопка «Make video»');
return true;
}
const curImg = !!(d.mainImg && curUuid && (d.mainImg.currentSrc || d.mainImg.src || '').toLowerCase().includes(curUuid));
if (d.staleVideo && !curImg) {
if (sinceStart < GROK_STALE_WAIT_MS) return again();
if (expected === 'image' && d.mainImg) { startPhotoCountdown(initSec, 'старое видео не сменилось, сбор: фото'); return true; }
return d.staleVideo;
}
if (expected === 'video' || d.soundBtn) {
const cap = expected === 'video' ? GROK_VIDEO_WAIT_MS : GROK_STALE_WAIT_MS;
if (sinceStart < cap) {
if (expected === 'video' && retryCount > 0 && retryCount % 10 === 0) {
showToast(`⏳ Загрузка видео-плеера... (${Math.floor(sinceStart / 1000)}/${cap / 1000}с)`);
}
return again();
}
mossadDebug('cycle', 'Grok: видео так и не появилось — считаем фото', { ms: sinceStart, expected, soundBtn: !!d.soundBtn });
startPhotoCountdown(initSec, 'нет <video> за ' + cap + ' мс');
return true;
}
const grace = expected === 'image' ? GROK_PHOTO_GRACE_MS : GROK_UNKNOWN_GRACE_MS;
if (!d.settled && sinceStart < GROK_STALE_WAIT_MS) return again();
if (!d.mainImg && sinceStart < GROK_UNKNOWN_GRACE_MS * 2) return again();
if (sinceArrival < grace || sinceStart < 100) return again();
mossadDebug('cycle', 'Grok: фото определено', { ms: sinceStart, sinceArrival, expected, img: !!d.mainImg });
startPhotoCountdown(initSec, 'нет <video> и кнопки звука');
return true;
}
function checkVideoLoops(timeNow) {
rafId = null;
if (!slideshowActive || slideshowPaused) return;
if (!currentVideoNode || !document.body.contains(currentVideoNode)) {
const replacement = getActiveVideo();
if (currentVideoNode && replacement && replacement !== currentVideoNode) {
rebindVideoNode(replacement, 'detached');
if (!rafId) rafId = requestAnimationFrame(checkVideoLoops);
return;
}
if (!_videoDetachedSince) _videoDetachedSince = timeNow || performance.now();
if ((timeNow || performance.now()) - _videoDetachedSince < 2000) {
rafId = requestAnimationFrame(checkVideoLoops);
return;
}
mossadDebug('cycle', 'видео исчезло >2с — перезапуск цикла');
scheduleNextSlideCycle(0);
return;
}
_videoDetachedSince = 0;
if (rootDomain === 'grok.com') {
const nowS = timeNow || performance.now();
const ctS = currentVideoNode.currentTime;
if (_stallNode !== currentVideoNode || Math.abs(ctS - _stallCt) > 0.01) {
_stallNode = currentVideoNode; _stallCt = ctS; _stallSince = nowS; _stallLastFix = 0;
} else if (!currentVideoNode._mossadUserPaused && nowS - _stallSince > GROK_STALL_MS && nowS - _stallLastFix > 700) {
_stallLastFix = nowS;
const act = getActiveVideo();
if (act && act !== currentVideoNode) {
mossadDebug('loop', 'видео стоит — перепривязка к другому <video>', { ms: Math.round(nowS - _stallSince), paused: currentVideoNode.paused });
rebindVideoNode(act, 'stall');
if (!rafId) rafId = requestAnimationFrame(checkVideoLoops);
return;
}
if (currentVideoNode.paused) { }
else if (nowS - _stallSince > GROK_STALL_SKIP_MS) {
mossadDebug('loop', 'видео стоит слишком долго — следующий слайд', { ms: Math.round(nowS - _stallSince) });
_stallNode = null;
triggerNextSlide('video-stall');
return;
}
else {
mossadDebug('loop', 'видео стоит (не на паузе) — play()', { ms: Math.round(nowS - _stallSince) });
try { currentVideoNode.play().catch(() => {}); } catch (e) {}
}
}
}
if (currentVideoNode.paused && !currentVideoNode.ended) {
const now = timeNow || performance.now();
if (rootDomain === 'grok.com' && now - _lastRebindCheck > 500) {
_lastRebindCheck = now;
const act = getActiveVideo();
if (act && act !== currentVideoNode && !act.paused) {
rebindVideoNode(act, 'paused-other-playing');
if (rafId) return;
}
}
lastRAFTime = timeNow;
rafId = requestAnimationFrame(checkVideoLoops);
return;
}
const ct = currentVideoNode.currentTime;
const effDuration = liveVideoDuration(currentVideoNode);
if (effDuration <= 0) {
rafId = requestAnimationFrame(checkVideoLoops);
return;
}
const isEnded = !!currentVideoNode.ended;
if (!isEnded) _endedConsumed = false;
const isAtEnd = isEnded || (ct >= Math.max(0.5, effDuration - 0.45));
if (isAtEnd) {
_videoReachedEndZone = true;
}
let loopCompleted = false;
if (isEnded && !_endedConsumed) {
loopCompleted = true;
_endedConsumed = true;
} else if (!isEnded && _videoReachedEndZone && ct < 1.0 && ct < lastTime) {
loopCompleted = true;
} else if (rootDomain.includes('pinterest.') && config.pinterestMaxVideoDuration > 0 && ct >= config.pinterestMaxVideoDuration) {
loopCompleted = true;
}
if (loopCompleted) {
currentLoopCount++;
_videoReachedEndZone = false;
lastTime = ct;
mossadDebug('loop', `круг видео ${currentLoopCount}/${config.videoLoops}`, { ended: isEnded });
if (currentLoopCount >= config.videoLoops) {
countdownSeconds = config.delayAfterVideo;
mossadDebug('loop', 'все круги видео завершены', { loops: currentLoopCount, need: config.videoLoops });
if (countdownSeconds > 0) {
isCountingDown = true;
runPhotoTimer('video-loops-done');
} else {
triggerNextSlide('video-loops-done');
}
return;
}
if (isEnded) {
try { currentVideoNode.currentTime = 0; currentVideoNode.play().catch(() => {}); } catch(e) {}
}
}
lastTime = ct;
lastRAFTime = timeNow;
rafId = requestAnimationFrame(checkVideoLoops);
}
function runPhotoTimer(reason = 'photo-timer') {
if (!slideshowActive || slideshowPaused) return;
if (countdownSeconds <= 0) {
isCountingDown = false;
triggerNextSlide(reason);
return;
}
slideshowTimeoutId = setTimeout(() => {
countdownSeconds--;
runPhotoTimer(reason);
}, 1000);
}
let _pausedByTab = false;
let _pausedByBrsr = false;
function pauseAllSlideshows(reason) {
if (window._mossadNavigating ||
sessionStorage.getItem('mossad_navigating_group') === 'true' ||
sessionStorage.getItem(SESSION_NAV_KEY) === 'true') {
return;
}
let anyPaused = false;
if (slideshowActive && !slideshowPaused) {
slideshowPaused = true;
cancelSlideTimers();
anyPaused = true;
}
if (window._mossadGalleryActive && !window._mossadGalleryPaused) {
window._mossadGalleryPaused = true;
updateGalleryStatusBtn('paused');
anyPaused = true;
}
if (anyPaused) {
if (reason === 'tab') _pausedByTab = true;
if (reason === 'brsr') _pausedByBrsr = true;
if (window.updateWidgetUI) window.updateWidgetUI();
}
}
function resumeAllSlideshows(reason) {
if (reason === 'tab' && _pausedByTab) {
_pausedByTab = false;
if (_pausedByBrsr) return;
} else if (reason === 'brsr' && _pausedByBrsr) {
_pausedByBrsr = false;
if (_pausedByTab) return;
} else {
return;
}
const manualPaused = sessionStorage.getItem('mossad_gallery_paused') === 'true' || sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true';
if (manualPaused) return;
if (slideshowActive) {
slideshowPaused = false;
requestSlideCycle(0, 'resume:' + reason);
}
if (window._mossadGalleryActive) {
window._mossadGalleryPaused = false;
sessionStorage.removeItem('mossad_gallery_paused');
updateGalleryStatusBtn('playing');
requestSlideCycle(0, 'resume:' + reason);
}
if (window.updateWidgetUI) window.updateWidgetUI();
}
window.addEventListener('beforeunload', () => {
window._mossadNavigating = true;
});
window.addEventListener('pagehide', () => {
window._mossadNavigating = true;
});
document.addEventListener('visibilitychange', () => {
if (!config.stopOnTabSwitch) return;
if (document.hidden) {
pauseAllSlideshows('tab');
} else {
resumeAllSlideshows('tab');
}
});
window.addEventListener('blur', () => {
if (!config.stopOnBrsrSwitch) return;
pauseAllSlideshows('brsr');
});
window.addEventListener('focus', () => {
if (!config.stopOnBrsrSwitch) return;
resumeAllSlideshows('brsr');
});

// ── src/engines/pinterest.js ──
const PIN_GRID_SEL = '[data-grid-item], [data-test-id="pin-card"], [data-test-id="related-pins"], [data-test-id="relatedPins"], [data-test-id="search-feed"]';
const PIN_CLOSEUP_SEL = '[data-test-id="closeup-body"], [data-test-id="pin-closeup"], [data-test-id="closeup-stage"], [data-test-id="story-pin-closeup-container"], [data-test-id="visual-content-container"], [data-test-id="closeup-image"]';
const PIN_VIDEO_SIGNS_SEL = 'video, [data-test-id*="video"], [data-test-id*="duplo-hls"], [data-test-id*="story-pin"], [data-test-id*="idea-pin"], button[aria-label*="звук"], button[aria-label*="Sound"], button[aria-label*="sound"], button[aria-label*="Unmute"], button[aria-label*="Mute"], .SoundButton';
const PIN_MAIN_MARK_SEL = '[elementtiming^="closeup"], [elementtiming*="MainPinImage"]';
const PIN_MAIN_SEL = PIN_MAIN_MARK_SEL + ', ' + PIN_CLOSEUP_SEL;
const PIN_RELATED_SEL = '[data-test-id="relatedPins"], [data-test-id="related-pins"], [data-test-id="closeup-related-pins"]';
const PIN_SEQ_SS_KEY = 'mossad_pin_seq';
const PIN_DEAD_SS_KEY = 'mossad_pin_dead';
const PIN_WAIT_MS = 15000;
const PIN_POLL_MS = 250;
const PIN_MAX_CANDIDATES = 30;
function pinterestCurrentPinId(path) {
const m = String(path || location.pathname).match(/\/pin\/(\d+)/);
return m ? m[1] : '';
}
function pinIsOwnUi(el) {
return !!(el && el.closest && el.closest('[id^="mossad"]'));
}
function pinIsRelated(el) {
if (!el || !el.closest) return false;
if (pinIsOwnUi(el)) return true;
const et = (el.getAttribute && el.getAttribute('elementtiming')) || '';
if (/^closeup|MainPinImage/i.test(et)) return false;
if (/^gestalt/i.test(et)) return true;
const g = el.closest(PIN_GRID_SEL);
if (!g) return false;
const c = el.closest(PIN_MAIN_SEL);
if (!c) return true;
return c !== g && c.contains(g);
}
function pinterestCloseupRoots() {
return Array.from(document.querySelectorAll(PIN_CLOSEUP_SEL)).filter(el => !pinIsRelated(el));
}
function pinterestMainVideo() {
const marked = document.querySelector('video[elementtiming^="closeup"], video[elementtiming*="MainPinImage"]');
if (marked && !pinIsOwnUi(marked)) return marked;
const vids = Array.from(document.querySelectorAll('video')).filter(v => !pinIsRelated(v));
if (!vids.length) return null;
const roots = pinterestCloseupRoots();
const inRoot = vids.find(v => roots.some(r => r.contains(v)));
if (inRoot) return inRoot;
if (vids.length === 1) return vids[0];
let best = vids[0], max = -1;
for (const v of vids) {
const r = v.getBoundingClientRect();
const a = Math.max(0, r.width) * Math.max(0, r.height);
if (a > max) { max = a; best = v; }
}
return best;
}
const PIN_SOUND_RE = /(^|\b)(un)?mute|sound|volume|звук|громк/i;
function _pinVisArea(v) {
if (!v || !v.isConnected || !v.getBoundingClientRect) return 0;
const r = v.getBoundingClientRect();
const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
return Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
}
function _pinLargest(list) {
let best = null, max = 0;
for (const v of list) { const a = _pinVisArea(v); if (a > max) { max = a; best = v; } }
return best;
}
function pinterestSoundVideo() {
const fs = document.fullscreenElement;
if (fs) {
if (fs.tagName === 'VIDEO') return fs;
const v = _pinLargest(Array.from(fs.querySelectorAll('video')).filter(x => !pinIsOwnUi(x)));
if (v) return v;
}
const dlg = _pinLargest(Array.from(document.querySelectorAll('[role="dialog"] video, [aria-modal="true"] video')).filter(x => !pinIsOwnUi(x)));
if (dlg) return dlg;
const main = pinterestMainVideo();
if (main && _pinVisArea(main) > 0) return main;
return _pinLargest(Array.from(document.querySelectorAll('video')).filter(x => !pinIsRelated(x))) || main;
}
function pinterestSoundButton(video) {
let up = video && video.parentElement;
for (let i = 0; up && i < 10; i++, up = up.parentElement) {
if (up.querySelectorAll('video').length > 1) break;
const btn = Array.from(up.querySelectorAll('button, [role="button"]')).find(b => !pinIsOwnUi(b) &&
PIN_SOUND_RE.test([b.getAttribute('aria-label'), b.getAttribute('title'), b.getAttribute('data-test-id')].filter(Boolean).join(' ')));
if (btn) return btn;
if (up === document.body) break;
}
return null;
}
let _pinSoundGuard = null;
function pinterestToggleSound() {
const v = pinterestSoundVideo();
if (!v) { showSoundToast('🔇 Видео не найдено'); mossadDebug('sound', 'Pinterest: <video> не найден'); return false; }
if (_pinSoundGuard) { _pinSoundGuard.v.removeEventListener('volumechange', _pinSoundGuard.fn); clearTimeout(_pinSoundGuard.t); _pinSoundGuard = null; }
const want = !v.muted;
const prevFocus = document.activeElement;
const btn = pinterestSoundButton(v);
if (btn) mossadPressEl(btn);
if (v.muted !== want) v.muted = want;
if (!want && v.volume === 0) { try { v.volume = 1; } catch (e) {} }
if (btn && document.activeElement === btn && prevFocus !== btn) {
try { btn.blur(); } catch (e) {}
if (prevFocus && prevFocus !== document.body && prevFocus.focus) { try { prevFocus.focus({ preventScroll: true }); } catch (e) {} }
}
const fn = () => { if (v.muted !== want) { mossadDebug('sound', 'Pinterest вернул muted — повторяем', { want }); v.muted = want; } };
v.addEventListener('volumechange', fn);
_pinSoundGuard = { v, fn, t: setTimeout(() => { v.removeEventListener('volumechange', fn); _pinSoundGuard = null; }, 1500) };
mossadDebug('sound', 'Pinterest: звук', { muted: want, button: btn ? (btn.getAttribute('aria-label') || btn.getAttribute('data-test-id') || btn.tagName) : null, main: v === pinterestMainVideo() });
showSoundToast(want ? '🔇 Звук выкл' : '🔊 Звук вкл');
return true;
}
const _pinSmallImgRe = /\/(?:\d{2,3}x\d{2,3}_RS|30x30|60x60|75x75|140x140)\//i;
function pinterestMainImage() {
const ok = (i) => {
const src = i.currentSrc || i.src || '';
return /pinimg\.com/.test(src) && !_pinSmallImgRe.test(src) && !pinIsRelated(i);
};
const marked = Array.from(document.querySelectorAll('img[elementtiming^="closeup"], img[elementtiming*="MainPinImage"]')).find(i => !pinIsOwnUi(i));
if (marked) return marked;
for (const r of pinterestCloseupRoots()) {
const img = Array.from(r.querySelectorAll('img')).find(ok);
if (img) return img;
}
let best = null, max = 0;
for (const i of document.querySelectorAll('img')) {
if (!ok(i)) continue;
const r = i.getBoundingClientRect();
const a = (r.width * r.height) || ((parseInt(i.getAttribute('width'), 10) || 0) * (parseInt(i.getAttribute('height'), 10) || 0)) || 1;
if (a > max) { max = a; best = i; }
}
return best;
}
function pinterestHasVideoSigns() {
const roots = pinterestCloseupRoots();
const pool = roots.length
? roots.flatMap(r => Array.from(r.querySelectorAll(PIN_VIDEO_SIGNS_SEL)))
: Array.from(document.querySelectorAll(PIN_VIDEO_SIGNS_SEL));
return pool.some(el => !pinIsRelated(el));
}
let _pinMediaCache = { pinId: '', type: '', bestMp4Url: null };
function pinterestRememberType(type, bestMp4Url) {
const id = pinterestCurrentPinId();
if (!id) return;
_pinMediaCache = { pinId: id, type, bestMp4Url: bestMp4Url || (_pinMediaCache.pinId === id ? _pinMediaCache.bestMp4Url : null) };
}
function pinterestMp4FromSrc(src) {
if (!src) return null;
const sigMatch = src.match(/hls\/([a-f0-9]{2})\/([a-f0-9]{2})\/([a-f0-9]{2})\/([a-f0-9]{32})\.m3u8/i) ||
src.match(/expMp4\/([a-f0-9]{2})\/([a-f0-9]{2})\/([a-f0-9]{2})\/([a-f0-9]{32})/i);
if (sigMatch) {
const sig = sigMatch[4];
return `https://v1.pinimg.com/videos/iht/expMp4/${sig.slice(0,2)}/${sig.slice(2,4)}/${sig.slice(4,6)}/${sig}_720w.mp4`;
}
return /\.mp4(\?|$)/i.test(src) && !src.startsWith('blob:') ? src : null;
}
function getPinterestMainPinData() {
try {
const id = pinterestCurrentPinId();
const v = pinterestMainVideo();
if (v) {
const srcEl = v.querySelector('source');
const url = pinterestMp4FromSrc(v.currentSrc || v.src || (srcEl && srcEl.src) || '');
pinterestRememberType('video', url);
return { isFound: true, type: 'video', bestMp4Url: _pinMediaCache.bestMp4Url };
}
if (pinterestHasVideoSigns()) return { isFound: true, type: 'video', bestMp4Url: null };
if (id && _pinMediaCache.pinId === id && (_pinMediaCache.type === 'video' || _pinMediaCache.type === 'image')) {
return { isFound: true, type: _pinMediaCache.type, bestMp4Url: _pinMediaCache.bestMp4Url };
}
} catch (e) {
console.error('[MOSSAD] Pinterest main pin detect error:', e);
}
return { isFound: false, type: 'unknown', bestMp4Url: null };
}
const PIN_FS_POLL_MS = 250, PIN_FS_WAIT_MS = 8000;
const PIN_FS_WORDS = ['полном масштабе', 'полный масштаб', 'во весь экран', 'полноэкран', 'развернуть',
'full size', 'fullsize', 'full-size', 'full screen', 'fullscreen', 'expand', 'enlarge'];
const PIN_FS_NOT = ['описан', 'коммент', 'description', 'comment', 'текст', 'text', 'more', 'ещё', 'еще'];
let _pinFsDoneId = '', _pinFsPollId = '', _pinFsTimer = null;
function clickElementFull(el) {
if (!el) return;
['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(type => {
try { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, buttons: 1 })); } catch (e) {}
});
try { if (typeof el.click === 'function') el.click(); else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); } catch (e) {}
}
function _pinFsText(el) {
return [el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('data-test-id'),
(el.children.length <= 2 ? el.textContent : '')].filter(Boolean).join(' ').toLowerCase();
}
function pinterestFindFullScaleButton() {
const roots = pinterestCloseupRoots();
const scopes = roots.length ? roots : [document.querySelector('div[role="main"]') || document.body];
for (const scope of scopes) {
const els = scope.querySelectorAll('button, [role="button"], a[aria-label], div[aria-label], svg[aria-label], [title]');
for (const el of els) {
if (pinIsRelated(el) || pinIsOwnUi(el)) continue;
const t = _pinFsText(el);
if (!t || !PIN_FS_WORDS.some(w => t.includes(w)) || PIN_FS_NOT.some(w => t.includes(w))) continue;
return (el.tagName && el.tagName.toLowerCase() === 'svg') ? (el.closest('button, [role="button"]') || el) : el;
}
}
return null;
}
function pinterestAutoFullScaleCancel() {
if (_pinFsTimer) { clearTimeout(_pinFsTimer); _pinFsTimer = null; }
_pinFsPollId = '';
}
function pinterestAutoFullScale() {
if (!rootDomain.includes('pinterest.') || !config.pinterestAutoFS) return;
const id = pinterestCurrentPinId();
if (!id || id === _pinFsDoneId || id === _pinFsPollId) return;
pinterestAutoFullScaleCancel();
_pinFsPollId = id;
const t0 = Date.now();
const tick = () => {
_pinFsTimer = null;
if (_pinFsPollId !== id) return;
if (!config.pinterestAutoFS || pinterestCurrentPinId() !== id) { _pinFsPollId = ''; return; }
const btn = pinterestFindFullScaleButton();
if (btn) {
_pinFsDoneId = id; _pinFsPollId = '';
clickElementFull(btn);
mossadDebug('fs', 'Pinterest: полный масштаб', { pin: id });
return;
}
if (Date.now() - t0 >= PIN_FS_WAIT_MS) { _pinFsDoneId = id; _pinFsPollId = ''; return; }
_pinFsTimer = setTimeout(tick, PIN_FS_POLL_MS);
};
_pinFsTimer = setTimeout(tick, PIN_FS_POLL_MS);
}
window.pinterestAutoFullScale = pinterestAutoFullScale;
if (rootDomain.includes('pinterest.')) {
setInterval(() => { if (config.pinterestAutoFS) pinterestAutoFullScale(); }, 500);
}
function getPinterestCandidatePins() {
const currentPinId = pinterestCurrentPinId();
const allLinks = Array.from(document.querySelectorAll('a[href*="/pin/"]'));
const candidates = [];
for (const a of allLinks) {
if (pinIsOwnUi(a)) continue;
const href = a.getAttribute('href') || '';
const match = href.match(/\/pin\/(\d+)/);
if (match) {
const pinId = match[1];
if (pinId !== currentPinId && !candidates.some(c => c.pinId === pinId)) {
const container = a.closest('div[data-grid-item], div[role="listitem"]') || a.parentElement || a;
const hasVideo = !!container.querySelector('video, [aria-label*="video"], [aria-label*="видео"], .SoundButton') ||
/\d+:\d{2}/.test(container.textContent || '');
candidates.push({
pinId,
url: new URL(href, location.origin).href,
type: hasVideo ? 'video' : 'image',
element: a
});
}
}
}
return candidates;
}
function navigatePinterestUrl(url) {
window._mossadNavigating = true;
const isPaused = (typeof slideshowPaused !== 'undefined' && slideshowPaused) ||
sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true';
if (!isPaused) {
sessionStorage.setItem('mossad_navigating', 'true');
sessionStorage.removeItem(SESSION_PAUSED_KEY);
}
window.location.href = url;
}
function pinterestSaveHistory() {
try { persistLocalConfig(); } catch (e) {}
}
function _pinReadDead() {
try { const a = JSON.parse(sessionStorage.getItem(PIN_DEAD_SS_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function _pinMarkDead(pinId) {
if (!pinId) return;
const a = _pinReadDead().filter(x => x !== pinId);
a.push(pinId);
try { sessionStorage.setItem(PIN_DEAD_SS_KEY, JSON.stringify(a.slice(-50))); } catch (e) {}
}
function pinterestSlideDir() {
return config.pinterestDir === 'back' ? 'prev' : 'next';
}
function pinterestModeIsNumber(mode) {
return /^\d+$/.test(String(mode == null ? '' : mode));
}
const PIN_BAL_SS_KEY = 'mossad_pin_types';
const PIN_BAL_N = 20, PIN_BAL_K = 1, PIN_BAL_STEP = 0.14, PIN_BAL_MAX = 0.45;
function _pinReadShown() {
try { const a = JSON.parse(sessionStorage.getItem(PIN_BAL_SS_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function pinterestRecordShown(pinId, type) {
if (!pinId || (type !== 'image' && type !== 'video')) return;
const a = _pinReadShown();
if (a.length && a[a.length - 1].id === pinId) a[a.length - 1].t = type;
else a.push({ id: pinId, t: type });
try { sessionStorage.setItem(PIN_BAL_SS_KEY, JSON.stringify(a.slice(-PIN_BAL_N))); } catch (e) {}
}
function pinterestCurrentShownType() {
const id = pinterestCurrentPinId();
if (!id) return '';
if (_pinMediaCache.pinId === id && (_pinMediaCache.type === 'video' || _pinMediaCache.type === 'image')) return _pinMediaCache.type;
const pd = getPinterestMainPinData();
if (pd.isFound && (pd.type === 'video' || pd.type === 'image')) return pd.type;
const ci = pinterestCachedPinInfo(id);
if (ci) return ci.isVideo ? 'video' : 'image';
return '';
}
function pinterestPhotoProbability(types, photoPercent) {
const t = Math.min(1, Math.max(0, (Number(photoPercent) || 0) / 100));
if (t <= 0 || t >= 1) return t;
const r = (types || []).filter(x => x === 'image' || x === 'video').slice(-PIN_BAL_N);
if (!r.length) return t;
const s = r.filter(x => x === 'image').length / r.length;
const last = r[r.length - 1];
let L = 0;
for (let i = r.length - 1; i >= 0 && r[i] === last; i--) L++;
const pLast = last === 'image' ? t : 1 - t;
const push = Math.min(PIN_BAL_MAX, PIN_BAL_STEP * Math.max(0, L + 1 - 1 / (1 - pLast)));
const k = PIN_BAL_K * Math.min(1, r.length / PIN_BAL_N);
const p = t + k * (t - s) + (last === 'image' ? -push : push);
return Math.min(0.97, Math.max(0.03, p));
}
window.pinterestPhotoProbability = pinterestPhotoProbability;
function pinterestChooseCandidate(candidates) {
const dead = new Set(_pinReadDead());
const hist = Array.isArray(config.pinterestHistory) ? config.pinterestHistory : [];
const visited = new Set(hist.slice(-30).map(u => pinterestCurrentPinId(u)).filter(Boolean));
let pool = candidates.filter(c => !dead.has(c.pinId));
const fresh = pool.filter(c => !visited.has(c.pinId));
if (fresh.length) pool = fresh;
if (!pool.length) pool = candidates;
let filtered = [];
const filterType = config.pinterestFilterType || 'ratio';
if (filterType === 'image') {
filtered = pool.filter(c => c.type === 'image');
} else if (filterType === 'video') {
filtered = pool.filter(c => c.type === 'video');
} else if (filterType === 'ratio') {
const pPhoto = pinterestPhotoProbability(_pinReadShown().map(x => x.t), config.pinterestPhotoPercent ?? 50);
const targetType = Math.random() < pPhoto ? 'image' : 'video';
filtered = pool.filter(c => c.type === targetType);
if (filtered.length === 0) filtered = pool.filter(c => c.type !== targetType);
} else {
filtered = pool;
}
if (filtered.length === 0) filtered = pool;
const maxCandidates = filtered.slice(0, PIN_MAX_CANDIDATES);
if (!maxCandidates.length) return null;
let targetIndex = 0;
const mode = config.pinterestMode || 'rand';
if (mode === '+1') {
const prev = parseInt(sessionStorage.getItem(PIN_SEQ_SS_KEY), 10);
const next = isNaN(prev) ? 0 : prev + 1;
targetIndex = next % maxCandidates.length;
try { sessionStorage.setItem(PIN_SEQ_SS_KEY, String(next % PIN_MAX_CANDIDATES)); } catch (e) {}
} else if (pinterestModeIsNumber(mode)) {
const num = parseInt(mode, 10) || 1;
targetIndex = Math.min(Math.max(0, num - 1), maxCandidates.length - 1);
} else {
targetIndex = Math.floor(Math.random() * maxCandidates.length);
}
return { target: maxCandidates[targetIndex], index: targetIndex };
}
function pinterestScrollToRelated() {
const rel = document.querySelector(PIN_RELATED_SEL) || document.querySelector('[data-grid-item]');
try {
if (rel && typeof rel.scrollIntoView === 'function') rel.scrollIntoView({ block: 'start', behavior: 'instant' });
else window.scrollBy({ top: Math.max(300, window.innerHeight || 600), behavior: 'instant' });
} catch (e) {}
}
let _pinWaitTimer = null;
let _pinWaitGen = 0;
function pinterestCancelWait() {
_pinWaitGen++;
if (_pinWaitTimer) { clearTimeout(_pinWaitTimer); _pinWaitTimer = null; }
}
function pinterestNoteNavigation(url, fromUrl) {
pinterestCancelWait();
const id = pinterestCurrentPinId(new URL(url, location.origin).pathname);
if (!id) return;
if (!Array.isArray(config.pinterestHistory)) config.pinterestHistory = [];
const hist = config.pinterestHistory;
const idx = typeof config.pinterestHistoryIdx === 'number' ? config.pinterestHistoryIdx : hist.length - 1;
const idOf = (u) => { const m = String(u || '').match(/\/pin\/(\d+)/); return m ? m[1] : ''; };
if (idOf(hist[idx]) === id) return;
const fromId = idOf(fromUrl);
if (fromId && fromId !== id && idOf(hist[idx]) !== fromId) {
config.pinterestHistory = hist.slice(0, Math.max(0, idx) + (hist.length ? 1 : 0));
config.pinterestHistory.push(fromUrl);
config.pinterestHistoryIdx = config.pinterestHistory.length - 1;
return pinterestNoteNavigation(url, '');
}
if (idx > 0 && idOf(hist[idx - 1]) === id) config.pinterestHistoryIdx = idx - 1;
else if (idx + 1 < hist.length && idOf(hist[idx + 1]) === id) config.pinterestHistoryIdx = idx + 1;
else {
config.pinterestHistory = hist.slice(0, Math.max(0, idx) + 1);
config.pinterestHistory.push(url);
if (config.pinterestHistory.length > 100) config.pinterestHistory.shift();
config.pinterestHistoryIdx = config.pinterestHistory.length - 1;
}
pinterestSaveHistory();
}
window.pinterestCancelWait = pinterestCancelWait;
function _pinGoToHistory(idx, toastMsg) {
config.pinterestHistoryIdx = idx;
pinterestSaveHistory();
if (toastMsg) showToast(toastMsg);
navigatePinterestUrl(config.pinterestHistory[idx]);
}
function _pinterestPickAndGo(fromSlideshow) {
pinterestCancelWait();
const gen = _pinWaitGen;
const startHref = location.href;
const t0 = Date.now();
let scrolled = false, waitToast = false;
const tick = () => {
if (gen !== _pinWaitGen) return;
_pinWaitTimer = null;
if (location.href !== startHref) {
if (fromSlideshow && slideshowActive && !slideshowPaused) {
pinterestNoteNavigation(location.href, startHref);
requestSlideCycle(150, 'pinterest:manual-nav-during-wait');
}
return;
}
if (fromSlideshow && (!slideshowActive || slideshowPaused)) return;
const picked = pinterestChooseCandidate(getPinterestCandidatePins());
if (picked && picked.target) {
const target = picked.target;
sessionStorage.setItem('mossad_expected_type', target.type);
const hi = config.pinterestHistoryIdx ?? (config.pinterestHistory.length - 1);
config.pinterestHistory = config.pinterestHistory.slice(0, hi + 1);
config.pinterestHistory.push(target.url);
if (config.pinterestHistory.length > 100) config.pinterestHistory.shift();
config.pinterestHistoryIdx = config.pinterestHistory.length - 1;
pinterestSaveHistory();
showToast(`📌 Новый пин #${picked.index + 1} (${target.type === 'video' ? '🎬 Видео' : '🖼 Фото'})`);
navigatePinterestUrl(target.url);
return;
}
const waited = Date.now() - t0;
if (waited >= PIN_WAIT_MS) {
_pinMarkDead(pinterestCurrentPinId());
const idx = typeof config.pinterestHistoryIdx === 'number' ? config.pinterestHistoryIdx : config.pinterestHistory.length - 1;
if (idx > 0) {
_pinGoToHistory(idx - 1, '↩ Похожих пинов нет — шаг назад, другая ветка');
return;
}
showToast('⚠️ Похожих пинов нет, истории нет — жду дальше', true);
if (!fromSlideshow) return;
_pinterestPickAndGo(true);
return;
}
if (!scrolled) { scrolled = true; pinterestScrollToRelated(); }
if (!waitToast && waited >= 1000) { waitToast = true; showToast('⏳ Жду похожие пины…'); }
if (gen === _pinWaitGen) _pinWaitTimer = setTimeout(tick, PIN_POLL_MS);
};
tick();
}
function selectNextPinterestPin(direction, options = {}) {
const isManual = options.isManual || false;
const fromSlideshow = options.fromSlideshow || false;
if (!Array.isArray(config.pinterestHistory)) config.pinterestHistory = [];
if (fromSlideshow) pinterestRecordShown(pinterestCurrentPinId(), pinterestCurrentShownType());
let idx = typeof config.pinterestHistoryIdx === 'number' ? config.pinterestHistoryIdx : config.pinterestHistory.length - 1;
if (direction === 'prev') {
if (idx > 0) {
idx--;
_pinGoToHistory(idx, `◀ Назад по истории (${idx + 1}/${config.pinterestHistory.length})`);
return true;
}
if (!fromSlideshow) {
showToast('⚠️ Вы в самом начале истории просмотров', true);
return false;
}
showToast('⏮ Начало истории — дальше вперёд по новым пинам');
}
if (direction !== 'prev' && isManual && idx >= 0 && idx < config.pinterestHistory.length - 1) {
idx++;
_pinGoToHistory(idx, `▶ Вперед по истории (${idx + 1}/${config.pinterestHistory.length})`);
return true;
}
const hist = config.pinterestHistory;
const curIdxOk = idx >= 0 && idx < hist.length && hist[idx] === location.href;
if (!curIdxOk) {
if (hist.length === 0 || hist[hist.length - 1] !== location.href) {
hist.push(location.href);
if (hist.length > 100) hist.shift();
}
config.pinterestHistoryIdx = hist.length - 1;
pinterestSaveHistory();
}
_pinterestPickAndGo(fromSlideshow);
return true;
}
const PIN_API_TIMEOUT_MS = 7000;
const PIN_API_CACHE_MAX = 30;
const _pinApiCache = new Map();
const _pinApiDone = new Map();
function pinterestVideoHashFromUrl(url) {
const m = String(url || '').match(/\/([a-f0-9]{2})\/([a-f0-9]{2})\/([a-f0-9]{2})\/([a-f0-9]{32})(?:[._]|$)/i);
if (!m) return null;
if (!/videos\//i.test(url) && !/\.m3u8|expMp4|thumbnails/i.test(url)) return null;
return m[4].toLowerCase();
}
function pinterestMp4UrlsFromHash(hash) {
if (!hash || hash.length !== 32) return [];
const p = `${hash.slice(0, 2)}/${hash.slice(2, 4)}/${hash.slice(4, 6)}/${hash}`;
return [`https://v1.pinimg.com/videos/iht/expMp4/${p}_720w.mp4`, `https://v1.pinimg.com/videos/iht/expMp4/${p}_360w.mp4`];
}
function _pinCollectVideoLists(d) {
const lists = [];
const add = (v) => { if (v && v.video_list && typeof v.video_list === 'object') lists.push(v.video_list); };
add(d && d.videos);
add(d && d.video);
const pages = (d && d.story_pin_data && Array.isArray(d.story_pin_data.pages)) ? d.story_pin_data.pages : [];
for (const pg of pages) {
add(pg && pg.video);
const blocks = (pg && Array.isArray(pg.blocks)) ? pg.blocks : [];
for (const b of blocks) add(b && b.video);
}
return lists;
}
function pinterestParsePinData(d) {
if (!d || typeof d !== 'object') return null;
const info = { isVideo: false, mp4Urls: [], hash: null, durationMs: 0, imageUrl: '', desc: '' };
const direct = [];
for (const list of _pinCollectVideoLists(d)) {
for (const k of Object.keys(list)) {
const e = list[k];
if (!e || !e.url) continue;
info.isVideo = true;
if (!info.durationMs && e.duration) info.durationMs = Number(e.duration) || 0;
if (/\.mp4(\?|$)/i.test(e.url)) direct.push({ url: e.url, w: e.width || 0 });
if (!info.hash) info.hash = pinterestVideoHashFromUrl(e.url);
}
}
const byHash = pinterestMp4UrlsFromHash(info.hash);
direct.sort((a, b) => b.w - a.w);
info.mp4Urls = Array.from(new Set([...byHash, ...direct.map(x => x.url)]));
const im = d.images || {};
info.imageUrl = (im.orig && im.orig.url) || (im.originals && im.originals.url) || (im['736x'] && im['736x'].url) || '';
const txt = [d.title, d.grid_title, d.description, d.closeup_unified_description].find(x => typeof x === 'string' && x.trim());
info.desc = txt ? txt.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
return info;
}
function pinterestFetchPinInfo(pinId) {
if (!pinId) return Promise.resolve(null);
if (_pinApiCache.has(pinId)) return _pinApiCache.get(pinId);
const p = (async () => {
if (typeof fetch !== 'function') return null;
const ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
const t = ctrl ? setTimeout(() => ctrl.abort(), PIN_API_TIMEOUT_MS) : null;
try {
const q = new URLSearchParams({
source_url: `/pin/${pinId}/`,
data: JSON.stringify({ options: { id: String(pinId), field_set_key: 'detailed' }, context: {} })
});
const res = await fetch(`/resource/PinResource/get/?${q}`, {
credentials: 'same-origin',
headers: { 'X-Pinterest-PWS-Handler': 'www/pin/[id].js', 'Accept': 'application/json' },
signal: ctrl ? ctrl.signal : undefined
});
if (!res.ok) return null;
const json = await res.json();
return pinterestParsePinData(json && json.resource_response && json.resource_response.data);
} catch (e) {
console.warn('[MOSSAD] PinResource API недоступен:', e && e.message);
return null;
} finally {
if (t) clearTimeout(t);
}
})().then(info => { _pinApiDone.set(pinId, info); return info; });
_pinApiCache.set(pinId, p);
while (_pinApiCache.size > PIN_API_CACHE_MAX) {
const k = _pinApiCache.keys().next().value;
_pinApiCache.delete(k);
_pinApiDone.delete(k);
}
return p;
}
function pinterestCachedPinInfo(pinId) {
const id = pinId || pinterestCurrentPinId();
return _pinApiDone.has(id) ? _pinApiDone.get(id) : undefined;
}
window.pinterestFetchPinInfo = pinterestFetchPinInfo;
function pinterestVideoHashFromDom() {
const v = pinterestMainVideo();
if (!v) return null;
const sigEl = v.closest('[data-video-signature]') || v.querySelector('[data-video-signature]');
const sig = sigEl ? (sigEl.getAttribute('data-video-signature') || '') : '';
if (/^[a-f0-9]{32}$/i.test(sig)) return sig.toLowerCase();
const srcEl = v.querySelector('source');
for (const u of [v.getAttribute('poster'), v.currentSrc, v.src, srcEl && srcEl.src]) {
const h = pinterestVideoHashFromUrl(u || '');
if (h) return h;
}
return null;
}
function _pinOriginalsUrl(src) {
return String(src || '').replace(/\/(?:\d{2,4}x(?:\d{2,4})?(?:_RS)?)\//, '/originals/');
}
async function pinterestResolveMedia() {
const id = pinterestCurrentPinId();
const info = id ? await pinterestFetchPinInfo(id) : null;
const domHash = pinterestVideoHashFromDom();
if (info) {
if (info.isVideo) {
const urls = Array.from(new Set([...info.mp4Urls, ...pinterestMp4UrlsFromHash(domHash)]));
if (urls.length) return { urls, type: 'video', desc: info.desc };
return { error: 'video-not-found' };
}
if (info.imageUrl) return { urls: [info.imageUrl], type: 'photo', desc: info.desc };
}
if (domHash) return { urls: pinterestMp4UrlsFromHash(domHash), type: 'video', desc: info ? info.desc : '' };
const v = pinterestMainVideo();
if (v) {
const direct = pinterestMp4FromSrc(v.currentSrc || v.src || '');
if (direct) return { urls: [direct], type: 'video' };
}
if (v || pinterestHasVideoSigns()) return { error: 'video-not-found' };
const img = pinterestMainImage();
if (img) {
const src = img.currentSrc || img.src;
return { urls: Array.from(new Set([_pinOriginalsUrl(src), src])), type: 'photo', desc: info ? info.desc : '' };
}
return null;
}
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.register('pinterest', {
id: 'pinterest',
isSupported: () => rootDomain.includes('pinterest.'),
findMedia: pinterestResolveMedia
});
}

// ── src/engines/pinterest-keys.js ──
const PIN_JUMP_MODES = ['off', 'focus', 'keys', 'badges', 'shift'];
const PIN_FOCUS_SEL = 'a[href*="/pin/"], [role="link"], [tabindex]:not([tabindex="-1"])';
const PIN_JUMP_ALL_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
const PIN_BADGE_THROTTLE_MS = 340;
const PIN_BADGE_LAYER_ID = 'mossad-pin-badges';
function pinterestJumpMode() {
const m = config.pinterestJumpKeys;
return PIN_JUMP_MODES.includes(m) ? m : 'off';
}
function pinterestJumpCodeLabel(code) {
return code.startsWith('Digit') ? code.slice(5) : code.slice(3);
}
function pinterestJumpBusyCodes() {
const busy = new Set();
const hk = config.hk || {};
for (const name of Object.keys(hk)) {
const list = Array.isArray(hk[name]) ? hk[name] : [hk[name]];
for (const b of list) {
if (!b || !b.key || b.ctrl || b.alt || b.meta) continue;
const code = b.code || mossadCodeForKey(b.key);
if (code) busy.add(code);
}
}
mossadSpeedBusyCodes().forEach(c => busy.add(c));
return busy;
}
function pinterestJumpCodes() {
const busy = pinterestJumpBusyCodes();
const codes = [], skipped = [];
for (const c of PIN_JUMP_ALL_CODES) (busy.has(c) ? skipped : codes).push(c);
return { codes, skipped: skipped.map(c => ({ code: c, label: pinterestJumpCodeLabel(c) })) };
}
window.pinterestJumpCodes = pinterestJumpCodes;
function _pinJumpIsTyping(e) {
const t = e.target;
if (!t || !t.tagName) return false;
const tag = t.tagName.toLowerCase();
return tag === 'input' || tag === 'textarea' || tag === 'select' || !!t.isContentEditable;
}
function pinterestJumpTo(index) {
const cands = getPinterestCandidatePins();
const target = cands[index];
if (!target) { showToast(`⚠️ Нет похожего пина №${index + 1}`, true); return false; }
pinterestCancelWait();
if (!Array.isArray(config.pinterestHistory)) config.pinterestHistory = [];
let hist = config.pinterestHistory;
let idx = typeof config.pinterestHistoryIdx === 'number' ? config.pinterestHistoryIdx : hist.length - 1;
if (!(idx >= 0 && idx < hist.length && pinterestCurrentPinId(hist[idx]) === pinterestCurrentPinId())) {
hist = hist.slice(0, Math.max(0, idx) + (hist.length ? 1 : 0));
hist.push(location.href);
idx = hist.length - 1;
}
hist = hist.slice(0, idx + 1);
hist.push(target.url);
while (hist.length > 100) hist.shift();
config.pinterestHistory = hist;
config.pinterestHistoryIdx = hist.length - 1;
pinterestSaveHistory();
if (target.type) sessionStorage.setItem('mossad_expected_type', target.type);
showToast(`📌 Похожий пин №${index + 1} (${target.type === 'video' ? '🎬 Видео' : '🖼 Фото'})`);
navigatePinterestUrl(target.url);
return true;
}
function pinterestJumpFocusEl(c) {
const tile = (c.element && c.element.closest && c.element.closest('[data-grid-item]')) || c.element;
if (!tile) return null;
const media = tile.querySelector('img, video');
let el = media ? media.closest(PIN_FOCUS_SEL) : null;
if (el && !tile.contains(el)) el = null;
if (!el) el = tile.querySelector('a[href*="/pin/"]') || c.element;
return el;
}
function pinterestJumpFocus(index) {
const c = getPinterestCandidatePins()[index];
const el = c && pinterestJumpFocusEl(c);
if (!el) { showToast(`⚠️ Нет похожего пина №${index + 1}`, true); return false; }
try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
return document.activeElement === el;
}
const _pj = { mode: 'off', onKeyDown: null, onKeyUp: null, onBlur: null, onScroll: null, mo: null, moTarget: null,
watch: null, pinId: '', shift: false, caps: false, shown: false, last: 0, pending: null };
function _pjLayer(create) {
let l = document.getElementById(PIN_BADGE_LAYER_ID);
if (!l && create) {
l = document.createElement('div');
l.id = PIN_BADGE_LAYER_ID;
l.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483640;pointer-events:none;';
document.body.appendChild(l);
}
return l;
}
function _pjClearBadges() { const l = _pjLayer(false); if (l) l.remove(); }
function _pjBadgesWanted() {
return _pj.mode === 'badges' || (_pj.mode === 'shift' && (_pj.shift || _pj.caps));
}
function pinterestRenderBadges() {
_pj.pending = null; _pj.last = Date.now();
if (!_pjBadgesWanted()) { _pjClearBadges(); return; }
const { codes } = pinterestJumpCodes();
const cands = getPinterestCandidatePins().slice(0, codes.length);
const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
const parts = [];
cands.forEach((c, i) => {
const tile = (c.element && c.element.closest && c.element.closest('[data-grid-item]')) || c.element;
if (!tile || !tile.getBoundingClientRect) return;
const r = tile.getBoundingClientRect();
if (r.width <= 0 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return;
parts.push(`<span data-pin-badge="${i}" style="position:absolute;left:${Math.round(r.left + 6)}px;top:${Math.round(Math.max(0, r.top) + 6)}px;` +
`min-width:18px;padding:1px 5px;border-radius:6px;background:rgba(17,24,39,0.85);color:#fbbf24;border:1px solid #fbbf24;` +
`font:700 13px/18px system-ui,sans-serif;text-align:center;">${pinterestJumpCodeLabel(codes[i])}</span>`);
});
const l = _pjLayer(true);
l.innerHTML = parts.join('');
}
function _pjScheduleBadges() {
if (!_pjBadgesWanted()) { _pjClearBadges(); return; }
if (_pj.pending) return;
const wait = Math.max(0, PIN_BADGE_THROTTLE_MS - (Date.now() - _pj.last));
_pj.pending = setTimeout(pinterestRenderBadges, wait);
}
function _pjObserve(on) {
if (!on) {
if (_pj.mo) { _pj.mo.disconnect(); _pj.mo = null; _pj.moTarget = null; }
if (_pj.onScroll) { window.removeEventListener('scroll', _pj.onScroll, true); window.removeEventListener('resize', _pj.onScroll); _pj.onScroll = null; }
if (_pj.pending) { clearTimeout(_pj.pending); _pj.pending = null; }
return;
}
if (!_pj.onScroll) {
_pj.onScroll = () => _pjScheduleBadges();
window.addEventListener('scroll', _pj.onScroll, { capture: true, passive: true });
window.addEventListener('resize', _pj.onScroll, { passive: true });
}
const first = document.querySelector('[data-grid-item]');
const target = document.querySelector(PIN_RELATED_SEL) || (first && (first.parentElement && first.parentElement.parentElement || first.parentElement));
if (target && target !== _pj.moTarget) {
if (_pj.mo) _pj.mo.disconnect();
_pj.mo = new MutationObserver(() => _pjScheduleBadges());
_pj.mo.observe(target, { childList: true, subtree: true });
_pj.moTarget = target;
}
}
function _pjUpdateShown() {
const want = _pjBadgesWanted();
if (want === _pj.shown) { if (want) _pjScheduleBadges(); return; }
_pj.shown = want;
_pjObserve(want);
if (want) pinterestRenderBadges(); else _pjClearBadges();
}
let _pinNavIndex = -1;
function _pjKeyDown(e) {
if (typeof e.getModifierState === 'function') _pj.caps = !!e.getModifierState('CapsLock');
if (e.key === 'Shift') { _pj.shift = true; _pjUpdateShown(); return; }
if (_pj.mode === 'shift') _pjUpdateShown();
if (e.ctrlKey || e.metaKey || e.repeat || _pjJumpBlocked(e)) return;
const preset = config.relatedNavPreset || 'cycle';
const cands = getPinterestCandidatePins();
if (!cands.length) return;
if (!e.ctrlKey && !e.altKey && !e.metaKey) {
if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
if (_pinNavIndex >= 0 || e.shiftKey) {
e.preventDefault(); e.stopPropagation();
_pinNavIndex = _pinNavIndex < 0 ? 0 : Math.min(cands.length - 1, _pinNavIndex + 1);
pinterestJumpFocus(_pinNavIndex);
return;
}
}
if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
if (_pinNavIndex > 0) {
e.preventDefault(); e.stopPropagation();
_pinNavIndex = Math.max(0, _pinNavIndex - 1);
pinterestJumpFocus(_pinNavIndex);
return;
}
}
}
if (preset === 'cycle' && !e.ctrlKey && !e.altKey && !e.metaKey) {
if (e.code === 'Digit1' || e.key === '1') {
e.preventDefault(); e.stopPropagation();
_pinNavIndex = 0;
if (_pj.mode === 'focus') pinterestJumpFocus(0); else pinterestJumpTo(0);
return;
}
if (e.code === 'Digit4' || e.key === '4') {
e.preventDefault(); e.stopPropagation();
_pinNavIndex = cands.length - 1;
if (_pj.mode === 'focus') pinterestJumpFocus(_pinNavIndex); else pinterestJumpTo(_pinNavIndex);
return;
}
if (e.code === 'Digit2' || e.key === '2') {
e.preventDefault(); e.stopPropagation();
_pinNavIndex = _pinNavIndex <= 0 ? cands.length - 1 : _pinNavIndex - 1;
if (_pj.mode === 'focus') pinterestJumpFocus(_pinNavIndex); else pinterestJumpTo(_pinNavIndex);
return;
}
if (e.code === 'Digit3' || e.key === '3') {
e.preventDefault(); e.stopPropagation();
_pinNavIndex = _pinNavIndex >= cands.length - 1 ? 0 : _pinNavIndex + 1;
if (_pj.mode === 'focus') pinterestJumpFocus(_pinNavIndex); else pinterestJumpTo(_pinNavIndex);
return;
}
}
const digitCodes = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
const dIdx = digitCodes.indexOf(e.code);
if (dIdx >= 0) {
let targetIdx = dIdx;
if (e.shiftKey) targetIdx += 10;
else if (e.altKey) targetIdx += 20;
else if (e.altKey) return;
if (targetIdx < cands.length) {
e.preventDefault(); e.stopPropagation();
_pinNavIndex = targetIdx;
if (_pj.mode === 'focus') pinterestJumpFocus(targetIdx); else pinterestJumpTo(targetIdx);
return;
}
}
}
function _pjJumpBlocked(e) {
if (_pjJumpIsTypingSafe(e)) return true;
if (_pj.mode !== 'focus' && !pinterestCurrentPinId()) return true;
return !!document.getElementById('mossad-hk-modal') && window.capturingFor !== null && window.capturingFor !== undefined;
}
function _pjJumpIsTypingSafe(e) { try { return _pinJumpIsTyping(e); } catch (err) { return true; } }
function _pjKeyUp(e) {
if (typeof e.getModifierState === 'function') _pj.caps = !!e.getModifierState('CapsLock');
if (e.key === 'Shift') _pj.shift = false;
if (_pj.mode === 'shift') _pjUpdateShown();
}
function _pjBlur() { _pj.shift = false; if (_pj.mode === 'shift') _pjUpdateShown(); }
function pinterestJumpApply() {
if (!rootDomain.includes('pinterest.')) return;
const mode = pinterestJumpMode();
if (_pj.onKeyDown) { window.removeEventListener('keydown', _pj.onKeyDown, true); window.removeEventListener('keyup', _pj.onKeyUp, true); window.removeEventListener('blur', _pj.onBlur); }
_pj.onKeyDown = _pj.onKeyUp = _pj.onBlur = null;
if (_pj.watch) { clearInterval(_pj.watch); _pj.watch = null; }
_pjObserve(false); _pjClearBadges(); _pj.shown = false; _pj.shift = false;
_pj.mode = mode;
if (mode === 'off') return;
_pj.onKeyDown = _pjKeyDown; _pj.onKeyUp = _pjKeyUp; _pj.onBlur = _pjBlur;
window.addEventListener('keydown', _pj.onKeyDown, true);
window.addEventListener('keyup', _pj.onKeyUp, true);
window.addEventListener('blur', _pj.onBlur);
if (mode === 'keys' || mode === 'focus') return;
_pj.pinId = pinterestCurrentPinId();
_pj.watch = setInterval(() => {
const id = pinterestCurrentPinId();
if (id !== _pj.pinId) {
_pj.pinId = id;
_pjClearBadges();
if (_pj.shown) { _pjObserve(false); _pjObserve(true); _pjScheduleBadges(); }
} else if (_pj.shown && !_pj.moTarget) _pjObserve(true);
}, 1000);
_pjUpdateShown();
}
window.pinterestJumpApply = pinterestJumpApply;
if (rootDomain.includes('pinterest.')) setTimeout(pinterestJumpApply, 0);

// ── src/engines/related-nav.js ──
window.MOSSAD_ENGINES = window.MOSSAD_ENGINES || {};
window.MOSSAD_ENGINES.related = (() => {
let _currentIndex = -1;
let _activeHoverVideo = null;
let _hudTimer = null;
function getCandidateItems() {
if (rootDomain.includes('pinterest.') && typeof getPinterestCandidatePins === 'function') {
const pins = getPinterestCandidatePins();
return pins.map((p, idx) => ({
element: (p.element && p.element.closest && p.element.closest('[data-grid-item]')) || p.element,
link: (p.element && p.element.querySelector && p.element.querySelector('a[href*="/pin/"]')) || p.element,
url: p.url,
title: p.title || `Пин #${idx + 1}`,
type: p.type || 'image',
video: p.element && p.element.querySelector ? p.element.querySelector('video') : null
})).filter(x => x.element);
}
if (/(?:xvideos|xnxx|xv-ru)/i.test(rootDomain)) {
const cards = Array.from(document.querySelectorAll('#related-videos .thumb-block, .related-videos .thumb-block, .video-related .thumb-block, .thumb-block'));
if (cards.length) {
return cards.map((el, idx) => {
const a = el.querySelector('a[href*="/video"]') || el.querySelector('a');
const v = el.querySelector('video');
const t = (el.querySelector('.title, p a, .video-title') || {}).textContent || `Видео #${idx + 1}`;
return { element: el, link: a, url: a ? a.href : '', title: t.trim(), type: 'video', video: v };
}).filter(x => x.link);
}
}
if (/(?:xhamster|xh\d*)/i.test(rootDomain)) {
const cards = Array.from(document.querySelectorAll('.video-thumb, [data-qa="video-thumb"], .thumb-list__item, .role-popover-root'));
if (cards.length) {
return cards.map((el, idx) => {
const a = el.querySelector('a[href*="/videos/"]') || el.querySelector('a');
const v = el.querySelector('video');
const t = (el.querySelector('.video-thumb__title, [data-qa="video-thumb-title"]') || {}).textContent || `Видео #${idx + 1}`;
return { element: el, link: a, url: a ? a.href : '', title: t.trim(), type: 'video', video: v };
}).filter(x => x.link);
}
}
if (/faphouse/i.test(rootDomain)) {
const cards = Array.from(document.querySelectorAll('.video-preview, .thumb, .item, a[href*="/videos/"]')).map(el => {
const card = el.closest('.video-preview, .thumb, .item') || el;
return card;
});
const uniqCards = Array.from(new Set(cards));
if (uniqCards.length) {
return uniqCards.map((el, idx) => {
const a = el.tagName === 'A' ? el : el.querySelector('a[href*="/videos/"]') || el.querySelector('a');
const v = el.querySelector('video');
const t = (el.querySelector('.title, h3, .video-title') || {}).textContent || `Видео #${idx + 1}`;
return { element: el, link: a, url: a ? a.href : '', title: t.trim(), type: 'video', video: v };
}).filter(x => x.link);
}
}
if (/noodlemagazine/i.test(rootDomain)) {
const cards = Array.from(document.querySelectorAll('.c_video .item, .related .item, .video_item, a[href*="/video/"]'));
const uniq = Array.from(new Set(cards));
if (uniq.length) {
return uniq.map((el, idx) => {
const a = el.tagName === 'A' ? el : el.querySelector('a[href*="/video/"]') || el.querySelector('a');
const v = el.querySelector('video');
const t = (el.querySelector('.title, .item_title') || {}).textContent || `Видео #${idx + 1}`;
return { element: el, link: a, url: a ? a.href : '', title: t.trim(), type: 'video', video: v };
}).filter(x => x.link);
}
}
const generic = Array.from(document.querySelectorAll('[data-grid-item], .video-card, .media-card, .thumbnail'));
if (generic.length) {
return generic.map((el, idx) => {
const a = el.querySelector('a') || el;
const v = el.querySelector('video');
return { element: el, link: a, url: a ? a.href : '', title: (el.textContent || '').slice(0, 40).trim() || `#${idx + 1}`, type: 'video', video: v };
}).filter(x => x.link);
}
return [];
}
function focusItem(index, doOpen = false, inBackground = false) {
const items = getCandidateItems();
if (!items.length) {
showToast('⚠️ Похожие не найдены на странице', true);
return false;
}
const clamped = Math.max(0, Math.min(items.length - 1, index));
_currentIndex = clamped;
const item = items[clamped];
const el = item.element || item.link;
if (doOpen) {
if (inBackground && typeof GM_openInTab === 'function') {
GM_openInTab(item.url, { active: false, insert: true });
showToast(`📑 В фоновой вкладке: ${item.title}`);
} else if (inBackground) {
window.open(item.url, '_blank');
showToast(`📑 В новой вкладке: ${item.title}`);
} else {
showToast(`➡️ Открываю: ${item.title}`);
if (item.link) {
try { item.link.click(); } catch (_) { window.location.href = item.url; }
} else if (item.url) {
window.location.href = item.url;
}
}
return true;
}
document.querySelectorAll('.mossad-related-focused').forEach(c => {
c.classList.remove('mossad-related-focused');
c.style.outline = '';
c.style.boxShadow = '';
});
if (_activeHoverVideo && _activeHoverVideo !== item.video) {
try { _activeHoverVideo.pause(); } catch (_) {}
_activeHoverVideo = null;
}
if (el) {
el.classList.add('mossad-related-focused');
el.style.outline = '3px solid #3b82f6';
el.style.boxShadow = '0 0 16px rgba(59, 130, 246, 0.7)';
try {
el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
} catch (_) {}
try {
(item.link || el).focus({ preventScroll: true });
} catch (_) {}
if (item.video) {
try {
item.video.muted = true;
const p = item.video.play();
if (p && p.catch) p.catch(() => {});
_activeHoverVideo = item.video;
} catch (_) {}
}
_showRelatedHud(clamped + 1, items.length, item.title);
}
return true;
}
function _showRelatedHud(curr, total, title) {
let hud = document.getElementById('mossad-related-hud');
if (!hud) {
hud = document.createElement('div');
hud.id = 'mossad-related-hud';
hud.style.cssText = `
                    position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
                    background: rgba(17, 24, 39, 0.94); border: 1px solid #3b82f6; border-radius: 8px;
                    padding: 8px 16px; color: #fff; font: 600 13px system-ui, sans-serif;
                    z-index: 2147483646; box-shadow: 0 8px 24px rgba(0,0,0,0.6); pointer-events: none;
                    display: flex; align-items: center; gap: 8px; max-width: 90vw; white-space: nowrap;
                    overflow: hidden; text-overflow: ellipsis; transition: opacity 0.2s;
                `;
document.body.appendChild(hud);
}
hud.innerHTML = `
                <span style="color:#60a5fa; font-weight:700;">[${curr}/${total}]</span>
                <span style="overflow:hidden; text-overflow:ellipsis; max-width:500px;">${String(title).replace(/</g, '&lt;')}</span>
                <span style="color:#9ca3af; font-size:11px; margin-left:4px;">Enter — перейти · Ctrl+Enter — вкладка</span>
            `;
hud.style.opacity = '1';
if (_hudTimer) clearTimeout(_hudTimer);
_hudTimer = setTimeout(() => {
if (hud) hud.style.opacity = '0';
}, 3500);
}
function handleKeyDown(e) {
if (rootDomain === 'grok.com' || rootDomain.includes('pinterest.')) return false;
const t = e.target;
if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return false;
if (window.capturingFor !== null && window.capturingFor !== undefined) return false;
const preset = config.relatedNavPreset || 'cycle';
const items = getCandidateItems();
if (!items.length) return false;
if (_currentIndex >= 0 && _currentIndex < items.length) {
if (e.key === 'Enter' || e.code === 'Space' || e.key === ' ') {
e.preventDefault(); e.stopPropagation();
const inBg = !!e.ctrlKey || !!e.metaKey;
if (!inBg) {
const curVid = document.querySelector('video');
if (curVid) { try { curVid.pause(); } catch (_) {} }
}
focusItem(_currentIndex, true, inBg);
return true;
}
if (e.key === 'Escape') {
e.preventDefault(); e.stopPropagation();
_currentIndex = -1;
document.querySelectorAll('.mossad-related-focused').forEach(c => {
c.classList.remove('mossad-related-focused');
c.style.outline = '';
c.style.boxShadow = '';
});
if (_activeHoverVideo) {
try { _activeHoverVideo.pause(); } catch (_) {}
_activeHoverVideo = null;
}
showToast('▫️ Выбор превью отменён');
return true;
}
}
if (config.relatedNavArrows !== false && !e.ctrlKey && !e.altKey && !e.metaKey) {
if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
if (_currentIndex >= 0 || e.shiftKey) {
e.preventDefault(); e.stopPropagation();
const nextIdx = _currentIndex < 0 ? 0 : Math.min(items.length - 1, _currentIndex + 1);
focusItem(nextIdx);
return true;
}
}
if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
if (_currentIndex > 0) {
e.preventDefault(); e.stopPropagation();
focusItem(_currentIndex - 1);
return true;
}
}
}
if (preset === 'cycle' && !e.ctrlKey && !e.altKey && !e.metaKey) {
if (e.code === 'Digit1' || e.key === '1') {
e.preventDefault(); e.stopPropagation();
focusItem(0);
return true;
}
if (e.code === 'Digit4' || e.key === '4') {
e.preventDefault(); e.stopPropagation();
focusItem(items.length - 1);
return true;
}
if (e.code === 'Digit2' || e.key === '2') {
e.preventDefault(); e.stopPropagation();
const prev = _currentIndex <= 0 ? items.length - 1 : _currentIndex - 1;
focusItem(prev);
return true;
}
if (e.code === 'Digit3' || e.key === '3') {
e.preventDefault(); e.stopPropagation();
const next = _currentIndex >= items.length - 1 ? 0 : _currentIndex + 1;
focusItem(next);
return true;
}
}
if (preset === 'digits' && !e.ctrlKey && !e.metaKey) {
const digitCodes = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
const dIdx = digitCodes.indexOf(e.code);
if (dIdx >= 0) {
e.preventDefault(); e.stopPropagation();
let target = dIdx;
if (e.shiftKey) target += 10;
else if (e.altKey) target += 20;
focusItem(target);
return true;
}
}
return false;
}
function init() {
if (rootDomain === 'grok.com' || rootDomain.includes('pinterest.')) return;
window.addEventListener('keydown', handleKeyDown, true);
}
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', init);
} else {
init();
}
return {
getCandidateItems,
focusItem,
handleKeyDown
};
})();

// ── src/ui/tpl-help.js ──
let _tplHelp = null;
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
async function mossadTplPreviewContext() {
try {
if (rootDomain === 'grok.com') {
if (!grokAccountEmail()) await grokRefreshAccount(true);
const onPost = (typeof isGrokPostPage === 'function' && isGrokPostPage());
const onLib = (typeof isGrokLibraryPage === 'function' && isGrokLibraryPage());
const isNew = (typeof grokEffectiveUiMode === 'function' && grokEffectiveUiMode() === 'new');
if (onPost || onLib || isNew) {
const gm = typeof getGrokMedia === 'function' ? getGrokMedia() : null;
if (gm || onPost || onLib) return grokFilenameContext(gm);
}
return mossadFilenameContext({});
}
if (rootDomain.includes('pinterest.')) {
const m = await pinterestResolveMedia();
if (m && m.error) return mossadFilenameContext({ type: 'video', desc: (pinterestCachedPinInfo() || {}).desc || '' });
return mossadFilenameContext(m || {});
}
return mossadFilenameContext(findMediaForDownload() || {});
} catch (e) {
console.warn('[MOSSAD] tpl preview context:', e);
return mossadFilenameContext({});
}
}
function mossadSaveSiteTemplate(val) {
const v = String(val == null ? '' : val).trim();
Settings.setQuiet('filenameTemplate', v);
if (typeof GM_getValue === 'function' && typeof GM_setValue === 'function') {
try { if (GM_getValue('mossad_tpl_' + rootDomain, null)) GM_setValue('mossad_tpl_' + rootDomain, v); } catch (e) {}
}
document.querySelectorAll('#mossad-in-fn-tpl, #mossad-gen-tpl').forEach(el => { if (el.value !== v && el !== document.activeElement) el.value = v; });
}
window.mossadSaveSiteTemplate = mossadSaveSiteTemplate;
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
function mossadTplInsertText(prefix, tag, sep) {
const p = String(prefix || '');
if (!p || !sep) return tag;
const last = p[p.length - 1];
if (p.endsWith(sep) || (last !== '}' && TPL_SEP_CHARS.includes(last))) return tag;
return sep + tag;
}
function _tplCurrent(input) {
const v = input ? String(input.value || '').trim() : '';
return v || (input && input.placeholder) || getDefaultFilenameTemplate();
}
function _tplRenderDynamic() {
const h = _tplHelp;
if (!h || !h.vars) return;
const tpl = _tplCurrent(h.input);
const editEl = h.box.querySelector('[data-th="tpl-edit"]');
if (editEl && document.activeElement !== editEl && editEl.value !== (h.input.value || '')) {
editEl.value = h.input.value || '';
}
const name = renderFilenameTemplate(tpl, h.vars, false, '', h.vars.ext);
const issues = mossadTemplateTagIssues(tpl, h.vars);
const bad = (raw) => issues.find(x => x.raw === raw);
h.box.querySelector('[data-th="name"]').textContent = name;
h.box.querySelector('[data-th="tpl"]').innerHTML = mossadTplScan(tpl).map(p => p.raw == null ? _tplEsc(p.text) :
(bad(p.raw) ? `<span style="color:#f87171;text-decoration:line-through;" title="${_tplEsc(bad(p.raw).err)}">${_tplEsc(p.raw)}</span>` : `<span style="color:#93c5fd;">${_tplEsc(p.raw)}</span>`)).join('');
const warn = h.box.querySelector('[data-th="warn"]');
warn.style.display = issues.length ? 'block' : 'none';
warn.textContent = issues.length ? `${L('tplHelpUnknown')} ${issues.map(x => `${x.raw} (${x.err})`).join(' ')}` : '';
h.box.querySelector('[data-th="off"]').style.display = config.filenameTemplateEnabled ? 'none' : 'block';
}
function _tplRenderTable() {
const h = _tplHelp;
const rows = MOSSAD_TPL_TAGS.map(t => {
const val = h.vars ? String(h.vars[t.k] == null ? '' : h.vars[t.k]) : '…';
const len = h.vars ? val.length : 0;
const nRange = len > 1 ? `{${t.k}[1..${len}]}` : (len === 1 ? `{${t.k}[1]}` : '—');
const shown = val.length > 60 ? val.slice(0, 60) + '…' : val;
return `<tr>
                <td style="padding:2px 6px;white-space:nowrap;"><code data-th-ins="{${t.k}}" title="Вставить в шаблон" style="cursor:pointer;color:#93c5fd;">{${t.k}}</code></td>
                <td style="padding:2px 4px;color:#9ca3af;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${_tplEsc(t.aliases.map(a => `{${a}}`).join(' '))}">${t.aliases.map(a => `{${a}}`).join(' ')}</td>
                <td style="padding:2px 4px;color:#9ca3af;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${nRange}</td>
                <td style="padding:2px 6px;color:#fbbf24;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${_tplEsc(val)}">${val ? _tplEsc(shown) : '<span style="color:#6b7280;">пусто</span>'}</td>
                <td data-th-what style="padding:2px 6px;color:#d1d5db;line-height:1.35;">${_tplEsc(t.what)}</td></tr>`;
}).join('');
h.box.querySelector('[data-th="tbody"]').innerHTML = rows;
}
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
function _tplDockPage() {
const h = _tplHelp;
if (!h || !h.page || h.page.dataset.winRestored || h.page.dataset.winMoved) return;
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
mossadWinAttach(pg, 'tplpage', { handle: pg.firstElementChild });
if (btn) btn.style.background = '#374151';
pg.querySelector('[data-th="pageclose"]').onclick = () => _tplTogglePage(false);
pg.addEventListener('click', h.onIns);
_tplRenderPageTags();
_tplDockPage();
}
function mossadCloseTplHelp() {
const h = _tplHelp;
if (!h) return;
_tplHelp = null;
if (h.cleanup) h.cleanup();
if (h.page) h.page.remove();
h.box.remove();
}
window.mossadCloseTplHelp = mossadCloseTplHelp;
function mossadToggleTplHelp(btn, input) {
if (_tplHelp && _tplHelp.input === input) { mossadCloseTplHelp(); return; }
mossadCloseTplHelp();
if (!input) return;
const box = document.createElement('div');
box.id = 'mossad-tpl-help';
box.style.cssText = MOSSAD_TPL_WIN_CSS + 'width:min(920px,96vw);max-height:80vh;';
box.innerHTML = `
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
              <b style="flex:1;" data-mossad-label="tplHelpTitle">${LH('tplHelpTitle')}</b>
              <button data-th="close" title="Закрыть (Esc)" style="background:transparent;border:none;color:#9ca3af;cursor:pointer;font-size:14px;">✕</button>
            </div>
            <div style="margin-bottom:6px;display:flex;align-items:center;gap:6px;" title="Вставляется перед тегом, если шаблон не пуст и не кончается разделителем (общий для всех сайтов). Пусто — без разделителя">
              <span style="color:#9ca3af;" data-mossad-label="tplSepLabel">${LH('tplSepLabel')}</span>
              <input data-th="sep" type="text" maxlength="8" style="width:46px;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:1px 4px;font-size:12px;">
            </div>
            <div style="margin-bottom:6px;display:flex;align-items:center;gap:6px;">
              <span style="color:#38bdf8;font-weight:bold;white-space:nowrap;">✏️ Шаблон:</span>
              <input data-th="tpl-edit" type="text" placeholder="например: {id8}-{domain}~{account}" 
                style="flex:1;min-width:0;background:#111827;border:1px solid #38bdf8;border-radius:4px;color:#fff;padding:3px 8px;font-size:12px;font-family:monospace;outline:none;" 
                title="Редактируйте шаблон прямо здесь — изменения сохраняются на лету!">
              <button data-th="tpl-clear" type="button" title="Очистить шаблон" style="background:#1f2937;border:1px solid #374151;color:#9ca3af;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:11px;">✕</button>
            </div>
            <div style="margin-bottom:4px;"><span style="color:#9ca3af;" data-mossad-label="tplHelpNow">${LH('tplHelpNow')}</span>
              <code data-th="name" style="color:#34d399;font-weight:700;word-break:break-all;">…</code></div>
            <div style="margin-bottom:4px;color:#9ca3af;font-size:11px;">Подсветка тегов: <code data-th="tpl" style="word-break:break-all;"></code></div>
            <div data-th="warn" style="display:none;color:#f87171;margin-bottom:4px;"></div>
            <div data-th="off" style="display:none;color:#fbbf24;margin-bottom:4px;">Галочка «Шаблон» выключена — сейчас файл сохранится с именем по умолчанию (без шаблона).</div>
            <table style="border-collapse:collapse;width:100%;margin-top:4px;table-layout:fixed;">
              <colgroup><col style="width:92px;"><col style="width:96px;"><col style="width:72px;"><col style="width:24%;"><col></colgroup>
              <thead><tr style="color:#6b7280;text-align:left;"><th style="padding:2px 6px;">Тег</th><th style="padding:2px 4px;">Синонимы</th><th style="padding:2px 4px;">Длина N</th><th style="padding:2px 6px;">Сейчас</th><th style="padding:2px 6px;">Что это</th></tr></thead>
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
              если имя на него не оканчивается. Пустые теги убирают лишние «-», «_», «~». Клик по тегу — вставить в шаблон.
            </div>
            ${MOSSAD_TPL_HELP_MODS}
            </details>
            <div style="margin-top:6px;display:flex;align-items:center;gap:6px;" title="Через запятую. Убираются из {title} и {desc} всегда, без правки шаблона (без учёта регистра). Текст с запятой или пробелами по краям — в кавычках: &quot; - Brave&quot;. Свой список у каждого сайта">
              <span style="color:#9ca3af;white-space:nowrap;">Минус-слова сайта ${_tplEsc(rootDomain)} (title, desc):</span>
              <input data-th="junk" type="text" placeholder="Watch Online, &quot; - Brave&quot;" style="flex:1;min-width:0;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:1px 4px;font-size:12px;">
            </div>`;
document.body.appendChild(box);
try {
const r = (btn || input).getBoundingClientRect();
const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
box.style.left = Math.max(4, Math.min(r.left, vw - Math.min(640, vw * 0.96) - 4)) + 'px';
if (r.bottom + 300 > vh && r.top > 300) box.style.bottom = Math.max(4, vh - r.top + 4) + 'px';
else box.style.top = Math.max(4, r.bottom + 4) + 'px';
} catch (e) {}
const onInput = () => _tplRenderDynamic();
const onKey = (e) => {
if (e.key !== 'Escape') return;
e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation();
mossadCloseTplHelp();
};
const onDown = (e) => {
const t = e.target;
if (box.contains(t) || t === btn || t === input || (mine.page && mine.page.contains(t))) return;
mossadCloseTplHelp();
};
input.addEventListener('input', onInput);
window.addEventListener('keydown', onKey, true);
document.addEventListener('pointerdown', onDown, true);
const mine = _tplHelp = { box, input, btn, page: null, ctx: null, vars: null, onIns: null, cleanup: () => {
input.removeEventListener('input', onInput);
window.removeEventListener('keydown', onKey, true);
document.removeEventListener('pointerdown', onDown, true);
} };
box.querySelector('[data-th="close"]').onclick = () => mossadCloseTplHelp();
mossadWinAttach(box, 'tplhelp', { handle: box.firstElementChild, onGeom: () => _tplDockPage() });
const sepIn = box.querySelector('[data-th="sep"]');
sepIn.value = mossadTplSep();
sepIn.oninput = () => mossadSetTplSep(sepIn.value);
box.querySelector('[data-th="pagebtn"]').onclick = (e) => { e.preventDefault(); _tplTogglePage(); };
const junkIn = box.querySelector('[data-th="junk"]');
junkIn.value = mossadJunkText();
junkIn.oninput = () => {
mossadSetJunkText(junkIn.value);
if (mine.ctx) { mine.vars = buildFilenameVars(mine.ctx); _tplRenderTable(); _tplRenderDynamic(); }
};
const tplEdit = box.querySelector('[data-th="tpl-edit"]');
const tplClear = box.querySelector('[data-th="tpl-clear"]');
if (tplEdit) {
tplEdit.value = input.value || '';
tplEdit.oninput = () => {
input.value = tplEdit.value;
input.dispatchEvent(new Event('input', { bubbles: true }));
mossadSaveSiteTemplate(tplEdit.value);
};
if (tplClear) {
tplClear.onclick = () => {
tplEdit.value = '';
input.value = '';
input.dispatchEvent(new Event('input', { bubbles: true }));
mossadSaveSiteTemplate('');
tplEdit.focus();
};
}
}
mine.onIns = (e) => {
const ins = e.target.closest && e.target.closest('[data-th-ins]');
if (!ins) return;
const target = tplEdit || input;
const s0 = target.selectionStart ?? target.value.length;
const s1 = target.selectionEnd ?? target.value.length;
const text = mossadTplInsertText(target.value.slice(0, s0), ins.getAttribute('data-th-ins'), mossadTplSep());
target.value = target.value.slice(0, s0) + text + target.value.slice(s1);
try { target.setSelectionRange(s0 + text.length, s0 + text.length); } catch (err) {}
if (target !== input) {
input.value = target.value;
}
target.dispatchEvent(new Event('input', { bubbles: true }));
input.dispatchEvent(new Event('input', { bubbles: true }));
input.dispatchEvent(new Event('change', { bubbles: true }));
mossadSaveSiteTemplate(target.value);
target.focus();
};
box.addEventListener('click', mine.onIns);
_tplRenderTable();
mossadTplPreviewContext().then(ctx => {
if (_tplHelp !== mine) return;
mine.ctx = ctx;
mine.vars = buildFilenameVars(ctx);
_tplRenderTable();
_tplRenderDynamic();
});
}
window.mossadToggleTplHelp = mossadToggleTplHelp;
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

// ── src/ui/panel.js ──
window.widgetState = sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true'
? (sessionStorage.getItem(SESSION_STATE_KEY) || 'bar')
: 'hidden';
function formatTime(secs) {
if (isNaN(secs)) return '--:--';
const h = Math.floor(secs / 3600);
const m = Math.floor((secs % 3600) / 60);
const s = Math.floor(secs % 60);
if (h > 0) return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}
function initWidget() {
let hudRow, panel;
const container = document.createElement('div');
container.id = 'mossad-widget-container';
let savedPos = null;
try {
savedPos = JSON.parse(localStorage.getItem('mossad_widget_pos'));
} catch(e) {}
const defTop = isGrokSavedPage() ? '72px' : '20px';
const initTop = (savedPos && savedPos.top) ? savedPos.top : defTop;
const initLeft = (savedPos && savedPos.left) ? savedPos.left : null;
const initRight = (savedPos && savedPos.right && savedPos.right !== 'auto') ? savedPos.right : null;
container.style.cssText = `
            position: fixed;
            top: ${initTop};
            ${initRight ? `right: ${initRight}; left: auto;` : initLeft ? `left: ${initLeft}; right: auto;` : 'right: 20px;'}
            z-index: 999998;
            font-family: system-ui, -apple-system, sans-serif; color: #e5e7eb; user-select: none;
            display: flex; flex-direction: column; gap: 4px; pointer-events: none;
            width: fit-content; max-width: calc(100vw - 40px); box-sizing: border-box; align-items: stretch;
        `;
window.applyWidgetZoom = function() {
const z = (typeof config !== 'undefined' && config.widgetZoom) ? config.widgetZoom : 1.0;
container.style.transform = `scale(${z})`;
const isRight = container.style.right && container.style.right !== 'auto';
container.style.transformOrigin = isRight ? 'top right' : 'top left';
};
window.applyWidgetZoom();
window.snapWidgetToCorner = function() {
const topVal = isGrokSavedPage() ? '72px' : '20px';
container.style.left = '20px';
container.style.top = topVal;
container.style.right = 'auto';
try {
localStorage.setItem('mossad_widget_pos', JSON.stringify({ left: '20px', top: topVal, right: 'auto' }));
} catch(err) {}
if (typeof mossadSetPillsPos === 'function') mossadSetPillsPos(null);
const pillsWrap = document.getElementById('mossad-grok-pills-wrap');
if (pillsWrap) {
pillsWrap.style.left = '50%';
pillsWrap.style.top = '10px';
pillsWrap.style.transform = 'translateX(-50%)';
}
showToast('📍 Виджеты возвращены на место');
};
window.makeWidgetDraggable = function(handleEl) {
if (!handleEl) return;
handleEl.style.cursor = 'grab';
handleEl.addEventListener('mousedown', (e) => {
if (e.target.closest('button, input, select, label, a')) return;
e.preventDefault();
handleEl.style.cursor = 'grabbing';
const rect = container.getBoundingClientRect();
const shiftX = e.clientX - rect.left;
const shiftY = e.clientY - rect.top;
function onMouseMove(moveEvent) {
let newLeft = moveEvent.clientX - shiftX;
let newTop = moveEvent.clientY - shiftY;
newLeft = Math.max(0, Math.min(window.innerWidth - rect.width, newLeft));
newTop = Math.max(0, Math.min(window.innerHeight - rect.height, newTop));
container.style.left = newLeft + 'px';
container.style.top = newTop + 'px';
container.style.right = 'auto';
}
function onMouseUp() {
handleEl.style.cursor = 'grab';
document.removeEventListener('mousemove', onMouseMove);
document.removeEventListener('mouseup', onMouseUp);
try {
localStorage.setItem('mossad_widget_pos', JSON.stringify({
left: container.style.left,
top: container.style.top
}));
} catch(err) {}
}
document.addEventListener('mousemove', onMouseMove);
document.addEventListener('mouseup', onMouseUp);
});
};
const topBar = document.createElement('div');
topBar.id = 'mossad-top-bar';
topBar.style.cssText = `
            background: rgba(20, 20, 20, 0.7); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 12px; padding: 5px 8px;
            display: flex; align-items: center; gap: 6px; box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            transition: all 0.3s ease; cursor: grab; pointer-events: auto; width: 100%; box-sizing: border-box;
        `;
window.makeWidgetDraggable(topBar);
let _pillsHidden = (typeof mossadGetPillsHidden === 'function')
? mossadGetPillsHidden()
: (sessionStorage.getItem('mossad_grok_pills_hidden') === 'true');
const btnTogglePills = document.createElement('button');
btnTogglePills.id = 'mossad-btn-toggle-pills';
btnTogglePills.textContent = _pillsHidden ? '▶' : '◀';
btnTogglePills.title = 'Скрыть / показать верхние плашки (квота, история, слушатель)';
btnTogglePills.style.cssText = `background: transparent; border: none; color: #6b7280; cursor: pointer; font-size: 10px; padding: 2px 4px; line-height: 1; transition: color 0.2s;`;
btnTogglePills.onmouseenter = () => { btnTogglePills.style.color = '#38bdf8'; };
btnTogglePills.onmouseleave = () => { btnTogglePills.style.color = '#6b7280'; };
window.mossadShowPillsIfHidden = function() {
if (typeof config !== 'undefined' && config && config.checkHistory === false && rootDomain !== 'grok.com') return;
if (!_pillsHidden) return;
_pillsHidden = false;
if (typeof mossadSetPillsHidden === 'function') mossadSetPillsHidden(false);
else sessionStorage.setItem('mossad_grok_pills_hidden', 'false');
btnTogglePills.textContent = '◀';
if (typeof window.checkMossadPillsWrapVisibility === 'function') {
window.checkMossadPillsWrapVisibility();
} else {
const wrap = document.getElementById('mossad-grok-pills-wrap');
if (wrap) wrap.style.display = 'inline-flex';
}
};
btnTogglePills.onclick = (e) => {
e.stopPropagation();
_pillsHidden = !_pillsHidden;
if (typeof mossadSetPillsHidden === 'function') mossadSetPillsHidden(_pillsHidden);
else sessionStorage.setItem('mossad_grok_pills_hidden', _pillsHidden ? 'true' : 'false');
btnTogglePills.textContent = _pillsHidden ? '▶' : '◀';
if (typeof window.checkMossadPillsWrapVisibility === 'function') {
window.checkMossadPillsWrapVisibility();
} else {
const wrap = document.getElementById('mossad-grok-pills-wrap');
if (wrap) wrap.style.display = _pillsHidden ? 'none' : 'inline-flex';
}
showToast(_pillsHidden ? 'Верхние плашки скрыты (слушатель остановлен)' : 'Верхние плашки показаны');
};
const timerEl = document.createElement('div');
timerEl.id = 'mossad-timer';
timerEl.style.cssText = `font-family: monospace; font-size: 12px; min-width: 80px; width: auto; white-space: nowrap; text-align: center; color: #9ca3af; padding: 0 2px;`;
const btnLoopSingle = document.createElement('button');
btnLoopSingle.id = 'mossad-btn-loop-single';
mossadLabelEl(btnLoopSingle, 'loopSingle');
btnLoopSingle.style.cssText = `
            display: inline-flex; align-items: center; justify-content: center;
            cursor: pointer; border-radius: 6px; padding: 4px 8px; min-width: 24px;
            font-weight: 700; font-size: 12px; line-height: 1; transition: all 0.2s ease; text-align: center;
        `;
const updateLoopSingleBtn = () => {
const on = (typeof mossadGetLoopSingle === 'function') ? mossadGetLoopSingle() : true;
btnLoopSingle.style.background = on ? 'rgba(16, 185, 129, 0.2)' : '#1f2937';
btnLoopSingle.style.border = on ? '1px solid #10b981' : '1px solid rgba(255, 255, 255, 0.08)';
btnLoopSingle.style.color = on ? '#10b981' : '#6b7280';
btnLoopSingle.title = on
? 'Повтор видео (R): ВКЛ — видео всегда повторяется по кругу (кроме слайд-шоу). Клик — выключить\nЗначение уникально для этого сайта и контейнера'
: 'Повтор видео (R): ВЫКЛ — видео не зацикливается принудительно. Клик — включить\nЗначение уникально для этого сайта и контейнера';
};
updateLoopSingleBtn();
btnLoopSingle.onclick = (e) => {
e.stopPropagation();
const cur = (typeof mossadGetLoopSingle === 'function') ? mossadGetLoopSingle() : true;
const nextVal = (typeof mossadSetLoopSingle === 'function') ? mossadSetLoopSingle(!cur) : !cur;
if (typeof mossadSyncVideoLoopState === 'function') mossadSyncVideoLoopState();
updateLoopSingleBtn();
showToast(nextVal ? '🔁 Повтор видео (R): ВКЛ' : '➡️ Повтор видео (R): ВЫКЛ');
};
const btnStart = document.createElement('button');
btnStart.id = 'mossad-btn-start';
btnStart.textContent = '▶';
btnStart.title = 'Старт слайдшоу (Insert)';
btnStart.style.cssText = `
            cursor: pointer; border: none; border-radius: 6px; padding: 4px 11px; min-width: 36px;
            font-weight: 700; font-size: 13px; transition: all 0.2s ease;
            background: #1f2937; color: #e5e7eb; text-align: center;
        `;
btnStart.onclick = () => {
const isAnyActive = !!(slideshowActive || window._mossadGalleryActive);
if (isAnyActive) {
if (window._mossadGalleryActive && typeof toggleGalleryPause === 'function') {
toggleGalleryPause();
} else if (typeof setSlideshowPaused === 'function') {
setSlideshowPaused(!slideshowPaused);
} else {
stopSlideshow();
}
} else {
startSlideshow();
}
};
const btnTogglePanel = document.createElement('button');
btnTogglePanel.id = 'mossad-btn-toggle-panel';
mossadLabelEl(btnTogglePanel, 'togglePanel');
btnTogglePanel.title = 'Меню настроек';
btnTogglePanel.style.cssText = `background: transparent; border: none; color: #9ca3af; cursor: pointer; font-size: 12px; padding: 2px 6px; line-height: 1; transition: transform 0.2s, color 0.2s; margin: 0;`;
btnTogglePanel.onmouseenter = () => { btnTogglePanel.style.color = '#fff'; };
btnTogglePanel.onmouseleave = () => { btnTogglePanel.style.color = '#9ca3af'; };
btnTogglePanel.onclick = () => {
window.widgetState = window.widgetState === 'panel' ? 'bar' : 'panel';
window.updateWidgetUI();
};
const btnUpdate = document.createElement('button');
mossadLabelEl(btnUpdate, 'update');
btnUpdate.style.cssText = `background: #18202f; border: 1px solid rgba(255,255,255,0.06); border-radius: 6px; color: #64748b; opacity: 0.55; cursor: pointer; font-size: 13px; padding: 4px 10px; min-width: 32px; transition: all 0.3s ease; text-align: center;`;
let _turboUpdateCheck = false;
let _turboTimeoutId = null;
let _updateCheckInProgress = false;
let _progressiveStep = 0;
const PROGRESSIVE_DELAYS = [5000, 10000, 15000, 20000, 30000, 45000, 60000, 90000, 120000];
function stopTurboMode(notify = false) {
_turboUpdateCheck = false;
_progressiveStep = 0;
if (_turboTimeoutId) {
clearTimeout(_turboTimeoutId);
_turboTimeoutId = null;
}
setUpdateBtnState('idle');
try { window.dispatchEvent(new CustomEvent('mossad:update-state-changed', { detail: { state: 'idle' } })); } catch (_) {}
if (notify) {
showToast('⚪ Ожидание обновления завершено.');
}
}
function scheduleNextProgressiveCheck() {
if (!_turboUpdateCheck) return;
if (_progressiveStep >= PROGRESSIVE_DELAYS.length) {
stopTurboMode(true);
return;
}
const delay = PROGRESSIVE_DELAYS[_progressiveStep];
const sec = Math.round(delay / 1000);
_turboTimeoutId = setTimeout(() => {
if (!_turboUpdateCheck) return;
checkRemoteVersion((hasUpdate) => {
if (!hasUpdate && _turboUpdateCheck) {
_progressiveStep++;
scheduleNextProgressiveCheck();
}
});
}, delay);
showToast(`⏳ Ждём релиз на GitHub (проверка через ${sec}с, шаг ${_progressiveStep + 1}/${PROGRESSIVE_DELAYS.length})...`);
}
function startTurboMode() {
if (_turboUpdateCheck) {
stopTurboMode(false);
}
_turboUpdateCheck = true;
_progressiveStep = 0;
setUpdateBtnState('turbo');
try { window.dispatchEvent(new CustomEvent('mossad:update-state-changed', { detail: { state: 'turbo' } })); } catch (_) {}
showToast('🟢 Ожидание обновления: 5с, 10с, 15с... до 2 мин. При выходе релиза сразу откроется установка.');
checkRemoteVersion((hasUpdate) => {
if (!hasUpdate && _turboUpdateCheck) {
scheduleNextProgressiveCheck();
}
});
}
function openUpdateTab() {
const updateUrl = 'https://raw.githubusercontent.com/eldmans/tm-scripts/grok/mossad.user.js?t=' + Date.now();
if (typeof GM_openInTab === 'function') {
try {
GM_openInTab(updateUrl, { active: true, insert: true });
return;
} catch (e) {}
}
window.open(updateUrl, '_blank');
}
window.mossadOpenUpdateTab = openUpdateTab;
window.mossadGetUpdateTurboActive = () => _turboUpdateCheck;
window.mossadCheckOrWaitUpdate = function() {
showToast('🔍 Проверяем обновления на GitHub...');
checkRemoteVersion((hasUpdate) => {
if (hasUpdate) {
showToast('🚀 Найдено обновление! Открываем установку в новой вкладке...');
openUpdateTab();
} else {
showToast('ℹ️ Новой версии на GitHub пока нет. Включаем режим ожидания...');
startTurboMode();
}
});
};
btnUpdate.onclick = () => {
if (_turboUpdateCheck) stopTurboMode(false);
showToast('🚀 Открываем обновление скрипта в новой вкладке...');
openUpdateTab();
};
btnUpdate.oncontextmenu = (e) => {
e.preventDefault();
e.stopPropagation();
if (_turboUpdateCheck) {
stopTurboMode(false);
showToast('⚪ Ожидание обновления отменено.');
} else {
startTurboMode();
}
};
function setUpdateBtnState(state) {
if (!btnUpdate || !btnUpdate.isConnected) return;
if (state === 'turbo') {
btnUpdate.style.background = 'rgba(16, 185, 129, 0.2)';
btnUpdate.style.color = '#10b981';
btnUpdate.style.border = '1px solid #10b981';
btnUpdate.style.boxShadow = '0 0 10px rgba(16, 185, 129, 0.4)';
btnUpdate.style.opacity = '1';
btnUpdate.title = '🟢 Ожидание обновления (прогрессивный интервал). ПКМ — отменить, ЛКМ — открыть скрипт сейчас';
} else {
btnUpdate.style.background = '#18202f';
btnUpdate.style.color = '#64748b';
btnUpdate.style.border = '1px solid rgba(255, 255, 255, 0.06)';
btnUpdate.style.boxShadow = 'none';
btnUpdate.style.opacity = '0.55';
btnUpdate.title = `MOSSAD v${SCRIPT_VERSION}\nЛКМ — сразу обновить (в новой вкладке)\nПКМ / Ctrl+Shift+F5 — ждать релиз (5с..120с)`;
}
}
setUpdateBtnState('idle');
function isNewerVersion(remote, local) {
if (!remote || !local) return false;
const r = String(remote).trim().split('.').map(n => parseInt(n, 10) || 0);
const l = String(local).trim().split('.').map(n => parseInt(n, 10) || 0);
for (let i = 0; i < Math.max(r.length, l.length); i++) {
const rv = r[i] || 0;
const lv = l[i] || 0;
if (rv > lv) return true;
if (rv < lv) return false;
}
return false;
}
function checkRemoteVersion(callback) {
if (_updateCheckInProgress) return;
_updateCheckInProgress = true;
const now = Date.now();
const url = 'https://raw.githubusercontent.com/eldmans/tm-scripts/grok/src/banner.js?t=' + now;
const onText = (txt) => {
_updateCheckInProgress = false;
const m = txt && txt.match(/\/\/\s*@version\s+([0-9.]+)/i);
let hasUpdate = false;
if (m && m[1]) {
const remoteVer = m[1].trim();
hasUpdate = isNewerVersion(remoteVer, SCRIPT_VERSION);
if (hasUpdate) {
stopTurboMode(false);
showToast(`🎉 Найдена v${remoteVer}! Открываем установку в новой вкладке...`);
openUpdateTab();
}
}
if (typeof callback === 'function') callback(hasUpdate);
};
if (typeof GM_xmlhttpRequest === 'function') {
try {
GM_xmlhttpRequest({
method: 'GET',
url: url,
timeout: 5000,
onload: (res) => onText(res.responseText),
onerror: () => { _updateCheckInProgress = false; if (typeof callback === 'function') callback(false); },
ontimeout: () => { _updateCheckInProgress = false; if (typeof callback === 'function') callback(false); }
});
return;
} catch(e) {}
}
fetch(url, { cache: 'no-store' })
.then(r => r.text())
.then(onText)
.catch(() => { _updateCheckInProgress = false; if (typeof callback === 'function') callback(false); });
}
const btnTodo = document.createElement('button');
btnTodo.id = 'mossad-btn-todo';
mossadLabelEl(btnTodo, 'todoBtn');
btnTodo.title = 'Тудушки — задачи для ассистента (текст + фото)';
btnTodo.style.cssText = `background: #1f2937; border: none; border-radius: 6px; color: #fbbf24; cursor: pointer; font-size: 11px; font-weight: 700; padding: 4px 9px; min-width: 32px; text-align: center;`;
btnTodo.onclick = (e) => { e.stopPropagation(); toggleSettingsWindow('todos'); };
const btnClose = document.createElement('button');
btnClose.id = 'mossad-btn-close';
mossadLabelEl(btnClose, 'hideWidget');
btnClose.title = 'Закрыть всё / скрыть виджет';
btnClose.style.cssText = `background: transparent; border: none; color: #6b7280; cursor: pointer; font-size: 13px; padding: 0 4px; line-height: 1; transition: color 0.2s; margin-left: auto;`;
btnClose.onmouseenter = () => { btnClose.style.color = '#f87171'; };
btnClose.onmouseleave = () => { btnClose.style.color = '#6b7280'; };
btnClose.onclick = () => {
if (typeof closeSettingsWindow === 'function') {
try { closeSettingsWindow(true); } catch(e) {}
}
const pl = document.getElementById('mossad-playlist-panel');
if (pl && pl.style.display !== 'none') {
pl.style.display = 'none';
sessionStorage.removeItem('mossad_playlist_open');
}
if (window.widgetState === 'panel') {
window.widgetState = 'bar';
window.updateWidgetUI();
return;
}
window.widgetState = 'hidden';
window.updateWidgetUI();
};
const btnPlayWin = document.createElement('button');
btnPlayWin.id = 'mossad-btn-play-win';
btnPlayWin.textContent = '📺';
btnPlayWin.title = '📺 Воспроизвести видео в отдельном окне без интерфейса сайта (хоткей playInWindow в настройках)';
btnPlayWin.style.cssText = `background: #1f2937; border: none; border-radius: 6px; color: #e5e7eb; cursor: pointer; font-size: 11px; font-weight: 700; padding: 4px 7px; transition: background 0.2s;`;
btnPlayWin.onmouseenter = () => { btnPlayWin.style.background = '#374151'; };
btnPlayWin.onmouseleave = () => { btnPlayWin.style.background = '#1f2937'; };
btnPlayWin.onclick = (e) => { e.stopPropagation(); if (typeof mossadPlayInWindow === 'function') mossadPlayInWindow(); };
const isAiTop = (window.MOSSAD_ENGINES?.huggingface?.isSupported() || rootDomain.includes('huggingface') || rootDomain.includes('hf.space') || rootDomain.includes('civitai'));
let topHfAutoSel = null;
if (isAiTop) {
topHfAutoSel = document.createElement('select');
topHfAutoSel.id = 'mossad-topbar-hf-autosave';
topHfAutoSel.title = 'HF Авто-DL (автосохранение после генерации)';
topHfAutoSel.style.cssText = 'background:#1f2937; border:1px solid #374151; color:#38bdf8; border-radius:6px; padding:2px 4px; font-size:11px; font-weight:700; cursor:pointer; max-width:92px;';
const ic = (typeof L === 'function') ? L('hfTopAutoDl') : '🤖';
topHfAutoSel.innerHTML = `
                <option value="off" ${config.hfAutoSave === 'off' ? 'selected' : ''}>${ic} Выкл</option>
                <option value="page" ${config.hfAutoSave === 'page' ? 'selected' : ''}>${ic} Стр</option>
                <option value="space" ${config.hfAutoSave === 'space' ? 'selected' : ''}>${ic} Space</option>
                <option value="always" ${config.hfAutoSave === 'always' ? 'selected' : ''}>${ic} Все</option>
            `;
topHfAutoSel.addEventListener('mousedown', (e) => e.stopPropagation());
topHfAutoSel.onchange = (e) => {
const val = e.target.value;
Settings.set('hfAutoSave', val);
if (val === 'space' && window.MOSSAD_ENGINES?.huggingface?.getSpaceMetadata) {
const meta = window.MOSSAD_ENGINES.huggingface.getSpaceMetadata();
if (meta && meta.space) localStorage.setItem(`mossad_hf_autosave_${meta.space}`, 'true');
}
const panelSel = document.getElementById('mossad-sel-hf-autosave');
if (panelSel) panelSel.value = val;
showToast(`🤖 HF Авто-DL: ${val === 'off' ? 'ВЫКЛ' : val}`);
};
}
if (rootDomain === 'grok.com') {
topBar.append(btnTogglePills, timerEl, btnLoopSingle, btnStart, btnUpdate, btnTodo, btnClose, btnTogglePanel);
} else if (topHfAutoSel) {
topBar.append(btnTogglePills, timerEl, topHfAutoSel, btnStart, btnPlayWin, btnUpdate, btnTodo, btnClose, btnTogglePanel);
} else {
topBar.append(btnTogglePills, timerEl, btnLoopSingle, btnStart, btnPlayWin, btnUpdate, btnTodo, btnClose, btnTogglePanel);
}
hudRow = document.createElement('div');
hudRow.id = 'mossad-slideshow-hud';
hudRow.style.cssText = `
            background: rgba(20, 20, 20, 0.85); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 12px; padding: 4px 8px;
            display: none; align-items: center; gap: 6px; box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            font-family: system-ui, -apple-system, sans-serif; font-size: 11px; font-weight: 700;
            pointer-events: auto; width: 100%; box-sizing: border-box; color: #e5e7eb; user-select: none;
        `;
let _lastActiveDownloadType = (config.downloadType && config.downloadType !== 'none') ? config.downloadType : 'video';
const btnHudDL = document.createElement('button');
btnHudDL.id = 'mossad-hud-dl';
btnHudDL.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; cursor: pointer; padding: 3px 6px; font-size: 12px; font-weight: 700; transition: all 0.2s;`;
btnHudDL.onclick = (e) => {
e.stopPropagation();
if (config.downloadType !== 'none') {
_lastActiveDownloadType = config.downloadType;
config.downloadType = 'none';
showToast('⭳ Скачивание: ВЫКЛ');
} else {
config.downloadType = _lastActiveDownloadType || 'video';
showToast(`⭳ Скачивание: ${config.downloadType}`);
}
Settings.save();
window.updateSlideshowHud();
};
const hudArrow = document.createElement('span');
hudArrow.id = 'mossad-hud-arrow';
hudArrow.style.cssText = `font-size: 12px; color: #60a5fa; padding: 0 2px;`;
const btnHudRewind = document.createElement('button');
btnHudRewind.id = 'mossad-hud-rewind';
btnHudRewind.textContent = '⟲';
btnHudRewind.title = 'Перемотка в обратную сторону (Alt+R)';
btnHudRewind.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; color: #a78bfa; cursor: pointer; padding: 3px 6px; font-size: 12px; font-weight: 700; transition: all 0.2s;`;
btnHudRewind.onclick = (e) => {
e.stopPropagation();
if (rootDomain === 'grok.com' && typeof grokStepFilmstrip === 'function') {
grokStepFilmstrip(false);
} else if (typeof triggerRewind === 'function') {
triggerRewind();
} else if (typeof prevSlide === 'function') {
prevSlide();
}
showToast('⟲ Шаг назад (Alt+R)');
};
const btnHudLoop = document.createElement('button');
btnHudLoop.id = 'mossad-hud-loop';
btnHudLoop.textContent = 'R';
btnHudLoop.title = 'Повтор ленты (Loop, R)';
btnHudLoop.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; cursor: pointer; padding: 3px 6px; font-size: 11px; font-weight: 700; transition: all 0.2s;`;
btnHudLoop.onclick = (e) => {
e.stopPropagation();
config.loopFeed = !config.loopFeed;
Settings.save();
showToast(config.loopFeed ? '🔁 Повтор (Loop): ВКЛ' : '➡️ Повтор (Loop): ВЫКЛ');
window.updateSlideshowHud();
};
let _savedVideoSec = config.videoDuration || 15;
const btnHudVideo = document.createElement('button');
btnHudVideo.id = 'mossad-hud-video';
btnHudVideo.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; color: #38bdf8; cursor: pointer; padding: 3px 6px; font-size: 11px; font-weight: 700; transition: all 0.2s;`;
btnHudVideo.onclick = (e) => {
e.stopPropagation();
if (config.videoDuration !== 1) {
_savedVideoSec = config.videoDuration || 15;
config.videoDuration = 1;
showToast('📹 Видео: 1 с');
} else {
config.videoDuration = _savedVideoSec || 15;
showToast(`📹 Видео: ${config.videoDuration} с`);
}
Settings.save();
window.updateSlideshowHud();
};
let _savedPhotoSec = config.photoDuration || 5;
const btnHudPhoto = document.createElement('button');
btnHudPhoto.id = 'mossad-hud-photo';
btnHudPhoto.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; color: #f472b6; cursor: pointer; padding: 3px 6px; font-size: 11px; font-weight: 700; transition: all 0.2s;`;
btnHudPhoto.onclick = (e) => {
e.stopPropagation();
if (config.photoDuration !== 1) {
_savedPhotoSec = config.photoDuration || 5;
config.photoDuration = 1;
showToast('🖼 Фото: 1 с');
} else {
config.photoDuration = _savedPhotoSec || 5;
showToast(`🖼 Фото: ${config.photoDuration} с`);
}
Settings.save();
window.updateSlideshowHud();
};
let _savedPauseSec = config.pauseDuration || 2;
const btnHudPause = document.createElement('button');
btnHudPause.id = 'mossad-hud-pause';
btnHudPause.style.cssText = `background: #1f2937; border: 1px solid rgba(255,255,255,0.1); border-radius: 6px; color: #fbbf24; cursor: pointer; padding: 3px 6px; font-size: 11px; font-weight: 700; transition: all 0.2s;`;
btnHudPause.onclick = (e) => {
e.stopPropagation();
if (config.pauseDuration !== 1) {
_savedPauseSec = config.pauseDuration || 2;
config.pauseDuration = 1;
showToast('⏸ Пауза: 1 с');
} else {
config.pauseDuration = _savedPauseSec || 2;
showToast(`⏸ Пауза: ${config.pauseDuration} с`);
}
Settings.save();
window.updateSlideshowHud();
};
hudRow.append(btnHudDL, hudArrow, btnHudRewind, btnHudLoop, btnHudVideo, btnHudPhoto, btnHudPause);
window.updateSlideshowHud = () => {
const isRunning = !!(slideshowActive || window._mossadGalleryActive || (sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true'));
if (!isRunning) {
hudRow.style.display = 'none';
return;
}
hudRow.style.display = 'inline-flex';
const isDLActive = config.downloadType && config.downloadType !== 'none';
btnHudDL.textContent = '⭳';
btnHudDL.style.color = isDLActive ? '#10b981' : '#6b7280';
btnHudDL.style.borderColor = isDLActive ? 'rgba(16,185,129,0.5)' : 'rgba(255,255,255,0.1)';
btnHudDL.title = isDLActive ? `Скачивание: ${config.downloadType} (клик — выключить)` : 'Скачивание выключено (клик — включить)';
const dir = (config.slideshowDirections && config.slideshowDirections[0]) || 'down';
const arrows = { down: '↓', up: '↑', right: '→', left: '←' };
hudArrow.textContent = arrows[dir] || '↓';
hudArrow.title = `Направление слайд-шоу: ${dir}`;
btnHudLoop.style.color = config.loopFeed ? '#3b82f6' : '#6b7280';
btnHudLoop.style.borderColor = config.loopFeed ? 'rgba(59,130,246,0.6)' : 'rgba(255,255,255,0.1)';
btnHudVideo.textContent = `📹 ${config.videoDuration || 15}s`;
btnHudVideo.style.borderColor = (config.videoDuration === 1) ? '#38bdf8' : 'rgba(255,255,255,0.1)';
btnHudPhoto.textContent = `🖼 ${config.photoDuration || 5}s`;
btnHudPhoto.style.borderColor = (config.photoDuration === 1) ? '#f472b6' : 'rgba(255,255,255,0.1)';
btnHudPause.textContent = `⏸ ${config.pauseDuration || 2}s`;
btnHudPause.style.borderColor = (config.pauseDuration === 1) ? '#fbbf24' : 'rgba(255,255,255,0.1)';
};
panel = document.createElement('div');
panel.id = 'mossad-panel';
panel.style.cssText = `
            background: rgba(20, 20, 20, 0.85); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 12px; padding: 12px;
            display: none; flex-direction: column; gap: 10px; box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            font-size: 12px; transition: opacity 0.2s ease, transform 0.2s ease; opacity: 0; pointer-events: auto; transform: translateY(-10px);
            width: 100%; box-sizing: border-box;
        `;
const mossadPaintSeg = (el, on) => {
el.classList.toggle('mossad-seg-on', !!on);
el.setAttribute('aria-pressed', on ? 'true' : 'false');
el.style.background = on ? '#2563eb' : '#1f2937';
el.style.color = on ? '#fff' : '#9ca3af';
el.style.fontWeight = on ? '700' : '400';
el.style.boxShadow = on ? 'inset 0 0 0 1px #93c5fd' : 'none';
};
const renderPanel = () => {
const dirs = config.slideshowDirections || [];
const isPinterest = rootDomain.includes('pinterest.');
const isRatio = (config.pinterestFilterType || 'ratio') === 'ratio';
const isAi = (window.MOSSAD_ENGINES?.huggingface?.isSupported() || rootDomain.includes('huggingface') || rootDomain.includes('hf.space') || rootDomain.includes('civitai'));
panel.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                    ${isPinterest ? `
                    <div style="display: flex; flex-direction: column; gap: 6px; background: rgba(255,255,255,0.03); padding: 6px; border-radius: 8px; border: 1px solid #374151; flex: 1;">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <span style="font-weight: bold; color: #60a5fa;">📌 Pinterest Режим</span>
                            <label title="Авто «Показать в полном масштабе»: на каждом новом пине (слайдшоу, стрелки, ручной переход) скрипт ждёт до 8 с кнопку главного пина и жмёт её один раз" style="display:flex; align-items:center; gap:3px; cursor:pointer; font-size:11px;">
                                <input id="mossad-cb-fs" type="checkbox" style="accent-color:#3b82f6;" ${config.pinterestAutoFS ? 'checked' : ''}> <span data-mossad-label="pinAutoFS">${LH('pinAutoFS')}</span>
                            </label>
                        </div>
                        <div style="display: flex; gap: 4px; align-items: center; flex-wrap: wrap;">
                            <span style="color:#9ca3af;" title="Какой из похожих пинов открыть следующим" data-mossad-label="pinModeLabel">${LH('pinModeLabel')}</span>
                            <div role="group" style="display:inline-flex; border:1px solid #4b5563; border-radius:5px; overflow:hidden;">
                                <button class="mossad-pmode" data-mode="rand" title="rand — случайный из первых 30 похожих пинов" style="border:none; border-right:1px solid #4b5563; padding:2px 7px; cursor:pointer; font-size:11px;" data-mossad-label="pinRand">${LH('pinRand')}</button>
                                <button class="mossad-pmode" data-mode="+1" title="+1 — по очереди: 1-й, 2-й, 3-й… похожий пин (счёт продолжается от пина к пину, по кругу до 30)" style="border:none; border-right:1px solid #4b5563; padding:2px 7px; cursor:pointer; font-size:11px;" data-mossad-label="pinPlus1">${LH('pinPlus1')}</button>
                                <span class="mossad-pmode" data-mode="n" title="№ N — всегда N-й похожий пин (1–30). Клик по полю включает этот режим" style="display:inline-flex; align-items:center; gap:2px; padding:0 4px; cursor:pointer; font-size:11px;"><span data-mossad-label="pinNum">${LH('pinNum')}</span><input id="mossad-in-pmode-n" type="number" min="1" max="30" value="${pinterestModeIsNumber(config.pinterestMode) ? config.pinterestMode : '3'}" style="width:32px; background:#111827; border:1px solid #4b5563; color:#fff; border-radius:3px; text-align:center; font-size:11px;"></span>
                            </div>
                            <div role="group" title="Направление слайдшоу: ▶ вперёд — новые пины; ◀ назад — по истории (в начале истории — дальше вперёд)" style="display:inline-flex; border:1px solid #4b5563; border-radius:5px; overflow:hidden; margin-left:auto;">
                                <button class="mossad-pdir" data-dir="back" title="◀ Слайдшоу назад по истории" style="border:none; border-right:1px solid #4b5563; padding:2px 6px; cursor:pointer; font-size:11px;" data-mossad-label="pinDirBack">${LH('pinDirBack')}</button>
                                <button class="mossad-pdir" data-dir="fwd" title="▶ Слайдшоу вперёд по новым пинам" style="border:none; padding:2px 6px; cursor:pointer; font-size:11px;" data-mossad-label="pinDirFwd">${LH('pinDirFwd')}</button>
                            </div>
                        </div>
                        <div style="display: flex; justify-content: space-between; align-items: center;" title="Похожий пин клавишей 1..9, 0, Q..P, A..L, Z..M (по клавиатуре, в любой раскладке; занятые хоткеями MOSSAD пропускаются). «Фокус» — только выделить пин (как Tab), открыть — Пробел/Enter. «Переход» — сразу открыть. «…номера по Shift» — номера видны, пока зажат Shift или включён CapsLock">
                            <span style="color:#9ca3af;" data-mossad-label="pinJumpLabel">${LH('pinJumpLabel')}</span>
                            <select id="mossad-sel-pjump" style="background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; padding:2px; font-size:11px;"><option value="off" ${pinterestJumpMode() === 'off' ? 'selected' : ''} data-mossad-label="pinJumpOff">${LH('pinJumpOff')}</option><option value="focus" ${pinterestJumpMode() === 'focus' ? 'selected' : ''} data-mossad-label="pinJumpFocus">${LH('pinJumpFocus')}</option><option value="keys" ${pinterestJumpMode() === 'keys' ? 'selected' : ''} data-mossad-label="pinJumpKeys">${LH('pinJumpKeys')}</option><option value="badges" ${pinterestJumpMode() === 'badges' ? 'selected' : ''} data-mossad-label="pinJumpBadges">${LH('pinJumpBadges')}</option><option value="shift" ${pinterestJumpMode() === 'shift' ? 'selected' : ''} data-mossad-label="pinJumpShift">${LH('pinJumpShift')}</option></select>
                        </div>
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <span style="color:#9ca3af;">Тип:</span>
                            <select id="mossad-sel-ptype" style="background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; padding:2px; font-size:11px;">
                                <option value="ratio" ${config.pinterestFilterType === 'ratio' ? 'selected' : ''}>Пропорция %</option>
                                <option value="all" ${config.pinterestFilterType === 'all' ? 'selected' : ''}>Все</option>
                                <option value="image" ${config.pinterestFilterType === 'image' ? 'selected' : ''}>Только Фото</option>
                                <option value="video" ${config.pinterestFilterType === 'video' ? 'selected' : ''}>Только Видео</option>
                            </select>
                        </div>
                        ${isRatio ? `
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 4px;">
                            <label style="display:flex; align-items:center; gap:2px;" title="Не монетка и не строгое чередование: серии бывают, но чем длиннее серия фото, тем вероятнее видео (и наоборот); доля за ~20 последних пинов тянется к заданной. 50/50: после 3 фото подряд ≈80% видео">🖼 Фото %: <input id="mossad-in-photo-pct" type="number" min="0" max="100" value="${config.pinterestPhotoPercent ?? 50}" style="width:36px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center; font-size:11px;"></label>
                            <label style="display:flex; align-items:center; gap:2px;">🎬 Видео %: <input id="mossad-in-video-pct" type="number" min="0" max="100" value="${100 - (config.pinterestPhotoPercent ?? 50)}" style="width:36px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center; font-size:11px;"></label>
                        </div>
                        ` : ''}
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <label title="Макс. длительность видео в секундах (0 = без лимита)" style="display:flex; justify-content:space-between; align-items:center; width:100%;">
                                Макс. видео (сек): <input id="mossad-in-vmax" type="number" min="0" max="999" value="${config.pinterestMaxVideoDuration || 0}" style="width:40px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center; font-size:11px;">
                            </label>
                        </div>
                    </div>
                    ` : (isAi ? `
                    <div style="background:rgba(255,255,255,0.03); border:1px solid #374151; border-radius:8px; padding:6px 10px; display:flex; justify-content:space-between; align-items:center; flex:1;">
                        <span style="font-weight:bold; color:#38bdf8;">🤖 Генератор Space</span>
                        <span style="font-size:10px; color:#9ca3af;">Enter: Запуск | \\: Фокус полей</span>
                    </div>
                    ` : `
                    <div style="display: grid; grid-template-columns: 24px 24px 24px; grid-template-rows: 24px 24px 24px; gap: 2px; align-items: center; justify-items: center;">
                        <div></div>
                        <button class="mossad-dpad" data-dir="up" title="Листать вверх" style="background: ${dirs.includes('up') ? '#10b981' : '#1f2937'}; border: 1px solid #374151; color: #fff; width:24px; height:24px; border-radius:4px; cursor:pointer; font-size:11px; padding:0; display:flex; align-items:center; justify-content:center;" data-mossad-label="dpadUp">${LH('dpadUp')}</button>
                        <div></div>
                        <button class="mossad-dpad" data-dir="left" title="Листать влево" style="background: ${dirs.includes('left') ? '#10b981' : '#1f2937'}; border: 1px solid #374151; color: #fff; width:24px; height:24px; border-radius:4px; cursor:pointer; font-size:11px; padding:0; display:flex; align-items:center; justify-content:center;" data-mossad-label="dpadLeft">${LH('dpadLeft')}</button>
                        <button id="mossad-dpad-loop" title="Повторять плейлист (R): перемотка на начало при конце ленты" style="background: ${config.loopFeed ? '#10b981' : '#1f2937'}; border: 1px solid ${config.loopFeed ? '#059669' : '#374151'}; color: ${config.loopFeed ? '#fff' : '#9ca3af'}; width:24px; height:24px; border-radius:4px; cursor:pointer; font-weight:bold; font-size:12px; padding:0; display:flex; align-items:center; justify-content:center; transition:all 0.2s;" data-mossad-label="dpadLoop">${LH('dpadLoop')}</button>
                        <button class="mossad-dpad" data-dir="right" title="Листать вправо" style="background: ${dirs.includes('right') ? '#10b981' : '#1f2937'}; border: 1px solid #374151; color: #fff; width:24px; height:24px; border-radius:4px; cursor:pointer; font-size:11px; padding:0; display:flex; align-items:center; justify-content:center;" data-mossad-label="dpadRight">${LH('dpadRight')}</button>
                        <div></div>
                        <button class="mossad-dpad" data-dir="down" title="Листать вниз" style="background: ${dirs.includes('down') ? '#10b981' : '#1f2937'}; border: 1px solid #374151; color: #fff; width:24px; height:24px; border-radius:4px; cursor:pointer; font-size:11px; padding:0; display:flex; align-items:center; justify-content:center;" data-mossad-label="dpadDown">${LH('dpadDown')}</button>
                        <div></div>
                    </div>
                    `)}
                    ${!isAi ? `
                    <div style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px;">
                        <label title="Круги видео (клавиша 1: цикл 1→5)" style="display:flex; justify-content:space-between; align-items:center; width:108px;">
                            <span><b>1.</b> <span data-mossad-label="loopsLabel">${LH('loopsLabel')}</span></span> <input id="mossad-in-loops" type="number" min="1" max="100" value="${config.videoLoops}" style="width:36px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center;">
                        </label>
                        <label title="Задержка фото (клавиша 2: +2, цикл 1→15)" style="display:flex; justify-content:space-between; align-items:center; width:108px;">
                            <span><b>2.</b> <span data-mossad-label="photoLabel">${LH('photoLabel')}</span></span> <input id="mossad-in-pdelay" type="number" min="0" max="999" value="${config.slideshowDelay}" style="width:36px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center;">
                        </label>
                        <label title="Пауза после видео (клавиша 3: +2, цикл 1→15)" style="display:flex; justify-content:space-between; align-items:center; width:108px;">
                            <span><b>3.</b> <span data-mossad-label="pauseLabel">${LH('pauseLabel')}</span></span> <input id="mossad-in-vdelay" type="number" min="0" max="999" value="${config.delayAfterVideo}" style="width:36px; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; text-align:center;">
                        </label>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; justify-content:space-between; align-self:stretch; gap:4px;">
                        <div style="display:flex; align-items:center; gap:2px; background:#1f2937; border:1px solid #374151; border-radius:4px; padding:1px 4px;">
                            <span style="font-size:10px; color:#9ca3af;" title="Масштаб интерфейса MOSSAD (+ / -)">🔍</span>
                            <button id="mossad-btn-zoom-dec" style="background:transparent; border:none; color:#e5e7eb; cursor:pointer; font-weight:bold; font-size:12px; padding:0 2px;" title="Уменьшить масштаб (-)" data-mossad-label="zoomDec">${LH('zoomDec')}</button>
                            <span id="mossad-zoom-val" style="font-size:10px; color:#60a5fa; cursor:pointer; min-width:28px; text-align:center;" title="Клик — сбросить на 100%">${Math.round((config.widgetZoom || 1) * 100)}%</span>
                            <button id="mossad-btn-zoom-inc" style="background:transparent; border:none; color:#e5e7eb; cursor:pointer; font-weight:bold; font-size:12px; padding:0 2px;" title="Увеличить масштаб (+)" data-mossad-label="zoomInc">${LH('zoomInc')}</button>
                        </div>
                        <button id="mossad-btn-export-list" style="background:#1f2937; border:1px solid #374151; border-radius:4px; padding:2px 8px; color:#fbbf24; cursor:pointer; font-weight:bold; font-size:11px; display:flex; align-items:center; gap:4px;" title="Скачать список собранных ссылок (.txt)" data-mossad-label="exportList">${LH('exportList')}</button>
                    </div>
                    ` : ''}
                </div>
                <div style="border-top: 1px solid #374151; margin: 4px 0;"></div>
                <div style="display: flex; align-items: center; gap: 6px;">
                    <label title="Использовать шаблон имени файла при скачивании" style="display:flex; align-items:center; gap:4px; white-space:nowrap; cursor:pointer;">
                        <input id="mossad-cb-fn-tpl" type="checkbox" style="accent-color:#3b82f6;" ${config.filenameTemplateEnabled ? 'checked' : ''}> <span data-mossad-label=\"tplLabel\">${LH('tplLabel')}</span> <span style="font-size:10px;color:#38bdf8;font-weight:700;" title="Шаблон сохраняется строго для ${rootDomain}">[${rootDomain}]</span>
                    </label>
                    <div style="position:relative; flex:1; min-width:0; display:flex;">
                        <input id="mossad-in-fn-tpl" type="text" placeholder="${getDefaultFilenameTemplate()}" value="${(config.filenameTemplate || '').replace(/"/g, '&quot;')}"
                            title="Шаблон: {id8} {conv4} {domain} {domainfull} {account} {username} {desc} {title} {date} {time} {ext} {n} {dbl} {oldname} — F2: фокус / теги"
                            style="width:100%; min-width:0; background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; padding:2px 24px 2px 5px; font-size:11px;">
                        <button id="mossad-btn-tpl-f2" type="button" title="F2 — фокус в поле шаблона (повторно F2 — теги)" style="position:absolute; top:-6px; right:3px; background:rgba(31,41,55,0.92); border:1px solid #4b5563; color:#93c5fd; border-radius:3px; padding:0 3px; font-size:9px; font-weight:700; line-height:1.2; cursor:pointer; opacity:0.85;" data-mossad-label="tplF2Btn">${LH('tplF2Btn')}</button>
                    </div>
                    <button class="mossad-tpl-help-btn" data-for="mossad-in-fn-tpl" title="Теги шаблона и «как скачается сейчас»" style="${MOSSAD_TPL_HELP_BTN_CSS}" data-mossad-label="tplHelpBtn">${LH('tplHelpBtn')}</button>
                    <button id="mossad-btn-save-tpl-global" title="Сохранить шаблон глобально для ${rootDomain} (во всех вкладках)" style="background:#1f2937; border:1px solid #374151; color:#60a5fa; border-radius:4px; padding:2px 6px; cursor:pointer; font-size:11px;" data-mossad-label="saveTplGlobal">${LH('saveTplGlobal')}</button>
                </div>
                <div style="border-top: 1px solid #374151; margin: 4px 0;"></div>
                ${(() => {
const pOn = config.downloadType === 'photo' || config.downloadType === 'all';
const vOn = config.downloadType === 'video' || config.downloadType === 'all';
const dlGroup = `<div id="mossad-dl-toggle-group" style="display:inline-flex; align-items:center; gap:3px; background:#111827; padding:2px 4px; border-radius:6px; border:1px solid #374151;">
                        <button type="button" id="mossad-btn-dl-photo" title="Скачивание фото (P)" style="position:relative; background:${pOn ? 'rgba(244,114,182,0.2)' : 'transparent'}; border:${pOn ? '1px solid #f472b6' : '1px solid transparent'}; border-radius:4px; cursor:pointer; font-size:12px; padding:2px 7px 1px 5px; opacity:${pOn ? '1' : '0.45'}; transition:all 0.2s;">📷<span style="position:absolute; top:-2px; right:1px; font-size:8px; font-weight:800; color:#f9a8d4; opacity:0.75; pointer-events:none;">P</span></button>
                        <button type="button" id="mossad-btn-dl-video" title="Скачивание видео (V)" style="position:relative; background:${vOn ? 'rgba(56,189,248,0.2)' : 'transparent'}; border:${vOn ? '1px solid #38bdf8' : '1px solid transparent'}; border-radius:4px; cursor:pointer; font-size:12px; padding:2px 7px 1px 5px; opacity:${vOn ? '1' : '0.45'}; transition:all 0.2s;">🎬<span style="position:absolute; top:-2px; right:1px; font-size:8px; font-weight:800; color:#7dd3fc; opacity:0.75; pointer-events:none;">V</span></button>
                    </div>`;
if (isAi) return `
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                    <span style="font-size:11px; color:#cbd5e1; white-space:nowrap;" title="Автосохранение сгенерированных результатов Space">🤖 HF Авто-DL:</span>
                    <select id="mossad-sel-hf-autosave" style="background:#1f2937; border:1px solid #374151; color:#38bdf8; border-radius:4px; padding:2px; font-size:11px; flex:1;">
                        <option value="off" ${config.hfAutoSave === 'off' ? 'selected' : ''}>Не сохранять</option>
                        <option value="page" ${config.hfAutoSave === 'page' ? 'selected' : ''}>На этой странице</option>
                        <option value="space" ${config.hfAutoSave === 'space' ? 'selected' : ''}>Для этого Space</option>
                        <option value="always" ${config.hfAutoSave === 'always' ? 'selected' : ''}>Для всех Space всегда</option>
                    </select>
                    ${dlGroup}
                </div>
                <div style="border-top: 1px solid #374151; margin: 4px 0;"></div>`;
const pdTxt = LH('pdLabel');
const pdHtml = pdTxt.includes('л') ? pdTxt.replace('л', '<u>л</u>') : pdTxt;
return `
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    ${dlGroup}
                    <span style="display:flex; align-items:center; gap:4px;" title="Что делать после скачивания (клавиша K / Л)">
                    <span data-mossad-label="pdLabel" style="white-space:nowrap;">${pdHtml}</span>
                    <select id="mossad-sel-pd" style="background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; padding:2px;">
                        <option value="none" ${mossadPdAction() === 'none' ? 'selected' : ''} data-mossad-label="pdNone">${LH('pdNone')}</option>
                        <option value="upns" ${mossadPdAction() === 'upns' ? 'selected' : ''} data-mossad-label="pdUpNoSs">${LH('pdUpNoSs')}</option>
                        <option value="always" ${mossadPdAction() === 'always' ? 'selected' : ''} data-mossad-label="pdUpAlways">${LH('pdUpAlways')}</option>
                        ${rootDomain === 'grok.com' ? `<option value="del" ${mossadPdAction() === 'del' ? 'selected' : ''} data-mossad-label="pdDel">${LH('pdDel')}</option>`
: (mossadPdAction() === 'del' ? `<option value="del" selected disabled>${LH('pdDel')} (только Grok)</option>` : '')}
                    </select>
                    </span>
                </div>
                <div style="border-top: 1px solid #374151; margin: 4px 0;"></div>`;
})()}
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 4px;">
                    <label title="Проверять историю скачиваний (G / П)"><input id="mossad-cb-check-history" type="checkbox" style="accent-color:#10b981;" ${config.checkHistory !== false ? 'checked' : ''}> <span data-mossad-label="checkHistLabel">${LH('checkHistLabel').replace(/^П/, '<u>П</u>')}</span></label>
                    <label title="Качать дубликаты сразу без подтверждения (L / Д)"><input id="mossad-cb-allow-dup" type="checkbox" style="accent-color:#3b82f6;" ${config.allowDuplicates ? 'checked' : ''}> <span data-mossad-label="allowDupLabel">${LH('allowDupLabel').replace(/^Д/, '<u>Д</u>')}</span></label>
                    ${isAi ? `
                    <label title="Предупреждать перед генерацией, если предыдущий результат ещё не скачан"><input id="mossad-cb-hf-warn-unsaved" type="checkbox" style="accent-color:#f59e0b;" ${config.hfWarnUnsaved !== false ? 'checked' : ''}> Защита нескачанного</label>
                    ` : `
                    <label title="Пауза при переключении вкладки (T / Е)"><input id="mossad-cb-tab" type="checkbox" style="accent-color:#3b82f6;" ${config.stopOnTabSwitch ? 'checked' : ''}> <span data-mossad-label="tabLabel">${LH('tabLabel').replace(/^T/, '<u>T</u>')}</span></label>
                    <label title="Пауза при потере фокуса браузера (B / И)"><input id="mossad-cb-brsr" type="checkbox" style="accent-color:#3b82f6;" ${config.stopOnBrsrSwitch ? 'checked' : ''}> <span data-mossad-label="brsrLabel">${LH('brsrLabel').replace(/^B/, '<u>B</u>')}</span></label>
                    <label title="Авто Full Screen при переходе (F / А)"><input id="mossad-cb-universal-fs" type="checkbox" style="accent-color:#3b82f6;" ${(config.autoFS !== undefined ? config.autoFS : config.pinterestAutoFS) ? 'checked' : ''}> <span data-mossad-label="fsLabel">${LH('fsLabel').replace(/^F/, '<u>F</u>')}</span></label>
                    `}
                    <label title="Позиция пометки дубликата (D / В)" style="display:flex; align-items:center; gap:2px; font-size:11px;">
                        <span data-mossad-label="dblLabel">${LH('dblLabel').replace(/^D/, '<u>D</u>')}</span>
                        <select id="mossad-sel-dbl-pos" style="background:#1f2937; border:1px solid #374151; color:#fff; border-radius:4px; padding:1px 2px; font-size:10px;">
                            <option value="end" ${config.dblPosition === 'end' ? 'selected' : ''}>В конце</option>
                            <option value="middle" ${config.dblPosition === 'middle' ? 'selected' : ''}>В сер-не</option>
                        </select>
                    </label>
                    ${rootDomain === 'grok.com' ? `
                    <label title="Удержание позиции + автоподтверждение удаления (H / Р)"><input id="mossad-cb-holdpost" type="checkbox" style="accent-color:#3b82f6;" ${(config.deleteHoldpost || config.deleteAutoconfirm) ? 'checked' : ''}> <span data-mossad-label="holdPostLabel">${LH('holdPostLabel').replace(/^h/, '<u>h</u>')}</span></label>
                    ` : ''}
                </div>
                <div style="border-top: 1px solid #374151; margin: 4px 0;"></div>
                <div style="display: flex; justify-content: space-between; align-items: center; font-size:11px; color:#9ca3af; gap:6px;">
                    <span title="Сквозной номер успешных закачек на текущем сайте">📥 Закачек: <b id="mossad-txt-site-dl-count" style="color:#38bdf8;">${typeof mossadGetSiteDlCount === 'function' ? mossadGetSiteDlCount() : 0}</b></span>
                    <button id="mossad-panel-account-btn" type="button" style="background:#1f2937; border:1px solid #374151; border-radius:4px; color:#93c5fd; padding:1px 6px; cursor:pointer; font-size:10px; max-width:160px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${(typeof mossadGetAccount === 'function' && mossadGetAccount()) ? `Аккаунт контейнера ({account}): ${mossadGetAccount()} (клик — изменить)` : 'Задать аккаунт контейнера ({account})'}">${(typeof mossadGetAccount === 'function' && mossadGetAccount()) ? `👤 ${mossadGetAccount().length > 18 ? mossadGetAccount().slice(0, 17) + '…' : mossadGetAccount()}` : '👤 Задать'}</button>
                </div>
                ${rootDomain === 'grok.com' ? `
                <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; font-size:11px; margin-top:2px;">
                    <span style="color:#9ca3af;" title="Режим интерфейса Grok для этого контейнера (клавиша U / Г)">🤖 <u>U</u>I: <b class="mossad-grok-ui-eff" style="font-size:10px;"></b></span>
                    <div role="group" style="display:inline-flex; border:1px solid #374151; border-radius:5px; overflow:hidden;">
                        <button type="button" class="mossad-grok-ui-btn" data-mode="auto" title="Автоопределение (Library / Imagine)" style="border:none; border-right:1px solid #374151; padding:2px 7px; cursor:pointer; font-size:10px;">Auto</button>
                        <button type="button" class="mossad-grok-ui-btn" data-mode="old" title="Старый интерфейс (/imagine/saved, слайдшоу)" style="border:none; border-right:1px solid #374151; padding:2px 7px; cursor:pointer; font-size:10px;">Old</button>
                        <button type="button" class="mossad-grok-ui-btn" data-mode="new" title="Новый интерфейс (/library)" style="border:none; padding:2px 7px; cursor:pointer; font-size:10px;">New</button>
                    </div>
                </div>
                ` : ''}
                <div style="border-top: 1px solid #374151; margin: 4px 0;"></div>
                <div style="display:flex; gap:6px;">
                    ${isAi ? `
                    <button id="mossad-btn-hk" style="flex:1; background:#374151; border:1px solid #4b5563; border-radius:4px; padding:6px 12px; color:#60a5fa; cursor:pointer; font-weight:bold; font-size:13px; transition:all 0.2s; display:flex; align-items:center; justify-content:center; gap:6px;" title="⚙ Окно настроек (Ctrl+F1)"><span>⚙</span> <span>Настройки</span></button>
                    <button id="mossad-btn-wiz" style="background:#1e3a8a; border:1px solid #3b82f6; border-radius:4px; padding:6px 12px; color:#93c5fd; cursor:pointer; font-weight:bold; font-size:12px; transition:all 0.2s;" title="🪄 Мастер первичной настройки для ${rootDomain} (M)">🪄 <span data-mossad-label="masterBtn">${LH('masterBtn').replace(/^M/, '<u>M</u>')}</span></button>
                    ` : `
                    <button id="mossad-btn-hk" style="background:#374151; border:1px solid #4b5563; border-radius:4px; padding:6px 10px; color:#60a5fa; cursor:pointer; font-weight:bold; font-size:14px; transition:all 0.2s;" title="⚙ Окно настроек (Ctrl+F1)" data-mossad-label="settings">${LH('settings')}</button>
                    <button id="mossad-btn-rewind-bar" style="background:#1f2937; border:1px solid #374151; border-radius:4px; padding:6px 8px; color:#38bdf8; cursor:pointer; font-weight:bold; font-size:13px; transition:all 0.2s;" title="↺ Перемотать видео (${(typeof formatHotkey === 'function' && config.hk && config.hk.rewind && config.hk.rewind.key) ? formatHotkey(config.hk.rewind) : '—'})">↺</button>
                    <button id="mossad-btn-wiz" style="flex:1; background:#1e3a8a; border:1px solid #3b82f6; border-radius:4px; padding:6px 10px; color:#93c5fd; cursor:pointer; font-weight:bold; font-size:12px; transition:all 0.2s;" title="🪄 Мастер первичной настройки для ${rootDomain} (M)">🪄 <span data-mossad-label="masterBtn">${LH('masterBtn').replace(/^M/, '<u>M</u>')}</span></button>
                    `}
                </div>
            `;
panel.querySelectorAll('.mossad-dpad').forEach(btn => {
btn.onclick = () => Settings.set('slideshowDirections', [btn.dataset.dir]);
});
const btnLoop = panel.querySelector('#mossad-dpad-loop');
if (btnLoop) {
btnLoop.onclick = () => {
const nextVal = !config.loopFeed;
Settings.set('loopFeed', nextVal);
showToast(nextVal ? '🔁 Повтор плейлиста включен (R)' : '➡️ Повтор плейлиста выключен');
window.updateWidgetUI();
};
}
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
if (isPinterest) {
const paintPinterestSegs = () => {
panel.querySelectorAll('.mossad-pmode').forEach(el => {
const m = el.dataset.mode;
const on = m === 'n' ? pinterestModeIsNumber(config.pinterestMode) : config.pinterestMode === m;
mossadPaintSeg(el, on);
});
panel.querySelectorAll('.mossad-pdir').forEach(el => mossadPaintSeg(el, (config.pinterestDir === 'back' ? 'back' : 'fwd') === el.dataset.dir));
};
const inN = panel.querySelector('#mossad-in-pmode-n');
const numVal = () => String(Math.min(30, Math.max(1, parseInt(inN && inN.value, 10) || 1)));
panel.querySelectorAll('.mossad-pmode').forEach(el => {
el.onclick = () => {
const m = el.dataset.mode === 'n' ? numVal() : el.dataset.mode;
if (config.pinterestMode !== m) Settings.setQuiet('pinterestMode', m);
paintPinterestSegs();
};
});
if (inN) {
inN.oninput = debounce(() => {
Settings.setQuiet('pinterestMode', numVal());
paintPinterestSegs();
}, 300);
}
const selPJump = panel.querySelector('#mossad-sel-pjump');
if (selPJump) selPJump.onchange = (e) => { Settings.setQuiet('pinterestJumpKeys', e.target.value); pinterestJumpApply(); };
panel.querySelectorAll('.mossad-pdir').forEach(el => {
el.onclick = () => {
Settings.setQuiet('pinterestDir', el.dataset.dir === 'back' ? 'back' : 'fwd');
paintPinterestSegs();
};
});
paintPinterestSegs();
const selPType = panel.querySelector('#mossad-sel-ptype');
if (selPType) {
selPType.onchange = (e) => Settings.set('pinterestFilterType', e.target.value);
}
const inPhotoPct = panel.querySelector('#mossad-in-photo-pct');
const inVideoPct = panel.querySelector('#mossad-in-video-pct');
if (inPhotoPct && inVideoPct) {
inPhotoPct.oninput = debounce((e) => {
let pVal = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0));
inVideoPct.value = 100 - pVal;
Settings.set('pinterestPhotoPercent', pVal);
}, 300);
inVideoPct.oninput = debounce((e) => {
let vVal = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0));
let pVal = 100 - vVal;
inPhotoPct.value = pVal;
Settings.set('pinterestPhotoPercent', pVal);
}, 300);
}
const inVMax = panel.querySelector('#mossad-in-vmax');
if (inVMax) {
inVMax.oninput = debounce((e) => {
Settings.set('pinterestMaxVideoDuration', Math.max(0, parseInt(e.target.value, 10) || 0));
}, 300);
}
const cbFS = panel.querySelector('#mossad-cb-fs');
if (cbFS) {
cbFS.onchange = (e) => Settings.set('pinterestAutoFS', e.target.checked);
}
}
const numOr = (v, fallback) => { const n = parseFloat(v); return isFinite(n) ? n : fallback; };
panel.querySelector('#mossad-in-loops').oninput = debounce((e) => {
Settings.set('videoLoops', Math.max(1, Math.round(numOr(e.target.value, config.videoLoops))));
if (typeof mossadSyncVideoLoopState === 'function') mossadSyncVideoLoopState();
}, 300);
panel.querySelector('#mossad-in-pdelay').oninput = debounce((e) => Settings.set('slideshowDelay', Math.max(0, numOr(e.target.value, config.slideshowDelay))), 300);
panel.querySelector('#mossad-in-vdelay').oninput = debounce((e) => Settings.set('delayAfterVideo', Math.max(0, numOr(e.target.value, config.delayAfterVideo))), 300);
const btnDlPhoto = panel.querySelector('#mossad-btn-dl-photo');
const btnDlVideo = panel.querySelector('#mossad-btn-dl-video');
const updateDlButtonsUI = () => {
const dt = config.downloadType || 'video';
const hasPhoto = dt === 'photo' || dt === 'all';
const hasVideo = dt === 'video' || dt === 'all';
if (btnDlPhoto) {
btnDlPhoto.style.background = hasPhoto ? 'rgba(244,114,182,0.2)' : 'transparent';
btnDlPhoto.style.border = hasPhoto ? '1px solid #f472b6' : '1px solid transparent';
btnDlPhoto.style.boxShadow = hasPhoto ? '0 0 6px rgba(244,114,182,0.35)' : 'none';
btnDlPhoto.style.opacity = hasPhoto ? '1' : '0.45';
}
if (btnDlVideo) {
btnDlVideo.style.background = hasVideo ? 'rgba(56,189,248,0.2)' : 'transparent';
btnDlVideo.style.border = hasVideo ? '1px solid #38bdf8' : '1px solid transparent';
btnDlVideo.style.boxShadow = hasVideo ? '0 0 6px rgba(56,189,248,0.35)' : 'none';
btnDlVideo.style.opacity = hasVideo ? '1' : '0.45';
}
};
if (btnDlPhoto) {
btnDlPhoto.onclick = () => {
const dt = config.downloadType || 'video';
let next = 'none';
if (dt === 'all') next = 'video';
else if (dt === 'photo') next = 'none';
else if (dt === 'video') next = 'all';
else next = 'photo';
Settings.set('downloadType', next);
updateDlButtonsUI();
if (typeof window.updateSlideshowHud === 'function') window.updateSlideshowHud();
showToast(`📷 Скачивание фото: ${next === 'photo' || next === 'all' ? 'ВКЛ' : 'ВЫКЛ'}`);
};
}
if (btnDlVideo) {
btnDlVideo.onclick = () => {
const dt = config.downloadType || 'video';
let next = 'none';
if (dt === 'all') next = 'photo';
else if (dt === 'video') next = 'none';
else if (dt === 'photo') next = 'all';
else next = 'video';
Settings.set('downloadType', next);
updateDlButtonsUI();
if (typeof window.updateSlideshowHud === 'function') window.updateSlideshowHud();
showToast(`🎬 Скачивание видео: ${next === 'video' || next === 'all' ? 'ВКЛ' : 'ВЫКЛ'}`);
};
}
panel.querySelector('#mossad-sel-pd').onchange = (e) => Settings.set('pdAction', e.target.value);
const selHfAutoSave = panel.querySelector('#mossad-sel-hf-autosave');
if (selHfAutoSave) {
selHfAutoSave.onchange = (e) => {
const val = e.target.value;
Settings.set('hfAutoSave', val);
if (val === 'space' && window.MOSSAD_ENGINES?.huggingface) {
const meta = window.MOSSAD_ENGINES.huggingface.getSpaceMetadata();
localStorage.setItem(`mossad_hf_autosave_${meta.space}`, 'true');
}
if (topHfAutoSel) topHfAutoSel.value = val;
showToast(`🤖 HF Автосохранение: ${selHfAutoSave.options[selHfAutoSave.selectedIndex].text}`);
};
}
panel.querySelector('#mossad-cb-fn-tpl').onchange = (e) => Settings.set('filenameTemplateEnabled', e.target.checked);
const fnTplInput = panel.querySelector('#mossad-in-fn-tpl');
const btnTplF2 = panel.querySelector('#mossad-btn-tpl-f2');
if (btnTplF2 && fnTplInput) {
btnTplF2.onclick = (e) => {
e.stopPropagation();
if (document.activeElement === fnTplInput) {
const hb = panel.querySelector('.mossad-tpl-help-btn');
if (hb) hb.click();
} else {
fnTplInput.focus();
fnTplInput.select();
}
};
}
const _saveFnTpl = (e) => mossadSaveSiteTemplate(e.target.value);
mossadWireTplHelp(panel);
fnTplInput.onblur = _saveFnTpl;
fnTplInput.onchange = _saveFnTpl;
const btnSaveTplGlobal = panel.querySelector('#mossad-btn-save-tpl-global');
if (btnSaveTplGlobal) {
btnSaveTplGlobal.onclick = () => {
const val = fnTplInput.value.trim();
Settings.set('filenameTemplate', val);
if (typeof GM_setValue === 'function') {
GM_setValue('mossad_tpl_' + rootDomain, val);
showToast(`💾 Шаблон сохранён глобально для ${rootDomain}`);
} else {
showToast('💾 Шаблон сохранён локально');
}
};
}
const btnExportList = panel.querySelector('#mossad-btn-export-list');
if (btnExportList) {
btnExportList.onclick = () => {
if (typeof grokDownloadCollection === 'function') {
grokDownloadCollection();
} else {
showToast('⚠️ Экспорт списка доступен на Grok', true);
}
};
}
const btnZoomDec = panel.querySelector('#mossad-btn-zoom-dec');
const btnZoomInc = panel.querySelector('#mossad-btn-zoom-inc');
const lblZoomVal = panel.querySelector('#mossad-zoom-val');
if (btnZoomDec && btnZoomInc && lblZoomVal) {
btnZoomDec.onclick = () => {
const cur = config.widgetZoom || 1.0;
const nxt = Math.max(0.6, Math.round((cur - 0.1) * 10) / 10);
config.widgetZoom = nxt;
Settings.save();
lblZoomVal.textContent = `${Math.round(nxt * 100)}%`;
if (window.applyWidgetZoom) window.applyWidgetZoom();
};
btnZoomInc.onclick = () => {
const cur = config.widgetZoom || 1.0;
const nxt = Math.min(1.8, Math.round((cur + 0.1) * 10) / 10);
config.widgetZoom = nxt;
Settings.save();
lblZoomVal.textContent = `${Math.round(nxt * 100)}%`;
if (window.applyWidgetZoom) window.applyWidgetZoom();
};
lblZoomVal.onclick = () => {
config.widgetZoom = 1.0;
Settings.save();
lblZoomVal.textContent = '100%';
if (window.applyWidgetZoom) window.applyWidgetZoom();
};
}
const cbTab = panel.querySelector('#mossad-cb-tab');
if (cbTab) cbTab.onchange = (e) => Settings.set('stopOnTabSwitch', e.target.checked);
const cbBrsr = panel.querySelector('#mossad-cb-brsr');
if (cbBrsr) cbBrsr.onchange = (e) => Settings.set('stopOnBrsrSwitch', e.target.checked);
const cbCheckHist = panel.querySelector('#mossad-cb-check-history');
if (cbCheckHist) {
cbCheckHist.onchange = (e) => {
Settings.set('checkHistory', e.target.checked);
if (e.target.checked && typeof window.mossadLoadHistoryCache === 'function') window.mossadLoadHistoryCache();
try { window.dispatchEvent(new CustomEvent('mossad:check-history-changed')); } catch (_) {}
showToast(e.target.checked ? '✅ Проверка истории (дедупликация): ВКЛ' : '🚫 Проверка истории: ВЫКЛ (качать всё)');
};
}
const cbHfWarn = panel.querySelector('#mossad-cb-hf-warn-unsaved');
if (cbHfWarn) {
cbHfWarn.onchange = (e) => {
Settings.set('hfWarnUnsaved', e.target.checked);
showToast(e.target.checked ? '🛡 Защита нескачанного: ВКЛ' : '⚡ Защита нескачанного: ВЫКЛ (без пауз)');
};
}
const cbUniFS = panel.querySelector('#mossad-cb-universal-fs');
if (cbUniFS) {
cbUniFS.onchange = (e) => {
Settings.set('autoFS', e.target.checked);
Settings.set('pinterestAutoFS', e.target.checked);
};
}
const cbAllowDup = panel.querySelector('#mossad-cb-allow-dup');
if (cbAllowDup) {
cbAllowDup.onchange = (e) => Settings.set('allowDuplicates', e.target.checked);
}
const selDblPos = panel.querySelector('#mossad-sel-dbl-pos');
if (selDblPos) {
selDblPos.onchange = (e) => {
Settings.set('dblPosition', e.target.value);
showToast(`DBL пометка: ${e.target.value === 'middle' ? 'В середине' : 'В конце'}`);
};
}
if (rootDomain === 'grok.com') {
const cbHold = panel.querySelector('#mossad-cb-holdpost');
if (cbHold) {
cbHold.onchange = (e) => {
Settings.set('deleteHoldpost', e.target.checked);
Settings.set('deleteAutoconfirm', e.target.checked);
};
}
panel.querySelectorAll('.mossad-grok-ui-btn').forEach(btn => {
btn.onclick = () => {
if (typeof grokSetUiMode === 'function') {
const m = grokSetUiMode(btn.dataset.mode);
showToast(`🤖 Grok UI: ${m === 'auto' ? `Auto (${grokEffectiveUiMode()})` : m.toUpperCase()}`);
}
};
});
if (typeof grokRefreshUiModeBadges === 'function') grokRefreshUiModeBadges();
}
const btnPanelAcc = panel.querySelector('#mossad-panel-account-btn');
if (btnPanelAcc) {
btnPanelAcc.onclick = () => {
if (typeof mossadOpenAccountPromptModal === 'function') mossadOpenAccountPromptModal({ force: true });
};
}
const inPlW = panel.querySelector('#mossad-in-playlist-w');
if (inPlW) {
inPlW.oninput = debounce((e) => {
const val = Math.max(0, parseInt(e.target.value, 10) || 0);
Settings.set('playlistWidth', val);
if (val > 0) {
localStorage.setItem('mossad_playlist_width', String(val));
} else {
localStorage.removeItem('mossad_playlist_width');
}
const pl = document.getElementById('mossad-playlist-panel');
if (pl) {
pl.style.width = val > 0 ? (val + 'px') : '100%';
}
}, 300);
}
const btnImportDb = panel.querySelector('#mossad-btn-import-db');
const fileDbInput = panel.querySelector('#mossad-file-db');
if (btnImportDb && fileDbInput) {
btnImportDb.onclick = () => fileDbInput.click();
btnImportDb.oncontextmenu = (e) => {
e.preventDefault();
e.stopPropagation();
if (typeof syncHashesWithGitHub === 'function') {
syncHashesWithGitHub();
}
};
fileDbInput.onchange = (e) => {
const file = e.target.files && e.target.files[0];
if (!file) return;
const reader = new FileReader();
reader.onload = async (evt) => {
try {
const data = JSON.parse(evt.target.result);
{
const count = await importDownloadHistory(data);
showToast(`✅ Импортировано ${count} записей в базу хешей!`);
}
} catch (err) {
showToast('❌ Ошибка чтения JSON файла базы', true);
}
};
reader.readAsText(file, 'utf-8');
};
}
panel.querySelector('#mossad-btn-hk').onclick = () => {
openSettingsWindow();
};
const btnRewindBar = panel.querySelector('#mossad-btn-rewind-bar');
if (btnRewindBar) {
btnRewindBar.onclick = () => { if (typeof doRewind === 'function') doRewind(); };
}
const btnWiz = panel.querySelector('#mossad-btn-wiz');
if (btnWiz) {
btnWiz.onclick = () => { if (typeof mossadOpenSiteWizard === 'function') mossadOpenSiteWizard(hostname); };
}
const btnResetCfg = panel.querySelector('#mossad-btn-reset-cfg');
if (btnResetCfg) {
btnResetCfg.onclick = () => {
if (!confirm('Сбросить все настройки и горячие клавиши по умолчанию?')) return;
localStorage.removeItem(STORAGE_KEY);
localStorage.removeItem('mossad_playlist_width');
const pinnedHk = {};
try { getHotkeyPinned().forEach(k => { if (config.hk && config.hk[k]) pinnedHk[k] = JSON.parse(JSON.stringify(config.hk[k])); }); } catch (e) {}
Object.assign(config, JSON.parse(JSON.stringify(DEFAULT_CONFIG)));
try { Object.keys(config.hk).forEach(k => { config.hk[k] = hotkeyDefaultFor(k); }); } catch (e) {}
Object.assign(config.hk, pinnedHk);
const gd = GlobalDefaults.read();
if (gd) Object.assign(config, JSON.parse(JSON.stringify(gd)));
saveConfigToStorage();
location.reload();
};
}
};
container.append(topBar, hudRow, panel);
const targetParent = document.body || document.documentElement;
if (targetParent) {
targetParent.appendChild(container);
} else {
window.addEventListener('DOMContentLoaded', () => {
const b = document.body || document.documentElement;
if (b && !container.isConnected) b.appendChild(container);
});
}
window.mossadSetScriptPaused = function(paused) {
window._mossadPaused = Boolean(paused);
if (window._mossadPaused) {
try { if (typeof slideshowActive !== 'undefined' && slideshowActive && typeof pauseSlideshow === 'function') pauseSlideshow(); } catch (_) {}
}
topBar.style.opacity = window._mossadPaused ? '0.6' : '1';
try { window.dispatchEvent(new CustomEvent('mossad:script-paused-changed', { detail: { paused: window._mossadPaused } })); } catch (_) {}
showToast(window._mossadPaused ? '⏸ Работа MOSSAD приостановлена (Shift + показ меню — возобновить)' : '▶ Работа MOSSAD возобновлена');
};
window.cycleWidgetMenuState = () => {
if (window.widgetState === 'hidden' || window.widgetState === 'bar') {
window.widgetState = 'panel';
} else {
window.widgetState = 'hidden';
}
sessionStorage.setItem(SESSION_STATE_KEY, window.widgetState);
window.updateWidgetUI();
};
window.updateWidgetUI = () => {
const galleryRow = document.getElementById('mossad-gallery-row');
const playlistPanel = document.getElementById('mossad-playlist-panel');
sessionStorage.setItem(SESSION_STATE_KEY, window.widgetState);
if (window.widgetState === 'hidden') {
container.style.display = 'none';
container.style.pointerEvents = 'none';
topBar.style.display = 'none';
panel.style.display = 'none';
panel.style.pointerEvents = 'none';
if (galleryRow) galleryRow.style.display = 'none';
if (playlistPanel) playlistPanel.style.display = 'none';
} else if (window.widgetState === 'bar') {
container.style.display = 'flex';
container.style.pointerEvents = 'none';
topBar.style.display = 'flex';
topBar.style.pointerEvents = 'auto';
panel.style.display = 'none';
panel.style.pointerEvents = 'none';
panel.style.opacity = '0';
if (galleryRow) {
const isRowOpen = sessionStorage.getItem('mossad_gallery_row_visible') === 'true';
galleryRow.style.display = isRowOpen ? 'flex' : 'none';
galleryRow.style.pointerEvents = isRowOpen ? 'auto' : 'none';
}
if (playlistPanel) {
playlistPanel.style.display = 'flex';
playlistPanel.style.pointerEvents = 'auto';
if (typeof grokApplyPlaylistAutoHeight === 'function') grokApplyPlaylistAutoHeight(playlistPanel);
}
btnTogglePanel.style.transform = 'rotate(0deg)';
btnTogglePanel.style.color = '#9ca3af';
} else if (window.widgetState === 'panel') {
container.style.display = 'flex';
container.style.pointerEvents = 'none';
topBar.style.display = 'flex';
topBar.style.pointerEvents = 'auto';
if (galleryRow) {
const isRowOpen = sessionStorage.getItem('mossad_gallery_row_visible') === 'true';
galleryRow.style.display = isRowOpen ? 'flex' : 'none';
galleryRow.style.pointerEvents = isRowOpen ? 'auto' : 'none';
}
if (playlistPanel) {
playlistPanel.style.display = 'flex';
playlistPanel.style.pointerEvents = 'auto';
if (typeof grokApplyPlaylistAutoHeight === 'function') grokApplyPlaylistAutoHeight(playlistPanel);
}
renderPanel();
panel.style.display = 'flex';
panel.style.pointerEvents = 'auto';
panel.style.opacity = '1';
panel.style.transform = 'translateY(0)';
btnTogglePanel.style.transform = 'rotate(180deg)';
btnTogglePanel.style.color = '#3b82f6';
}
const isAnyActive = !!(slideshowActive || window._mossadGalleryActive);
if (isAnyActive) {
btnStart.textContent = '❚❚';
btnStart.title = 'Пауза слайдшоу (Insert)';
btnStart.style.background = '#3b82f6';
btnStart.style.color = '#ffffff';
btnStart.style.boxShadow = '0 0 10px rgba(59,130,246,0.6)';
} else {
btnStart.textContent = '▶';
btnStart.title = 'Старт слайдшоу (Insert)';
btnStart.style.background = '#1f2937';
btnStart.style.color = '#e5e7eb';
btnStart.style.boxShadow = 'none';
}
if (typeof updateLoopSingleBtn === 'function') updateLoopSingleBtn();
if (typeof window.updateSlideshowHud === 'function') {
window.updateSlideshowHud();
}
};
window.updateWidgetUI();
const isInsideMossad = (el) => !!(el && el.closest && el.closest('[id^="mossad-"]'));
let _pointerDownInside = false;
document.addEventListener('pointerdown', (e) => {
_pointerDownInside = isInsideMossad(e.target);
}, true);
document.addEventListener('click', (e) => {
const downInside = _pointerDownInside;
_pointerDownInside = false;
if (!e.isTrusted || config.closePanelOnOutsideClick === false) return;
if (window.widgetState !== 'panel') return;
if (downInside || isInsideMossad(e.target)) return;
if (document.getElementById('mossad-hk-modal')) return;
window.widgetState = 'bar';
window.updateWidgetUI();
}, true);
window.addEventListener('keydown', (e) => {
if (window._mossadPaused) return;
if (window.widgetState !== 'panel' || panel.style.display === 'none') return;
if (document.getElementById('mossad-hk-modal')) return;
const fnTpl = panel.querySelector('#mossad-in-fn-tpl');
if (e.key === 'F2' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
e.preventDefault();
e.stopPropagation();
if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
if (fnTpl && document.activeElement === fnTpl) {
const hb = panel.querySelector('.mossad-tpl-help-btn');
if (hb) hb.click();
} else if (fnTpl) {
fnTpl.focus();
fnTpl.select();
}
return;
}
const ae = document.activeElement;
if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
if (e.ctrlKey || e.altKey || e.metaKey) return;
const consume = () => {
e.preventDefault();
e.stopPropagation();
if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
};
const arrowDirMap = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
if (arrowDirMap[e.key]) {
const dirBtn = panel.querySelector(`.mossad-dpad[data-dir="${arrowDirMap[e.key]}"]`);
if (dirBtn) {
consume();
dirBtn.click();
}
return;
}
const code = e.code || '';
const cycleSelect = (selEl) => {
if (!selEl || !selEl.options || !selEl.options.length) return false;
const opts = Array.from(selEl.options).filter(o => !o.disabled);
if (!opts.length) return false;
const curIdx = opts.findIndex(o => o.value === selEl.value);
const next = opts[(curIdx + 1) % opts.length];
selEl.value = next.value;
selEl.dispatchEvent(new Event('change', { bubbles: true }));
return true;
};
const cycleNumberInput = (inp, seq) => {
if (!inp) return false;
const cur = parseInt(inp.value, 10);
const idx = seq.indexOf(cur);
const nextVal = idx !== -1 ? seq[(idx + 1) % seq.length] : seq[0];
inp.value = String(nextVal);
inp.dispatchEvent(new Event('input', { bubbles: true }));
inp.dispatchEvent(new Event('change', { bubbles: true }));
return true;
};
if (code === 'Equal' || code === 'NumpadAdd' || e.key === '+') {
const b = panel.querySelector('#mossad-btn-zoom-inc');
if (b) { consume(); b.click(); }
return;
}
if (code === 'Minus' || code === 'NumpadSubtract' || e.key === '-') {
const b = panel.querySelector('#mossad-btn-zoom-dec');
if (b) { consume(); b.click(); }
return;
}
if (code === 'Digit1' || code === 'Numpad1') {
if (cycleNumberInput(panel.querySelector('#mossad-in-loops'), [1, 2, 3, 4, 5])) consume();
return;
}
if (code === 'Digit2' || code === 'Numpad2') {
if (cycleNumberInput(panel.querySelector('#mossad-in-pdelay'), [1, 3, 5, 7, 9, 11, 13, 15])) consume();
return;
}
if (code === 'Digit3' || code === 'Numpad3') {
if (cycleNumberInput(panel.querySelector('#mossad-in-vdelay'), [1, 3, 5, 7, 9, 11, 13, 15])) consume();
return;
}
const clickMap = {
KeyR: '#mossad-dpad-loop',
KeyP: '#mossad-btn-dl-photo',
KeyV: '#mossad-btn-dl-video',
KeyG: '#mossad-cb-check-history',
KeyL: '#mossad-cb-allow-dup',
KeyT: '#mossad-cb-tab',
KeyB: '#mossad-cb-brsr',
KeyF: '#mossad-cb-universal-fs',
KeyH: '#mossad-cb-holdpost',
KeyM: '#mossad-btn-wiz'
};
if (clickMap[code]) {
const target = panel.querySelector(clickMap[code]);
if (target) { consume(); target.click(); }
return;
}
if (code === 'KeyK') {
if (cycleSelect(panel.querySelector('#mossad-sel-pd'))) consume();
return;
}
if (code === 'KeyD') {
if (cycleSelect(panel.querySelector('#mossad-sel-dbl-pos'))) consume();
return;
}
if (code === 'KeyU') {
const btns = Array.from(panel.querySelectorAll('.mossad-grok-ui-btn'));
if (btns.length) {
const order = ['auto', 'old', 'new'];
const curMode = (typeof config !== 'undefined' && config.grokUiMode) || 'auto';
const nextMode = order[(order.indexOf(curMode) + 1) % order.length];
const target = btns.find(b => b.dataset.mode === nextMode);
if (target) { consume(); target.click(); }
}
return;
}
}, true);
setInterval(() => {
if (window.widgetState === 'hidden') return;
const tracked = (slideshowActive && currentVideoNode && currentVideoNode.isConnected) ? currentVideoNode : null;
const video = tracked || getActiveVideo();
if (slideshowActive) {
timerEl.style.color = '#3b82f6';
if (isCountingDown) {
timerEl.textContent = countdownSeconds + 'с';
} else if (video && !isNaN(video.duration)) {
const loopsTxt = (tracked && config.videoLoops > 1) ? ` ↺${Math.min(currentLoopCount + 1, config.videoLoops)}/${config.videoLoops}` : '';
timerEl.textContent = `${formatTime(video.currentTime)}/${formatTime(video.duration)}${loopsTxt}`;
} else {
timerEl.textContent = '⏳...';
}
} else {
if (video && !isNaN(video.duration)) {
timerEl.textContent = `${formatTime(video.currentTime)}/${formatTime(video.duration)}`;
} else {
timerEl.textContent = '--:--';
}
timerEl.style.color = '#9ca3af';
if (video && !window._mossadGalleryActive && typeof mossadSyncVideoLoopState === 'function') {
mossadSyncVideoLoopState(video);
}
}
}, 500);
}
function safeInitWidget() {
try {
initWidget();
} catch (err) {
console.error('[MOSSAD] initWidget error:', err);
}
try {
initGrokGalleryBar();
} catch (err) {
console.error('[MOSSAD] initGrokGalleryBar error:', err);
}
try {
grokGallerySlideshowTick();
} catch (err) {
console.error('[MOSSAD] grokGallerySlideshowTick error:', err);
}
}
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', safeInitWidget);
} else {
safeInitWidget();
}

// ── src/ui/watch-pill.js ──
(() => {
let _pillEl = null;
let _toggleBtn = null;
let _statusEl = null;
let _folderBtn = null;
let _tagBtn = null;
let _infoCardEl = null;
let _editPopoverEl = null;
let _editMode = null;
let _lastHref = '';
let _lastMediaUrl = '';
let _checkToken = 0;
let _currentState = 'off';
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
const active = isCheckHistoryEnabled() && !isPillsHidden() && !window._mossadPaused;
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
function syncSessionButtons() {
if (!_folderBtn || !_tagBtn) return;
const show = Boolean(_matchedPrefix && _currentState === 'new');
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
_statusEl.innerHTML = '<span style="color:#fbbf24; font-weight:700; font-size:12px;" title="Вычисляется хэш...">?</span>';
_statusEl.style.cursor = 'default';
_infoCardEl.style.display = 'none';
} else if (_currentState === 'downloaded') {
_statusEl.innerHTML = '<span style="color:#10b981; font-weight:800; font-size:14px; line-height:1;" title="Уже скачивался (клик — дата и имя файла)">✓</span>';
_statusEl.style.cursor = 'pointer';
if (_infoOpen && _currentRecord) {
const dt = _currentRecord.date || 'дата неизвестна';
const fn = _currentRecord.path || _currentRecord.filename || 'unknown';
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
const dlLbl = (typeof LH === 'function' ? LH('watchDownload') : '') || '↓ Download';
_statusEl.innerHTML = `<span style="background:linear-gradient(135deg,#2563eb,#0ea5e9); color:#ffffff; font-weight:700; font-size:11px; padding:2px 7px; border-radius:9999px; box-shadow:0 0 8px rgba(37,99,235,0.55); display:inline-flex; align-items:center; gap:3px;" title="${delTitle}">${dlLbl}</span>`;
_statusEl.style.cursor = 'pointer';
}
syncSessionButtons();
}
async function evaluateWatchState(force = false) {
if (typeof mossadMatchWatchPrefix !== 'function') return;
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
if (document.body) mountWatchPill();
else document.addEventListener('DOMContentLoaded', mountWatchPill, { once: true });
})();

// ── src/ui/todos.js ──
const TODOS_GM_KEY = 'mossad_todos';
const TODO_IMG_PREFIX = 'mossad_todo_img_';
const TODO_IMG_MAX_SIDE = 1280;
const TODO_IMG_JPEG_Q = 0.8;
const TODO_PNG_KEEP_BYTES = 150 * 1024;
const TODO_WARN_BYTES = 20 * 1024 * 1024;
const TODO_DRAFT_KEY = 'mossad_todo_draft';
const TODO_SAVE_MS = 400;
function todoReadDraft() {
let raw = null;
try { if (typeof GM_getValue === 'function') raw = GM_getValue(TODO_DRAFT_KEY, null); } catch (e) {}
try {
const d = typeof raw === 'string' ? JSON.parse(raw) : raw;
if (!d || typeof d !== 'object') return null;
return { text: typeof d.text === 'string' ? d.text : '', imgs: Array.isArray(d.imgs) ? d.imgs.filter(i => i && i.id).map(i => ({ id: String(i.id), bytes: Number(i.bytes) || 0, w: Number(i.w) || 0, h: Number(i.h) || 0 })) : [] };
} catch (e) { return null; }
}
function todoWriteDraft(d) {
try {
if (typeof GM_setValue !== 'function') return;
if (!d || (!d.text && !(d.imgs && d.imgs.length))) { if (typeof GM_deleteValue === 'function') GM_deleteValue(TODO_DRAFT_KEY); else GM_setValue(TODO_DRAFT_KEY, ''); return; }
GM_setValue(TODO_DRAFT_KEY, JSON.stringify({ text: d.text || '', imgs: (d.imgs || []).map(i => ({ id: i.id, bytes: i.bytes, w: i.w, h: i.h })), ts: Date.now() }));
} catch (e) {}
}
function todoNewId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function todoReadList() {
let raw = null;
try { if (typeof GM_getValue === 'function') raw = GM_getValue(TODOS_GM_KEY, null); } catch (e) {}
try {
const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
if (!Array.isArray(arr)) return [];
return arr.filter(t => t && typeof t === 'object' && t.id).map(t => ({
id: String(t.id), text: typeof t.text === 'string' ? t.text : '', done: !!t.done, ts: Number(t.ts) || 0,
imgs: Array.isArray(t.imgs) ? t.imgs.filter(i => i && i.id).map(i => ({ id: String(i.id), bytes: Number(i.bytes) || 0, w: Number(i.w) || 0, h: Number(i.h) || 0 })) : [],
sent: (t.sent && Number(t.sent.n)) ? { n: Number(t.sent.n), url: String(t.sent.url || ''), ts: Number(t.sent.ts) || 0 } : null,
}));
} catch (e) { return []; }
}
function todoWriteList(list) {
try { if (typeof GM_setValue === 'function') GM_setValue(TODOS_GM_KEY, JSON.stringify(list)); } catch (e) { return false; }
return true;
}
function todoReadImg(imgId) {
try { if (typeof GM_getValue === 'function') { const v = GM_getValue(TODO_IMG_PREFIX + imgId, ''); return typeof v === 'string' ? v : ''; } } catch (e) {}
return '';
}
function todoWriteImg(imgId, dataUrl) {
try { if (typeof GM_setValue === 'function') { GM_setValue(TODO_IMG_PREFIX + imgId, dataUrl); return true; } } catch (e) {}
return false;
}
function todoDeleteImg(imgId) {
try {
if (typeof GM_deleteValue === 'function') GM_deleteValue(TODO_IMG_PREFIX + imgId);
else if (typeof GM_setValue === 'function') GM_setValue(TODO_IMG_PREFIX + imgId, '');
} catch (e) {}
}
function todoTotalBytes(list) {
return (list || todoReadList()).reduce((s, t) => s + t.imgs.reduce((a, i) => a + i.bytes, 0) + (t.text || '').length, 0);
}
function todoFmtMb(b) { return (b / 1048576).toFixed(b < 10485760 ? 2 : 1) + ' МБ'; }
function _todoReadAsDataUrl(blob) {
return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result || '')); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
}
function _todoDecode(blob) {
if (typeof createImageBitmap === 'function') return createImageBitmap(blob);
return new Promise((res, rej) => {
const url = URL.createObjectURL(blob);
const img = new Image();
img.onload = () => { res(img); setTimeout(() => URL.revokeObjectURL(url), 0); };
img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('decode')); };
img.src = url;
});
}
async function mossadDownscaleImage(blob) {
if (!blob || !/^image\//.test(blob.type || '')) throw new Error('not an image');
const src = await _todoDecode(blob);
const w0 = src.width || src.naturalWidth || 0, h0 = src.height || src.naturalHeight || 0;
if (!w0 || !h0) { try { src.close && src.close(); } catch (e) {} throw new Error('empty image'); }
const k = Math.min(1, TODO_IMG_MAX_SIDE / Math.max(w0, h0));
const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
let dataUrl;
if (blob.type === 'image/png' && k === 1 && blob.size <= TODO_PNG_KEEP_BYTES) {
dataUrl = await _todoReadAsDataUrl(blob);
} else {
const c = document.createElement('canvas');
c.width = w; c.height = h;
const ctx = c.getContext('2d');
if (!ctx) { try { src.close && src.close(); } catch (e) {} throw new Error('canvas unavailable'); }
ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
ctx.drawImage(src, 0, 0, w, h);
dataUrl = c.toDataURL('image/jpeg', TODO_IMG_JPEG_Q);
c.width = c.height = 0;
}
try { src.close && src.close(); } catch (e) {}
return { dataUrl, bytes: dataUrl.length, w, h };
}
function mossadTodosAsText(list) {
const open = (list || todoReadList()).filter(t => !t.done && (t.text.trim() || t.imgs.length));
if (!open.length) return '';
return open.map((t, i) => {
const body = t.text.trim().replace(/\n/g, '\n   ');
const ph = t.imgs.length ? ` [фото: ${t.imgs.length}]` : '';
return `${i + 1}. ${body || '(без текста)'}${ph}`;
}).join('\n');
}
function mossadTodosAsHtml(list) {
const L0 = list || todoReadList();
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const items = L0.map((t, i) => {
const imgs = t.imgs.map(im => { const u = todoReadImg(im.id); return u ? `<a href="${u}" target="_blank"><img src="${u}" style="max-width:100%;max-height:420px;margin:4px 6px 0 0;border:1px solid #ccc;"></a>` : ''; }).join('');
return `<li style="margin:0 0 14px;${t.done ? 'color:#888;' : ''}"><div style="white-space:pre-wrap;">${t.done ? '✔ ' : ''}${esc(t.text || '(без текста)')}</div>${imgs ? `<div>${imgs}</div>` : ''}</li>`;
}).join('\n');
return `<!doctype html><html><head><meta charset="utf-8"><title>MOSSAD — тудушки ${new Date().toISOString().slice(0, 10)}</title></head>` +
`<body style="font-family:system-ui,sans-serif;max-width:960px;margin:20px auto;padding:0 12px;">` +
`<h2>MOSSAD — тудушки (${L0.filter(t => !t.done).length} открыто, ${L0.length} всего)</h2><ol>\n${items}\n</ol></body></html>`;
}
function _todoCopyText(text) {
try {
if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true, () => false);
} catch (e) {}
try {
const ta = document.createElement('textarea');
ta.value = text; ta.style.cssText = 'position:fixed;left:-9999px;';
document.body.appendChild(ta); ta.select();
const ok = document.execCommand && document.execCommand('copy');
ta.remove();
return Promise.resolve(!!ok);
} catch (e) { return Promise.resolve(false); }
}
function mossadTodoOpenOverlay(dataUrl) {
if (!dataUrl) return;
const ov = document.createElement('div');
ov.id = 'mossad-todo-overlay';
ov.style.cssText = 'position:fixed;inset:0;z-index:10000000;background:rgba(0,0,0,0.88);display:flex;align-items:center;justify-content:center;cursor:zoom-out;';
const img = document.createElement('img');
img.src = dataUrl;
img.style.cssText = 'max-width:96vw;max-height:96vh;box-shadow:0 10px 40px rgba(0,0,0,0.8);';
ov.appendChild(img);
const close = (e) => { if (e) { e.stopPropagation(); } document.removeEventListener('keydown', onKey, true); ov.remove(); };
const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
ov.addEventListener('click', close);
document.addEventListener('keydown', onKey, true);
document.body.appendChild(ov);
return ov;
}
const TODO_GH_OWNER = 'eldmans';
const TODO_GH_REPO = 'tm-scripts';
const TODO_GH_BRANCH = 'todo-assets';
const TODO_GH_LABEL = 'mossad-todo';
function todoGh(token, method, path, body) {
return new Promise((resolve) => {
if (typeof GM_xmlhttpRequest !== 'function') { resolve({ status: 0, json: null, headers: '' }); return; }
GM_xmlhttpRequest({
method,
url: `https://api.github.com${path}`,
headers: Object.assign({ 'Authorization': `token ${token}`, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body ? { 'Content-Type': 'application/json' } : {}),
data: body ? JSON.stringify(body) : undefined,
onload: (res) => { let json = null; try { json = JSON.parse(res.responseText || 'null'); } catch (e) {} resolve({ status: res.status, json, headers: res.responseHeaders || '' }); },
onerror: () => resolve({ status: 0, json: null, headers: '' }),
ontimeout: () => resolve({ status: 0, json: null, headers: '' }),
});
});
}
function todoGhError(step, r) {
const need = (/x-accepted-github-permissions:\s*([^\r\n]+)/i.exec(r.headers || '') || [])[1];
const msg = (r.json && r.json.message) ? r.json.message : '';
if (r.status === 0) return `${step}: нет связи с api.github.com`;
if (r.status === 401) return `${step}: токен недействителен (401) — обновите его в «⚙ Общие»`;
if (r.status === 403) return `${step}: нет прав (403)${need ? ' — нужно: ' + need : ''}. Fine-grained токен: Contents и Issues — Read and write для ${TODO_GH_OWNER}/${TODO_GH_REPO}${/rate limit/i.test(msg) ? ' (или превышен лимит запросов)' : ''}`;
if (r.status === 404) return `${step}: не найдено (404) — токену не открыт репозиторий ${TODO_GH_OWNER}/${TODO_GH_REPO} (fine-grained: добавьте его в Repository access)`;
if (r.status === 422) return `${step}: отклонено (422) ${msg}`;
return `${step}: HTTP ${r.status} ${msg}`;
}
function _todoB64ofDataUrl(u) { const i = String(u).indexOf(','); return i >= 0 ? String(u).slice(i + 1) : ''; }
function _todoExtOfDataUrl(u) { const m = /^data:image\/(png|jpeg|jpg|gif|webp)/i.exec(String(u)); return m ? (m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase()) : 'jpg'; }
async function mossadSendTodosToGitHub(onProgress) {
const token = (config && config.githubToken) || (typeof GM_getValue === 'function' ? GM_getValue('mossad_github_token', '') : '');
if (!token) return { ok: false, error: 'Нет GitHub-токена — укажите его во вкладке «⚙ Общие»' };
const list = todoReadList();
const open = list.filter(t => !t.done && !t.sent && (t.text.trim() || t.imgs.length));
if (!open.length) return { ok: false, error: 'Нет открытых неотправленных задач' };
const repo = `/repos/${TODO_GH_OWNER}/${TODO_GH_REPO}`;
const date = new Date().toISOString().slice(0, 10);
const say = (m) => { try { onProgress && onProgress(m); } catch (e) {} };
const imgLinks = {};
const withImgs = open.filter(t => t.imgs.length);
if (withImgs.length) {
say('ветка для фото…');
let ref = await todoGh(token, 'GET', `${repo}/git/ref/heads/${TODO_GH_BRANCH}`);
if (ref.status === 404) {
const info = await todoGh(token, 'GET', repo);
if (info.status !== 200) return { ok: false, error: todoGhError('Репозиторий', info) };
const def = (info.json && info.json.default_branch) || 'main';
const base = await todoGh(token, 'GET', `${repo}/git/ref/heads/${def}`);
if (base.status !== 200) return { ok: false, error: todoGhError('Ветка по умолчанию', base) };
ref = await todoGh(token, 'POST', `${repo}/git/refs`, { ref: `refs/heads/${TODO_GH_BRANCH}`, sha: base.json.object.sha });
if (ref.status !== 201) return { ok: false, error: todoGhError(`Создание ветки ${TODO_GH_BRANCH}`, ref) };
} else if (ref.status !== 200) {
return { ok: false, error: todoGhError(`Ветка ${TODO_GH_BRANCH}`, ref) };
}
let done = 0;
const total = withImgs.reduce((a, t) => a + t.imgs.length, 0);
for (const t of withImgs) {
imgLinks[t.id] = [];
for (let n = 0; n < t.imgs.length; n++) {
const u = todoReadImg(t.imgs[n].id);
if (!u) continue;
const path = `todo/${date}/${t.id}-${n + 1}.${_todoExtOfDataUrl(u)}`;
say(`фото ${++done}/${total}…`);
const put = await todoGh(token, 'PUT', `${repo}/contents/${path}`, { message: `todo: ${path}`, content: _todoB64ofDataUrl(u), branch: TODO_GH_BRANCH });
if (put.status !== 201 && put.status !== 200) {
if (put.status !== 422) return { ok: false, error: todoGhError('Загрузка фото', put) };
}
imgLinks[t.id].push(`https://raw.githubusercontent.com/${TODO_GH_OWNER}/${TODO_GH_REPO}/${TODO_GH_BRANCH}/${path}`);
}
}
}
say('метка…');
const lab = await todoGh(token, 'POST', `${repo}/labels`, { name: TODO_GH_LABEL, color: 'f59e0b', description: 'Задачи из MOSSAD (вкладка «Тудушки»)' });
const labelOk = lab.status === 201 || lab.status === 422;
const body = open.map((t, i) => {
const text = (t.text.trim() || '(без текста)').replace(/\n/g, '\n   ');
const pics = (imgLinks[t.id] || []).map((u, k) => `   ![${i + 1}.${k + 1}](${u})`).join('\n');
return `${i + 1}. ${text}${pics ? '\n' + pics : ''}`;
}).join('\n') + `\n\n— отправлено из MOSSAD v${SCRIPT_VERSION}`;
say('issue…');
let iss = await todoGh(token, 'POST', `${repo}/issues`, Object.assign({ title: `2DO ${date}`, body }, labelOk ? { labels: [TODO_GH_LABEL] } : {}));
if ((iss.status === 403 || iss.status === 422) && labelOk) {
iss = await todoGh(token, 'POST', `${repo}/issues`, { title: `2DO ${date}`, body });
}
if (iss.status !== 201 || !iss.json || !iss.json.number) return { ok: false, error: todoGhError('Создание issue', iss) };
const sent = { n: iss.json.number, url: iss.json.html_url || '', ts: Date.now() };
const ids = new Set(open.map(t => t.id));
const fresh = todoReadList();
fresh.forEach(t => { if (ids.has(t.id)) t.sent = sent; });
todoWriteList(fresh);
return { ok: true, issue: sent, count: open.length };
}
function initTodosTab(modal) {
const pane = modal.querySelector('[data-pane="todos"]');
if (!pane) return;
if (pane.dataset.built) {
if (typeof modal._mossadTodosFlush === 'function') modal._mossadTodosFlush();
if (typeof modal._mossadRenderTodos === 'function') modal._mossadRenderTodos();
return;
}
pane.dataset.built = '1';
const btnCss = 'background:#374151;border:1px solid #4b5563;padding:5px 9px;border-radius:6px;color:#e5e7eb;cursor:pointer;font-weight:bold;font-size:11px;';
const inputCss = 'background:#111827;border:1px solid #374151;border-radius:6px;color:#e5e7eb;padding:5px 8px;font-size:12px;font-family:inherit;';
pane.innerHTML = `
            <div id="mossad-todo-new" class="mossad-todo-drop" style="display:flex;flex-direction:column;gap:4px;background:#1f2937;border:1px dashed #374151;border-radius:6px;padding:6px;">
              <textarea id="mossad-todo-new-text" rows="2" placeholder="Новая задача… (Ctrl+V — вставить фото, можно перетащить файл)" style="${inputCss}resize:vertical;"></textarea>
              <div style="display:flex;gap:6px;align-items:center;">
                <div class="mossad-todo-thumbs" style="display:flex;gap:4px;flex-wrap:wrap;flex:1;"></div>
                <button class="mossad-todo-attach" title="Прикрепить фото" style="${btnCss}" data-mossad-label="todoAttach">${LH('todoAttach')}</button>
                <button id="mossad-todo-add" style="${btnCss}background:#065f46;border-color:#10b981;" data-mossad-label="todoAdd">${LH('todoAdd')}</button>
              </div>
            </div>
            <div id="mossad-todo-list" style="display:flex;flex-direction:column;gap:6px;overflow-y:auto;max-height:calc(85vh - 330px);padding-right:4px;position:relative;"></div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
              <button id="mossad-todo-copy" style="${btnCss}" title="Открытые задачи — нумерованным текстом в буфер обмена" data-mossad-label="todoCopy">${LH('todoCopy')}</button>
              <button id="mossad-todo-gh" style="${btnCss}background:#1e3a8a;border-color:#3b82f6;" title="Открытые неотправленные задачи → одно issue в ${TODO_GH_OWNER}/${TODO_GH_REPO} (фото — в ветку ${TODO_GH_BRANCH}). Нужен GitHub-токен (вкладка «⚙ Общие»)" data-mossad-label="todoGitHub">${LH('todoGitHub')}</button>
              <button id="mossad-todo-export" style="${btnCss}" title="Один HTML-файл: все задачи и фото внутри" data-mossad-label="todoExport">${LH('todoExport')}</button>
              <button id="mossad-todo-clear-done" style="${btnCss}color:#f87171;" data-mossad-label="todoClearDone">${LH('todoClearDone')}</button>
              <span id="mossad-todo-size" style="font-size:11px;color:#9ca3af;margin-left:auto;"></span>
            </div>
            <input id="mossad-todo-file" type="file" accept="image/*" multiple style="display:none;">`;
const listEl = pane.querySelector('#mossad-todo-list');
const newBox = pane.querySelector('#mossad-todo-new');
const newText = pane.querySelector('#mossad-todo-new-text');
const fileIn = pane.querySelector('#mossad-todo-file');
const sizeEl = pane.querySelector('#mossad-todo-size');
let pendingImgs = [];
let attachTarget = null;
let editingId = null;
const draft0 = todoReadDraft();
if (draft0) {
newText.value = draft0.text;
draft0.imgs.forEach(i => { const u = todoReadImg(i.id); if (u) pendingImgs.push(Object.assign({}, i, { dataUrl: u })); });
}
let draftTimer = null;
const saveDraftNow = () => { if (draftTimer) { clearTimeout(draftTimer); draftTimer = null; } todoWriteDraft({ text: newText.value, imgs: pendingImgs }); };
const saveDraftSoon = () => { if (draftTimer) clearTimeout(draftTimer); draftTimer = setTimeout(saveDraftNow, TODO_SAVE_MS); };
const rowTimers = {};
const saveRowNow = (todoId, value) => {
if (rowTimers[todoId]) { clearTimeout(rowTimers[todoId]); delete rowTimers[todoId]; }
mutate(list => { const it = list.find(x => x.id === todoId); if (it && it.text !== value) it.text = value; });
};
const updateSize = (list) => {
const b = todoTotalBytes(list) + pendingImgs.reduce((a, i) => a + i.bytes, 0);
sizeEl.textContent = `Хранилище: ${todoFmtMb(b)}` + (b > TODO_WARN_BYTES ? ' ⚠️ больше 20 МБ — удалите лишние фото' : '');
sizeEl.style.color = b > TODO_WARN_BYTES ? '#fbbf24' : '#9ca3af';
return b;
};
const mkThumb = (imgId, dataUrl, removable) => {
const wrap = document.createElement('span');
wrap.className = 'mossad-todo-thumb';
wrap.dataset.img = imgId;
wrap.style.cssText = 'position:relative;display:inline-block;width:64px;height:64px;border-radius:4px;overflow:hidden;border:1px solid #374151;background:#111827;cursor:zoom-in;flex:none;';
const img = document.createElement('img');
img.loading = 'lazy';
img.decoding = 'async';
img.src = dataUrl;
img.style.cssText = 'width:64px;height:64px;object-fit:cover;display:block;';
wrap.appendChild(img);
if (removable) {
const x = document.createElement('button');
x.className = 'mossad-todo-img-del';
x.title = 'Убрать фото';
x.textContent = '×';
x.style.cssText = 'position:absolute;top:0;right:0;background:rgba(0,0,0,0.65);border:none;color:#f87171;font-size:12px;line-height:1;padding:1px 4px;cursor:pointer;';
wrap.appendChild(x);
}
return wrap;
};
const renderPending = () => {
const box = newBox.querySelector('.mossad-todo-thumbs');
box.innerHTML = '';
pendingImgs.forEach(p => box.appendChild(mkThumb(p.id, p.dataUrl, true)));
};
const renderRow = (t) => {
const row = document.createElement('div');
row.className = 'mossad-todo-item mossad-todo-drop';
row.dataset.todo = t.id;
row.style.cssText = `display:flex;gap:6px;align-items:flex-start;background:#1f2937;border:1px solid #374151;border-radius:6px;padding:6px;box-sizing:border-box;${t.done ? 'opacity:0.55;' : ''}`;
row.innerHTML = `
                <span class="mossad-todo-handle" title="Перетащите, чтобы изменить порядок" style="cursor:grab;user-select:none;touch-action:none;color:#6b7280;padding:2px 2px 0;font-size:13px;line-height:1;">⋮⋮</span>
                <input type="checkbox" class="mossad-todo-done" ${t.done ? 'checked' : ''} title="Выполнено" style="margin-top:4px;cursor:pointer;accent-color:#10b981;">
                <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
                  <textarea class="mossad-todo-text" rows="${Math.min(6, Math.max(1, (t.text.match(/\n/g) || []).length + 1))}" style="${inputCss}resize:vertical;${t.done ? 'text-decoration:line-through;' : ''}"></textarea>
                  <div class="mossad-todo-thumbs" style="display:flex;gap:4px;flex-wrap:wrap;"></div>
                  <button class="mossad-todo-imgs-badge" title="Фото этой задачи — показать" style="display:${t.imgs.length ? 'inline-block' : 'none'};align-self:flex-start;background:#111827;border:1px solid #374151;border-radius:4px;color:#9ca3af;font-size:10px;padding:1px 6px;cursor:pointer;">🖼 ${t.imgs.length}</button>
                  ${t.sent ? `<a class="mossad-todo-sent" href="${String(t.sent.url).replace(/"/g, '&quot;')}" target="_blank" rel="noopener" title="Отправлено на GitHub ${new Date(t.sent.ts).toLocaleString()}" style="align-self:flex-start;font-size:10px;color:#93c5fd;background:#1e3a8a;border-radius:4px;padding:1px 6px;text-decoration:none;">📤 #${t.sent.n}</a>` : ''}
                </div>
                <button class="mossad-todo-attach" title="Прикрепить фото" style="background:transparent;border:none;cursor:pointer;font-size:13px;padding:2px;" data-mossad-label="todoAttach">${LH('todoAttach')}</button>
                <button class="mossad-todo-del" title="Удалить задачу" style="background:transparent;border:none;cursor:pointer;font-size:13px;padding:2px;color:#f87171;" data-mossad-label="todoDelete">${LH('todoDelete')}</button>`;
row.querySelector('.mossad-todo-text').value = t.text;
if (t.id === editingId) fillThumbs(row, t);
return row;
};
function fillThumbs(row, t) {
const thumbs = row.querySelector('.mossad-todo-thumbs');
thumbs.innerHTML = '';
const it = t || todoReadList().find(x => x.id === row.dataset.todo);
if (it) it.imgs.forEach(im => { const u = todoReadImg(im.id); if (u) thumbs.appendChild(mkThumb(im.id, u, true)); });
row.classList.add('mossad-todo-editing');
const b = row.querySelector('.mossad-todo-imgs-badge'); if (b) b.style.display = 'none';
}
function foldThumbs(row) {
const thumbs = row.querySelector('.mossad-todo-thumbs');
const n = thumbs.querySelectorAll('.mossad-todo-thumb').length;
thumbs.innerHTML = '';
row.classList.remove('mossad-todo-editing');
const it = todoReadList().find(x => x.id === row.dataset.todo);
const cnt = it ? it.imgs.length : n;
const b = row.querySelector('.mossad-todo-imgs-badge');
if (b) { b.textContent = `🖼 ${cnt}`; b.style.display = cnt ? 'inline-block' : 'none'; }
}
function setEditing(todoId, force) {
const row = todoId ? listEl.querySelector(`[data-todo="${todoId}"]`) : null;
const isDone = row && row.querySelector('.mossad-todo-done') && row.querySelector('.mossad-todo-done').checked;
if (row && isDone && !force) todoId = null;
if (editingId && editingId !== todoId) { const prev = listEl.querySelector(`[data-todo="${editingId}"]`); if (prev) foldThumbs(prev); }
if (todoId && (editingId !== todoId || force)) fillThumbs(listEl.querySelector(`[data-todo="${todoId}"]`));
editingId = todoId || null;
}
modal._mossadTodoSetEditing = setEditing;
function renderTodos() {
const list = todoReadList();
listEl.innerHTML = '';
if (!list.length) listEl.innerHTML = '<div style="font-size:12px;color:#6b7280;padding:6px;">Задач пока нет.</div>';
list.forEach(t => listEl.appendChild(renderRow(t)));
updateSize(list);
}
modal._mossadRenderTodos = renderTodos;
const mutate = (fn) => { const list = todoReadList(); const r = fn(list); todoWriteList(list); updateSize(list); return r; };
const addImages = async (files, todoId) => {
const imgs = Array.from(files || []).filter(f => f && /^image\//.test(f.type || ''));
if (!imgs.length) return 0;
let n = 0;
for (const f of imgs) {
let r;
try { r = await mossadDownscaleImage(f); } catch (e) { showToast('⚠️ Не удалось обработать фото', true); continue; }
const id = todoNewId();
if (todoId) {
if (!todoWriteImg(id, r.dataUrl)) { showToast('❌ GM-хранилище недоступно', true); return n; }
mutate(list => { const t = list.find(x => x.id === todoId); if (t) t.imgs.push({ id, bytes: r.bytes, w: r.w, h: r.h }); });
setEditing(todoId, true);
} else {
todoWriteImg(id, r.dataUrl);
pendingImgs.push({ id, bytes: r.bytes, w: r.w, h: r.h, dataUrl: r.dataUrl });
renderPending();
saveDraftNow();
}
n++;
}
const total = updateSize();
if (total > TODO_WARN_BYTES) showToast(`⚠️ Тудушки занимают ${todoFmtMb(total)} (больше 20 МБ)`, true);
return n;
};
modal._mossadTodoAddImages = addImages;
const targetOf = (el) => {
const row = el && el.closest ? el.closest('[data-todo]') : null;
return row ? row.dataset.todo : null;
};
pane.addEventListener('paste', (e) => {
const files = Array.from((e.clipboardData && e.clipboardData.files) || []);
if (!files.some(f => /^image\//.test(f.type || ''))) return;
e.preventDefault();
addImages(files, targetOf(e.target));
});
pane.addEventListener('dragover', (e) => {
if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return;
e.preventDefault();
});
pane.addEventListener('drop', (e) => {
const files = e.dataTransfer && e.dataTransfer.files;
if (!files || !files.length) return;
e.preventDefault();
addImages(files, targetOf(e.target));
});
fileIn.addEventListener('change', () => { const files = Array.from(fileIn.files || []); fileIn.value = ''; addImages(files, attachTarget); });
pane.addEventListener('click', (e) => {
const t = e.target;
if (!t || !t.closest) return;
const delImg = t.closest('.mossad-todo-img-del');
if (delImg) {
e.stopPropagation();
const wrap = delImg.closest('.mossad-todo-thumb');
const imgId = wrap.dataset.img;
const todoId = targetOf(wrap);
if (todoId) {
mutate(list => { const it = list.find(x => x.id === todoId); if (it) it.imgs = it.imgs.filter(i => i.id !== imgId); });
todoDeleteImg(imgId);
} else {
pendingImgs = pendingImgs.filter(p => p.id !== imgId);
todoDeleteImg(imgId);
saveDraftNow();
}
wrap.remove();
updateSize();
return;
}
const badge = t.closest('.mossad-todo-imgs-badge');
if (badge) { setEditing(targetOf(badge), true); return; }
const thumb = t.closest('.mossad-todo-thumb');
if (thumb) { const img = thumb.querySelector('img'); mossadTodoOpenOverlay(img && img.src); return; }
if (t.closest('.mossad-todo-attach')) { attachTarget = targetOf(t); fileIn.click(); return; }
if (t.closest('.mossad-todo-del')) {
const todoId = targetOf(t);
const it = todoReadList().find(x => x.id === todoId);
if (it && (it.text.trim() || it.imgs.length) && !confirm('Удалить задачу?')) return;
mutate(list => { const i = list.findIndex(x => x.id === todoId); if (i >= 0) { list[i].imgs.forEach(im => todoDeleteImg(im.id)); list.splice(i, 1); } });
renderTodos();
return;
}
if (t.id === 'mossad-todo-add') {
const text = newText.value.trim();
if (!text && !pendingImgs.length) { newText.focus(); return; }
const imgs = [];
for (const p of pendingImgs) { if (todoWriteImg(p.id, p.dataUrl)) imgs.push({ id: p.id, bytes: p.bytes, w: p.w, h: p.h }); }
mutate(list => { list.push({ id: todoNewId(), text, done: false, ts: Date.now(), imgs }); });
pendingImgs = []; newText.value = ''; renderPending();
saveDraftNow();
renderTodos();
return;
}
if (t.id === 'mossad-todo-copy') {
const text = mossadTodosAsText();
if (!text) { showToast('Открытых задач нет'); return; }
_todoCopyText(text).then(ok => showToast(ok ? `📋 Скопировано: ${text.split(/\n(?=\d+\. )/).length} задач` : '⚠️ Не удалось скопировать', !ok));
modal._mossadTodoLastCopy = text;
return;
}
if (t.id === 'mossad-todo-gh') {
if (t.disabled) return;
if (modal._mossadTodosFlush) modal._mossadTodosFlush();
t.disabled = true;
const lbl = t.textContent;
const p = mossadSendTodosToGitHub((m) => { t.textContent = `📤 ${m}`; }).then(r => {
t.disabled = false; t.textContent = lbl;
if (r.ok) { showToast(`📤 Отправлено: ${r.count} задач → issue #${r.issue.n}`); renderTodos(); }
else showToast(`❌ ${r.error}`, true);
return r;
});
modal._mossadTodoLastSend = p;
return;
}
if (t.id === 'mossad-todo-export') {
const html = mossadTodosAsHtml();
try {
const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url; a.download = `mossad-todos-${new Date().toISOString().slice(0, 10)}.html`;
document.body.appendChild(a); a.click(); a.remove();
setTimeout(() => URL.revokeObjectURL(url), 10000);
showToast(`💾 Экспорт: ${todoFmtMb(html.length)}`);
} catch (err) { showToast('❌ Экспорт не удался', true); }
modal._mossadTodoLastExport = html;
return;
}
if (t.id === 'mossad-todo-clear-done') {
const n = todoReadList().filter(x => x.done).length;
if (!n) { showToast('Выполненных нет'); return; }
if (!confirm(`Удалить выполненные (${n})?`)) return;
mutate(list => {
for (let i = list.length - 1; i >= 0; i--) if (list[i].done) { list[i].imgs.forEach(im => todoDeleteImg(im.id)); list.splice(i, 1); }
});
renderTodos();
}
});
pane.addEventListener('change', (e) => {
const t = e.target;
if (!t || !t.classList) return;
const todoId = targetOf(t);
if (!todoId) return;
if (t.classList.contains('mossad-todo-done')) {
mutate(list => { const it = list.find(x => x.id === todoId); if (it) it.done = !!t.checked; });
const row = t.closest('[data-todo]');
row.style.opacity = t.checked ? '0.55' : '';
const ta = row.querySelector('.mossad-todo-text');
if (ta) ta.style.textDecoration = t.checked ? 'line-through' : '';
} else if (t.classList.contains('mossad-todo-text')) {
saveRowNow(todoId, t.value);
}
});
pane.addEventListener('input', (e) => {
const t = e.target;
if (!t || !t.classList) return;
if (t === newText) { saveDraftSoon(); return; }
if (t.classList.contains('mossad-todo-text')) {
const todoId = targetOf(t);
if (!todoId) return;
if (rowTimers[todoId]) clearTimeout(rowTimers[todoId]);
rowTimers[todoId] = setTimeout(() => saveRowNow(todoId, t.value), TODO_SAVE_MS);
}
});
pane.addEventListener('focusout', (e) => {
const t = e.target;
if (t === newText) saveDraftNow();
else if (t && t.classList && t.classList.contains('mossad-todo-text')) { const id = targetOf(t); if (id) saveRowNow(id, t.value); }
});
pane.addEventListener('focusin', (e) => {
const t = e.target;
if (!t || !t.closest) return;
if (t.closest('#mossad-todo-new')) { setEditing(null); return; }
const id = targetOf(t);
if (id && t.classList && t.classList.contains('mossad-todo-text')) setEditing(id);
});
modal._mossadTodosFlush = () => {
saveDraftNow();
Object.keys(rowTimers).forEach(id => { clearTimeout(rowTimers[id]); delete rowTimers[id]; });
const list = todoReadList();
let dirty = false;
listEl.querySelectorAll('[data-todo]').forEach(row => {
const it = list.find(x => x.id === row.dataset.todo);
const ta = row.querySelector('.mossad-todo-text');
if (it && ta && ta.value !== it.text) { it.text = ta.value; dirty = true; }
});
if (dirty) todoWriteList(list);
};
mossadMakeSortable(listEl, {
rowSel: '[data-todo]', handleSel: '.mossad-todo-handle',
onDrop: (ids) => mutate(list => { const by = {}; list.forEach(x => { by[x.id] = x; }); const out = ids.map(id => by[id]).filter(Boolean); list.forEach(x => { if (!out.includes(x)) out.push(x); }); list.splice(0, list.length, ...out); }),
});
renderTodos();
renderPending();
window.addEventListener('pagehide', () => { if (!pane.isConnected) return; try { modal._mossadTodosFlush(); } catch (e) {} });
}
function mossadMakeSortable(list, { rowSel, handleSel, onDrop }) {
let d = null;
const rows = () => Array.from(list.children).filter(el => el.matches && el.matches(rowSel));
const move = (e) => {
if (!d) return;
const dy = e.clientY - d.startY;
if (!d.active) {
if (Math.abs(dy) < 4) return;
d.active = true;
d.ph = document.createElement('div');
d.ph.className = 'mossad-sort-placeholder';
d.ph.style.cssText = `height:${d.row.offsetHeight || 40}px;border:1px dashed #3b82f6;border-radius:6px;background:rgba(59,130,246,0.08);flex:none;`;
d.top0 = d.row.offsetTop;
list.insertBefore(d.ph, d.row);
Object.assign(d.row.style, { position: 'absolute', left: '0', right: '4px', zIndex: '2', opacity: '0.92', pointerEvents: 'none' });
d.handle.style.cursor = 'grabbing';
d.prevCursor = document.body.style.cursor;
document.body.style.cursor = 'grabbing';
}
e.preventDefault();
d.row.style.top = `${d.top0 + dy}px`;
let before = null;
for (const r of rows()) {
if (r === d.row) continue;
const rc = r.getBoundingClientRect();
if (e.clientY < rc.top + rc.height / 2) { before = r; break; }
}
if (before) { if (d.ph.nextSibling !== before) list.insertBefore(d.ph, before); }
else if (list.lastChild !== d.ph) list.appendChild(d.ph);
};
const end = () => {
if (!d) return;
const x = d; d = null;
document.removeEventListener('pointermove', move, true);
document.removeEventListener('pointerup', end, true);
document.removeEventListener('pointercancel', end, true);
x.handle.style.cursor = 'grab';
if (!x.active) return;
['position', 'left', 'right', 'top', 'zIndex', 'opacity', 'pointerEvents'].forEach(p => { x.row.style[p] = ''; });
if (x.ph.parentNode === list) { list.insertBefore(x.row, x.ph); x.ph.remove(); }
document.body.style.cursor = x.prevCursor || '';
const ids = rows().map(r => r.dataset.todo || r.dataset.hk || r.dataset.id);
if (ids.join('|') !== x.before && typeof onDrop === 'function') onDrop(ids);
};
list.addEventListener('pointerdown', (e) => {
const h = e.target && e.target.closest ? e.target.closest(handleSel) : null;
if (!h || !list.contains(h) || d) return;
if (e.button != null && e.button !== 0) return;
e.preventDefault();
const row = h.closest(rowSel);
d = { row, handle: h, startY: e.clientY, active: false, ph: null, before: rows().map(r => r.dataset.todo || r.dataset.hk || r.dataset.id).join('|') };
document.addEventListener('pointermove', move, true);
document.addEventListener('pointerup', end, true);
document.addEventListener('pointercancel', end, true);
});
return { cancel: end };
}

// ── src/ui/sites.js ──
let _mossadSitesPane = null;
function mossadEscHtml(s) {
return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function mossadSitesRerender() {
const pane = _mossadSitesPane;
if (!pane || !pane.isConnected) { _mossadSitesPane = null; return; }
const user = mossadReadUserSites();
const here = (d) => mossadHostMatches(hostname, d) ? ' <span style="color:#10b981;" title="Текущий сайт">● здесь</span>' : '';
const chip = 'display:flex;align-items:center;gap:6px;padding:3px 8px;border:1px solid #374151;border-radius:6px;background:#0b1220;font:12px ui-monospace,Consolas,monospace;color:#e5e7eb;';
const getCatBadge = (d) => {
const c = (typeof mossadGetSiteCategory === 'function') ? mossadGetSiteCategory(d) : { icon: '🌐', label: 'Общий' };
return `<span style="font-size:10px;padding:1px 5px;border-radius:4px;background:#1e293b;color:#94a3b8;border:1px solid #334155;" title="${c.label}">${c.icon} ${c.label}</span>`;
};
const statsBox = pane.querySelector('#mossad-sites-stats-box');
if (statsBox && typeof mossadGetSiteStatsSummary === 'function') {
const sum = mossadGetSiteStatsSummary();
statsBox.innerHTML = `
                <span title="Первый добавленный сайт">🏁 <b>Первый:</b> <code style="color:#60a5fa;">${mossadEscHtml(sum.firstAdded)}</code></span>
                <span style="color:#4b5563;">·</span>
                <span title="Последний добавленный сайт">🕒 <b>Последний:</b> <code style="color:#34d399;">${mossadEscHtml(sum.lastAdded)}</code></span>
                <span style="color:#4b5563;">·</span>
                <span title="Самый активный по визитам и скачиваниям">🔥 <b>Самый частый:</b> <code style="color:#fbbf24;">${mossadEscHtml(sum.mostFrequent)}</code></span>
            `;
}
pane.querySelector('#mossad-sites-builtin').innerHTML = MOSSAD_BUILTIN_SITES.map(d =>
`<div style="${chip}color:#9ca3af;" title="Встроенный сайт — убрать нельзя">🔒 ${mossadEscHtml(d)}${here(d)}<div style="margin-left:auto;display:flex;align-items:center;gap:6px;">${getCatBadge(d)}<button data-site-wiz="${mossadEscHtml(d)}" title="Открыть мастер настройки сайта для ${mossadEscHtml(d)}" style="background:#1e3a8a;border:1px solid #3b82f6;border-radius:4px;color:#93c5fd;padding:0 5px;cursor:pointer;font-size:11px;font-weight:bold;">🪄</button></div></div>`).join('');
pane.querySelector('#mossad-sites-user').innerHTML = user.length ? user.map(d =>
`<div data-site="${mossadEscHtml(d)}" style="${chip}">${mossadEscHtml(d)}${here(d)}<div style="margin-left:auto;display:flex;align-items:center;gap:6px;">${getCatBadge(d)}<button data-site-wiz="${mossadEscHtml(d)}" title="Открыть мастер настройки сайта для ${mossadEscHtml(d)}" style="background:#1e3a8a;border:1px solid #3b82f6;border-radius:4px;color:#93c5fd;padding:0 5px;cursor:pointer;font-size:11px;font-weight:bold;">🪄 Настроить</button><button data-site-del="${mossadEscHtml(d)}" title="Убрать сайт из списка" style="background:#374151;border:1px solid #4b5563;border-radius:4px;color:#f87171;padding:0 7px;cursor:pointer;font-size:11px;font-weight:bold;">${LH('sitesRemove')}</button></div></div>`).join('')
: '<div style="font-size:11px;color:#6b7280;">Пока пусто</div>';
const cur = pane.querySelector('#mossad-sites-add-current');
const curNorm = mossadNormSite(hostname);
const already = mossadIsBuiltinHost(hostname) || user.some(d => mossadHostMatches(hostname, d));
cur.disabled = already || !curNorm;
cur.style.opacity = cur.disabled ? '0.5' : '1';
cur.title = already ? `${hostname} уже в списке` : `Добавить ${curNorm}`;
}
function initSitesTab(modal) {
const pane = modal.querySelector('[data-pane="sites"]');
if (!pane || pane.dataset.built) return;
pane.dataset.built = '1';
_mossadSitesPane = pane;
const btnCss = 'background:#374151;border:1px solid #4b5563;padding:5px 9px;border-radius:6px;color:#e5e7eb;cursor:pointer;font-weight:bold;font-size:11px;';
pane.innerHTML = `
            <div style="font-size:11px;color:#9ca3af;line-height:1.35;">Сайты, где работает MOSSAD. Список общий для всех сайтов и контейнеров. Поддомены входят автоматически (<code>site.com</code> → <code>m.site.com</code>). То же — в меню Tampermonkey: «➕ Добавить этот сайт в MOSSAD».</div>
            <div style="font-size:11px;color:#fbbf24;">⚠️ После добавления или удаления перезагрузи страницу того сайта.</div>
            <div id="mossad-sites-stats-box" style="display:flex;gap:8px;padding:5px 10px;background:#0d1117;border:1px solid #30363d;border-radius:6px;font-size:11px;color:#c9d1d9;align-items:center;flex-wrap:wrap;"></div>
            <div style="display:flex;gap:6px;align-items:center;">
              <input id="mossad-sites-input" type="text" placeholder="example.com" spellcheck="false" style="flex:1;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:4px 6px;font-size:12px;">
              <button id="mossad-sites-add" style="${btnCss}background:#065f46;border-color:#10b981;" data-mossad-label="sitesAdd">${LH('sitesAdd')}</button>
              <button id="mossad-sites-add-current" style="${btnCss}color:#60a5fa;" data-mossad-label="sitesAddCurrent">${LH('sitesAddCurrent')}</button>
            </div>
            <div id="mossad-sites-status" style="font-size:11px;color:#9ca3af;min-height:14px;"></div>
            <div style="overflow-y:auto;max-height:calc(85vh - 340px);display:flex;flex-direction:column;gap:6px;padding-right:4px;">
              <div style="font-size:11px;color:#6b7280;" data-mossad-label="sitesUser">${LH('sitesUser')}</div>
              <div id="mossad-sites-user" style="display:flex;flex-direction:column;gap:3px;"></div>
              <div style="font-size:11px;color:#6b7280;margin-top:4px;" data-mossad-label="sitesBuiltin">${LH('sitesBuiltin')}</div>
              <div id="mossad-sites-builtin" style="display:flex;flex-direction:column;gap:3px;"></div>
            </div>`;
const input = pane.querySelector('#mossad-sites-input');
const status = pane.querySelector('#mossad-sites-status');
const say = (t, bad) => { status.textContent = t; status.style.color = bad ? '#f87171' : '#10b981'; };
const add = (raw) => {
const d = mossadNormSite(raw);
if (!d) { say('Не похоже на домен: ' + String(raw || '').slice(0, 60), true); return false; }
if (MOSSAD_BUILTIN_SITES.includes(d)) { say(`${d} — встроенный, уже работает`); return false; }
if (mossadReadUserSites().includes(d)) { say(`${d} уже в списке`); return false; }
if (!mossadAddUserSite(d)) { say('GM-хранилище недоступно', true); return false; }
try { if (typeof GM_setValue === 'function') GM_setValue('mossad_wizard_pending_' + d, true); } catch (e) {}
say(`✅ ${d} добавлен — перезагрузи страницу сайта`);
mossadSitesRerender();
try { mossadRegisterSiteMenu(); } catch (e) {}
if (mossadHostMatches(hostname, d)) {
setTimeout(() => { if (typeof mossadOpenSiteWizard === 'function') mossadOpenSiteWizard(d); }, 400);
}
return true;
};
pane.querySelector('#mossad-sites-add').onclick = () => { if (add(input.value)) input.value = ''; };
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (add(input.value)) input.value = ''; } });
pane.querySelector('#mossad-sites-add-current').onclick = () => add(hostname);
const handleSiteClick = (e) => {
const wiz = e.target && e.target.closest ? e.target.closest('[data-site-wiz]') : null;
if (wiz) {
const d = wiz.dataset.siteWiz;
if (typeof mossadOpenSiteWizard === 'function') mossadOpenSiteWizard(d);
return;
}
const b = e.target && e.target.closest ? e.target.closest('[data-site-del]') : null;
if (!b) return;
const d = b.dataset.siteDel;
const list = mossadReadUserSites().filter(x => x !== d);
if (!mossadWriteUserSites(list)) { say('GM-хранилище недоступно', true); return; }
say(`${d} убран — перезагрузи страницу сайта`);
mossadSitesRerender();
try { mossadRegisterSiteMenu(); } catch (e2) {}
};
pane.querySelector('#mossad-sites-user').addEventListener('click', handleSiteClick);
pane.querySelector('#mossad-sites-builtin').addEventListener('click', handleSiteClick);
mossadSitesRerender();
}

// ── src/ui/wizard.js ──
let _mossadWizardModal = null;
function mossadOpenSiteWizard(targetHost) {
const domain = (typeof mossadNormSite === 'function' ? mossadNormSite(targetHost || hostname) : (targetHost || hostname)) || hostname;
const cat = (typeof mossadGetSiteCategory === 'function') ? mossadGetSiteCategory(domain) : { icon: '🌐', label: 'Общий', id: 'general' };
const isCurrent = (typeof mossadHostMatches === 'function') ? mossadHostMatches(hostname, domain) : (hostname === domain);
if (_mossadWizardModal && document.body.contains(_mossadWizardModal)) {
_mossadWizardModal.remove();
_mossadWizardModal = null;
}
const overlay = document.createElement('div');
overlay.id = 'mossad-wizard-overlay';
overlay.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
            background: rgba(0, 0, 0, 0.75); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
            z-index: 99999999; display: flex; align-items: center; justify-content: center;
            font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            opacity: 0; transition: opacity 0.25s ease;
        `;
const box = document.createElement('div');
box.id = 'mossad-wizard-box';
box.style.cssText = `
            width: 600px; max-width: 95vw; max-height: 92vh; overflow-y: auto;
            background: #0f172a; border: 1px solid #334155; border-radius: 14px;
            box-shadow: 0 20px 50px rgba(0,0,0,0.8), 0 0 0 1px rgba(255,255,255,0.06);
            color: #e2e8f0; padding: 20px 24px; box-sizing: border-box; display: flex;
            flex-direction: column; gap: 14px;
        `;
const curDlType = config.downloadType || (cat.id === 'video' ? 'video' : 'all');
const curDirs = config.slideshowDirections || (cat.id === 'video' ? ['down'] : ['up']);
const curDir = curDirs[0] || (cat.id === 'video' ? 'down' : 'up');
const curPreset = config.relatedNavPreset || 'cycle';
const curArrows = config.relatedNavArrows !== false;
const curTpl = (config.filenameTemplate || '');
const defTpl = typeof getDefaultFilenameTemplate === 'function' ? getDefaultFilenameTemplate() : '{id8}-{domain}';
box.innerHTML = `
            <!-- Header -->
            <div style="display:flex;align-items:flex-start;justify-content:space-between;border-bottom:1px solid #1e293b;padding-bottom:12px;">
                <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span style="font-size:20px;">🪄</span>
                        <h2 style="margin:0;font-size:17px;font-weight:700;color:#f8fafc;">Мастер настройки сайта</h2>
                        <span style="font-size:11px;padding:2px 8px;border-radius:12px;background:#1e293b;color:#94a3b8;border:1px solid #334155;font-weight:600;" title="Категория сайта в каталоге MOSSAD">${cat.icon} ${cat.label}</span>
                    </div>
                    <div style="font-size:13px;color:#38bdf8;margin-top:3px;font-family:ui-monospace,Consolas,monospace;font-weight:600;">${mossadEscHtml(domain)}</div>
                    <div style="font-size:11px;color:#94a3b8;margin-top:4px;">Быстрый опросник для адаптации MOSSAD под этот сайт. Наведите мышь на любой пункт для подробностей.</div>
                </div>
                <button id="mossad-wiz-close" title="Закрыть мастер настройки" style="background:transparent;border:none;color:#64748b;font-size:22px;line-height:1;cursor:pointer;padding:0 4px;border-radius:4px;transition:color 0.2s;">&times;</button>
            </div>

            <!-- Section 1: Что искать и качать -->
            <div style="background:#131d31;border:1px solid #1e293b;border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                    <span style="font-size:12px;font-weight:700;color:#cbd5e1;" title="Приоритет алгоритма поиска медиа по PageDown на этом сайте">🎯 1. Что искать и скачивать на этом сайте?</span>
                    <span style="font-size:10px;color:#94a3b8;background:#1e293b;padding:1px 6px;border-radius:4px;" title="Алгоритм извлечения контента">Режим поиска</span>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
                    <label class="mossad-wiz-card" title="Ищет строго видео (HTML5 video, прямые MP4/WebM, HLS потоки). Полностью игнорирует иконки, аватарки и шапки сайта" style="display:flex;flex-direction:column;gap:4px;background:#1e293b;border:1px solid ${curDlType === 'video' ? '#38bdf8' : '#334155'};border-radius:8px;padding:8px 10px;cursor:pointer;transition:border-color 0.2s;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <input type="radio" name="mossad-wiz-dl" value="video" ${curDlType === 'video' ? 'checked' : ''} style="accent-color:#38bdf8;">
                            <b style="font-size:12px;color:#f8fafc;">🎬 Только Видео</b>
                        </div>
                        <span style="font-size:10px;color:#94a3b8;line-height:1.25;">Строгий фильтр видео (MP4/HLS). Защита от скачивания иконок и превью.</span>
                    </label>
                    <label class="mossad-wiz-card" title="Ищет полноразмерные изображения и фотографии (srcset, data-src, оригиналы высокого разрешения)" style="display:flex;flex-direction:column;gap:4px;background:#1e293b;border:1px solid ${curDlType === 'photo' ? '#38bdf8' : '#334155'};border-radius:8px;padding:8px 10px;cursor:pointer;transition:border-color 0.2s;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <input type="radio" name="mossad-wiz-dl" value="photo" ${curDlType === 'photo' ? 'checked' : ''} style="accent-color:#38bdf8;">
                            <b style="font-size:12px;color:#f8fafc;">🖼️ Только Фото</b>
                        </div>
                        <span style="font-size:10px;color:#94a3b8;line-height:1.25;">Изображения высокого качества, пины, галереи, арты.</span>
                    </label>
                    <label class="mossad-wiz-card" title="Сначала ищет видео; если видео на текущем экране нет — скачивает главное изображение страницы" style="display:flex;flex-direction:column;gap:4px;background:#1e293b;border:1px solid ${(curDlType !== 'video' && curDlType !== 'photo') ? '#38bdf8' : '#334155'};border-radius:8px;padding:8px 10px;cursor:pointer;transition:border-color 0.2s;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <input type="radio" name="mossad-wiz-dl" value="all" ${(curDlType !== 'video' && curDlType !== 'photo') ? 'checked' : ''} style="accent-color:#38bdf8;">
                            <b style="font-size:12px;color:#f8fafc;">📦 Всё подряд</b>
                        </div>
                        <span style="font-size:10px;color:#94a3b8;line-height:1.25;">Сначала видео, если нет — фотографии. Универсальный режим.</span>
                    </label>
                </div>
            </div>

            <!-- Section 2: Направление листания D-pad -->
            <div style="background:#131d31;border:1px solid #1e293b;border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                    <span style="font-size:12px;font-weight:700;color:#cbd5e1;" title="Направление автоматического сдвига ленты при запуске слайдшоу (Insert / Shift+Insert)">🔄 2. Направление листания ленты (D-pad)</span>
                    <span style="font-size:10px;color:#94a3b8;background:#1e293b;padding:1px 6px;border-radius:4px;" title="Поведение при автопрокрутке">Автопрокрутка</span>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
                    <label class="mossad-wiz-card" title="Листать страницу сверху вниз. Идеально для бесконечных лент Shorts, Reels, видеохостингов (xHamster, xVideos, TikTok)" style="display:flex;flex-direction:column;gap:4px;background:#1e293b;border:1px solid ${curDir === 'down' ? '#10b981' : '#334155'};border-radius:8px;padding:8px 10px;cursor:pointer;transition:border-color 0.2s;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <input type="radio" name="mossad-wiz-dir" value="down" ${curDir === 'down' ? 'checked' : ''} style="accent-color:#10b981;">
                            <b style="font-size:12px;color:#f8fafc;">⬇️ Сверху вниз</b>
                        </div>
                        <span style="font-size:10px;color:#94a3b8;line-height:1.25;">Для вертикальных лент, Reels, каталогов видео.</span>
                    </label>
                    <label class="mossad-wiz-card" title="Листать слева направо. Для сайтов-галерей с горизонтальной каруселью (Grok, Instagram, карусели)" style="display:flex;flex-direction:column;gap:4px;background:#1e293b;border:1px solid ${(curDir === 'right' || curDir === 'up') ? '#10b981' : '#334155'};border-radius:8px;padding:8px 10px;cursor:pointer;transition:border-color 0.2s;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <input type="radio" name="mossad-wiz-dir" value="right" ${(curDir === 'right' || curDir === 'up') ? 'checked' : ''} style="accent-color:#10b981;">
                            <b style="font-size:12px;color:#f8fafc;">➡️ Слева направо</b>
                        </div>
                        <span style="font-size:10px;color:#94a3b8;line-height:1.25;">Для горизонтальных слайдеров и галерей.</span>
                    </label>
                    <label class="mossad-wiz-card" title="Без прокрутки окна. Подходит для просмотра отдельного плеера на странице" style="display:flex;flex-direction:column;gap:4px;background:#1e293b;border:1px solid ${!curDirs.length ? '#10b981' : '#334155'};border-radius:8px;padding:8px 10px;cursor:pointer;transition:border-color 0.2s;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <input type="radio" name="mossad-wiz-dir" value="none" ${!curDirs.length ? 'checked' : ''} style="accent-color:#10b981;">
                            <b style="font-size:12px;color:#f8fafc;">⏹️ Без прокрутки</b>
                        </div>
                        <span style="font-size:10px;color:#94a3b8;line-height:1.25;">Окно не скроллится автоматически.</span>
                    </label>
                </div>
                <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#cbd5e1;cursor:pointer;margin-top:2px;" title="Когда ролик заканчивается (событие onended), MOSSAD автоматически переходит к следующему слайду (идеально для Shorts, Reels, видеохостингов)">
                    <input id="mossad-wiz-auto-advance" type="checkbox" style="accent-color:#10b981;" ${config.videoAutoAdvanceOnEnd !== false ? 'checked' : ''}>
                    <span>⏭ Автопереход к следующему слайду по окончании видео (onended)</span>
                </label>
            </div>

            <!-- Section 3: Навигация по похожим -->
            <div style="background:#131d31;border:1px solid #1e293b;border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                    <span style="font-size:12px;font-weight:700;color:#cbd5e1;" title="Быстрое переключение фокуса на похожие видео/пины с клавиатуры без мыши">🎯 3. Навигация по похожим / рекомендациям</span>
                    <span style="font-size:10px;color:#94a3b8;background:#1e293b;padding:1px 6px;border-radius:4px;" title="Горячие клавиши для похожих">Related Nav</span>
                </div>
                <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                    <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#cbd5e1;" title="Пресет цифровых клавиш для выбора карточек">
                        Пресет клавиш:
                        <select id="mossad-wiz-rel-preset" style="background:#1e293b;border:1px solid #334155;border-radius:6px;color:#f8fafc;padding:3px 8px;font-size:12px;">
                            <option value="cycle" ${curPreset === 'cycle' ? 'selected' : ''}>Листание 1-4 (1-первый, 4-посл, 2-назад, 3-вперёд)</option>
                            <option value="digits" ${curPreset === 'digits' ? 'selected' : ''}>Десятки (1..0, Shift — 11..20, Alt — 21..30)</option>
                            <option value="off" ${curPreset === 'off' ? 'selected' : ''}>Отключено</option>
                        </select>
                    </label>
                    <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#cbd5e1;cursor:pointer;" title="Стрелки ← → перемещают фокус между карточками похожих с живым предпросмотром (без звука)">
                        <input id="mossad-wiz-rel-arrows" type="checkbox" style="accent-color:#10b981;" ${curArrows ? 'checked' : ''}>
                        <span>Стрелки ← → ↑ ↓ с живым видео-превью</span>
                    </label>
                </div>
            </div>

            <!-- Section 4: Шаблон имени файла для ЭТОГО сайта -->
            <div style="background:#131d31;border:1px solid #1e293b;border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                    <div style="display:flex;align-items:center;gap:6px;">
                        <span style="font-size:12px;font-weight:700;color:#cbd5e1;" title="Формат имени сохраняемого файла на диске">🏷️ 4. Шаблон имени файла для этого сайта</span>
                        <span style="font-size:10px;padding:1px 6px;border-radius:4px;background:#1e3a8a;color:#93c5fd;border:1px solid #3b82f6;font-weight:600;" title="Шаблон изолирован strictly для ${mossadEscHtml(domain)}">🎯 Только для ${mossadEscHtml(domain)}</span>
                    </div>
                    <span style="font-size:10px;color:#94a3b8;background:#1e293b;padding:1px 6px;border-radius:4px;">Изолирован</span>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                    <input id="mossad-wiz-tpl" type="text" placeholder="${defTpl}" value="${curTpl.replace(/"/g, '&quot;')}"
                        title="Доступные теги: {id8} {domain} {title} {desc} {date} {time} {ext} {account} {username} {n}"
                        style="flex:1;background:#0b1220;border:1px solid #334155;border-radius:6px;color:#f8fafc;padding:5px 8px;font-size:12px;font-family:ui-monospace,Consolas,monospace;">
                    <button id="mossad-wiz-tpl-help" class="mossad-tpl-help-btn" data-for="mossad-wiz-tpl" title="Справка по тегам и пример имени" style="${typeof MOSSAD_TPL_HELP_BTN_CSS !== 'undefined' ? MOSSAD_TPL_HELP_BTN_CSS : 'background:#1f2937;border:1px solid #374151;color:#60a5fa;border-radius:4px;padding:3px 8px;cursor:pointer;font-weight:bold;font-size:11px;'}">?</button>
                    <button id="mossad-wiz-tpl-reset" title="Сбросить на стандартный шаблон этого сайта (${defTpl})" style="background:#1e293b;border:1px solid #334155;border-radius:6px;color:#f87171;padding:5px 8px;cursor:pointer;font-size:12px;font-weight:700;">↺</button>
                </div>
                <div style="font-size:11px;color:#94a3b8;line-height:1.3;">
                    ⚠️ Изменение этого шаблона сохраняется <b>строго для ${mossadEscHtml(domain)}</b>. Оно никогда не попадет на Grok или другие сайты.
                </div>
            </div>

            <!-- Section 5: Экспресс-проверка (если на текущей странице) -->
            ${isCurrent ? `
            <div style="background:#131d31;border:1px solid #1e293b;border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                    <span style="font-size:12px;font-weight:700;color:#cbd5e1;" title="Протестировать алгоритм MOSSAD на текущей странице прямо сейчас">🔍 5. Экспресс-проверка на этой странице</span>
                    <span style="font-size:10px;color:#10b981;background:#064e3b;padding:1px 6px;border-radius:4px;">Живой тест</span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                    <button id="mossad-wiz-btn-test" title="Запустить findMediaForDownload() и проверить, что видит MOSSAD на странице" style="background:#0284c7;border:none;border-radius:6px;color:#fff;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:6px;transition:background 0.2s;">
                        <span>🔍 Найти медиа сейчас</span>
                    </button>
                    <button id="mossad-wiz-btn-sample-dl" title="Эмулировать нажатие PageDown для пробного скачивания" style="background:#1e293b;border:1px solid #334155;border-radius:6px;color:#38bdf8;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;transition:background 0.2s;">
                        <span>⬇️ Пробное скачивание (PageDown)</span>
                    </button>
                </div>
                <div id="mossad-wiz-test-result" style="display:none;background:#0b1220;border:1px solid #334155;border-radius:6px;padding:6px 10px;font-size:11px;color:#cbd5e1;font-family:ui-monospace,Consolas,monospace;word-break:break-all;"></div>
            </div>
            ` : ''}

            <!-- Section 6: Справка о глобальных и локальных настройках -->
            <details style="background:#0b1220;border:1px solid #1e293b;border-radius:8px;padding:8px 12px;font-size:11px;color:#94a3b8;cursor:pointer;">
                <summary style="font-weight:600;color:#cbd5e1;user-select:none;outline:none;" title="Нажмите, чтобы раскрыть подробную справку о глобальных и локальных настройках">
                    💡 Как устроены настройки MOSSAD: где глобальные, а где сугубо для сайта?
                </summary>
                <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;line-height:1.4;cursor:default;">
                    <div><b style="color:#60a5fa;">🌐 Глобальные (общие для ВСЕХ сайтов):</b> Горячие клавиши (PageDown, Delete, Insert), звуковые сигналы (бипы), DND Ctrl-клик, список сайтов в Tampermonkey. Настроив их однажды, вы используете их везде одинаково.</div>
                    <div><b style="color:#34d399;">🎯 Сугубо для этого сайта (${mossadEscHtml(domain)}):</b> Шаблон имени файла, направление D-pad, индивидуальные задержки фото/видео, история скачанных файлов (база защиты от дублей). Они изолированы и не влияют на другие сайты.</div>
                </div>
            </details>

            <!-- Footer Buttons -->
            <div style="display:flex;align-items:center;justify-content:flex-end;gap:10px;border-top:1px solid #1e293b;padding-top:14px;margin-top:4px;">
                <button id="mossad-wiz-btn-skip" title="Закрыть мастер без изменения настроек" style="background:#1e293b;border:1px solid #334155;border-radius:6px;color:#94a3b8;padding:6px 14px;font-size:12px;font-weight:600;cursor:pointer;">Пропустить</button>
                <button id="mossad-wiz-btn-save" title="Применить выбранные параметры для этого сайта" style="background:#10b981;border:none;border-radius:6px;color:#fff;padding:6px 18px;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(16,185,129,0.3);transition:background 0.2s;">💾 Сохранить и применить</button>
            </div>
        `;
overlay.appendChild(box);
document.body.appendChild(overlay);
_mossadWizardModal = overlay;
requestAnimationFrame(() => { overlay.style.opacity = '1'; });
box.querySelectorAll('input[type="radio"]').forEach(radio => {
radio.addEventListener('change', () => {
const name = radio.name;
box.querySelectorAll(`input[name="${name}"]`).forEach(r => {
const card = r.closest('.mossad-wiz-card');
if (card) {
card.style.borderColor = r.checked ? (name === 'mossad-wiz-dl' ? '#38bdf8' : '#10b981') : '#334155';
}
});
});
});
const closeWizard = () => {
overlay.style.opacity = '0';
setTimeout(() => { overlay.remove(); if (_mossadWizardModal === overlay) _mossadWizardModal = null; }, 250);
};
const btnClose = box.querySelector('#mossad-wiz-close');
if (btnClose) btnClose.onclick = closeWizard;
const btnSkip = box.querySelector('#mossad-wiz-btn-skip');
if (btnSkip) btnSkip.onclick = closeWizard;
overlay.addEventListener('click', (e) => {
if (e.target === overlay) closeWizard();
});
const btnResetTpl = box.querySelector('#mossad-wiz-tpl-reset');
const inTpl = box.querySelector('#mossad-wiz-tpl');
if (btnResetTpl && inTpl) {
btnResetTpl.onclick = (e) => {
e.preventDefault();
inTpl.value = '';
if (typeof showToast === 'function') showToast(`↺ Шаблон очищен — будет использован стандартный (${defTpl})`);
};
}
if (typeof mossadWireTplHelp === 'function') {
mossadWireTplHelp(box);
}
const btnTest = box.querySelector('#mossad-wiz-btn-test');
const resBox = box.querySelector('#mossad-wiz-test-result');
if (btnTest && resBox) {
btnTest.onclick = () => {
resBox.style.display = 'block';
resBox.innerHTML = '<i>Поиск медиа...</i>';
try {
let media = null;
if (typeof findMediaForDownload === 'function') {
media = findMediaForDownload();
}
if (media && media.urls && media.urls.length) {
const isVid = media.type === 'video';
const firstUrl = media.urls[0];
resBox.innerHTML = `
                            <div style="color:#10b981;font-weight:700;">✅ Найдено ${isVid ? '🎬 Видео' : '🖼 Изображение'} (${media.urls.length} вариантов):</div>
                            <div style="color:#60a5fa;margin-top:2px;font-size:10px;">${mossadEscHtml(firstUrl.slice(0, 100))}${firstUrl.length > 100 ? '...' : ''}</div>
                        `;
} else {
resBox.innerHTML = `<span style="color:#f87171;">⚠️ Медиа не обнаружено на текущем экране.</span> <span style="color:#94a3b8;">Убедитесь, что видео/изображение в видимой области и плеер запущен.</span>`;
}
} catch (e) {
resBox.innerHTML = `<span style="color:#f87171;">Ошибка поиска: ${mossadEscHtml(e.message)}</span>`;
}
};
}
const btnSampleDl = box.querySelector('#mossad-wiz-btn-sample-dl');
if (btnSampleDl) {
btnSampleDl.onclick = () => {
if (typeof triggerDownload === 'function') {
if (typeof showToast === 'function') showToast('⬇️ Запуск скачивания (PageDown)...');
triggerDownload();
} else {
alert('triggerDownload недоступен');
}
};
}
const btnSave = box.querySelector('#mossad-wiz-btn-save');
if (btnSave) {
btnSave.onclick = () => {
const dlRad = box.querySelector('input[name="mossad-wiz-dl"]:checked');
const dirRad = box.querySelector('input[name="mossad-wiz-dir"]:checked');
const relPreset = box.querySelector('#mossad-wiz-rel-preset');
const relArrows = box.querySelector('#mossad-wiz-rel-arrows');
const tplVal = inTpl ? inTpl.value.trim() : '';
if (dlRad && dlRad.value) {
config.downloadType = dlRad.value;
}
if (dirRad) {
if (dirRad.value === 'none') config.slideshowDirections = [];
else if (dirRad.value === 'right') config.slideshowDirections = ['right'];
else config.slideshowDirections = ['down'];
}
if (relPreset && relPreset.value) {
config.relatedNavPreset = relPreset.value;
}
if (relArrows) {
config.relatedNavArrows = !!relArrows.checked;
}
const autoAdv = box.querySelector('#mossad-wiz-auto-advance');
if (autoAdv) {
config.videoAutoAdvanceOnEnd = !!autoAdv.checked;
}
if (typeof mossadSaveSiteTemplate === 'function') {
mossadSaveSiteTemplate(tplVal);
} else {
config.filenameTemplate = tplVal;
}
if (typeof Settings !== 'undefined' && typeof Settings.save === 'function') {
Settings.save();
}
if (typeof window.updateWidgetUI === 'function') {
window.updateWidgetUI();
}
if (typeof showToast === 'function') {
showToast(`🎉 Настройки для ${domain} успешно применены!`);
}
closeWizard();
};
}
}
window.mossadOpenSiteWizard = mossadOpenSiteWizard;

// ── src/ui/settings-modal.js ──
function openHotkeySettings(tab = 'hotkeys') {
return openSettingsWindow(tab);
}
const SETTINGS_TAB_LS_KEY = 'mossad_settings_tab';
const SETTINGS_TABS = ['cursite', 'general', 'hotkeys', 'video', 'quota', 'defaults', 'labels', 'todos', 'sites'];
function getLastSettingsTab(fallback = 'cursite') {
try {
const t = localStorage.getItem(SETTINGS_TAB_LS_KEY);
if (SETTINGS_TABS.includes(t)) return t;
} catch (e) {}
return fallback;
}
function rememberSettingsTab(t) {
if (!SETTINGS_TABS.includes(t)) return;
try { localStorage.setItem(SETTINGS_TAB_LS_KEY, t); } catch (e) {}
}
const HK_ORDER_KEY = 'mossad_hk_order';
function getHotkeyOrder() {
let raw = null;
try { if (typeof GM_getValue === 'function') raw = GM_getValue(HK_ORDER_KEY, null); } catch (e) {}
if (raw == null) { try { raw = localStorage.getItem(HK_ORDER_KEY); } catch (e) {} }
try {
const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
return Array.isArray(arr) ? arr.filter(x => typeof x === 'string') : [];
} catch (e) { return []; }
}
function saveHotkeyOrder(order) {
const json = JSON.stringify(Array.isArray(order) ? order : []);
try { if (typeof GM_setValue === 'function') GM_setValue(HK_ORDER_KEY, json); } catch (e) {}
try { localStorage.setItem(HK_ORDER_KEY, json); } catch (e) {}
}
const HK_PINNED_KEY = 'mossad_hk_pinned';
function getHotkeyPinned() {
let raw = null;
try { if (typeof GM_getValue === 'function') raw = GM_getValue(HK_PINNED_KEY, null); } catch (e) {}
if (raw == null) { try { raw = localStorage.getItem(HK_PINNED_KEY); } catch (e) {} }
try {
const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
return Array.isArray(arr) ? arr.filter(x => typeof x === 'string') : [];
} catch (e) { return []; }
}
function saveHotkeyPinned(list) {
const json = JSON.stringify(Array.from(new Set(list || [])));
try { if (typeof GM_setValue === 'function') GM_setValue(HK_PINNED_KEY, json); } catch (e) {}
try { localStorage.setItem(HK_PINNED_KEY, json); } catch (e) {}
}
function hkOrderKeepPinned(want, prev, pinned) {
const pin = new Set(pinned || []);
const out = new Array(prev.length).fill(null);
prev.forEach((k, i) => { if (pin.has(k)) out[i] = k; });
const flow = want.filter(k => !pin.has(k) && prev.includes(k));
let j = 0;
for (let i = 0; i < out.length; i++) if (out[i] === null) out[i] = flow[j++];
return out.filter(k => k != null);
}
const HK_DEFAULTS_GM_KEY = 'mossad_hk_defaults';
const HK_DEFAULTS_APPLIED_LS = 'mossad_hk_defaults_applied';
const HK_FACTORY_ORDER = ['nextSlide', 'prevSlide', 'nextGroup', 'prevGroup', 'download', 'upscale', 'deleteVid', 'sound', 'playPause', 'help', 'history', 'slideshowPanel', 'slideshowStart', 'galleryPlayPause', 'galleryStop', 'duplicateNext', 'rewind', 'snapWidget', 'openTodos', 'grokCycle', 'grokFirstSlide', 'grokHistBack', 'grokHistFwd', 'grokLastSlide', 'expand', 'xvDoubleSize', 'generate', 'playInWindow'];
function readHotkeyDefaults() {
let raw = null;
try { if (typeof GM_getValue === 'function') raw = GM_getValue(HK_DEFAULTS_GM_KEY, null); } catch (e) {}
try {
const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
if (!o || typeof o !== 'object' || !o.hk || typeof o.hk !== 'object') return null;
return { id: String(o.id || ''), ts: Number(o.ts) || 0, hk: o.hk, order: Array.isArray(o.order) ? o.order.filter(x => typeof x === 'string') : [], pinned: Array.isArray(o.pinned) ? o.pinned.filter(x => typeof x === 'string') : [], only: Array.isArray(o.only) ? o.only.filter(x => typeof x === 'string') : null };
} catch (e) { return null; }
}
const HK_SITE_DEFAULTS_GM_KEY = 'mossad_hk_defaults_site';
const HK_DOMAIN_SHORT = String(rootDomain).split('.')[0] || rootDomain;
function _readSiteDefaultsAll() {
try {
const raw = typeof GM_getValue === 'function' ? GM_getValue(HK_SITE_DEFAULTS_GM_KEY, null) : null;
const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
} catch (e) { return {}; }
}
function readSiteHotkeyDefaults() {
const o = _readSiteDefaultsAll()[rootDomain];
return (o && o.hk && typeof o.hk === 'object') ? { hk: o.hk, order: Array.isArray(o.order) ? o.order : [] } : null;
}
function saveSiteHotkeyDefaults(allKeys) {
if (typeof GM_setValue !== 'function') return false;
const all = _readSiteDefaultsAll();
all[rootDomain] = { ts: Date.now(), hk: JSON.parse(JSON.stringify(config.hk || {})), order: orderedHotkeyKeys(allKeys || HK_FACTORY_ORDER, getHotkeyOrder()) };
try { GM_setValue(HK_SITE_DEFAULTS_GM_KEY, JSON.stringify(all)); return true; } catch (e) { return false; }
}
function hotkeyDefaultFor(k) {
const s = readSiteHotkeyDefaults();
if (s && Object.prototype.hasOwnProperty.call(s.hk, k)) return normalizeHotkeyBinding(s.hk[k]);
const d = readHotkeyDefaults();
if (d && d.hk && Object.prototype.hasOwnProperty.call(d.hk, k)) return normalizeHotkeyBinding(d.hk[k]);
return normalizeHotkeyBinding(DEFAULT_CONFIG.hk[k]);
}
function hotkeyDefaultOrder() {
const s = readSiteHotkeyDefaults();
if (s && s.order.length) return s.order;
const d = readHotkeyDefaults();
return (d && d.order.length) ? d.order : HK_FACTORY_ORDER;
}
function hotkeyComboId(h) {
const b = normalizeHotkeyBinding(h);
if (!b.key) return '';
let code = b.key === ' ' ? 'Space'
: (String(b.key).length > 1 ? 'name:' + String(b.key).toLowerCase()
: (b.code || mossadCodeForKey(b.key) || ('key:' + String(b.key).toLowerCase())));
if (b.key === '+' || code === 'Equal' || code === 'NumpadAdd') code = 'PLUS';
return [b.ctrl, b.alt, b.shift, !!b.meta].map(x => x ? 1 : 0).join('') + '|' + code;
}
function hotkeyConflicts(k, h, keys) {
const id = hotkeyComboId(h);
if (!id) return [];
return (keys || Object.keys(config.hk || {})).filter(o => o !== k && hotkeyComboId(config.hk[o]) === id);
}
function hotkeyDuplicateGroups(keys) {
const by = {};
keys.forEach(k => { const id = hotkeyComboId(config.hk[k]); if (id) (by[id] = by[id] || []).push(k); });
return Object.values(by).filter(g => g.length > 1);
}
function hotkeyDedupeAfterReset(order, pinnedList) {
const pin = new Set(pinnedList || []);
const seen = new Set(), cleared = [];
const keys = order.filter(k => pin.has(k)).concat(order.filter(k => !pin.has(k)));
keys.forEach(k => {
const id = hotkeyComboId(config.hk[k]);
if (!id) return;
if (seen.has(id) && !pin.has(k)) { config.hk[k] = normalizeHotkeyBinding(null); cleared.push(k); return; }
seen.add(id);
});
return cleared;
}
window.hotkeyComboId = hotkeyComboId;
function resetHotkeysKeepPinned() {
const pin = new Set(getHotkeyPinned());
const keys = new Set(Object.keys(DEFAULT_CONFIG.hk).concat(Object.keys(config.hk || {})));
const d = readHotkeyDefaults(), sd = readSiteHotkeyDefaults();
if (d) Object.keys(d.hk).forEach(k => keys.add(k));
if (sd) Object.keys(sd.hk).forEach(k => keys.add(k));
let n = 0;
keys.forEach(k => {
if (pin.has(k)) return;
if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG.hk, k) && !(d && d.hk[k]) && !(sd && sd.hk[k])) return;
const v = hotkeyDefaultFor(k);
if (JSON.stringify(v) !== JSON.stringify(config.hk[k])) { config.hk[k] = v; n++; }
});
return n;
}
function resetHotkeyOrderKeepPinned(allKeys) {
const cur = orderedHotkeyKeys(allKeys, getHotkeyOrder());
const want = orderedHotkeyKeys(allKeys, hotkeyDefaultOrder());
const out = hkOrderKeepPinned(want, cur, getHotkeyPinned());
saveHotkeyOrder(out);
return out;
}
function saveHotkeyDefaults(allKeys, effective, skipPinned) {
const rec = {
id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
ts: Date.now(),
hk: effective ? JSON.parse(JSON.stringify(config.hk || {})) : mossadHkGlobalTable(),
order: orderedHotkeyKeys(allKeys || HK_FACTORY_ORDER, getHotkeyOrder()),
pinned: getHotkeyPinned(),
};
if (skipPinned) {
const pin = new Set(rec.pinned), prev = readHotkeyDefaults();
const hk = Object.assign({}, prev ? prev.hk : {});
Object.keys(rec.hk).forEach(k => { if (!pin.has(k)) hk[k] = rec.hk[k]; });
rec.only = Object.keys(rec.hk).filter(k => !pin.has(k));
rec.hk = hk;
rec.pinned = prev ? prev.pinned : [];
}
if (typeof GM_setValue !== 'function') return null;
try { GM_setValue(HK_DEFAULTS_GM_KEY, JSON.stringify(rec)); } catch (e) { return null; }
try { localStorage.setItem(HK_DEFAULTS_APPLIED_LS, rec.id); } catch (e) {}
return rec;
}
function applyHotkeyDefaults(rec, reason) {
if (!rec || !rec.hk) return false;
const localPinned = getHotkeyPinned();
const pin = new Set(localPinned);
for (const k of Object.keys(rec.hk)) {
if (pin.has(k)) continue;
if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG.hk, k)) continue;
if (rec.only && !rec.only.includes(k)) continue;
if (mossadHkSetGlobalValue(k, rec.hk[k])) continue;
config.hk[k] = normalizeHotkeyBinding(rec.hk[k]);
}
const all = HK_FACTORY_ORDER.concat(Object.keys(DEFAULT_CONFIG.hk).filter(k => !HK_FACTORY_ORDER.includes(k)));
const cur = orderedHotkeyKeys(all, getHotkeyOrder());
if (rec.order && rec.order.length) saveHotkeyOrder(hkOrderKeepPinned(orderedHotkeyKeys(all, rec.order), cur, localPinned));
const mergedPins = Array.from(new Set(localPinned.concat(rec.pinned || [])));
if (mergedPins.length !== localPinned.length) saveHotkeyPinned(mergedPins);
try { localStorage.setItem(HK_DEFAULTS_APPLIED_LS, rec.id); } catch (e) {}
try { persistLocalConfig(); } catch (e) {}
try { mossadHkPersist(); } catch (e) {}
if (window.updateWidgetUI) window.updateWidgetUI();
const modal = document.getElementById('mossad-hk-modal');
if (modal && typeof modal._mossadRenderHotkeys === 'function') modal._mossadRenderHotkeys();
mossadDebug('hotkey', 'общие умолчания клавиш применены', { reason, id: rec.id, keptPinned: localPinned.length });
return true;
}
function orderedHotkeyKeys(keys, order) {
const known = new Set(keys);
const seen = new Set();
const out = [];
for (const k of (order || [])) {
if (known.has(k) && !seen.has(k)) { out.push(k); seen.add(k); }
}
for (const k of keys) if (!seen.has(k)) out.push(k);
return out;
}
function openHkDefaultsDialog(modal, onPick) {
const old = document.getElementById('mossad-hk-defdlg');
if (old) old.remove();
const d = document.createElement('div');
d.id = 'mossad-hk-defdlg';
d.style.cssText = 'position:absolute;inset:0;z-index:5;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;border-radius:inherit;';
const btn = 'display:block;width:100%;margin:4px 0;padding:6px 10px;border-radius:6px;cursor:pointer;font-weight:bold;font-size:12px;color:#e5e7eb;';
d.innerHTML = `<div style="background:#111827;border:1px solid #ef4444;border-radius:10px;padding:12px 14px;min-width:260px;max-width:340px;font-size:12px;color:#e5e7eb;">
            <div style="font-weight:bold;color:#f87171;margin-bottom:2px;">Вы уверены? Вы точно уверены?</div>
            <div style="color:#9ca3af;margin-bottom:6px;">Новые умолчания — к ним возвращает «Клавиши».</div>
            <div data-step="pick">
              <button data-mode="domain" style="${btn}background:#065f46;border:1px solid #10b981;" title="Только база сброса для ${rootDomain}; другие сайты и контейнеры не трогаются">Для ${rootDomain}</button>
              <button data-mode="common" style="${btn}background:#374151;border:1px solid #ef4444;" title="Общие клавиши (без «своих» этого сайта) — умолчание для всех сайтов и контейнеров. На другие сайты не рассылается">Для всех ОБЩИХ настроек</button>
              <button data-mode="unpinned" style="${btn}background:#374151;border:1px solid #ef4444;" title="Как «Применить на всех сайтах» + умолчание, но закреплённые 🔒 не трогаются нигде">Для всех НЕ ЗАКРЕПЛЁННЫХ настроек</button>
              <button data-mode="all" style="${btn}background:#7f1d1d;border:1px solid #ef4444;" title="Применить на всех сайтах и сохранить всё (клавиши, порядок, закрепления) как умолчание">ДЛЯ ВСЕГО</button>
            </div>
            <div data-step="math" style="display:none;margin:6px 0;">
              <div data-q style="margin-bottom:4px;"></div>
              <input data-ans type="text" inputmode="numeric" autocomplete="off" style="width:70px;background:#1f2937;border:1px solid #4b5563;border-radius:4px;color:#e5e7eb;padding:3px 6px;font-size:13px;">
              <button data-ok style="margin-left:6px;background:#7f1d1d;border:1px solid #ef4444;border-radius:6px;color:#fee2e2;padding:4px 10px;cursor:pointer;font-weight:bold;font-size:12px;">OK</button>
            </div>
            <button data-cancel style="${btn}background:#374151;border:1px solid #4b5563;margin-top:8px;">Отмена</button>
          </div>`;
const close = () => d.remove();
let mode = null, sum = 0;
const done = () => { close(); onPick(mode); };
d.querySelector('[data-cancel]').onclick = close;
d.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => {
mode = b.dataset.mode;
if (mode === 'domain') { done(); return; }
const x = 10 + Math.floor(Math.random() * 90), y = 10 + Math.floor(Math.random() * 90);
sum = x + y;
d.dataset.sum = String(sum);
d.querySelector('[data-step="pick"]').style.display = 'none';
d.querySelector('[data-step="math"]').style.display = 'block';
d.querySelector('[data-q]').textContent = `«${b.textContent}» — решите пример: ${x} + ${y} =`;
const inp = d.querySelector('[data-ans]');
try { inp.focus(); } catch (e) {}
}; });
const check = () => {
const inp = d.querySelector('[data-ans]');
if (parseInt(String(inp.value).trim(), 10) === sum) done();
else { inp.style.borderColor = '#ef4444'; inp.value = ''; }
};
d.querySelector('[data-ok]').onclick = check;
d.addEventListener('keydown', (e) => {
e.stopPropagation();
if (e.key === 'Escape') { e.preventDefault(); close(); }
else if (e.key === 'Enter' && e.target && e.target.matches && e.target.matches('[data-ans]')) { e.preventDefault(); check(); }
});
d.addEventListener('click', (e) => { if (e.target === d) close(); });
modal.appendChild(d);
return d;
}
function mossadSettingsTabsKey(e) {
const c = e.code || '';
const dir = (c === 'ArrowRight' || c === 'Period') ? 1 : (c === 'ArrowLeft' || c === 'Comma') ? -1 : 0;
if (!dir || e.ctrlKey || e.altKey || e.metaKey) return;
const modal = document.getElementById('mossad-hk-modal');
if (!modal || typeof modal._mossadSetTab !== 'function') return;
if (window.capturingFor !== null && window.capturingFor !== undefined) return;
if (isEditableElement(document.activeElement) || document.getElementById('mossad-hk-defdlg') || document.getElementById('mossad-key-help')) return;
const tabs = Array.from(modal.querySelectorAll('#mossad-settings-tabs [data-tab]')).map(b => b.dataset.tab);
if (!tabs.length) return;
const i = tabs.indexOf(modal.dataset.tab);
e.preventDefault();
e.stopImmediatePropagation();
modal._mossadSetTab(tabs[((i < 0 ? 0 : i) + dir + tabs.length) % tabs.length]);
}
window.addEventListener('keydown', mossadSettingsTabsKey, true);
function toggleSettingsWindow(tab) {
const targetTab = SETTINGS_TABS.includes(tab) ? tab : getLastSettingsTab();
const modal = document.getElementById('mossad-hk-modal');
if (modal && modal.dataset.tab === targetTab) { closeSettingsWindow(true); return; }
openSettingsWindow(targetTab);
}
function closeSettingsWindow(save = true) {
const modal = document.getElementById('mossad-hk-modal');
if (!modal) return;
if (save) {
if (typeof modal._mossadFlush === 'function') { try { modal._mossadFlush(); } catch (e) {} }
if (typeof window.saveGlobalHotkeys === 'function') window.saveGlobalHotkeys(true);
else Settings.save();
}
if (typeof modal._mossadCleanup === 'function') modal._mossadCleanup();
modal.remove();
}
const GLOBAL_DEFAULTS_FIELDS = [
{ k: 'slideshowDelay', t: 'num', label: 'Фото: показ, сек', step: 0.5, min: 0 },
{ k: 'videoLoops', t: 'num', label: 'Видео: кругов (↺)', step: 1, min: 1 },
{ k: 'delayAfterVideo', t: 'num', label: 'Пауза после видео, сек', step: 0.5, min: 0 },
{ k: 'slideshowDirections', t: 'dirs', label: 'Направления D-pad' },
{ k: 'loopFeed', t: 'bool', label: 'R: повторять ленту' },
{ k: 'downloadType', t: 'sel', label: 'Скачивание', opts: [['none', 'Не скачивать'], ['all', 'Качать всё'], ['photo', 'Качать фото'], ['video', 'Качать видео']] },
{ k: 'pdAction', t: 'sel', label: 'После скачивания', opts: [['none', '—'], ['upns', 'Не СШ +1'], ['always', '+1 всегда'], ['del', 'Delete (Grok)']] },
{ k: 'filenameTemplateEnabled', t: 'bool', label: 'Использовать шаблон' },
{ k: 'allowDuplicates', t: 'bool', label: 'Дубли: качать без вопроса' },
{ k: 'dblPosition', t: 'sel', label: 'Позиция пометки DBL', opts: [['end', 'В конце имени'], ['middle', 'В середине имени']] },
{ k: 'deleteHoldpost', t: 'hold', label: 'hold post (удаление)' },
{ k: 'stopOnTabSwitch', t: 'bool', label: 'Tab: стоп при смене вкладки' },
{ k: 'stopOnBrsrSwitch', t: 'bool', label: 'Brsr: стоп при уходе из браузера' },
{ k: 'autoFS', t: 'bool', label: 'FS: авто полный экран' },
{ k: 'widgetZoom', t: 'num', label: 'Масштаб виджета и списка (0.5–1.8)', step: 0.05, min: 0.5 },
{ k: 'closePanelOnOutsideClick', t: 'bool', label: 'Сворачивать меню кликом вне' },
{ k: 'showSoundToast', t: 'bool', label: 'Тост переключения звука' },
{ k: 'playlistRows', t: 'num', label: 'Список: видимых строк', step: 1, min: 5 },
{ k: 'playlistWidth', t: 'num', label: 'Список: ширина, px (0 = авто)', step: 10, min: 0 },
{ k: 'collectWatchSec', t: 'num', label: 'Досбор после «Собрать», сек', step: 5, min: 5 },
{ k: 'pinterestMode', t: 'text', label: 'Pinterest: режим (rand / +1 / 1–30)' },
{ k: 'pinterestFilterType', t: 'sel', label: 'Pinterest: фильтр', opts: [['ratio', 'Пропорция %'], ['all', 'Все'], ['image', 'Только фото'], ['video', 'Только видео']] },
{ k: 'pinterestPhotoPercent', t: 'num', label: 'Pinterest: % фото (балансировка серий)', step: 5, min: 0 },
{ k: 'pinterestMaxVideoDuration', t: 'num', label: 'Pinterest: макс. видео, сек (0 = ∞)', step: 1, min: 0 },
{ k: 'pinterestAutoFS', t: 'bool', label: 'Pinterest: авто «полный масштаб»' },
{ k: 'pinterestJumpKeys', t: 'sel', label: 'Pinterest: похожий пин по клавише', opts: [['off', 'Выкл'], ['focus', 'Фокус'], ['keys', 'Переход'], ['badges', 'Переход + номера'], ['shift', 'Переход, номера по Shift / CapsLock']] },
{ k: 'relatedNavPreset', t: 'sel', label: 'Похожие: клавиши выбора', opts: [['cycle', 'Листание 1-4 (1-первый, 4-посл, 2-назад, 3-вперед)'], ['digits', 'Десятки 1..10 (Shift +10, Alt +20)']] },
{ k: 'relatedNavArrows', t: 'bool', label: 'Похожие: стрелки ← → ↑ ↓ + предпросмотр' },
];
function initGlobalDefaultsTab(modal) {
const form = modal.querySelector('#mossad-def-form');
const status = modal.querySelector('#mossad-def-status');
if (!form) return;
const inputCss = 'background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:12px;';
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
form.innerHTML = GLOBAL_DEFAULTS_FIELDS.map(f => {
const id = `mossad-def-${f.k}`;
let ctl = '';
if (f.t === 'num') ctl = `<input id="${id}" type="number" step="${f.step || 1}" min="${f.min != null ? f.min : ''}" style="width:70px;${inputCss}">`;
else if (f.t === 'text' && f.k === 'filenameTemplate') ctl = `<span style="display:flex;align-items:center;gap:4px;"><input id="${id}" type="text" placeholder="пусто = шаблон сайта" style="width:170px;${inputCss}"><button class="mossad-tpl-help-btn" data-for="${id}" title="Теги шаблона и «как скачается сейчас»" style="${MOSSAD_TPL_HELP_BTN_CSS}" data-mossad-label="tplHelpBtn">${LH('tplHelpBtn')}</button></span>`;
else if (f.t === 'text') ctl = `<input id="${id}" type="text" style="width:190px;${inputCss}">`;
else if (f.t === 'sel') ctl = `<select id="${id}" style="${inputCss}">${f.opts.map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('')}</select>`;
else if (f.t === 'dirs') ctl = `<span id="${id}" style="display:flex;gap:6px;">${[['up', '↑'], ['down', '↓'], ['left', '←'], ['right', '→']].map(d => `<label style="cursor:pointer;"><input type="checkbox" data-dir="${d[0]}"> ${d[1]}</label>`).join('')}</span>`;
else ctl = `<input id="${id}" type="checkbox" style="cursor:pointer;">`;
return `<input type="checkbox" class="mossad-def-force" data-k="${f.k}" checked title="Включать в «Применить во всех контейнерах»" style="cursor:pointer;margin:0;">` +
`<label for="${id}" style="cursor:default;">${esc(f.label)}</label>${ctl}`;
}).join('');
mossadWireTplHelp(form);
form.insertAdjacentHTML('afterbegin', `<span title="Какие настройки перезаписать во всех контейнерах" style="font-size:10px;color:#9ca3af;">⇄</span><span style="font-size:10px;color:#9ca3af;">настройка (⇄ — применять во всех контейнерах)</span><span></span>`);
const fill = (vals) => {
for (const f of GLOBAL_DEFAULTS_FIELDS) {
const el = form.querySelector(`#mossad-def-${f.k}`);
const v = vals[f.k];
if (!el) continue;
if (f.t === 'dirs') {
const arr = Array.isArray(v) ? v : [];
el.querySelectorAll('input[data-dir]').forEach(cb => { cb.checked = arr.includes(cb.dataset.dir); });
} else if (f.t === 'bool' || f.t === 'hold') el.checked = !!v;
else el.value = v == null ? '' : String(v);
}
};
const collect = () => {
const out = {};
for (const f of GLOBAL_DEFAULTS_FIELDS) {
const el = form.querySelector(`#mossad-def-${f.k}`);
if (!el) continue;
if (f.t === 'dirs') out[f.k] = Array.from(el.querySelectorAll('input[data-dir]')).filter(cb => cb.checked).map(cb => cb.dataset.dir);
else if (f.t === 'bool') out[f.k] = !!el.checked;
else if (f.t === 'hold') { out.deleteHoldpost = !!el.checked; out.deleteAutoconfirm = !!el.checked; }
else if (f.t === 'num') { const n = parseFloat(el.value); if (isFinite(n)) out[f.k] = Math.max(f.min != null ? f.min : -Infinity, n); }
else out[f.k] = String(el.value);
}
return GlobalDefaults.sanitize(out);
};
const renderStatus = () => {
const saved = GlobalDefaults.read();
const site = GlobalDefaults.siteHasSavedConfig();
status.innerHTML =
`Умолчания действуют на сайтах <b>без своих сохранённых настроек</b> (вместо заводских). Настройки сайтов не меняются.<br>` +
`Сейчас: ${saved ? '<span style="color:#34d399;">сохранены свои умолчания</span>' : '<span style="color:#fbbf24;">заводские</span>'}` +
` · этот сайт: ${site ? 'свои настройки' : 'без своих настроек — работают умолчания'}` +
(() => { const st = GlobalDefaults.readStamp(); return st ? `<br>Последнее «⇄ во всех контейнерах»: ${new Date(st.ts).toLocaleString()} (${st.keys.length} настр.)` : ''; })();
};
fill(GlobalDefaults.effective());
renderStatus();
modal.querySelector('#mossad-def-save').onclick = () => {
if (GlobalDefaults.write(collect())) showToast('🌐 Умолчания сохранены для всех сайтов');
else showToast('❌ GM-хранилище недоступно', true);
renderStatus();
};
modal.querySelector('#mossad-def-take').onclick = () => {
fill(Object.assign(GlobalDefaults.effective(), GlobalDefaults.fromConfig(config)));
showToast('⬇ В форме — настройки этого сайта. Нажмите «Сохранить как умолчания»');
};
modal.querySelector('#mossad-def-factory').onclick = () => {
if (!confirm('Удалить сохранённые умолчания и вернуть заводские? Настройки сайтов не изменятся.')) return;
GlobalDefaults.clear();
fill(GlobalDefaults.factory());
renderStatus();
showToast('↺ Умолчания: заводские');
};
modal.querySelector('#mossad-def-apply-all').onclick = () => {
const keys = Array.from(form.querySelectorAll('.mossad-def-force:checked')).map(cb => cb.dataset.k);
if (keys.includes('deleteHoldpost')) keys.push('deleteAutoconfirm');
if (!keys.length) { showToast('⚠️ Не отмечено ни одной настройки (⇄)', true); return; }
if (!confirm(`Перезаписать ${keys.length} настр. на всех сайтах во всех контейнерах значениями из формы?`)) return;
if (!GlobalDefaults.write(collect())) { showToast('❌ GM-хранилище недоступно', true); return; }
const st = GlobalDefaults.writeStamp(keys);
GlobalDefaults.applyStampIfNew(st);
if (window.updateWidgetUI) window.updateWidgetUI();
renderStatus();
showToast(`⇄ Применено: ${keys.length} настр. — остальные контейнеры подхватят при загрузке / сразу`);
};
modal.querySelector('#mossad-def-apply').onclick = () => {
const vals = collect();
for (const k of Object.keys(vals)) config[k] = JSON.parse(JSON.stringify(vals[k]));
Settings.save();
renderStatus();
showToast('➜ Значения формы применены к этому сайту');
};
}
function initLabelsTab(modal) {
const pane = modal.querySelector('[data-pane="labels"]');
if (!pane || pane.dataset.built) return;
pane.dataset.built = '1';
const btnCss = 'background:#374151;border:1px solid #4b5563;padding:5px 9px;border-radius:6px;color:#e5e7eb;cursor:pointer;font-weight:bold;font-size:11px;';
pane.innerHTML = `
            <div style="font-size:11px;color:#9ca3af;line-height:1.35;">Свои подписи кнопок — для всех сайтов и контейнеров. Формат <code>ключ = подпись</code>, <code>#</code> — комментарий, пустая подпись — по умолчанию. Клик по значку ниже вставляет его в позицию курсора.</div>
            <textarea id="mossad-labels-ta" spellcheck="false" wrap="off" style="width:100%;box-sizing:border-box;height:calc(85vh - 330px);min-height:180px;resize:vertical;background:#0b1220;border:1px solid #374151;border-radius:6px;color:#e5e7eb;padding:6px 8px;font:12px/1.45 ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace;tab-size:4;"></textarea>
            <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
              <button id="mossad-labels-save" style="${btnCss}background:#065f46;border-color:#10b981;" title="Сохранить и сразу применить">💾 Применить</button>
              <button id="mossad-labels-reset" style="${btnCss}color:#f87171;" title="Вернуть все подписи по умолчанию">↺ По умолчанию</button>
              <span id="mossad-labels-status" style="font-size:11px;color:#9ca3af;"></span>
            </div>
            <div style="font:11px ui-monospace,Consolas,monospace;color:#6b7280;"># Шаблоны значков</div>
            <div id="mossad-labels-palette" style="display:flex;flex-direction:column;gap:2px;max-height:120px;overflow-y:auto;font-size:15px;line-height:1.5;user-select:text;"></div>`;
const ta = pane.querySelector('#mossad-labels-ta');
const status = pane.querySelector('#mossad-labels-status');
const palette = pane.querySelector('#mossad-labels-palette');
palette.innerHTML = LABEL_PALETTE.map(([title, list]) =>
`<div><span style="font-size:10px;color:#6b7280;display:inline-block;min-width:62px;">${title}</span>` +
list.split(' ').filter(Boolean).map(e => `<span data-emo="${e}" title="Вставить" style="cursor:pointer;padding:0 3px;border-radius:3px;">${e}</span>`).join('') +
`</div>`).join('');
ta.value = mossadLabelsToText();
let saved = ta.value;
let sel = { s: ta.value.length, e: ta.value.length };
const remember = () => { sel = { s: ta.selectionStart, e: ta.selectionEnd }; };
['keyup', 'mouseup', 'select', 'blur', 'input'].forEach(ev => ta.addEventListener(ev, remember));
palette.addEventListener('mousedown', (e) => { if (e.target.closest('[data-emo]')) e.preventDefault(); });
palette.addEventListener('click', (e) => {
const el = e.target.closest ? e.target.closest('[data-emo]') : null;
if (!el) return;
const emo = el.dataset.emo;
const s = Math.min(sel.s, ta.value.length), en = Math.min(Math.max(sel.e, s), ta.value.length);
ta.focus();
if (typeof ta.setRangeText === 'function') ta.setRangeText(emo, s, en, 'end');
else { ta.value = ta.value.slice(0, s) + emo + ta.value.slice(en); ta.selectionStart = ta.selectionEnd = s + emo.length; }
remember();
});
const apply = (quiet) => {
const { overrides, unknown } = mossadParseLabelsText(ta.value);
const n = mossadSetLabelOverrides(overrides);
saved = ta.value;
status.textContent = `Своих подписей: ${n}` + (unknown.length ? ` · пропущены неизвестные: ${unknown.slice(0, 5).join(', ')}${unknown.length > 5 ? '…' : ''}` : '');
if (!quiet) showToast(`✏ Подписи применены (${n})`);
};
pane.querySelector('#mossad-labels-save').onclick = () => apply(false);
pane.querySelector('#mossad-labels-reset').onclick = () => {
if (!confirm('Вернуть все подписи по умолчанию?')) return;
mossadSetLabelOverrides({});
ta.value = mossadLabelsToText({});
saved = ta.value;
status.textContent = 'Подписи по умолчанию';
showToast('↺ Подписи по умолчанию');
};
modal._mossadLabelsFlush = () => { if (ta.value !== saved) apply(true); };
modal._mossadQuotaFlush = () => {
const pane = modal.querySelector('[data-pane="quota"]');
if (pane && pane._inited) {
const cbEnabled = pane.querySelector('#mossad-grok-quota-enabled');
const inputSep = pane.querySelector('#mossad-grok-quota-sep');
const selectTime = pane.querySelector('#mossad-grok-quota-timemode');
if (cbEnabled) config.grokQuotaEnabled = cbEnabled.checked;
if (inputSep) config.grokQuotaSep = inputSep.value;
if (selectTime) config.grokQuotaTimeMode = selectTime.value;
Settings.save();
if (typeof updateGrokQuotaPill === 'function') updateGrokQuotaPill();
}
};
status.textContent = `Своих подписей: ${Object.keys(mossadGetLabelOverrides()).length}`;
}
function initQuotaTab(modal) {
const pane = modal.querySelector('[data-pane="quota"]');
if (!pane) return;
if (pane._inited) {
if (typeof pane._updatePreview === 'function') pane._updatePreview();
return;
}
pane._inited = true;
pane.innerHTML = `
            <div style="background:#1f2937;border:1px solid #374151;border-radius:8px;padding:12px;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                    <h4 style="margin:0;font-size:14px;color:#f3f4f6;">📊 Расход квоты Grok (Лимит)</h4>
                    <span style="font-size:11px;color:#10b981;background:rgba(16,185,129,0.15);padding:2px 6px;border-radius:4px;">grok.com</span>
                </div>
                <div style="font-size:12px;color:#9ca3af;margin-bottom:12px;line-height:1.4;">
                    Компактная плашка отображается по умолчанию сверху по центру экрана на сайте Grok. Показывает процент израсходованного лимита, время до сброса и букву тарифа (<b>S</b> — SuperGrok, <b>P</b> — Premium, <b>F</b> — Free).
                </div>
                
                <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#e5e7eb;cursor:pointer;margin-bottom:8px;">
                    <input type="checkbox" id="mossad-grok-quota-enabled" ${config.grokQuotaEnabled !== false ? 'checked' : ''} style="accent-color:#10b981;">
                    Показывать плашку расхода лимита на Grok
                </label>
                <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#e5e7eb;cursor:pointer;margin-bottom:8px;">
                    <input type="checkbox" id="mossad-grok-hist-pill-enabled" ${config.grokHistPillEnabled !== false ? 'checked' : ''} style="accent-color:#3b82f6;">
                    Показывать плашку позиции в истории диалога (рядом с квотой)
                </label>
                <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#e5e7eb;cursor:pointer;margin-bottom:12px;" title="Также переключается двойным кликом (dblclick) по любой из плашек">
                    <input type="checkbox" id="mossad-grok-pills-compact" ${config.grokPillsCompact ? 'checked' : ''} style="accent-color:#f59e0b;">
                    Компактный вид плашек (только % и только номер позиции)
                </label>
                
                <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#d1d5db;margin-bottom:12px;">
                    <span style="white-space:nowrap;">Символ-разделитель:</span>
                    <input id="mossad-grok-quota-sep" type="text" value="${String(config.grokQuotaSep != null ? config.grokQuotaSep : ' · ').replace(/"/g, '&quot;')}" style="width:70px;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:3px 6px;text-align:center;font-size:12px;">
                    <span style="font-size:11px;color:#9ca3af;">(например: &quot; · &quot;, &quot; | &quot;, &quot; / &quot;)</span>
                </div>

                <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#d1d5db;margin-bottom:14px;">
                    <span style="white-space:nowrap;">Время до сброса:</span>
                    <select id="mossad-grok-quota-timemode" style="background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:3px 8px;font-size:12px;">
                        <option value="auto" ${(config.grokQuotaTimeMode || 'auto') === 'auto' ? 'selected' : ''}>Авто: дни (если &gt;1 дня) или только часы (3д / 14ч)</option>
                        <option value="both" ${(config.grokQuotaTimeMode || 'auto') === 'both' ? 'selected' : ''}>Дни и часы одновременно (3д 14ч)</option>
                        <option value="hours" ${(config.grokQuotaTimeMode || 'auto') === 'hours' ? 'selected' : ''}>Всегда только в часах (72ч)</option>
                    </select>
                </div>

                <div style="display:flex;gap:8px;margin-bottom:14px;">
                    <button id="mossad-grok-quota-resetpos" style="background:#374151;border:1px solid #4b5563;border-radius:4px;color:#e5e7eb;padding:4px 10px;cursor:pointer;font-size:12px;">↺ По центру вверху</button>
                    <button id="mossad-grok-quota-refresh" style="background:#10b981;border:none;border-radius:4px;color:#fff;padding:4px 10px;cursor:pointer;font-size:12px;">🔄 Обновить данные</button>
                </div>

                <div style="border-top:1px solid #374151;padding-top:10px;">
                    <div style="font-size:11px;color:#9ca3af;margin-bottom:6px;">Предпросмотр плашки:</div>
                    <div id="mossad-grok-quota-preview" style="display:flex;align-items:center;justify-content:center;padding:12px;background:#111827;border-radius:6px;min-height:36px;">
                    </div>
                </div>
            </div>
        `;
const cbEnabled = pane.querySelector('#mossad-grok-quota-enabled');
const cbHistPill = pane.querySelector('#mossad-grok-hist-pill-enabled');
const cbCompact = pane.querySelector('#mossad-grok-pills-compact');
const inputSep = pane.querySelector('#mossad-grok-quota-sep');
const selectTime = pane.querySelector('#mossad-grok-quota-timemode');
const btnResetPos = pane.querySelector('#mossad-grok-quota-resetpos');
const btnRefresh = pane.querySelector('#mossad-grok-quota-refresh');
const previewEl = pane.querySelector('#mossad-grok-quota-preview');
const updatePreview = () => {
if (!previewEl) return;
const enabled = cbEnabled ? cbEnabled.checked : true;
const sep = inputSep ? inputSep.value : ' · ';
const mode = selectTime ? selectTime.value : 'auto';
if (!enabled) {
previewEl.innerHTML = '<span style="color:#9ca3af;font-size:12px;font-style:italic;">Плашка выключена в настройках</span>';
return;
}
const cached = (typeof grokGetCachedQuota === 'function' && grokGetCachedQuota());
const sample = cached || {
usagePercent: 24,
currentPeriod: { end: new Date(Date.now() + 3 * 86400 * 1000 + 14 * 3600 * 1000).toISOString() }
};
if (typeof renderGrokQuotaHtml === 'function') {
previewEl.innerHTML = `<div style="display:inline-flex;align-items:center;gap:6px;padding:4px 12px;background:rgba(17,24,39,0.9);border:1px solid rgba(75,85,99,0.65);border-radius:9999px;box-shadow:0 4px 12px rgba(0,0,0,0.5);color:#e5e7eb;font-size:12px;font-weight:600;">` +
renderGrokQuotaHtml(sample, { grokQuotaSep: sep, grokQuotaTimeMode: mode }) +
`</div>`;
} else {
previewEl.innerHTML = `<span style="color:#10b981;font-weight:bold;">24%${sep}3д${sep}S</span>`;
}
};
pane._updatePreview = updatePreview;
const saveChanges = () => {
config.grokQuotaEnabled = cbEnabled ? cbEnabled.checked : true;
config.grokHistPillEnabled = cbHistPill ? cbHistPill.checked : true;
config.grokPillsCompact = cbCompact ? cbCompact.checked : false;
config.grokQuotaSep = inputSep ? inputSep.value : ' · ';
config.grokQuotaTimeMode = selectTime ? selectTime.value : 'auto';
Settings.save();
updatePreview();
if (typeof updateGrokQuotaPill === 'function') updateGrokQuotaPill();
};
if (cbEnabled) cbEnabled.onchange = saveChanges;
if (cbHistPill) cbHistPill.onchange = saveChanges;
if (cbCompact) cbCompact.onchange = saveChanges;
if (inputSep) inputSep.oninput = saveChanges;
if (selectTime) selectTime.onchange = saveChanges;
if (btnResetPos) {
btnResetPos.onclick = (e) => {
e.preventDefault();
config.grokQuotaPos = null;
Settings.save();
if (typeof updateGrokQuotaPill === 'function') updateGrokQuotaPill();
showToast('↺ Позиция сброшена (по центру вверху)');
};
}
if (btnRefresh) {
btnRefresh.onclick = async (e) => {
e.preventDefault();
btnRefresh.disabled = true;
btnRefresh.textContent = '⏳ ...';
try {
if (typeof grokFetchQuota === 'function') {
await grokFetchQuota(true);
updatePreview();
showToast('✓ Квота Grok обновлена');
} else {
showToast('Доступно на grok.com');
}
} catch (err) {
showToast('Ошибка обновления квоты');
} finally {
btnRefresh.disabled = false;
btnRefresh.textContent = '🔄 Обновить данные';
}
};
}
updatePreview();
}
function mossadDockUnderWidget(modal) {
if (!modal) return;
const widget = document.getElementById('mossad-main-panel') || document.getElementById('mossad-widget-container');
const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
const vh = window.innerHeight || document.documentElement.clientHeight || 768;
let wr = null;
if (widget) {
const r = widget.getBoundingClientRect();
if (r.width > 0 && r.height > 0) wr = r;
}
const mr = modal.getBoundingClientRect();
const mw = mr.width || 460;
const mh = mr.height || 540;
if (wr) {
let left = (wr.left + wr.width / 2 > vw / 2) ? (wr.right - mw) : wr.left;
left = Math.max(10, Math.min(left, vw - mw - 10));
let top = wr.bottom + 8;
if (top + mh > vh - 10) {
if (wr.top - mh - 8 >= 10) {
top = wr.top - mh - 8;
} else {
top = Math.max(10, vh - mh - 10);
}
}
modal.style.left = Math.round(left) + 'px';
modal.style.top = Math.round(top) + 'px';
modal.style.right = 'auto';
modal.style.bottom = 'auto';
modal.style.transform = 'none';
} else {
modal.style.left = '50%';
modal.style.top = '50%';
modal.style.transform = 'translate(-50%, -50%)';
}
}
function openSettingsWindow(tab) {
if (!SETTINGS_TABS.includes(tab)) tab = getLastSettingsTab();
const existing = document.getElementById('mossad-hk-modal');
if (existing && typeof existing._mossadSetTab === 'function') {
existing._mossadSetTab(tab);
return existing;
}
const modal = document.createElement('div');
modal.id = 'mossad-hk-modal';
modal.style.cssText = `
            position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
            background: rgba(20, 20, 20, 0.95); backdrop-filter: blur(10px);
            border: 1px solid #374151; border-radius: 12px; padding: 20px; z-index: 9999999;
            color: #e5e7eb; font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; gap: 10px;
            width: 460px; max-width: 94vw; max-height: 90vh; box-sizing: border-box; box-shadow: 0 10px 40px rgba(0,0,0,0.8);
        `;
modal.innerHTML = `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
              <h3 style="margin:0; color:#fff; font-size:16px;" data-mossad-label="settingsTitle">${LH('settingsTitle')}</h3>
              <button id="mossad-settings-x" title="Закрыть (настройки сохраняются)" style="background:none;border:none;color:#9ca3af;font-size:18px;cursor:pointer;line-height:1;padding:0 2px;">×</button>
            </div>
            <!-- v1.4.25: Поисковая строка по всем настройкам и клавишам -->
            <div style="display:flex; flex-direction:column; gap:4px; margin-top:2px; margin-bottom:4px;">
              <div style="position:relative; display:flex; align-items:center;">
                <span style="position:absolute; left:8px; color:#9ca3af; pointer-events:none; font-size:13px;">🔍</span>
                <input id="mossad-settings-search" type="text" placeholder="Поиск по настройкам и клавишам (Esc для очистки)..." 
                  style="width:100%; box-sizing:border-box; background:#111827; border:1px solid #374151; border-radius:6px; color:#fff; font-size:12px; padding:6px 26px 6px 28px; outline:none; transition:border-color 0.2s;"
                  onfocus="this.style.borderColor='#38bdf8'" onblur="this.style.borderColor='#374151'">
                <button id="mossad-settings-search-clear" type="button" title="Очистить" 
                  style="position:absolute; right:6px; background:none; border:none; color:#9ca3af; font-size:15px; cursor:pointer; display:none; padding:0 4px; line-height:1;">×</button>
              </div>
              <div id="mossad-search-other-tabs" style="display:none; align-items:center; gap:6px; font-size:11px; color:#9ca3af; flex-wrap:wrap;">
                <span>Также найдено:</span>
                <div id="mossad-search-other-chips" style="display:inline-flex; gap:4px; flex-wrap:wrap;"></div>
              </div>
            </div>
            <div id="mossad-settings-tabs" style="display:flex; gap:4px; border-bottom:1px solid #374151; margin-bottom:2px; overflow-x:auto; flex-shrink:0;">
              <button data-tab="cursite" style="padding:5px 10px;border-radius:6px 6px 0 0;border:1px solid #38bdf8;border-bottom:none;cursor:pointer;font-weight:bold;font-size:13px;line-height:1;color:#38bdf8;" title="🌐 ${rootDomain} — Индивидуальные настройки, папка и заметки для этого сайта">🌐 ${rootDomain}</button>
              <button data-tab="general" style="padding:5px 10px;border-radius:6px 6px 0 0;border:1px solid #374151;border-bottom:none;cursor:pointer;font-weight:bold;font-size:15px;line-height:1;" title="${LH('tabGeneral')}" data-mossad-label="tabGeneral" data-mossad-icon="1">${mossadLabelIcon(LH('tabGeneral'))}</button>
              <button data-tab="hotkeys" style="padding:5px 10px;border-radius:6px 6px 0 0;border:1px solid #374151;border-bottom:none;cursor:pointer;font-weight:bold;font-size:15px;line-height:1;" title="${LH('tabHotkeys')}" data-mossad-label="tabHotkeys" data-mossad-icon="1">${mossadLabelIcon(LH('tabHotkeys'))}</button>
              <button data-tab="video" style="padding:5px 10px;border-radius:6px 6px 0 0;border:1px solid #374151;border-bottom:none;cursor:pointer;font-weight:bold;font-size:15px;line-height:1;" title="${LH('tabVideo')} — Лёгкий слой на всех сайтах: DND-скачивание, скорость видео" data-mossad-label="tabVideo" data-mossad-icon="1" data-mossad-tip="Лёгкий слой на всех сайтах: DND-скачивание, скорость видео">${mossadLabelIcon(LH('tabVideo'))}</button>
              <button data-tab="quota" style="padding:5px 10px;border-radius:6px 6px 0 0;border:1px solid #374151;border-bottom:none;cursor:pointer;font-weight:bold;font-size:15px;line-height:1;" title="${LH('tabQuota')} — Расход квоты, время сброса и тариф Grok" data-mossad-label="tabQuota" data-mossad-icon="1" data-mossad-tip="Расход квоты, время сброса и тариф Grok">${mossadLabelIcon(LH('tabQuota'))}</button>
              <button data-tab="defaults" style="padding:5px 10px;border-radius:6px 6px 0 0;border:1px solid #374151;border-bottom:none;cursor:pointer;font-weight:bold;font-size:15px;line-height:1;" title="${LH('tabDefaults')} — Общие умолчания для всех сайтов без своих сохранённых настроек" data-mossad-label="tabDefaults" data-mossad-icon="1" data-mossad-tip="Общие умолчания для всех сайтов без своих сохранённых настроек">${mossadLabelIcon(LH('tabDefaults'))}</button>
              <button data-tab="labels" style="padding:5px 10px;border-radius:6px 6px 0 0;border:1px solid #374151;border-bottom:none;cursor:pointer;font-weight:bold;font-size:15px;line-height:1;" title="${LH('tabLabels')} — Свои подписи кнопок MOSSAD (для всех сайтов)" data-mossad-label="tabLabels" data-mossad-icon="1" data-mossad-tip="Свои подписи кнопок MOSSAD (для всех сайтов)">${mossadLabelIcon(LH('tabLabels'))}</button>
              <button data-tab="todos" style="padding:5px 10px;border-radius:6px 6px 0 0;border:1px solid #374151;border-bottom:none;cursor:pointer;font-weight:bold;font-size:15px;line-height:1;" title="${LH('tabTodos')} — Задачи для ассистента (текст + фото)" data-mossad-label="tabTodos" data-mossad-icon="1" data-mossad-tip="Задачи для ассистента (текст + фото)">${mossadLabelIcon(LH('tabTodos'))}</button>
              <button data-tab="sites" style="padding:5px 10px;border-radius:6px 6px 0 0;border:1px solid #374151;border-bottom:none;cursor:pointer;font-weight:bold;font-size:15px;line-height:1;" title="${LH('tabSites')} — На каких сайтах работает MOSSAD (общий список для всех контейнеров)" data-mossad-label="tabSites" data-mossad-icon="1" data-mossad-tip="На каких сайтах работает MOSSAD (общий список для всех контейнеров)">${mossadLabelIcon(LH('tabSites'))}</button>
            </div>
            <div data-pane="cursite" style="display:none; flex-direction:column; gap:8px; overflow-y:auto; max-height:calc(85vh - 160px); padding-right:4px;">
              <div style="background:#1f2937; border:1px solid rgba(56,189,248,0.4); border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:6px;">
                <div style="font-size:13px; font-weight:bold; color:#38bdf8; display:flex; align-items:center; justify-content:space-between;">
                  <span>🌐 Сайт: ${rootDomain}</span>
                  <span style="font-size:11px; color:#9ca3af; font-weight:normal;">[№${(typeof mossadGetSiteDlCount === 'function' ? mossadGetSiteDlCount() : 0)} скачиваний]</span>
                </div>
                
                <div style="margin-top:4px;">
                  <div style="font-size:11px; color:#9ca3af; margin-bottom:3px;">📁 Подпапка сохранения (внутри Загрузки/):</div>
                  <div style="display:flex; gap:6px;">
                    <input id="mossad-site-subfolder" type="text" placeholder="например: grok или neural/art (пусто = в корень Загрузок)" 
                      style="flex:1; background:#111827; border:1px solid #374151; border-radius:4px; color:#e5e7eb; padding:4px 8px; font-size:12px;" 
                      value="${(typeof mossadGetSiteSubfolder === 'function' ? mossadGetSiteSubfolder() : '') || (config.subfolder || '')}">
                    <button id="mossad-btn-save-subfolder" style="background:#10b981; border:none; border-radius:4px; color:#fff; padding:4px 10px; cursor:pointer; font-size:12px; font-weight:bold;" title="Сохранить подпапку">💾</button>
                  </div>
                  <div style="font-size:10px; color:#6b7280; margin-top:2px;">Файлы с ${rootDomain} будут сохраняться в: Загрузки/&lt;подпапка&gt;/&lt;имя_файла&gt;</div>
                </div>

                <div style="margin-top:6px;">
                  <div style="font-size:11px; color:#9ca3af; margin-bottom:3px; display:flex; justify-content:space-between;">
                    <span>👤 Аккаунт этого контейнера (<code style="color:#93c5fd;">{account}</code>):</span>
                    <span style="font-size:10px; color:#6b7280;">локально в контейнере</span>
                  </div>
                  <div style="display:flex; gap:6px;">
                    <input id="mossad-site-account" type="text" placeholder="name@gmail.com или имя аккаунта (пусто = спросит при скачивании)"
                      style="flex:1; background:#111827; border:1px solid #374151; border-radius:4px; color:#e5e7eb; padding:4px 8px; font-size:12px;"
                      value="${String(typeof mossadGetAccount === 'function' ? mossadGetAccount() : '').replace(/"/g, '&quot;')}">
                    <button id="mossad-btn-save-site-account" type="button" style="background:#10b981; border:none; border-radius:4px; color:#fff; padding:4px 10px; cursor:pointer; font-size:12px; font-weight:bold;" title="Сохранить аккаунт для этого контейнера">💾</button>
                    <button id="mossad-btn-clear-site-account" type="button" style="background:#374151; border:1px solid #4b5563; border-radius:4px; color:#f87171; padding:4px 8px; cursor:pointer; font-size:12px;" title="Сбросить аккаунт (спросит снова при следующем скачивании)">↺</button>
                  </div>
                </div>

                ${rootDomain === 'grok.com' ? `
                <div style="margin-top:6px; background:#111827; border:1px solid #374151; border-radius:6px; padding:8px; display:flex; align-items:center; justify-content:space-between; gap:8px;">
                  <div style="display:flex; flex-direction:column; gap:2px;">
                    <span style="font-size:12px; font-weight:bold; color:#38bdf8;">🤖 Интерфейс Grok (контейнер):</span>
                    <span style="font-size:10px; color:#9ca3af;">Сейчас активно: <b class="mossad-grok-ui-eff"></b> · Ручной выбор имеет приоритет над Auto</span>
                  </div>
                  <div role="group" style="display:inline-flex; border:1px solid #4b5563; border-radius:6px; overflow:hidden; flex-shrink:0;">
                    <button type="button" class="mossad-grok-ui-btn" data-mode="auto" style="border:none; border-right:1px solid #4b5563; padding:4px 10px; cursor:pointer; font-size:11px;">Auto</button>
                    <button type="button" class="mossad-grok-ui-btn" data-mode="old" style="border:none; border-right:1px solid #4b5563; padding:4px 10px; cursor:pointer; font-size:11px;">Old</button>
                    <button type="button" class="mossad-grok-ui-btn" data-mode="new" style="border:none; padding:4px 10px; cursor:pointer; font-size:11px;">New</button>
                  </div>
                </div>
                ` : ''}

                <div style="margin-top:6px;">
                  <div style="font-size:11px; color:#9ca3af; margin-bottom:3px; display:flex; justify-content:space-between;">
                    <span>📝 Индивидуальный шаблон имени файла:</span>
                    <button id="mossad-btn-site-tpl-help" style="background:transparent; border:none; color:#60a5fa; cursor:pointer; font-size:11px; padding:0;">[Теги ?]</button>
                  </div>
                  <div style="display:flex; gap:6px;">
                    <input id="mossad-site-tpl" type="text" placeholder="Оставьте пустым для общего шаблона"
                      style="flex:1; background:#111827; border:1px solid #374151; border-radius:4px; color:#e5e7eb; padding:4px 8px; font-size:12px; font-family:monospace;"
                      value="${(typeof GM_getValue === 'function' ? GM_getValue('mossad_tpl_' + rootDomain, null) : null) || config.filenameTemplate || ''}">
                    <button id="mossad-btn-save-site-tpl" style="background:#3b82f6; border:none; border-radius:4px; color:#fff; padding:4px 10px; cursor:pointer; font-size:12px;" title="Сохранить шаблон для этого сайта">💾</button>
                    <button id="mossad-btn-reset-site-tpl" style="background:#374151; border:1px solid #4b5563; border-radius:4px; color:#f87171; padding:4px 8px; cursor:pointer; font-size:12px;" title="Сбросить на общий шаблон">↺</button>
                  </div>
                </div>

                <div style="margin-top:6px;">
                  <div style="font-size:11px; color:#9ca3af; margin-bottom:3px;">📝 Заметки и памятки по сайту ${rootDomain}:</div>
                  <textarea id="mossad-site-notes" rows="4" placeholder="Заметки, баги, фичи и шпаргалка по этому сайту..."
                    style="width:100%; box-sizing:border-box; background:#111827; border:1px solid #374151; border-radius:4px; color:#e5e7eb; padding:6px 8px; font-size:11px; resize:vertical; font-family:system-ui;"></textarea>
                  <div style="display:flex; justify-content:flex-end; margin-top:4px;">
                    <button id="mossad-btn-save-site-notes" style="background:#1f2937; border:1px solid #4b5563; border-radius:4px; color:#38bdf8; padding:3px 10px; cursor:pointer; font-size:11px; font-weight:bold;">💾 Сохранить заметку</button>
                  </div>
                </div>

                <div style="margin-top:8px; background:#111827; border:1px solid #374151; border-radius:6px; padding:8px; display:flex; flex-direction:column; gap:6px;">
                  <div style="font-size:12px; font-weight:bold; color:#10b981;">🛡 Проверка истории и медиаплеер:</div>
                  <label style="display:flex; align-items:center; gap:6px; font-size:11px; color:#e5e7eb; cursor:pointer;" title="Отключите, если хотите всегда качать файл повторно без проверок и вопросов">
                    <input id="mossad-cursite-check-history" type="checkbox" style="accent-color:#10b981;" ${config.checkHistory !== false ? 'checked' : ''}>
                    <span><b>Проверять историю скачиваний</b> (дедупликация включена)</span>
                  </label>
                  <label style="display:flex; align-items:center; gap:6px; font-size:11px; color:#e5e7eb; cursor:pointer;" title="Качать дубликат сразу без запроса подтверждения (добавляет метку DBL)">
                    <input id="mossad-cursite-allow-dup" type="checkbox" style="accent-color:#3b82f6;" ${config.allowDuplicates ? 'checked' : ''}>
                    <span>Качать дубликаты сразу без подтверждения (метка DBL)</span>
                  </label>
                  <label style="display:flex; align-items:center; gap:6px; font-size:11px; color:#e5e7eb; cursor:pointer;" title="Запрашивать имя/e-mail аккаунта при первом скачивании, если аккаунт не задан">
                    <input id="mossad-cursite-ask-account" type="checkbox" style="accent-color:#38bdf8;" ${config.askAccountIfMissing ? 'checked' : ''}>
                    <span>Спрашивать аккаунт при скачивании, если не указан</span>
                  </label>
                  <label style="display:flex; align-items:center; gap:6px; font-size:11px; color:#e5e7eb; cursor:pointer;" title="Автоматически открывать воспроизводимое видео в плавающем окне при переключении на другую вкладку браузера">
                    <input id="mossad-cursite-float-tab-switch" type="checkbox" style="accent-color:#38bdf8;" ${config.floatOnTabSwitch ? 'checked' : ''}>
                    <span>📺 <b>Плавающее окно при переключении вкладки</b></span>
                  </label>
                  ${(window.MOSSAD_ENGINES?.huggingface?.isSupported() || rootDomain.includes('huggingface') || rootDomain.includes('hf.space')) ? `
                  <div style="border-top:1px solid #374151; margin-top:4px; padding-top:6px; display:flex; flex-direction:column; gap:6px;">
                    <div style="font-size:12px; font-weight:bold; color:#f59e0b;">🤖 Hugging Face Spaces (Генерация):</div>
                    <label style="display:flex; align-items:center; gap:6px; font-size:11px; color:#e5e7eb; cursor:pointer;">
                      <input id="mossad-cursite-hf-warn-unsaved" type="checkbox" style="accent-color:#f59e0b;" ${config.hfWarnUnsaved !== false ? 'checked' : ''}>
                      <span>Предупреждать перед генерацией, если предыдущий результат ещё не скачан</span>
                    </label>
                    <label style="display:flex; align-items:center; gap:6px; font-size:11px; color:#e5e7eb; cursor:pointer;" title="Разрешить скачивание входных медиа (input) из форм загрузки/вставки на Hugging Face (в имя файла добавляется тег input)">
                      <input id="mossad-cursite-hf-download-input" type="checkbox" style="accent-color:#38bdf8;" ${config.hfDownloadInput ? 'checked' : ''}>
                      <span>Скачивать входные медиа (input)</span>
                    </label>
                    <div style="font-size:10px; color:#9ca3af; line-height:1.3; background:rgba(255,255,255,0.03); padding:4px 6px; border-radius:4px;">
                      ⌨ <b>Enter</b> — Скачать и запустить &bull; <b>Ctrl+Enter</b> — Запуск без скачивания &bull; <b>Esc</b> — Отмена &bull; <b>Ctrl+Shift+Enter</b> — Прямой запуск в обход любых проверок
                    </div>
                  </div>
                  ` : ''}
                </div>

                <div style="margin-top:8px; background:#111827; border:1px solid #374151; border-radius:6px; padding:8px; display:flex; flex-direction:column; gap:6px;">
                  <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span style="font-size:12px; font-weight:bold; color:#38bdf8;">👁 Отслеживаемые разделы (префиксы URL):</span>
                    <button id="mossad-watch-prefix-add" type="button" style="background:#1e3a8a; border:1px solid #3b82f6; color:#dbeafe; border-radius:4px; padding:2px 8px; cursor:pointer; font-size:11px; font-weight:bold;" title="Добавить префикс URL для автопроверки хэша">+ Добавить</button>
                  </div>
                  <div style="font-size:10px; color:#9ca3af;">Любая страница, начинающаяся с префикса, включает фоновый слушатель хэша и статус скачивания.</div>
                  <div id="mossad-watch-prefixes-list" style="display:flex; flex-direction:column; gap:4px;"></div>
                </div>

                <div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);display:flex;justify-content:space-between;align-items:center;">
                  <span style="font-size:11px;color:#9ca3af;">Сброс настроек сайта:</span>
                  <button id="mossad-btn-reset-cursite-all" type="button" style="background:#1f2937;border:1px solid #f87171;color:#f87171;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:11px;font-weight:bold;" title="Сбросить все индивидуальные настройки и клавиши этого сайта">↺ Сбросить настройки сайта</button>
                </div>
              </div>
            </div>
            <div data-pane="general" style="display:none; flex-direction:column; gap:2px; overflow-y:auto; max-height:calc(85vh - 160px); padding-right:4px;">
            <div style="background:#1f2937;border:1px solid #374151;border-radius:6px;padding:8px;margin-bottom:8px;">
              <div style="font-size:11px;color:#9ca3af;margin-bottom:4px;">GitHub Sync Token:</div>
              <div style="display:flex;gap:6px;">
                <input id="mossad-gh-token" type="password" placeholder="github_pat_..." 
                  style="flex:1;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:4px 8px;font-size:12px;" 
                  value="${config.githubToken || ''}">
                <button id="mossad-gh-save" style="background:#3b82f6;border:none;border-radius:4px;color:#fff;padding:4px 10px;cursor:pointer;font-size:12px;">💾</button>
                <button id="mossad-gh-pull" style="background:#374151;border:1px solid #4b5563;border-radius:4px;color:#60a5fa;padding:4px 10px;cursor:pointer;font-size:12px;" title="Получить конфиг с GitHub">⬇</button>
              </div>
            </div>
            ${rootDomain.includes('pinterest.') ? `<div style="font-size:12px;color:#d1d5db;margin-bottom:6px;" title="Переход к похожему пину клавишей: 1..9, 0, Q..P, A..L, Z..M (по клавиатуре, в любой раскладке)">
              <div style="display:flex;align-items:center;gap:6px;">
                <span data-mossad-label="pinJumpLabel">${LH('pinJumpLabel')}</span>
                <select id="mossad-gen-pjump" style="background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:12px;"><option value="off" ${pinterestJumpMode() === 'off' ? 'selected' : ''} data-mossad-label="pinJumpOff">${LH('pinJumpOff')}</option><option value="focus" ${pinterestJumpMode() === 'focus' ? 'selected' : ''} data-mossad-label="pinJumpFocus">${LH('pinJumpFocus')}</option><option value="keys" ${pinterestJumpMode() === 'keys' ? 'selected' : ''} data-mossad-label="pinJumpKeys">${LH('pinJumpKeys')}</option><option value="badges" ${pinterestJumpMode() === 'badges' ? 'selected' : ''} data-mossad-label="pinJumpBadges">${LH('pinJumpBadges')}</option><option value="shift" ${pinterestJumpMode() === 'shift' ? 'selected' : ''} data-mossad-label="pinJumpShift">${LH('pinJumpShift')}</option></select>
              </div>
              <div id="mossad-gen-pjump-skip" style="font-size:11px;color:#9ca3af;margin-top:2px;"></div>
            </div>` : ''}
            <div style="font-size:12px;color:#d1d5db;margin-bottom:6px;display:flex;flex-direction:column;gap:4px;" title="Клавиши быстрого выбора карточек из блока похожих/рекомендаций (Faphouse, xHamster, xVideos, Pinterest и др.)">
              <div style="display:flex;align-items:center;gap:6px;">
                <span>🎯 Похожие:</span>
                <select id="mossad-related-nav-preset" style="background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:12px;">
                  <option value="cycle" ${(config.relatedNavPreset || 'cycle') === 'cycle' ? 'selected' : ''}>Листание 1-4 (1-первый, 4-посл, 2-назад, 3-вперед)</option>
                  <option value="digits" ${(config.relatedNavPreset || 'cycle') === 'digits' ? 'selected' : ''}>Десятки 1..10 (Shift +10, Alt +20)</option>
                </select>
              </div>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input id="mossad-related-nav-arrows" type="checkbox" style="accent-color:#10b981;" ${config.relatedNavArrows !== false ? 'checked' : ''}>
                <span>Стрелки ← → ↑ ↓ с живым предпросмотром (видео без звука)</span>
              </label>
            </div>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;cursor:pointer;" title="Когда ролик заканчивается (событие onended), MOSSAD автоматически переходит к следующему слайду (идеально для Shorts, Reels, видеохостингов)">
              <input id="mossad-cb-video-auto-advance" type="checkbox" style="accent-color:#10b981;" ${config.videoAutoAdvanceOnEnd !== false ? 'checked' : ''}>
              <span>⏭ Автопереход к следующему слайду по окончании видео (onended)</span>
            </label>
            ${rootDomain === 'grok.com' ? `<div style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;" title="Вне поля ввода эти клавиши не переводят фокус в промт Grok (например, R у расширения Speed Control). Другие расширения клавишу видят">
              <span data-mossad-label="noPromptLabel" style="white-space:nowrap;">${LH('noPromptLabel')}</span>
              <input id="mossad-gen-nokeys" type="text" value="${String(config.grokNoPromptKeys == null ? '' : config.grokNoPromptKeys).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"
                style="flex:1;min-width:0;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 6px;font-size:12px;">
              <button id="mossad-gen-nokeys-help" title="Именованные клавиши" style="${MOSSAD_TPL_HELP_BTN_CSS}" data-mossad-label="tplHelpBtn">${LH('tplHelpBtn')}</button>
            </div>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;cursor:pointer;" title="Сворачивать активное поле ввода промпта при любом листании слайдов (стрелки, Alt+1..4, история и т.д.)">
              <input id="mossad-grok-collapse-prompt" type="checkbox" style="accent-color:#10b981;" ${config.grokCollapsePromptOnNav !== false ? 'checked' : ''}>
              Сворачивать промпт при листании слайдов
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;" title="Сохранять слайд в историю просмотров conversation, если просмотр длился дольше этого числа секунд (история старше 1 часа очищается автоматически)">
              История слайдов: пауза для записи, сек:
              <input id="mossad-grok-hist-dwell" type="number" min="1" max="60" step="1" value="${Number(config.grokHistoryDwellSec) || 5}" style="width:52px;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:12px;">
            </label>` : ''}
            <div style="font-size:12px;color:#d1d5db;margin-bottom:6px;" title="Выбранные хоткеи MOSSAD срабатывают, даже когда фокус в поле промпта (ввода). Список — id действий через запятую; выбор — кнопкой «?»">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input id="mossad-gen-prompthk-on" type="checkbox" style="accent-color:#3b82f6;" ${config.promptHotkeysOn ? 'checked' : ''}><span data-mossad-label="promptHkLabel">${LH('promptHkLabel')}</span></label>
              <div style="display:flex;align-items:center;gap:6px;margin-top:3px;padding-left:22px;">
                <input id="mossad-gen-prompthk" type="text" readonly title="Только выбор кнопкой «?» (клик — добавить, повторный клик — убрать)" value="${String(config.promptHotkeys == null ? '' : config.promptHotkeys).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"
                  style="flex:1;min-width:0;background:#111827;border:1px solid #374151;border-radius:4px;color:#9ca3af;padding:2px 6px;font-size:12px;cursor:pointer;">
                <button id="mossad-gen-prompthk-help" title="Выбрать хоткеи (клик — добавить, повторный клик — убрать)" style="${MOSSAD_TPL_HELP_BTN_CSS}" data-mossad-label="tplHelpBtn">${LH('tplHelpBtn')}</button>
              </div>
            </div>
            <!-- v1.4.26: 1-клик переключатель режима скачивания слайд-шоу -->
            <div style="background:#111827;border:1px solid #374151;border-radius:6px;padding:8px;margin-bottom:8px;display:flex;flex-direction:column;gap:5px;">
              <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;">
                <span style="font-weight:bold;color:#38bdf8;">🎞️ Скачивание при слайд-шоу:</span>
                <span id="mossad-gen-dl-mode-hint" style="font-size:11px;color:#9ca3af;">${config.downloadType === 'all' ? 'Качать фото и видео' : config.downloadType === 'photo' ? 'Только фото' : config.downloadType === 'video' ? 'Только видео' : 'Выключено'}</span>
              </div>
              <div id="mossad-gen-dl-type-group" style="display:flex;gap:4px;">
                <button type="button" class="mossad-dl-mode-btn" data-val="none" style="flex:1;background:${config.downloadType === 'none' ? '#374151' : '#1f2937'};border:1px solid ${config.downloadType === 'none' ? '#9ca3af' : '#374151'};border-radius:4px;color:${config.downloadType === 'none' ? '#fff' : '#9ca3af'};padding:5px 6px;cursor:pointer;font-size:11px;font-weight:bold;transition:all 0.2s;">✕ Не качать</button>
                <button type="button" class="mossad-dl-mode-btn" data-val="photo" style="flex:1;background:${config.downloadType === 'photo' ? '#1e3a8a' : '#1f2937'};border:1px solid ${config.downloadType === 'photo' ? '#3b82f6' : '#374151'};border-radius:4px;color:${config.downloadType === 'photo' ? '#93c5fd' : '#e5e7eb'};padding:5px 6px;cursor:pointer;font-size:11px;font-weight:bold;transition:all 0.2s;">📷 Фото</button>
                <button type="button" class="mossad-dl-mode-btn" data-val="video" style="flex:1;background:${config.downloadType === 'video' ? '#1e3a8a' : '#1f2937'};border:1px solid ${config.downloadType === 'video' ? '#3b82f6' : '#374151'};border-radius:4px;color:${config.downloadType === 'video' ? '#93c5fd' : '#e5e7eb'};padding:5px 6px;cursor:pointer;font-size:11px;font-weight:bold;transition:all 0.2s;">🎬 Видео</button>
                <button type="button" class="mossad-dl-mode-btn" data-val="all" style="flex:1;background:${config.downloadType === 'all' ? '#065f46' : '#1f2937'};border:1px solid ${config.downloadType === 'all' ? '#10b981' : '#374151'};border-radius:4px;color:${config.downloadType === 'all' ? '#6ee7b7' : '#e5e7eb'};padding:5px 6px;cursor:pointer;font-size:11px;font-weight:bold;transition:all 0.2s;">★ Всё</button>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;" title="v1.3.74: минус-слова для ${rootDomain} — через запятую, всегда убираются из {title} и {desc} (без учёта регистра). Текст с запятой или пробелами по краям — в кавычках: &quot; - Brave&quot;. В самом шаблоне то же делает {title--слово}">
              <span data-mossad-label="tplJunkLabel" style="white-space:nowrap;">${LH('tplJunkLabel')}</span>
              <input id="mossad-gen-junk" type="text" placeholder="Watch Online, &quot; - Brave&quot;" value="${mossadJunkText().replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"
                style="flex:1;min-width:0;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 6px;font-size:12px;">
            </div>
            <div style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;">
              <span title="Позиция пометки дубликата в имени файла: в конце имени или в середине">Пометка дубликата (DBL):</span>
              <select id="mossad-gen-dbl-pos" style="background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 6px;font-size:12px;">
                <option value="end" ${config.dblPosition === 'end' ? 'selected' : ''}>В конце имени (по умолчанию)</option>
                <option value="middle" ${config.dblPosition === 'middle' ? 'selected' : ''}>В середине имени</option>
              </select>
              <span style="font-size:11px;color:#9ca3af;margin-left:auto;display:flex;align-items:center;gap:6px;" title="Сквозной номер успешных закачек для ${rootDomain}">
                Закачек на сайте: <b id="mossad-gen-site-count" style="color:#38bdf8;">${typeof mossadGetSiteDlCount === 'function' ? mossadGetSiteDlCount() : 0}</b>
                <button id="mossad-btn-export-db-json" style="background:#1f2937;border:1px solid #4b5563;border-radius:4px;color:#34d399;padding:1px 7px;cursor:pointer;font-size:11px;font-weight:bold;" title="Экспортировать локальную базу хешей дедупликации в JSON-файл">📤 Экспорт</button>
                <button id="mossad-btn-import-db-json" style="background:#1f2937;border:1px solid #4b5563;border-radius:4px;color:#38bdf8;padding:1px 7px;cursor:pointer;font-size:11px;font-weight:bold;" title="Импортировать базу хешей из JSON-файла">📥 Импорт</button>
                <input id="mossad-file-db-general" type="file" accept=".json" style="display:none;">
              </span>
            </div>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;cursor:pointer;" title="Клик мышью вне окон MOSSAD сворачивает панель настроек виджета до краткого меню">
              <input id="mossad-cb-outside-close" type="checkbox" style="accent-color:#3b82f6;" ${config.closePanelOnOutsideClick !== false ? 'checked' : ''}>
              Сворачивать панель кликом вне её
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;cursor:pointer;" title="Уведомление «🔊 Звук включен / 🔇 Звук выключен» на ~5 с при переключении звука хоткеем. Крестик на нём закрывает только текущее уведомление">
              <input id="mossad-cb-sound-toast" type="checkbox" style="accent-color:#3b82f6;" ${config.showSoundToast !== false ? 'checked' : ''}>
              Показывать тост переключения звука
            </label>
            <!-- v1.4.35: 📺 Плавающее окно и медиаплеер (Play in Window) -->
            <div style="background:#111827;border:1px solid #374151;border-radius:6px;padding:8px;margin-bottom:8px;display:flex;flex-direction:column;gap:6px;">
              <div style="font-size:12px;font-weight:bold;color:#38bdf8;display:flex;align-items:center;justify-content:space-between;">
                <span>📺 Плавающее окно (Play in Window):</span>
                <select id="mossad-gen-play-win-mode" style="background:#1f2937;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 6px;font-size:11px;">
                  <option value="popup" ${config.playInWindowMode !== 'tab' ? 'selected' : ''}>Плавающее окно (Popup)</option>
                  <option value="tab" ${config.playInWindowMode === 'tab' ? 'selected' : ''}>Новая вкладка (Tab)</option>
                </select>
              </div>
              <label style="display:flex;align-items:center;gap:6px;font-size:11px;color:#e5e7eb;cursor:pointer;" title="Автоматически открывать воспроизводимое видео в плавающем окне при переходе на другую вкладку браузера">
                <input id="mossad-gen-float-tab-switch" type="checkbox" style="accent-color:#38bdf8;" ${config.floatOnTabSwitch ? 'checked' : ''}>
                <span>Открывать в плавающем окне при переключении на другую вкладку</span>
              </label>
              <div style="display:flex;align-items:center;gap:6px;font-size:11px;color:#9ca3af;flex-wrap:wrap;">
                <span>Размер (px):</span>
                <label style="display:flex;align-items:center;gap:2px;">Ш: <input id="mossad-gen-float-w" type="number" min="200" max="3840" step="10" value="${config.floatWinWidth || 854}" style="width:55px;background:#1f2937;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:11px;"></label>
                <label style="display:flex;align-items:center;gap:2px;">В: <input id="mossad-gen-float-h" type="number" min="150" max="2160" step="10" value="${config.floatWinHeight || 480}" style="width:55px;background:#1f2937;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:11px;"></label>
                <span>Позиция (px):</span>
                <label style="display:flex;align-items:center;gap:2px;">X: <input id="mossad-gen-float-x" type="number" min="0" max="3840" step="10" value="${config.floatWinLeft || 100}" style="width:50px;background:#1f2937;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:11px;"></label>
                <label style="display:flex;align-items:center;gap:2px;">Y: <input id="mossad-gen-float-y" type="number" min="0" max="2160" step="10" value="${config.floatWinTop || 100}" style="width:50px;background:#1f2937;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:11px;"></label>
                <button id="mossad-btn-test-float-win" type="button" style="background:#1f2937;border:1px solid #4b5563;border-radius:4px;color:#38bdf8;padding:2px 6px;cursor:pointer;font-size:11px;font-weight:bold;" title="Открыть окно для проверки геометрии">🎯 Проверить окно</button>
              </div>
              <div style="font-size:10px;color:#6b7280;">Координаты X/Y и размеры окна автоматически сохраняются в ПЗУ (GM) и GIT при перемещении окна мышью.</div>
            </div>
            ${(() => {
const B = mossadBeepsRead();
const tf = (id, v, w, tip) => `<input id="${id}" type="text" inputmode="numeric" value="${v}" title="${tip}" style="width:${w}px;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:12px;">`;
const row = (k, name) => `
                <div class="mossad-beep-row" data-beep="${k}" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:3px 0 0 18px;">
                  <label style="display:flex;align-items:center;gap:4px;cursor:pointer;min-width:150px;"><input id="mossad-beep-${k}-on" type="checkbox" style="accent-color:#3b82f6;" ${B[k].on ? 'checked' : ''}>${name}</label>
                  Гц ${tf(`mossad-beep-${k}-hz`, B[k].hz, 52, 'Высота тона, Гц (50–8000). Низкий ≈ 200–400, высокий ≈ 1000–2000')}
                  раз ${tf(`mossad-beep-${k}-count`, B[k].count, 28, 'Сколько гудков подряд (1–5)')}
                  мс ${tf(`mossad-beep-${k}-ms`, B[k].ms, 40, 'Длительность одного гудка, мс (20–1000)')}
                  <button id="mossad-beep-${k}-test" type="button" title="Проиграть с текущими значениями полей" style="background:#374151;border:1px solid #4b5563;border-radius:4px;color:#e5e7eb;cursor:pointer;font-size:11px;padding:1px 7px;">▶</button>
                </div>`;
return `
            <div id="mossad-beeps" style="font-size:12px;color:#d1d5db;margin-bottom:6px;" title="Звуковые сигналы скачивания. Сохраняются для всех сайтов">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input id="mossad-beep-on" type="checkbox" style="accent-color:#3b82f6;" ${B.on ? 'checked' : ''}>🔔 Сигналы скачивания</label>
                <span>громкость, %</span>${tf('mossad-beep-volume', B.volume, 36, 'Громкость сигналов, % (0–100)')}
              </div>
              ${row('dup', '«Уже скачивали»')}
              ${row('start', 'Скачивание началось')}
            </div>`;
})()}
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;" title="После клика «Собрать» на /imagine/saved скрипт столько секунд подхватывает ссылки, подгружаемые при скролле (каждый клик продлевает; закрывается при старте слайдшоу)">
              Досбор после «Собрать», сек:
              <input id="mossad-collect-watch-sec" type="number" min="5" max="600" step="5" value="${Number(config.collectWatchSec) || 30}" style="width:56px;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:12px;">
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;" title="Высота списка (плейлиста) при открытии — столько строк видно без прокрутки (если размер не менялся вручную; кнопка ⤢ в списке сбрасывает к этому значению)">
              Список: видимых строк при открытии:
              <input id="mossad-playlist-rows" type="number" min="5" max="200" step="1" value="${Number(config.playlistRows) || 30}" style="width:56px;background:#111827;border:1px solid #374151;border-radius:4px;color:#e5e7eb;padding:2px 4px;font-size:12px;">
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#d1d5db;margin-bottom:6px;cursor:pointer;" title="Пишет в консоль браузера ([MOSSAD DBG]) кто и почему запустил каждый шаг слайдшоу, а также шаги удаления. Для диагностики; по умолчанию выключено">
              <input id="mossad-cb-debug" type="checkbox" style="accent-color:#f59e0b;" ${config.debugSlideshow ? 'checked' : ''}>
              Debug-лог слайдшоу/удаления
              <button id="mossad-debug-copy" title="Скопировать последние записи debug-лога в буфер обмена (и вывести таблицей в консоль)" style="margin-left:auto;background:#374151;border:1px solid #4b5563;border-radius:4px;color:#fbbf24;padding:1px 8px;cursor:pointer;font-size:11px;" data-mossad-label="debugCopy">${LH('debugCopy')}</button>
            </label>
            <details style="background:#0b1220;border:1px solid #1e293b;border-radius:8px;padding:8px 12px;font-size:11px;color:#94a3b8;cursor:pointer;margin-bottom:8px;">
                <summary style="font-weight:600;color:#cbd5e1;user-select:none;outline:none;" title="Нажмите для справки о глобальных и локальных настройках">
                    💡 Справка: Где глобальные настройки, а где сугубо для этого сайта?
                </summary>
                <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;line-height:1.4;cursor:default;">
                    <div><b style="color:#60a5fa;">🌐 Глобальные (общие для ВСЕХ сайтов):</b> Горячие клавиши (хоткеи), звуковые сигналы (бипы), DND модификатор (Ctrl/Alt/Shift), список сайтов в Tampermonkey. Настроив их однажды, вы используете их везде одинаково.</div>
                    <div><b style="color:#34d399;">🎯 Сугубо для этого сайта (${rootDomain}):</b> Шаблон имени файла, направление D-pad, индивидуальные задержки фото/видео, база защиты от повторных скачиваний (дедупликация). Они изолированы и не влияют на другие сайты.</div>
                </div>
            </details>
            <div style="font-size:10px; color:#6b7280; margin-bottom:8px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span>v${SCRIPT_VERSION} · 2026-12-01</span>
              <a href="https://raw.githubusercontent.com/eldmans/tm-scripts/grok/mossad.user.js" 
                 title="Обновить скрипт в Tampermonkey" 
                 style="color:#60a5fa; text-decoration:none; font-size:13px; font-weight:bold; cursor:pointer;" data-mossad-label="updateLink">${LH('updateLink')}</a>
            </div>
            </div>
            <div data-pane="hotkeys" style="display:none; flex-direction:column; gap:8px;">
            <div style="background:rgba(16, 185, 129, 0.12); border:1px solid rgba(16, 185, 129, 0.3); border-radius:6px; padding:6px 10px; margin-bottom:6px; display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:11px;">
              <span style="color:#34d399;">💡 Изменения сохраняются сразу и при закрытии окна — для всех сайтов. Порядок строк — перетаскиванием за название</span>
            </div>
            <div id="mossad-hk-list" style="display:flex; flex-direction:column; gap:8px; max-height:calc(85vh - 230px); overflow-y:auto; padding-right:4px;"></div>
              <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                <div id="mossad-hk-defaults-box" style="border:1px solid #6b7280; border-radius:8px; padding:3px 6px 5px; display:flex; flex-direction:column; align-items:center; gap:3px;">
                  <span style="font-size:11px;color:#9ca3af;" data-mossad-label="hkDefaultsLabel">${LH('hkDefaultsLabel')}</span>
                  <div style="display:flex; gap:6px;">
                    <button id="mossad-hk-reset" title="Сбросить клавиши к умолчаниям (этого сайта, если сохранены «Для домена», иначе общим сохранённым или заводским). Закреплённые 🔒 не меняются" style="background:#374151; border:1px solid #4b5563; padding:5px 10px; border-radius:6px; color:#f87171; cursor:pointer; font-weight:bold; font-size:12px;" data-mossad-label="hkResetKeys">${LH('hkResetKeys')}</button>
                    <button id="mossad-hk-order-reset" title="Сбросить порядок строк к умолчанию. Закреплённые 🔒 остаются на месте" style="background:#374151; border:1px solid #4b5563; padding:5px 10px; border-radius:6px; color:#e5e7eb; cursor:pointer; font-weight:bold; font-size:12px;" data-mossad-label="hkResetOrder">${LH('hkResetOrder')}</button>
                  </div>
                </div>
                <button id="mossad-hk-apply-domain" title="Все действующие клавиши — «Только для этого сайта» (${rootDomain}): одинаковые на всех страницах ${rootDomain} во всех контейнерах, правка общих их не меняет. Общие клавиши и умолчания не меняются" style="background:#831843; border:1px solid #ec4899; padding:5px 10px; border-radius:6px; color:#fce7f3; cursor:pointer; font-weight:bold; font-size:12px;" data-mossad-label="hkForDomain" data-mossad-suf=" ${HK_DOMAIN_SHORT}">${LH('hkForDomain')} ${HK_DOMAIN_SHORT}</button>
                <button id="mossad-hk-apply-all" title="Действующие клавиши этого сайта — на все сайты: общие клавиши и «свои» клавиши других сайтов (кроме действий, работающих только там). Умолчания для «Клавиши» (сброс) не меняются" style="background:#1e3a8a; border:1px solid #3b82f6; padding:5px 10px; border-radius:6px; color:#e5e7eb; cursor:pointer; font-weight:bold; font-size:12px;" data-mossad-label="hkApplyAll">${LH('hkApplyAll')}</button>
                <button id="mossad-hk-save-defaults" title="Сменить умолчания (к ним возвращает «Клавиши»): окно выбора — для ${rootDomain} / для общих / для не закреплённых / для всего (последние три — с примером на сложение)" style="background:#7f1d1d; border:1px solid #ef4444; padding:5px 10px; border-radius:6px; color:#fee2e2; cursor:pointer; font-weight:bold; font-size:12px;" data-mossad-label="hkSaveDefaults">${LH('hkSaveDefaults')}</button>
              </div>
            </div>
            <div data-pane="defaults" style="display:none; flex-direction:column; gap:6px;">
              <div id="mossad-def-status" style="font-size:11px;color:#9ca3af;line-height:1.35;"></div>
              <div id="mossad-def-form" style="display:grid; grid-template-columns:auto 1fr auto; gap:4px 10px; align-items:center; overflow-y:auto; max-height:calc(85vh - 260px); padding-right:4px; font-size:12px; color:#d1d5db;"></div>
              <div style="display:flex; flex-wrap:wrap; gap:6px;">
                <button id="mossad-def-save" style="background:#374151;border:1px solid #4b5563;padding:5px 9px;border-radius:6px;color:#e5e7eb;cursor:pointer;font-weight:bold;font-size:11px;background:#065f46;border-color:#10b981;" title="Записать форму как умолчания для всех сайтов без своих настроек">💾 Сохранить как умолчания</button>
                <button id="mossad-def-take" style="background:#374151;border:1px solid #4b5563;padding:5px 9px;border-radius:6px;color:#e5e7eb;cursor:pointer;font-weight:bold;font-size:11px;" title="Заполнить форму текущими настройками этого сайта (без записи)">⬇ Взять текущие настройки сайта</button>
                <button id="mossad-def-factory" style="background:#374151;border:1px solid #4b5563;padding:5px 9px;border-radius:6px;color:#e5e7eb;cursor:pointer;font-weight:bold;font-size:11px;color:#f87171;" title="Удалить сохранённые умолчания — снова действуют заводские">↺ Сбросить к заводским</button>
                <button id="mossad-def-apply-all" style="background:#1e3a8a;border:1px solid #3b82f6;padding:5px 9px;border-radius:6px;color:#e5e7eb;cursor:pointer;font-weight:bold;font-size:11px;" title="Сохранить умолчания и перезаписать отмеченные (⇄) настройки на всех сайтах во всех контейнерах: при следующей загрузке, а в открытых вкладках — сразу">⇄ Применить во всех контейнерах</button>
                <button id="mossad-def-apply" style="background:#374151;border:1px solid #4b5563;padding:5px 9px;border-radius:6px;color:#e5e7eb;cursor:pointer;font-weight:bold;font-size:11px;color:#60a5fa;" title="Записать значения формы в настройки ЭТОГО сайта">➜ Применить к этому сайту</button>
              </div>
            </div>
            <div data-pane="video" style="display:none; flex-direction:column; gap:6px; overflow-y:auto; max-height:calc(85vh - 160px); padding-right:4px;"></div>
            <div data-pane="quota" style="display:none; flex-direction:column; gap:6px; overflow-y:auto; max-height:calc(85vh - 160px); padding-right:4px;"></div>
            <div data-pane="labels" style="display:none; flex-direction:column; gap:6px;"></div>
            <div data-pane="todos" style="display:none; flex-direction:column; gap:6px;"></div>
            <div data-pane="sites" style="display:none; flex-direction:column; gap:6px;"></div>
            <div style="display:flex; justify-content:space-between; margin-top:10px; gap:8px;">
                <span></span>
                <div style="display:flex; gap:6px;">
                    <button id="mossad-hk-close" title="Закрыть (настройки сохраняются)" style="background:#374151; border:1px solid #4b5563; padding:6px 14px; border-radius:6px; color:#e5e7eb; cursor:pointer; font-weight:bold; font-size:12px;" data-mossad-label="close">${LH('close')}</button>
                </div>
            </div>
        `;
const list = modal.querySelector('#mossad-hk-list');
const HOTKEY_CATEGORIES = [
{ id: 'cat-player', title: '🎬 Слайд-шоу и медиаплеер', keys: ['galleryPlayPause', 'slideshowStart', 'galleryStop', 'playPause', 'sound', 'expand', 'xvDoubleSize', 'stickyPlayer', 'playInWindow'] },
{ id: 'cat-nav', title: '🎞 Листание и навигация по кадрам', keys: ['nextSlide', 'prevSlide', 'nextGroup', 'prevGroup', 'rewind', 'grokFirstSlide', 'grokHistBack', 'grokHistFwd', 'grokLastSlide'] },
{ id: 'cat-dl', title: '⭳ Скачивание, апскейл и удаление', keys: ['download', 'upscale', 'deleteVid', 'duplicateNext', 'generate'] },
{ id: 'cat-ui', title: '🛠 Меню, окна и утилиты', keys: ['updateScript', 'slideshowPanel', 'help', 'history', 'snapWidget', 'openTodos', 'grokCycle'] }
];
const keysMap = {
galleryPlayPause: 'Большое слайдшоу: Плей/Пауза',
slideshowStart: 'Малое слайдшоу / ракета',
galleryStop: 'Стоп большого слайдшоу',
playPause: 'Пауза/Плей видео',
sound: 'Звук вкл/выкл',
expand: '⛶ Развернуть / полный экран',
xvDoubleSize: '🔲 Большой режим плеера / Large Mode',
stickyPlayer: '📌 Закрепить видео в углу (Sticky Player)',
playInWindow: '📺 Плавающее окно (Play in Window)',
nextSlide: 'Следующий слайд',
prevSlide: 'Предыдущий слайд',
nextGroup: 'Следующая группа',
prevGroup: 'Предыдущая группа',
rewind: 'Мотать в начало / шаг назад',
grokFirstSlide: 'Grok — первый кадр/слайд диалога',
grokHistBack: 'Grok — назад по истории слайдов',
grokHistFwd: 'Grok — вперёд по истории слайдов',
grokLastSlide: 'Grok — последний кадр/слайд диалога',
download: 'Скачать медиа',
upscale: 'Улучшить качество',
deleteVid: 'Удалить видео/пост',
duplicateNext: 'Дублировать в фоне + Слайд',
generate: 'Генерация Space / Отправка Grok',
updateScript: 'Обновить скрипт с GitHub',
slideshowPanel: 'Меню: полное / краткое / скрыть',
help: 'Настройки клавиш',
history: 'Переход в Saved Grok',
snapWidget: 'Привязать виджет к верхнему краю',
openTodos: 'Открыть «📝 Тудушки»',
grokCycle: 'Grok — цикл промпта'
};
const renderHotkeyRow = (k) => {
const row = document.createElement('div');
row.dataset.hk = k;
row.style.cssText = `display:flex; justify-content:space-between; align-items:center; background:#1f2937; padding:8px 12px; border-radius:6px; border:1px solid #374151; box-sizing:border-box;`;
const label = document.createElement('span');
label.className = 'mossad-hk-handle';
label.textContent = keysMap[k];
label.title = 'Перетащите, чтобы изменить порядок';
label.style.cssText = 'font-size:13px; flex:1; cursor:grab; user-select:none; -webkit-user-select:none; touch-action:none; padding-right:8px;';
const slotDiv = document.createElement('div');
slotDiv.style.cssText = 'display:flex; gap:2px; align-items:center;';
const cur = () => normalizeHotkeyBinding(config.hk[k]);
const setHk = (h) => { config.hk[k] = normalizeHotkeyBinding(h); Settings.save(); };
const btn = document.createElement('button');
btn.className = 'mossad-hk-key';
btn.style.cssText = `background:#374151; border:none; color:#3b82f6; padding:4px 10px; border-radius:4px; cursor:pointer; min-width:60px; font-weight:bold; font-size:12px; text-align:center;`;
btn.textContent = formatHotkey(cur());
const resetBtn = document.createElement('button');
resetBtn.className = 'mossad-hk-key-reset';
resetBtn.textContent = '↺';
resetBtn.title = 'Клавиша по умолчанию';
resetBtn.style.cssText = `background:transparent; border:none; color:#9ca3af; cursor:pointer; padding:0 2px; font-size:12px;`;
const disableBtn = document.createElement('button');
disableBtn.className = 'mossad-hk-key-off';
disableBtn.textContent = '—';
disableBtn.title = 'Отключить';
disableBtn.style.cssText = `background:transparent; border:none; color:#ef4444; cursor:pointer; padding:0 2px; font-size:12px; font-weight:bold;`;
btn.onclick = () => {
btn.textContent = '...';
btn.style.color = '#ef4444';
window.capturingFor = k;
const handler = (e) => {
e.preventDefault(); e.stopPropagation();
if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(e.key)) return;
document.removeEventListener('keydown', handler, true);
window.capturingFor = null;
if (e.key === 'Escape') {
btn.textContent = formatHotkey(cur());
btn.style.color = '#3b82f6';
return;
}
const usKey = mossadUsKeyForCode(e.code || '');
const recKey = (usKey && /^[a-z]$/.test(usKey) && typeof e.key === 'string' && /[^\x00-\x7f]/.test(e.key)) ? usKey : e.key;
const newHk = { key: recKey, code: e.code || '', ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey };
assignWithConflictCheck(newHk);
};
document.addEventListener('keydown', handler, true);
};
const assignWithConflictCheck = (newHk) => {
const prevBox = row.querySelector('.mossad-hk-conflict');
if (prevBox) prevBox.remove();
const others = hotkeyConflicts(k, newHk, Object.keys(keysMap));
const spd = mossadSpeedOwners(newHk, hotkeyComboId);
const pinNote = (rootDomain.includes('pinterest.') && typeof pinterestJumpMode === 'function' && pinterestJumpMode() !== 'off') &&
!newHk.ctrl && !newHk.alt && !newHk.meta && PIN_JUMP_ALL_CODES.includes(newHk.code || mossadCodeForKey(newHk.key));
if (!others.length && !spd.length) {
setHk(newHk);
btn.textContent = formatHotkey(cur()); btn.style.color = '#3b82f6';
if (pinNote) showToast(L('hkPinJumpNote'));
if (typeof modal._mossadPaintDupes === 'function') modal._mossadPaintDupes();
return;
}
btn.textContent = formatHotkey(normalizeHotkeyBinding(newHk)); btn.style.color = '#fbbf24';
const box = document.createElement('div');
box.className = 'mossad-hk-conflict';
box.style.cssText = 'flex-basis:100%; margin-top:6px; font-size:12px; color:#fbbf24; display:flex; gap:6px; align-items:center; flex-wrap:wrap;';
const names = others.map(o => keysMap[o] || o).concat(spd.map(o => o.label)).join(', ');
box.innerHTML = `<span>${LH('hkConflict')} <b></b>. ${LH('hkConflictAsk')}</span>` +
`<button class="mossad-hk-yes" style="background:#b91c1c;border:none;color:#fff;border-radius:4px;padding:2px 8px;cursor:pointer;font-size:12px;">${LH('hkYes')}</button>` +
`<button class="mossad-hk-no" style="background:#374151;border:none;color:#e5e7eb;border-radius:4px;padding:2px 8px;cursor:pointer;font-size:12px;">${LH('hkCancel')}</button>` +
(pinNote ? `<span style="color:#9ca3af;">${LH('hkPinJumpNote')}</span>` : '');
box.querySelector('b').textContent = names;
row.style.flexWrap = 'wrap';
row.appendChild(box);
box.querySelector('.mossad-hk-yes').onclick = (ev) => {
ev.stopPropagation();
others.forEach(o => { config.hk[o] = normalizeHotkeyBinding(null); });
spd.forEach(o => o.clear());
setHk(newHk);
box.remove();
if (typeof modal._mossadRenderHotkeys === 'function') modal._mossadRenderHotkeys();
showToast(`⌨️ ${formatHotkey(cur())} → ${keysMap[k] || k}; ${L('hkCleared')} ${names}`);
};
box.querySelector('.mossad-hk-no').onclick = (ev) => {
ev.stopPropagation();
box.remove();
btn.textContent = formatHotkey(cur()); btn.style.color = '#3b82f6';
};
};
resetBtn.onclick = () => {
if (row.dataset.pinned) return;
const def = hotkeyDefaultFor(k);
if (!normalizeHotkeyBinding(def).key) { setHk(def); btn.textContent = formatHotkey(cur()); return; }
assignWithConflictCheck(def);
};
disableBtn.onclick = () => {
setHk(null);
btn.textContent = formatHotkey(cur());
};
const mkMini = (cls, key, title) => {
const b = document.createElement('button');
b.className = cls;
b.title = title;
b.style.cssText = 'background:transparent; border:none; color:#9ca3af; cursor:pointer; padding:0 2px; font-size:12px; line-height:1;';
mossadLabelEl(b, key);
return b;
};
const sep = document.createElement('span');
sep.style.cssText = 'width:1px; height:14px; background:#374151; margin:0 3px;';
slotDiv.append(btn, resetBtn, disableBtn, sep,
mkMini('mossad-hk-top', 'hkTop', 'Вверх до края секции; с верха общих — в «Только для этого сайта»'),
mkMini('mossad-hk-bottom', 'hkBottom', 'Вниз до края секции; с низа секции сайта — в «Общие»'),
mkMini('mossad-hk-pin', 'hkPin', 'Закрепить строку на месте'));
row.append(label, slotDiv);
return row;
};
const paintPinned = (row, pinned) => {
row.dataset.pinned = pinned ? '1' : '';
const label = row.querySelector('.mossad-hk-handle');
if (label) {
label.style.cursor = pinned ? 'default' : 'grab';
label.title = pinned ? 'Строка закреплена (🔓 — открепить)' : 'Перетащите, чтобы изменить порядок';
}
const pinBtn = row.querySelector('.mossad-hk-pin');
if (pinBtn) {
mossadLabelEl(pinBtn, pinned ? 'hkUnpin' : 'hkPin');
pinBtn.title = pinned ? 'Открепить строку' : 'Закрепить строку на месте';
pinBtn.style.color = pinned ? '#fbbf24' : '#9ca3af';
}
row.querySelectorAll('.mossad-hk-top, .mossad-hk-bottom, .mossad-hk-key-reset').forEach(b => {
b.disabled = !!pinned;
b.style.opacity = pinned ? '0.3' : '1';
b.style.cursor = pinned ? 'default' : 'pointer';
});
row.style.borderColor = pinned ? 'rgba(251,191,36,0.45)' : '#374151';
};
const paintDupes = () => {
const groups = hotkeyDuplicateGroups(Object.keys(keysMap));
const dupOf = {};
groups.forEach(g => g.forEach(k => { dupOf[k] = g.filter(x => x !== k); }));
Array.from(list.children).forEach(r => {
const b = r.querySelector && r.querySelector('.mossad-hk-key');
if (!b) return;
const sp = mossadSpeedOwners(config.hk[r.dataset.hk], hotkeyComboId).map(o => o.label);
const d0 = dupOf[r.dataset.hk];
const d = (d0 || sp.length) ? (d0 || []).concat(sp) : null;
b.style.outline = d ? '2px solid #ef4444' : '';
b.style.color = d ? '#f87171' : '#3b82f6';
b.title = d ? `${L('hkDupHint')} ${d.map(x => keysMap[x] || x).join(', ')}` : '';
r.dataset.dup = d ? '1' : '';
});
};
modal._mossadPaintDupes = paintDupes;
const mkSecHead = (cls, text, hint) => {
const h = document.createElement('div');
h.className = cls;
h.style.cssText = 'font-size:11px; font-weight:bold; color:#9ca3af; text-transform:uppercase; letter-spacing:0.04em; padding:2px 2px 0;' +
(cls === 'mossad-hk-sep' ? ' border-top:2px solid #4b5563; margin-top:4px; padding-top:8px;' : '');
h.textContent = text;
if (hint) {
const sp = document.createElement('span');
sp.className = 'mossad-hk-sec-hint';
sp.style.cssText = 'display:block; font-weight:normal; text-transform:none; letter-spacing:0; color:#6b7280; font-size:11px;';
sp.textContent = hint;
h.appendChild(sp);
}
return h;
};
const hkSep = () => list.querySelector('.mossad-hk-sep');
const renderHotkeyList = () => {
list.innerHTML = '';
const pinned = new Set(getHotkeyPinned());
const all = Object.keys(keysMap);
const siteSet = new Set(mossadHkSiteKeys().filter(k => keysMap[k]));
const siteKeys = orderedHotkeyKeys(all.filter(k => siteSet.has(k)), mossadHkSiteEntry().order);
const globalKeys = orderedHotkeyKeys(all, getHotkeyOrder()).filter(k => !siteSet.has(k));
list.append(mkSecHead('mossad-hk-sec-site', `${L('hkSecSite')} (${rootDomain})`, siteKeys.length ? '' : L('hkSecSiteEmpty')));
const addRow = (k, site, catId) => {
const row = renderHotkeyRow(k);
row.dataset.site = site ? '1' : '';
if (catId) row.dataset.cat = catId;
paintPinned(row, pinned.has(k));
list.append(row);
};
siteKeys.forEach(k => addRow(k, true));
list.append(mkSecHead('mossad-hk-sep', L('hkSecGlobal')));
HOTKEY_CATEGORIES.forEach(cat => {
const catKeys = cat.keys.filter(k => globalKeys.includes(k));
if (catKeys.length) {
const head = document.createElement('div');
head.className = 'mossad-hk-cat-head';
head.dataset.cat = cat.id;
head.style.cssText = 'font-size:11px; font-weight:bold; color:#60a5fa; text-transform:uppercase; letter-spacing:0.04em; padding:6px 2px 2px; margin-top:8px; border-bottom:1px solid rgba(255,255,255,0.06); display:flex; justify-content:space-between; align-items:center;';
head.innerHTML = `<span>${cat.title}</span><span style="font-size:10px; color:#9ca3af; font-weight:normal;">(${catKeys.length})</span>`;
list.append(head);
catKeys.forEach(k => addRow(k, false, cat.id));
}
});
const categorized = new Set(HOTKEY_CATEGORIES.flatMap(c => c.keys));
const uncategorized = globalKeys.filter(k => !categorized.has(k));
if (uncategorized.length) {
uncategorized.forEach(k => addRow(k, false, 'cat-other'));
}
paintDupes();
};
const hkSections = () => {
const out = { site: [], global: [] };
let past = false;
Array.from(list.children).forEach(el => {
if (el.classList && el.classList.contains('mossad-hk-sep')) { past = true; return; }
if (el.dataset && el.dataset.hk) out[past ? 'global' : 'site'].push(el.dataset.hk);
});
return out;
};
const mergeGlobalOrder = (visible) => {
const all = Object.keys(keysMap);
const full = orderedHotkeyKeys(all, getHotkeyOrder());
const vis = new Set(visible), q = visible.slice(), out = [];
full.forEach(k => { if (vis.has(k)) { if (q.length) out.push(q.shift()); } else out.push(k); });
return out.concat(q);
};
const commitSections = (siteOrder, globalOrder) => {
const wasSite = new Set(mossadHkSiteKeys());
siteOrder.forEach(k => { if (!wasSite.has(k)) mossadHkSetSite(k, true, siteOrder); });
globalOrder.forEach(k => { if (wasSite.has(k)) mossadHkSetSite(k, false); });
mossadHkSaveSiteOrder(siteOrder);
saveHotkeyOrder(mergeGlobalOrder(globalOrder));
const moved = siteOrder.some(k => !wasSite.has(k)) || globalOrder.some(k => wasSite.has(k));
if (moved) { renderHotkeyList(); if (window.updateWidgetUI) window.updateWidgetUI(); return; }
const byKey = {};
Array.from(list.children).forEach(r => { if (r.dataset && r.dataset.hk) byKey[r.dataset.hk] = r; });
const sep = hkSep();
siteOrder.forEach(k => { if (byKey[k]) list.insertBefore(byKey[k], sep); });
globalOrder.forEach(k => { if (byKey[k]) list.appendChild(byKey[k]); });
};
list.addEventListener('click', (e) => {
const b = e.target && e.target.closest ? e.target.closest('.mossad-hk-top, .mossad-hk-bottom, .mossad-hk-pin') : null;
if (!b || !list.contains(b)) return;
e.preventDefault();
e.stopPropagation();
const row = b.closest('[data-hk]');
const k = row && row.dataset.hk;
if (!k) return;
const cur = Array.from(list.children).filter(r => r.dataset && r.dataset.hk).map(r => r.dataset.hk);
const pinned = getHotkeyPinned();
if (b.classList.contains('mossad-hk-pin')) {
const isPinned = pinned.includes(k);
const next = isPinned ? pinned.filter(x => x !== k) : pinned.concat(k);
saveHotkeyPinned(next);
saveHotkeyOrder(cur);
paintPinned(row, !isPinned);
return;
}
if (pinned.includes(k)) return;
const sec = hkSections();
const inSite = sec.site.includes(k);
const up = b.classList.contains('mossad-hk-top');
const curSec = inSite ? sec.site : sec.global;
const rest = curSec.filter(x => x !== k);
const moved = hkOrderKeepPinned(up ? [k].concat(rest) : rest.concat(k), curSec, pinned);
if (moved.join('|') !== curSec.join('|')) {
if (inSite) commitSections(moved, sec.global); else commitSections(sec.site, moved);
return;
}
if (up && !inSite) commitSections(sec.site.concat(k), sec.global.filter(x => x !== k));
else if (!up && inSite) commitSections(sec.site.filter(x => x !== k), [k].concat(sec.global));
});
renderHotkeyList();
list.style.position = 'relative';
let hkDrag = null;
const hkRows = () => Array.from(list.children).filter(el => el.dataset && el.dataset.hk);
const onDragMove = (e) => {
const d = hkDrag;
if (!d || (d.pointerId != null && e.pointerId != null && e.pointerId !== d.pointerId)) return;
const dy = e.clientY - d.startY;
if (!d.active) {
if (Math.abs(dy) < 4) return;
d.active = true;
const h = d.row.offsetHeight || d.row.getBoundingClientRect().height || 36;
d.ph = document.createElement('div');
d.ph.className = 'mossad-hk-placeholder';
d.ph.style.cssText = `height:${h}px; border:1px dashed #3b82f6; border-radius:6px; background:rgba(59,130,246,0.08); box-sizing:border-box; flex:none;`;
d.startTop = d.row.offsetTop;
list.insertBefore(d.ph, d.row);
d.row.style.position = 'absolute';
d.row.style.left = '0';
d.row.style.right = '4px';
d.row.style.zIndex = '2';
d.row.style.opacity = '0.92';
d.row.style.boxShadow = '0 6px 18px rgba(0,0,0,0.55)';
d.row.style.pointerEvents = 'none';
d.label.style.cursor = 'grabbing';
d.prevBodyCursor = document.body.style.cursor;
document.body.style.cursor = 'grabbing';
modal.dataset.dragging = '1';
}
e.preventDefault();
d.row.style.top = `${d.startTop + dy + (list.scrollTop - d.startScroll)}px`;
const others = Array.from(list.children).filter(r => r !== d.row && r !== d.ph && ((r.dataset && r.dataset.hk) || r.classList.contains('mossad-hk-sep')));
let before = null;
for (const r of others) {
const rc = r.getBoundingClientRect();
if (e.clientY < rc.top + rc.height / 2) { before = r; break; }
}
if (before) { if (d.ph.nextSibling !== before) list.insertBefore(d.ph, before); }
else if (list.lastChild !== d.ph) list.appendChild(d.ph);
const lr = list.getBoundingClientRect();
if (lr.height > 0) {
if (e.clientY < lr.top + 24) list.scrollTop -= 12;
else if (e.clientY > lr.bottom - 24) list.scrollTop += 12;
}
};
const endDrag = (e) => {
const d = hkDrag;
if (!d || (e && d.pointerId != null && e.pointerId != null && e.pointerId !== d.pointerId)) return;
hkDrag = null;
document.removeEventListener('pointermove', onDragMove, true);
document.removeEventListener('pointerup', endDrag, true);
document.removeEventListener('pointercancel', endDrag, true);
try { if (d.label.releasePointerCapture && d.pointerId != null) d.label.releasePointerCapture(d.pointerId); } catch (err) {}
d.label.style.cursor = 'grab';
if (!d.active) return;
['position', 'left', 'right', 'top', 'zIndex', 'opacity', 'boxShadow', 'pointerEvents'].forEach(p => { d.row.style[p] = ''; });
if (d.ph && d.ph.parentNode === list) { list.insertBefore(d.row, d.ph); d.ph.remove(); }
document.body.style.cursor = d.prevBodyCursor || '';
delete modal.dataset.dragging;
modal._mossadSuppressClickUntil = Date.now() + 300;
const sec = hkSections();
const pin = getHotkeyPinned();
const before = d.sectionsBefore;
const siteO = hkOrderKeepPinned(sec.site, before.site.filter(x => sec.site.includes(x)), pin).concat(sec.site.filter(x => !before.site.includes(x)));
const globO = hkOrderKeepPinned(sec.global, before.global.filter(x => sec.global.includes(x)), pin).concat(sec.global.filter(x => !before.global.includes(x)));
if (siteO.join('|') !== before.site.join('|') || globO.join('|') !== before.global.join('|')) commitSections(siteO, globO);
};
list.addEventListener('pointerdown', (e) => {
const label = e.target && e.target.closest ? e.target.closest('.mossad-hk-handle') : null;
if (!label || !list.contains(label) || hkDrag) return;
if (e.button != null && e.button !== 0) return;
if (window.capturingFor !== null && window.capturingFor !== undefined) return;
e.preventDefault();
const row = label.closest('[data-hk]');
if (row && row.dataset.pinned) return;
hkDrag = { row, label, pointerId: e.pointerId, startY: e.clientY, startScroll: list.scrollTop, active: false, ph: null, orderBefore: hkRows().map(r => r.dataset.hk).join('|'), sectionsBefore: hkSections() };
try { if (label.setPointerCapture && e.pointerId != null) label.setPointerCapture(e.pointerId); } catch (err) {}
document.addEventListener('pointermove', onDragMove, true);
document.addEventListener('pointerup', endDrag, true);
document.addEventListener('pointercancel', endDrag, true);
});
modal._mossadEndDrag = () => endDrag(null);
document.body.appendChild(modal);
const restored = mossadWinAttach(modal, 'settings', { handle: modal.firstElementChild, onGeom: (m) => {
if (!m.style.height || m.style.height === 'auto') return;
m.querySelectorAll('[data-pane]').forEach(p => { p.style.maxHeight = 'none'; p.style.flex = '1 1 auto'; p.style.minHeight = '0'; p.style.overflowY = 'auto'; });
} });
if (!restored) {
mossadDockUnderWidget(modal);
}
function initCursiteTab(m) {
const pane = m.querySelector('[data-pane="cursite"]');
if (!pane || pane.dataset.initialized) return;
pane.dataset.initialized = 'true';
const inSub = pane.querySelector('#mossad-site-subfolder');
const btnSub = pane.querySelector('#mossad-btn-save-subfolder');
if (btnSub && inSub) {
btnSub.onclick = () => {
const saved = mossadSetSiteSubfolder(inSub.value);
inSub.value = saved;
showToast(`📁 Папка для ${rootDomain}: ${saved || 'корень Загрузок'}`);
};
}
const inAcc = pane.querySelector('#mossad-site-account');
const btnSaveAcc = pane.querySelector('#mossad-btn-save-site-account');
const btnClearAcc = pane.querySelector('#mossad-btn-clear-site-account');
if (btnSaveAcc && inAcc) {
btnSaveAcc.onclick = () => {
const saved = typeof mossadSetAccount === 'function' ? mossadSetAccount(inAcc.value) : inAcc.value.trim();
inAcc.value = saved;
showToast(saved ? `👤 Аккаунт сохранён: ${saved}` : '👤 Аккаунт очищен');
};
}
if (btnClearAcc && inAcc) {
btnClearAcc.onclick = () => {
if (typeof mossadSetAccount === 'function') mossadSetAccount('');
if (typeof mossadSetAccountSkipped === 'function') mossadSetAccountSkipped(false);
inAcc.value = '';
showToast('↺ Аккаунт сброшен (спросит при следующем скачивании)');
};
}
if (rootDomain === 'grok.com') {
pane.querySelectorAll('.mossad-grok-ui-btn').forEach(btn => {
btn.onclick = () => {
if (typeof grokSetUiMode === 'function') {
const m = grokSetUiMode(btn.dataset.mode);
showToast(`🤖 Интерфейс Grok: ${m === 'auto' ? `Auto (${grokEffectiveUiMode()})` : m.toUpperCase()}`);
}
};
});
if (typeof grokRefreshUiModeBadges === 'function') grokRefreshUiModeBadges();
}
const inTpl = pane.querySelector('#mossad-site-tpl');
const btnSaveTpl = pane.querySelector('#mossad-btn-save-site-tpl');
const btnResetTpl = pane.querySelector('#mossad-btn-reset-site-tpl');
const btnTplHelp = pane.querySelector('#mossad-btn-site-tpl-help');
if (btnSaveTpl && inTpl) {
btnSaveTpl.onclick = () => {
const val = inTpl.value.trim();
if (typeof GM_setValue === 'function') {
GM_setValue('mossad_tpl_' + rootDomain, val);
}
config.filenameTemplate = val;
if (typeof Settings !== 'undefined' && Settings.save) Settings.save();
showToast(`💾 Шаблон сохранён для ${rootDomain}`);
};
}
if (btnResetTpl && inTpl) {
btnResetTpl.onclick = () => {
if (typeof GM_deleteValue === 'function') {
GM_deleteValue('mossad_tpl_' + rootDomain);
}
inTpl.value = '';
config.filenameTemplate = '';
if (typeof Settings !== 'undefined' && Settings.save) Settings.save();
showToast(`↺ Шаблон для ${rootDomain} сброшен к общему`);
};
}
if (btnTplHelp) {
btnTplHelp.onclick = () => {
if (typeof mossadToggleTplHelp === 'function') mossadToggleTplHelp(btnTplHelp, inTpl);
};
}
const txtNotes = pane.querySelector('#mossad-site-notes');
const btnSaveNotes = pane.querySelector('#mossad-btn-save-site-notes');
if (txtNotes) {
txtNotes.value = mossadGetSiteNotes(rootDomain);
}
if (btnSaveNotes && txtNotes) {
btnSaveNotes.onclick = () => {
mossadSetSiteNotes(txtNotes.value, rootDomain);
showToast(`📝 Заметки для ${rootDomain} сохранены!`);
};
}
const cbCheckHist = pane.querySelector('#mossad-cursite-check-history');
if (cbCheckHist) {
cbCheckHist.onchange = (e) => {
Settings.set('checkHistory', e.target.checked);
const pCb = document.getElementById('mossad-cb-check-history');
if (pCb) pCb.checked = e.target.checked;
if (e.target.checked && typeof window.mossadLoadHistoryCache === 'function') window.mossadLoadHistoryCache();
try { window.dispatchEvent(new CustomEvent('mossad:check-history-changed')); } catch (_) {}
showToast(e.target.checked ? '✅ Проверка истории: ВКЛ' : '🚫 Проверка истории: ВЫКЛ (качать всё)');
};
}
const cbAllowDup = pane.querySelector('#mossad-cursite-allow-dup');
if (cbAllowDup) {
cbAllowDup.onchange = (e) => {
Settings.set('allowDuplicates', e.target.checked);
showToast(e.target.checked ? '✅ Дубли без подтверждения: ВКЛ' : 'Дубли без подтверждения: ВЫКЛ');
};
}
const cbAskAcc = pane.querySelector('#mossad-cursite-ask-account');
if (cbAskAcc) {
cbAskAcc.onchange = (e) => {
Settings.set('askAccountIfMissing', e.target.checked);
showToast(e.target.checked ? '👤 Запрос аккаунта при скачивании: ВКЛ' : '👤 Запрос аккаунта при скачивании: ВЫКЛ');
};
}
const cbHfWarn = pane.querySelector('#mossad-cursite-hf-warn-unsaved');
if (cbHfWarn) {
cbHfWarn.onchange = (e) => {
Settings.set('hfWarnUnsaved', e.target.checked);
showToast(e.target.checked ? '🛡 Предупреждение о нескачанном: ВКЛ' : '⚡ Предупреждение о нескачанном: ВЫКЛ');
};
}
const cbHfDlInput = pane.querySelector('#mossad-cursite-hf-download-input');
if (cbHfDlInput) {
cbHfDlInput.onchange = (e) => {
Settings.set('hfDownloadInput', e.target.checked);
showToast(e.target.checked ? '📥 Скачивание input: ВКЛ' : 'Скачивание input: ВЫКЛ');
};
}
const cbCursiteFloatTab = pane.querySelector('#mossad-cursite-float-tab-switch');
if (cbCursiteFloatTab) {
cbCursiteFloatTab.onchange = (e) => {
Settings.set('floatOnTabSwitch', e.target.checked);
const g = modal.querySelector('#mossad-gen-float-tab-switch');
if (g) g.checked = e.target.checked;
showToast(e.target.checked ? '📺 Плавающее окно при смене вкладки: ВКЛ' : '📺 Авто-окно при смене вкладки: ВЫКЛ');
};
}
const watchListEl = pane.querySelector('#mossad-watch-prefixes-list');
const watchAddBtn = pane.querySelector('#mossad-watch-prefix-add');
const renderWatchPrefixes = () => {
if (!watchListEl || typeof mossadGetWatchPrefixes !== 'function') return;
const list = mossadGetWatchPrefixes();
watchListEl.innerHTML = '';
if (!list.length) {
watchListEl.innerHTML = '<div style="font-size:11px; color:#6b7280; padding:2px 0;">Пока нет отслеживаемых разделов. Нажмите «+» на плавающей плашке или «+ Добавить».</div>';
return;
}
list.forEach((prefix, idx) => {
const row = document.createElement('div');
row.style.cssText = 'display:flex; gap:4px; align-items:center;';
const inp = document.createElement('input');
inp.type = 'text';
inp.value = prefix;
inp.style.cssText = 'flex:1; min-width:0; background:#1f2937; border:1px solid #374151; border-radius:4px; color:#e5e7eb; padding:3px 6px; font-size:11px; font-family:ui-monospace,Consolas,monospace;';
inp.onchange = () => {
const cur = mossadGetWatchPrefixes();
const val = inp.value.trim();
if (!val) cur.splice(idx, 1);
else cur[idx] = val;
mossadSetWatchPrefixes(cur);
renderWatchPrefixes();
};
const del = document.createElement('button');
del.type = 'button';
del.textContent = '×';
del.title = 'Удалить префикс';
del.style.cssText = 'background:#7f1d1d; border:1px solid #ef4444; color:#fecaca; border-radius:4px; width:22px; height:22px; cursor:pointer; font-size:13px; line-height:1; flex:none;';
del.onclick = () => {
const cur = mossadGetWatchPrefixes();
cur.splice(idx, 1);
mossadSetWatchPrefixes(cur);
renderWatchPrefixes();
};
row.appendChild(inp);
row.appendChild(del);
watchListEl.appendChild(row);
});
};
if (watchListEl) {
renderWatchPrefixes();
window.addEventListener('mossad:watch-prefixes-changed', renderWatchPrefixes);
}
if (watchAddBtn) {
watchAddBtn.onclick = () => {
if (typeof mossadGetWatchPrefixes !== 'function') return;
const cur = mossadGetWatchPrefixes();
const def = typeof mossadDefaultPrefixFromUrl === 'function' ? mossadDefaultPrefixFromUrl() : location.origin + '/';
if (!cur.includes(def)) cur.push(def);
else cur.push(location.origin + '/');
mossadSetWatchPrefixes(cur);
renderWatchPrefixes();
const inputs = watchListEl ? watchListEl.querySelectorAll('input') : [];
if (inputs.length) inputs[inputs.length - 1].focus();
};
}
const btnResetSiteAll = pane.querySelector('#mossad-btn-reset-cursite-all');
if (btnResetSiteAll) {
btnResetSiteAll.onclick = () => {
if (!confirm(`Сбросить все настройки и горячие клавиши для ${rootDomain} по умолчанию?`)) return;
localStorage.removeItem(STORAGE_KEY);
localStorage.removeItem('mossad_playlist_width');
if (typeof GM_deleteValue === 'function') {
const targetKey = (typeof canonicalDomain !== 'undefined' ? canonicalDomain : rootDomain);
try { GM_deleteValue('mossad_tpl_' + targetKey); } catch(e){}
try { GM_deleteValue('mossad_tpl_' + rootDomain); } catch(e){}
try { GM_deleteValue('mossad_subfolder_' + targetKey); } catch(e){}
try { GM_deleteValue('mossad_subfolder_' + rootDomain); } catch(e){}
try { GM_deleteValue('mossad_site_subfolder_' + targetKey); } catch(e){}
try { GM_deleteValue('mossad_site_subfolder_' + rootDomain); } catch(e){}
try { GM_deleteValue('mossad_site_notes_' + targetKey); } catch(e){}
try { GM_deleteValue('mossad_site_notes_' + rootDomain); } catch(e){}
try { GM_deleteValue(`mossad_site_${targetKey.replace(/[^a-z0-9]/g, '_')}_config`); } catch(e){}
}
showToast(`↺ Настройки для ${rootDomain} сброшены!`);
setTimeout(() => location.reload(), 500);
};
}
}
const setTab = (t) => {
const want = SETTINGS_TABS.includes(t) ? t : 'cursite';
modal.dataset.tab = want;
rememberSettingsTab(want);
if (want === 'cursite') initCursiteTab(modal);
if (want === 'labels') initLabelsTab(modal);
try {
if (want === 'todos') initTodosTab(modal);
if (want === 'sites') initSitesTab(modal);
if (want === 'video') mossadLightRenderSettings(modal.querySelector('[data-pane="video"]'));
if (want === 'quota') initQuotaTab(modal);
} catch (err) { console.warn('[MOSSAD] вкладка ' + want + ':', err); }
modal.querySelectorAll('[data-pane]').forEach(p => { p.style.display = p.dataset.pane === want ? 'flex' : 'none'; });
modal.querySelectorAll('#mossad-settings-tabs [data-tab]').forEach(b => {
const on = b.dataset.tab === want;
b.style.background = on ? '#1f2937' : 'transparent';
b.style.color = on ? '#ffffff' : '#9ca3af';
});
};
modal._mossadSetTab = setTab;
const searchInput = modal.querySelector('#mossad-settings-search');
const searchClear = modal.querySelector('#mossad-settings-search-clear');
const otherTabsWrap = modal.querySelector('#mossad-search-other-tabs');
const otherTabsChips = modal.querySelector('#mossad-search-other-chips');
const tabNames = {
cursite: '🌐 ' + rootDomain,
general: '⚙️ Общие',
hotkeys: '⌨️ Хоткеи',
video: '🎥 Видео',
quota: '📊 Лимит',
defaults: '🌐 Дефолты',
labels: '🏷️ Подписи',
todos: '📝 Тудушки',
sites: '🌍 Сайты'
};
function clearHighlights(root) {
if (!root) return;
const marks = root.querySelectorAll('mark.mossad-search-hl');
marks.forEach(m => {
const parent = m.parentNode;
if (parent) {
parent.replaceChild(document.createTextNode(m.textContent), m);
parent.normalize();
}
});
}
function highlightMatches(root, query) {
clearHighlights(root);
if (!root || !query || query.length < 2) return;
const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
acceptNode(node) {
if (!node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
const parent = node.parentElement;
if (!parent || parent.closest('input, textarea, select, button, script, style, mark.mossad-search-hl')) {
return NodeFilter.FILTER_REJECT;
}
if (parent.closest('[style*="display: none"]')) return NodeFilter.FILTER_REJECT;
return regex.test(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
}
});
const nodesToHighlight = [];
while (walker.nextNode()) {
nodesToHighlight.push(walker.currentNode);
}
nodesToHighlight.forEach(node => {
const text = node.nodeValue;
regex.lastIndex = 0;
let match;
const frag = document.createDocumentFragment();
let lastIdx = 0;
while ((match = regex.exec(text)) !== null) {
if (match.index > lastIdx) {
frag.appendChild(document.createTextNode(text.substring(lastIdx, match.index)));
}
const mark = document.createElement('mark');
mark.className = 'mossad-search-hl';
mark.style.cssText = 'background:rgba(234,179,8,0.35);color:#fef08a;border-radius:2px;padding:0 2px;';
mark.textContent = match[0];
frag.appendChild(mark);
lastIdx = regex.lastIndex;
}
if (lastIdx < text.length) {
frag.appendChild(document.createTextNode(text.substring(lastIdx)));
}
if (node.parentNode) {
node.parentNode.replaceChild(frag, node);
}
});
}
function applySearchFilter() {
const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
if (searchClear) searchClear.style.display = q ? 'block' : 'none';
let activeTab = 'hotkeys';
modal.querySelectorAll('#mossad-settings-tabs [data-tab]').forEach(b => {
if (b.style.background === 'rgb(31, 41, 55)' || b.style.color === 'rgb(255, 255, 255)') activeTab = b.dataset.tab;
});
const activePane = modal.querySelector(`[data-pane="${activeTab}"]`);
if (activePane) {
if (activeTab === 'hotkeys') {
const rows = activePane.querySelectorAll('[data-hk]');
const catHasVisible = {};
rows.forEach(r => {
const hkKey = r.dataset.hk;
const labelText = (keysMap[hkKey] || '').toLowerCase();
const keyBinding = (r.querySelector('.mossad-hk-key')?.textContent || '').toLowerCase();
const matches = !q || labelText.includes(q) || keyBinding.includes(q) || hkKey.toLowerCase().includes(q);
r.style.display = matches ? 'flex' : 'none';
const catId = r.dataset.cat;
if (catId && matches) catHasVisible[catId] = true;
});
activePane.querySelectorAll('.mossad-hk-cat-head').forEach(ch => {
const cid = ch.dataset.cat;
ch.style.display = (!q || catHasVisible[cid]) ? 'flex' : 'none';
});
} else {
const directChildren = Array.from(activePane.children);
directChildren.forEach(el => {
const text = (el.textContent || '').toLowerCase() + ' ' + (el.title || '').toLowerCase();
const matches = !q || text.includes(q);
el.style.display = matches ? '' : 'none';
});
}
clearHighlights(activePane);
if (q && q.length >= 2) {
highlightMatches(activePane, q);
}
}
if (!q) {
if (otherTabsWrap) otherTabsWrap.style.display = 'none';
return;
}
const otherCounts = {};
if (activeTab !== 'hotkeys') {
let hkCount = 0;
Object.keys(keysMap).forEach(k => {
const txt = (keysMap[k] + ' ' + k + ' ' + formatHotkey(config.hk[k])).toLowerCase();
if (txt.includes(q)) hkCount++;
});
if (hkCount > 0) otherCounts['hotkeys'] = hkCount;
}
modal.querySelectorAll('[data-pane]').forEach(p => {
const paneName = p.dataset.pane;
if (paneName === activeTab || paneName === 'hotkeys') return;
const fullText = (p.textContent || '').toLowerCase();
if (fullText.includes(q)) {
const count = (fullText.match(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
if (count > 0) otherCounts[paneName] = count;
}
});
const foundTabs = Object.keys(otherCounts);
if (foundTabs.length > 0 && otherTabsWrap && otherTabsChips) {
otherTabsWrap.style.display = 'flex';
otherTabsChips.innerHTML = foundTabs.map(t => {
return `<button type="button" class="mossad-search-chip" data-goto="${t}" style="background:#1f2937;border:1px solid #3b82f6;border-radius:12px;color:#60a5fa;padding:2px 8px;cursor:pointer;font-size:11px;font-weight:600;display:inline-flex;align-items:center;gap:3px;transition:all 0.2s;">` +
`${tabNames[t] || t} (${otherCounts[t]})</button>`;
}).join('');
otherTabsChips.querySelectorAll('.mossad-search-chip').forEach(btn => {
btn.onclick = (e) => {
e.preventDefault();
const targetTab = btn.dataset.goto;
if (typeof setTab === 'function') {
setTab(targetTab);
applySearchFilter();
}
};
});
} else if (otherTabsWrap) {
otherTabsWrap.style.display = 'none';
}
}
if (searchInput) {
searchInput.oninput = () => applySearchFilter();
searchInput.onkeydown = (e) => {
if (e.key === 'Escape') {
if (searchInput.value) {
searchInput.value = '';
applySearchFilter();
e.stopPropagation();
e.preventDefault();
}
}
};
}
if (searchClear) {
searchClear.onclick = () => {
if (searchInput) { searchInput.value = ''; searchInput.focus(); }
applySearchFilter();
};
}
modal.querySelectorAll('#mossad-settings-tabs [data-tab]').forEach(b => {
b.onclick = (e) => {
e.preventDefault();
setTab(b.dataset.tab);
applySearchFilter();
};
});
setTab(tab);
applySearchFilter();
modal.querySelector('#mossad-settings-x').onclick = () => closeSettingsWindow(true);
initGlobalDefaultsTab(modal);
modal.querySelector('#mossad-playlist-rows').onchange = (e) => {
const v = Math.max(5, Math.min(200, parseInt(e.target.value, 10) || 30));
e.target.value = String(v);
Settings.setQuiet('playlistRows', v);
const pl = document.getElementById('mossad-playlist-panel');
if (pl && typeof grokApplyPlaylistAutoHeight === 'function') grokApplyPlaylistAutoHeight(pl);
};
const genPJump = modal.querySelector('#mossad-gen-pjump');
if (genPJump) {
const paintSkip = () => {
const sk = pinterestJumpCodes().skipped;
const el = modal.querySelector('#mossad-gen-pjump-skip');
if (el) el.textContent = sk.length ? `${L('pinJumpSkipped')} ${sk.map(x => x.label).join(' ')}` : L('pinJumpNoSkipped');
};
paintSkip();
genPJump.onchange = (e) => { Settings.setQuiet('pinterestJumpKeys', e.target.value); pinterestJumpApply(); paintSkip(); };
}
const selRelPreset = modal.querySelector('#mossad-related-nav-preset');
if (selRelPreset) {
selRelPreset.onchange = (e) => Settings.setQuiet('relatedNavPreset', e.target.value);
}
const cbRelArrows = modal.querySelector('#mossad-related-nav-arrows');
if (cbRelArrows) {
cbRelArrows.onchange = (e) => Settings.setQuiet('relatedNavArrows', e.target.checked);
}
const genNoKeys = modal.querySelector('#mossad-gen-nokeys');
if (genNoKeys) {
genNoKeys.oninput = genNoKeys.onchange = (e) => Settings.setQuiet('grokNoPromptKeys', e.target.value);
modal.querySelector('#mossad-gen-nokeys-help').onclick = (e) => { e.preventDefault(); e.stopPropagation(); mossadToggleKeyHelp(e.currentTarget, genNoKeys); };
const cbCollapse = modal.querySelector('#mossad-grok-collapse-prompt');
if (cbCollapse) cbCollapse.onchange = (e) => Settings.setQuiet('grokCollapsePromptOnNav', e.target.checked);
const inDwell = modal.querySelector('#mossad-grok-hist-dwell');
if (inDwell) inDwell.onchange = (e) => Settings.setQuiet('grokHistoryDwellSec', Math.max(1, Math.min(60, parseInt(e.target.value, 10) || 5)));
}
const genPHk = modal.querySelector('#mossad-gen-prompthk');
modal.querySelector('#mossad-gen-prompthk-on').onchange = (e) => Settings.setQuiet('promptHotkeysOn', e.target.checked);
genPHk.oninput = genPHk.onchange = (e) => Settings.setQuiet('promptHotkeys', e.target.value.split(/[\s,;]+/).filter(Boolean).join(', '));
const openPHkHelp = (e) => {
e.preventDefault(); e.stopPropagation();
const toks = orderedHotkeyKeys(Object.keys(keysMap), getHotkeyOrder()).map(k => [k, `${keysMap[k] || k}${config.hk[k] && config.hk[k].key ? ' · ' + formatHotkey(config.hk[k]) : ''}`]);
mossadToggleKeyHelp(modal.querySelector('#mossad-gen-prompthk-help'), genPHk, { tokens: toks, title: 'promptHkHelpTitle', note: '', sep: ', ', toggle: true });
};
modal.querySelector('#mossad-gen-prompthk-help').onclick = openPHkHelp;
genPHk.onclick = openPHkHelp;
const dlGroup = modal.querySelector('#mossad-gen-dl-type-group');
const dlHint = modal.querySelector('#mossad-gen-dl-mode-hint');
if (dlGroup) {
dlGroup.querySelectorAll('.mossad-dl-mode-btn').forEach(btn => {
btn.onclick = () => {
const val = btn.dataset.val;
Settings.set('downloadType', val);
dlGroup.querySelectorAll('.mossad-dl-mode-btn').forEach(b => {
const act = b.dataset.val === val;
if (b.dataset.val === 'none') {
b.style.background = act ? '#374151' : '#1f2937';
b.style.borderColor = act ? '#9ca3af' : '#374151';
b.style.color = act ? '#fff' : '#9ca3af';
} else if (b.dataset.val === 'all') {
b.style.background = act ? '#065f46' : '#1f2937';
b.style.borderColor = act ? '#10b981' : '#374151';
b.style.color = act ? '#6ee7b7' : '#e5e7eb';
} else {
b.style.background = act ? '#1e3a8a' : '#1f2937';
b.style.borderColor = act ? '#3b82f6' : '#374151';
b.style.color = act ? '#93c5fd' : '#e5e7eb';
}
});
if (dlHint) {
dlHint.textContent = val === 'all' ? 'Качать фото и видео' : val === 'photo' ? 'Только фото' : val === 'video' ? 'Только видео' : 'Выключено';
}
if (typeof window.updateSlideshowHud === 'function') window.updateSlideshowHud();
showToast(`🎞️ Режим слайд-шоу: ${val === 'none' ? '✕ Не качать' : val === 'photo' ? '📷 Фото' : val === 'video' ? '🎬 Видео' : '★ Всё'}`);
};
});
}
const btnExpDb = modal.querySelector('#mossad-btn-export-db-json');
if (btnExpDb) {
btnExpDb.onclick = () => {
if (typeof exportDownloadHistoryJSON === 'function') exportDownloadHistoryJSON();
};
}
const btnImpDb = modal.querySelector('#mossad-btn-import-db-json');
const fileImpDb = modal.querySelector('#mossad-file-db-general');
if (btnImpDb && fileImpDb) {
btnImpDb.onclick = () => fileImpDb.click();
fileImpDb.onchange = (e) => {
const file = e.target.files && e.target.files[0];
if (!file) return;
const reader = new FileReader();
reader.onload = async (evt) => {
try {
const data = JSON.parse(evt.target.result);
if (typeof importDownloadHistory === 'function') {
const count = await importDownloadHistory(data);
showToast(`✅ Импортировано ${count} записей в базу хешей!`);
}
} catch (err) {
showToast('❌ Ошибка чтения JSON файла базы', true);
}
};
reader.readAsText(file, 'utf-8');
};
}
const cbAutoAdv = modal.querySelector('#mossad-cb-video-auto-advance');
if (cbAutoAdv) {
cbAutoAdv.onchange = (e) => Settings.set('videoAutoAdvanceOnEnd', e.target.checked);
}
const genJunk = modal.querySelector('#mossad-gen-junk');
if (genJunk) genJunk.oninput = genJunk.onchange = (e) => mossadSetJunkText(e.target.value);
const genDblPos = modal.querySelector('#mossad-gen-dbl-pos');
if (genDblPos) {
genDblPos.onchange = (e) => {
Settings.set('dblPosition', e.target.value);
const p = document.querySelector('#mossad-sel-dbl-pos');
if (p) p.value = e.target.value;
};
}
modal.querySelector('#mossad-cb-outside-close').onchange = (e) => {
Settings.setQuiet('closePanelOnOutsideClick', e.target.checked);
};
modal.querySelector('#mossad-collect-watch-sec').onchange = (e) => {
const v = Math.max(5, Math.min(600, parseInt(e.target.value, 10) || 30));
e.target.value = String(v);
Settings.setQuiet('collectWatchSec', v);
};
modal.querySelector('#mossad-cb-sound-toast').onchange = (e) => {
Settings.setQuiet('showSoundToast', e.target.checked);
};
const selPlayMode = modal.querySelector('#mossad-gen-play-win-mode');
if (selPlayMode) {
selPlayMode.onchange = (e) => {
Settings.setQuiet('playInWindowMode', e.target.value);
showToast('Режим: ' + (e.target.value === 'popup' ? '📺 Плавающее окно' : '🗗 Новая вкладка'));
};
}
const cbGenFloatTab = modal.querySelector('#mossad-gen-float-tab-switch');
if (cbGenFloatTab) {
cbGenFloatTab.onchange = (e) => {
Settings.set('floatOnTabSwitch', e.target.checked);
const c = modal.querySelector('#mossad-cursite-float-tab-switch');
if (c) c.checked = e.target.checked;
showToast(e.target.checked ? '📺 Плавающее окно при смене вкладки: ВКЛ' : '📺 Авто-окно при смене вкладки: ВЫКЛ');
};
}
const inpFloatW = modal.querySelector('#mossad-gen-float-w');
if (inpFloatW) inpFloatW.onchange = (e) => {
const v = Math.max(200, Math.min(3840, parseInt(e.target.value, 10) || 854));
e.target.value = String(v);
Settings.setQuiet('floatWinWidth', v);
};
const inpFloatH = modal.querySelector('#mossad-gen-float-h');
if (inpFloatH) inpFloatH.onchange = (e) => {
const v = Math.max(150, Math.min(2160, parseInt(e.target.value, 10) || 480));
e.target.value = String(v);
Settings.setQuiet('floatWinHeight', v);
};
const inpFloatX = modal.querySelector('#mossad-gen-float-x');
if (inpFloatX) inpFloatX.onchange = (e) => {
const v = Math.max(0, Math.min(3840, parseInt(e.target.value, 10) || 100));
e.target.value = String(v);
Settings.setQuiet('floatWinLeft', v);
};
const inpFloatY = modal.querySelector('#mossad-gen-float-y');
if (inpFloatY) inpFloatY.onchange = (e) => {
const v = Math.max(0, Math.min(2160, parseInt(e.target.value, 10) || 100));
e.target.value = String(v);
Settings.setQuiet('floatWinTop', v);
};
const btnTestFloat = modal.querySelector('#mossad-btn-test-float-win');
if (btnTestFloat) {
btnTestFloat.onclick = (e) => {
e.preventDefault();
e.stopPropagation();
if (typeof mossadPlayInWindow === 'function') mossadPlayInWindow();
};
}
const beepsFromForm = () => {
const q = (id) => modal.querySelector('#' + id);
const b = { on: q('mossad-beep-on').checked, volume: q('mossad-beep-volume').value };
['dup', 'start'].forEach(k => { b[k] = { on: q(`mossad-beep-${k}-on`).checked, hz: q(`mossad-beep-${k}-hz`).value, count: q(`mossad-beep-${k}-count`).value, ms: q(`mossad-beep-${k}-ms`).value }; });
return mossadBeepsNormalize(b);
};
const beepsSave = () => {
const n = mossadBeepsWrite(beepsFromForm());
const q = (id) => modal.querySelector('#' + id);
q('mossad-beep-volume').value = String(n.volume);
['dup', 'start'].forEach(k => { ['hz', 'count', 'ms'].forEach(f => { q(`mossad-beep-${k}-${f}`).value = String(n[k][f]); }); });
};
modal.querySelectorAll('#mossad-beeps input').forEach(inp => { inp.addEventListener('change', beepsSave); });
modal._mossadBeepsSave = beepsSave;
['dup', 'start'].forEach(k => {
modal.querySelector(`#mossad-beep-${k}-test`).onclick = (e) => {
e.preventDefault(); e.stopPropagation();
mossadBeep(k, { test: true, cfg: beepsFromForm() });
};
});
modal.querySelector('#mossad-cb-debug').onchange = (e) => {
Settings.setQuiet('debugSlideshow', e.target.checked);
if (e.target.checked) mossadDebug('settings', 'debug-лог включён');
};
modal.querySelector('#mossad-debug-copy').onclick = (e) => {
e.preventDefault();
e.stopPropagation();
const rows = mossadDumpDebugLog();
const text = rows.map(r => `${r.t} [${r.source}] ${r.msg} ${r.path}${r.data !== undefined ? ' ' + JSON.stringify(r.data) : ''}`).join('\n');
try {
navigator.clipboard.writeText(text).then(
() => showToast(`📋 Debug-лог скопирован (${rows.length} строк)`),
() => showToast('⚠️ Не удалось скопировать — см. консоль', true));
} catch(err) { showToast('⚠️ Не удалось скопировать — см. консоль', true); }
};
modal.querySelector('#mossad-gh-save').onclick = () => {
setGithubToken(modal.querySelector('#mossad-gh-token').value);
Settings.save();
showToast('✅ Токен сохранён');
};
modal.querySelector('#mossad-gh-pull').onclick = async () => {
showSyncStatus('🔄 Получение конфига...', '#f59e0b');
try {
await pullConfigFromGitHub();
showToast('✅ Конфиг получен с GitHub');
const curTab = modal.dataset.tab;
closeSettingsWindow(false);
openSettingsWindow(curTab);
} catch (e) {
showToast('❌ Ошибка: ' + e.message, true);
}
};
const closeAndSaveModal = () => closeSettingsWindow(true);
modal.querySelector('#mossad-hk-close').onclick = closeAndSaveModal;
modal._mossadFlush = () => {
const rowsEl = modal.querySelector('#mossad-playlist-rows');
if (rowsEl) {
const v = Math.max(5, Math.min(200, parseInt(rowsEl.value, 10) || 30));
if (v !== Number(config.playlistRows)) config.playlistRows = v;
}
const cwEl = modal.querySelector('#mossad-collect-watch-sec');
if (cwEl) {
const v = Math.max(5, Math.min(600, parseInt(cwEl.value, 10) || 30));
if (v !== Number(config.collectWatchSec)) config.collectWatchSec = v;
}
if (typeof modal._mossadLabelsFlush === 'function') modal._mossadLabelsFlush();
if (typeof modal._mossadTodosFlush === 'function') modal._mossadTodosFlush();
if (typeof modal._mossadBeepsSave === 'function') modal._mossadBeepsSave();
if (typeof modal._mossadQuotaFlush === 'function') modal._mossadQuotaFlush();
const tokEl = modal.querySelector('#mossad-gh-token');
if (tokEl && tokEl.value !== (config.githubToken || '')) setGithubToken(tokEl.value);
};
const isInsideMossadEl = (el) => !!(el && el.closest && el.closest('[id^="mossad-"]'));
let downOutside = false;
const onDocPointerDown = (e) => { downOutside = !isInsideMossadEl(e.target); };
const onDocClick = (e) => {
const wasOutside = downOutside;
downOutside = false;
if (!e.isTrusted || !wasOutside) return;
if (isInsideMossadEl(e.target)) return;
if (window.capturingFor !== null && window.capturingFor !== undefined) return;
if (modal.dataset.dragging || Date.now() < (modal._mossadSuppressClickUntil || 0)) return;
if (!document.getElementById('mossad-hk-modal')) return;
closeSettingsWindow(true);
};
modal._mossadOnOutsideClick = onDocClick;
modal._mossadOnOutsidePointerDown = onDocPointerDown;
document.addEventListener('pointerdown', onDocPointerDown, true);
document.addEventListener('click', onDocClick, true);
const onEscClose = (e) => {
if (e.key === 'Escape' && window.capturingFor === null) {
closeAndSaveModal();
}
};
document.addEventListener('keydown', onEscClose);
modal._mossadCleanup = () => {
document.removeEventListener('keydown', onEscClose);
document.removeEventListener('pointerdown', onDocPointerDown, true);
document.removeEventListener('click', onDocClick, true);
if (typeof modal._mossadEndDrag === 'function') modal._mossadEndDrag();
};
modal._mossadRenderHotkeys = renderHotkeyList;
modal.querySelector('#mossad-hk-reset').onclick = () => {
const src = readHotkeyDefaults() ? 'сохранённым умолчаниям' : 'заводским';
if (!confirm(`Сбросить горячие клавиши к ${src}? Закреплённые 🔒 не изменятся.`)) return;
const n = resetHotkeysKeepPinned();
const cleared = hotkeyDedupeAfterReset(orderedHotkeyKeys(Object.keys(keysMap), getHotkeyOrder()), getHotkeyPinned());
if (cleared.length) setTimeout(() => showToast(`⚠️ ${L('hkResetCleared')} ${cleared.map(x => keysMap[x] || x).join(', ')}`, true), 1200);
if (typeof window.saveGlobalHotkeys === 'function') window.saveGlobalHotkeys(false);
else Settings.save();
renderHotkeyList();
showToast(`✅ Клавиши сброшены (${n})`);
};
modal.querySelector('#mossad-hk-order-reset').onclick = () => {
resetHotkeyOrderKeepPinned(Object.keys(keysMap));
renderHotkeyList();
showToast('↕ Порядок по умолчанию');
};
const pushAll = () => {
const rep = mossadHkPushAllSites();
renderHotkeyList();
if (rep.cleared.length) setTimeout(() => showToast(`⚠️ Совпали с разосланными и очищены: ${rep.cleared.map(x => x.replace(/: (\w+)$/, (m, k) => ': ' + (keysMap[k] || k))).join(', ')}`, true), 1200);
return rep;
};
const pushNote = 'Клавиши этого сайта (общие и «Только для этого сайта») станут такими же на всех сайтах: и общие, и «свои» клавиши других сайтов. Действия, работающие только на другом сайте (например, цикл Grok, полный экран Pinterest), сохранят там свою клавишу.';
modal.querySelector('#mossad-hk-apply-all').onclick = () => {
if (!confirm(`Применить на всех сайтах?\n\n${pushNote}\n\nУмолчания, к которым возвращает сброс «Клавиши», не изменятся.`)) return;
const rep = pushAll();
showToast(`🌐 Клавиши применены на всех сайтах (своих разделов других сайтов: ${rep.sites})`);
};
modal.querySelector('#mossad-hk-apply-domain').onclick = () => {
if (!confirm(`Для всех ${HK_DOMAIN_SHORT}?\n\nВсе действующие клавиши станут «Только для этого сайта» (${rootDomain}): одинаковые на всех страницах ${rootDomain} во всех контейнерах, правка общих клавиш их не изменит.\n\nОбщие клавиши других сайтов и умолчания не изменятся.`)) return;
const n = mossadHkAllToSite(orderedHotkeyKeys(Object.keys(keysMap), getHotkeyOrder()));
renderHotkeyList();
showToast(`🌸 Клавиши — для всех ${rootDomain} (новых «своих»: ${n})`);
};
const saveDefaultsAs = (mode) => {
const keys = Object.keys(keysMap);
if (mode === 'domain') {
if (saveSiteHotkeyDefaults(keys)) showToast(`✅ Умолчания клавиш для ${rootDomain} сохранены`);
else showToast('❌ GM-хранилище недоступно', true);
return;
}
if (mode === 'common') {
if (saveHotkeyDefaults(keys, false)) showToast('✅ Общие клавиши сохранены как умолчание');
else showToast('❌ GM-хранилище недоступно', true);
return;
}
const skip = mode === 'unpinned' ? getHotkeyPinned() : null;
const rep = mossadHkPushAllSites(skip);
renderHotkeyList();
if (rep.cleared.length) setTimeout(() => showToast(`⚠️ Совпали с разосланными и очищены: ${rep.cleared.map(x => x.replace(/: (\w+)$/, (m, k) => ': ' + (keysMap[k] || k))).join(', ')}`, true), 1200);
if (mode === 'all' && readSiteHotkeyDefaults()) saveSiteHotkeyDefaults(keys);
if (saveHotkeyDefaults(keys, true, mode === 'unpinned')) showToast(mode === 'unpinned' ? '🌐 Не закреплённые: применено на всех сайтах и сохранено как умолчание' : '🌐 Применено на всех сайтах и сохранено как умолчание');
else showToast('❌ GM-хранилище недоступно', true);
};
modal._mossadSaveDefaultsAs = saveDefaultsAs;
modal.querySelector('#mossad-hk-save-defaults').onclick = () => openHkDefaultsDialog(modal, saveDefaultsAs);
return modal;
}
try {
const rec = readHotkeyDefaults();
let applied = null;
try { applied = localStorage.getItem(HK_DEFAULTS_APPLIED_LS); } catch (e) {}
if (rec && rec.id && rec.id !== applied) applyHotkeyDefaults(rec, 'load');
} catch (e) {}
if (typeof GM_addValueChangeListener === 'function') {
try {
GM_addValueChangeListener(HK_DEFAULTS_GM_KEY, (name, oldVal, newVal, remote) => {
if (!remote) return;
const rec = readHotkeyDefaults();
let applied = null;
try { applied = localStorage.getItem(HK_DEFAULTS_APPLIED_LS); } catch (e) {}
if (rec && rec.id && rec.id !== applied) {
applyHotkeyDefaults(rec, 'broadcast');
if (typeof showToast === 'function') showToast('🌐 Общие умолчания клавиш применены');
}
});
} catch (e) {}
}

// ── src/core/hotkeys.js ──
let _mossadFloatWin = null;
let _mossadFloatWinPollTimer = null;
function _mossadSaveFloatGeometry(x, y, w, h) {
if (typeof x !== 'number' || typeof y !== 'number' || typeof w !== 'number' || typeof h !== 'number') return;
if (w < 150 || h < 100) return;
let changed = false;
if (config.floatWinLeft !== x) { config.floatWinLeft = x; changed = true; }
if (config.floatWinTop !== y) { config.floatWinTop = y; changed = true; }
if (config.floatWinWidth !== w) { config.floatWinWidth = w; changed = true; }
if (config.floatWinHeight !== h) { config.floatWinHeight = h; changed = true; }
if (changed) {
if (typeof Settings !== 'undefined' && typeof Settings.setQuiet === 'function') {
Settings.setQuiet('floatWinLeft', x);
Settings.setQuiet('floatWinTop', y);
Settings.setQuiet('floatWinWidth', w);
Settings.setQuiet('floatWinHeight', h);
} else if (typeof persistLocalConfig === 'function') {
persistLocalConfig();
}
if (typeof scheduleSyncPush === 'function') {
scheduleSyncPush();
}
}
}
function mossadPlayInWindow(opts = {}) {
if (rootDomain === 'grok.com') {
showToast('⚠️ На Grok прямое открытие видео в отдельной вкладке заблокировано сервером', true);
return;
}
const activeVid = (typeof getActiveVideo === 'function' ? getActiveVideo() : null) || document.querySelector('video');
const startTime = activeVid ? (activeVid.currentTime || 0) : 0;
let videoUrl = '';
try {
if (typeof MossadEngineRegistry !== 'undefined') {
const active = MossadEngineRegistry.getActiveEngine();
if (active && typeof active.findMedia === 'function') {
const m = active.findMedia();
if (m && m.urls && m.urls[0] && !m.urls[0].startsWith('blob:')) videoUrl = m.urls[0];
}
}
if (!videoUrl) {
const engines = window.MOSSAD_ENGINES || {};
for (const eng of [engines.faphouse, engines.xvideos, engines.redgifs, engines.huggingface, engines.instagram]) {
if (eng && typeof eng.isSupported === 'function' && eng.isSupported() && typeof eng.findMedia === 'function') {
const m = eng.findMedia();
if (m && m.urls && m.urls[0] && !m.urls[0].startsWith('blob:')) { videoUrl = m.urls[0]; break; }
}
}
}
} catch (_) {}
if (!videoUrl && activeVid) {
const s = activeVid.currentSrc || activeVid.src || '';
if (s && !s.startsWith('blob:')) videoUrl = s;
}
const mode = config.playInWindowMode || 'popup';
const openUrl = videoUrl || location.href;
if (mode === 'tab') {
const label = videoUrl ? '📺 Видео открыто в новой вкладке' : '🗗 Страница открыта в новой вкладке';
if (typeof GM_openInTab === 'function') {
GM_openInTab(openUrl, { active: true });
} else {
window.open(openUrl, '_blank');
}
showToast(label);
return;
}
if (_mossadFloatWin && !_mossadFloatWin.closed) {
try {
_mossadFloatWin.focus();
showToast('📺 Плавающее окно уже открыто');
return;
} catch (_) {}
}
const w = Number(config.floatWinWidth) || 854;
const h = Number(config.floatWinHeight) || 480;
const x = Number(config.floatWinLeft) || 100;
const y = Number(config.floatWinTop) || 100;
const features = `width=${w},height=${h},left=${x},top=${y},resizable=yes,scrollbars=no,status=no,toolbar=no,menubar=no,location=no`;
let popup = null;
try {
if (videoUrl) {
popup = window.open('about:blank', 'mossad_player_window', features);
if (popup) {
const doc = popup.document;
const pageTitle = (document.querySelector('h1, h2.page-title, .video-title') || {}).textContent || document.title || 'MOSSAD Floating Player';
const cleanTitle = pageTitle.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
doc.open();
doc.write(`<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>${cleanTitle}</title>
    <style>
        html, body {
            margin: 0; padding: 0; width: 100%; height: 100%;
            background: #000; overflow: hidden;
            display: flex; align-items: center; justify-content: center;
            font-family: system-ui, -apple-system, sans-serif;
        }
        video {
            width: 100%; height: 100%; object-fit: contain; outline: none;
        }
    </style>
</head>
<body>
    <video id="mv" src="${videoUrl}" controls autoplay playsinline></video>
    <script>
        const v = document.getElementById('mv');
        if (${startTime} > 0) {
            try { v.currentTime = ${startTime}; } catch (_) {}
        }
        // Управление с клавиатуры внутри плавающего окна
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Space') {
                e.preventDefault();
                if (v.paused) v.play(); else v.pause();
            } else if (e.code === 'ArrowRight') {
                v.currentTime = Math.min(v.duration || 1e6, v.currentTime + 5);
            } else if (e.code === 'ArrowLeft') {
                v.currentTime = Math.max(0, v.currentTime - 5);
            }
        });
    </script>
</body>
</html>`);
doc.close();
}
} else {
popup = window.open(openUrl, 'mossad_player_window', features);
}
} catch (err) {
console.warn('[MOSSAD] Popup error:', err);
}
if (!popup) {
if (!opts.fromTabSwitch) {
showToast('⚠️ Всплывающее окно заблокировано браузером. Разрешите всплывающие окна в адресной строке.', true);
}
return;
}
_mossadFloatWin = popup;
if (activeVid && !activeVid.paused) {
try {
activeVid._mossadUserPaused = true;
activeVid.pause();
} catch (_) {}
}
const recordGeometry = () => {
try {
if (!popup || popup.closed) return;
const curX = popup.screenX != null ? popup.screenX : popup.screenLeft;
const curY = popup.screenY != null ? popup.screenY : popup.screenTop;
const curW = popup.outerWidth;
const curH = popup.outerHeight;
if (typeof curX === 'number' && typeof curY === 'number' && curW > 100 && curH > 100) {
_mossadSaveFloatGeometry(curX, curY, curW, curH);
}
} catch (_) {}
};
try {
popup.addEventListener('resize', recordGeometry);
popup.addEventListener('beforeunload', recordGeometry);
popup.addEventListener('pagehide', recordGeometry);
} catch (_) {}
if (_mossadFloatWinPollTimer) clearInterval(_mossadFloatWinPollTimer);
_mossadFloatWinPollTimer = setInterval(() => {
if (!popup || popup.closed) {
clearInterval(_mossadFloatWinPollTimer);
_mossadFloatWinPollTimer = null;
_mossadFloatWin = null;
return;
}
recordGeometry();
}, 1500);
showToast('📺 Открыто плавающее окно (позиция сохраняется в ПЗУ/GIT)');
}
function mossadToggleLargePlayer() {
let handled = false;
if (typeof MossadEngineRegistry !== 'undefined') {
const active = MossadEngineRegistry.getActiveEngine();
if (active && typeof active.toggleLargeMode === 'function') {
handled = active.toggleLargeMode();
if (handled) return handled;
}
}
if (window.MOSSAD_ENGINES?.xvideos?.isSupported()) {
handled = window.MOSSAD_ENGINES.xvideos.toggleDoubleSize();
if (handled) return handled;
}
if (window.MOSSAD_ENGINES?.xhamster?.isSupported()) {
handled = window.MOSSAD_ENGINES.xhamster.toggleLargeMode();
if (handled) return handled;
}
if (window.MOSSAD_ENGINES?.faphouse?.isSupported() && typeof window.MOSSAD_ENGINES.faphouse.toggleLargeMode === 'function') {
handled = window.MOSSAD_ENGINES.faphouse.toggleLargeMode();
if (handled) return handled;
}
const v = (typeof getActiveVideo === 'function' ? getActiveVideo() : null) || document.querySelector('video');
const container = v ? (v.closest('.video-player, .player-container, .player_wrap, .player, #player, .player-wrap, [data-player]') || v.parentElement) : document;
const btns = Array.from(container.querySelectorAll('button, [role="button"], span.has-clickable-effect, a'));
for (const b of btns) {
const t = ((b.getAttribute('title') || '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.className || '')).toLowerCase();
if (/(?:large\s*mode|theater|theatre|double\s*size|wide\s*screen|wide\s*player|двойной\s*размер|театр|широк|крупн)/i.test(t) &&
!/(?:full\s*-?screen|полноэкран|во весь экран)/i.test(t)) {
b.click();
handled = true;
break;
}
}
if (!handled && v) {
const pCont = v.closest('.video-player, .player-container, .player_wrap, .player, #player, .player-wrap, .video-container') || v.parentElement;
if (pCont) {
pCont.classList.toggle('mossad-large-player-active');
if (!document.getElementById('mossad-large-player-style')) {
const st = document.createElement('style');
st.id = 'mossad-large-player-style';
st.textContent = `
                        .mossad-large-player-active {
                            width: 100vw !important;
                            max-width: 100vw !important;
                            margin-left: calc(-50vw + 50%) !important;
                            height: min(85vh, 56.25vw) !important;
                            z-index: 9999 !important;
                            position: relative !important;
                            transition: all 0.3s ease !important;
                        }
                        .mossad-large-player-active video {
                            width: 100% !important;
                            height: 100% !important;
                            object-fit: contain !important;
                        }
                    `;
document.head.appendChild(st);
}
const isLg = pCont.classList.contains('mossad-large-player-active');
if (isLg) {
try { pCont.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
}
handled = true;
setTimeout(() => {
showToast(isLg ? '🔲 Большой режим (Large Mode)' : '▫️ Обычный размер плеера');
}, 50);
return handled;
}
}
setTimeout(() => {
showToast(handled ? '🔲 Большой режим (Large Mode)' : '⚠️ Кнопка «Большой режим» (Large Mode) не найдена', !handled);
}, 60);
return handled;
}
function mossadToggleStickyPlayer() {
const v = (typeof getActiveVideo === 'function' ? getActiveVideo() : null) || document.querySelector('video');
if (!v) {
showToast('⚠️ Видеоплеер не найден на странице', true);
return false;
}
const container = v.closest('#html5video_base, #video-player-bg, #player-container, .player-container, [data-role="player-container"], .player_wrap, .video-player, .player-holder, #player, [data-player]') || v;
if (!document.getElementById('mossad-sticky-player-style')) {
const st = document.createElement('style');
st.id = 'mossad-sticky-player-style';
st.textContent = `
                .mossad-sticky-player {
                    position: fixed !important;
                    top: 18px !important;
                    right: 18px !important;
                    width: 480px !important;
                    height: 270px !important;
                    max-width: 42vw !important;
                    max-height: 42vh !important;
                    z-index: 2147483640 !important;
                    box-shadow: 0 12px 36px rgba(0,0,0,0.85), 0 0 0 2px rgba(56, 189, 248, 0.5) !important;
                    border-radius: 10px !important;
                    overflow: hidden !important;
                    background: #000 !important;
                    transition: transform 0.2s ease, opacity 0.2s ease !important;
                }
                .mossad-sticky-player video {
                    width: 100% !important;
                    height: 100% !important;
                    object-fit: contain !important;
                }
            `;
(document.head || document.documentElement).appendChild(st);
}
const isSticky = container.classList.toggle('mossad-sticky-player');
showToast(isSticky ? '📌 Видео закреплено в углу (Shift+V для сброса)' : '▫️ Видео возвращено на место');
return true;
}
function mossadLargePlayerMatch(e) {
const hk = config.hk && (config.hk.largePlayer || config.hk.xvDoubleSize);
if (hk && hk.key) {
if (hotkeyMatches(e, hk)) return true;
if (!hk.ctrl && !hk.alt && !hk.shift && e.shiftKey && hotkeyMatches(e, Object.assign({}, hk, { shift: true }))) return true;
}
const isDefaultHk = !hk || !hk.key || (hk.key.toLowerCase() === 't' && !hk.ctrl && !hk.alt);
if (isDefaultHk && !e.ctrlKey && !e.altKey && !e.metaKey) {
if (e.code === 'KeyT' || e.code === 'KeyL' ||
e.key === 't' || e.key === 'T' || e.key === 'е' || e.key === 'Е' ||
e.key === 'l' || e.key === 'L' || e.key === 'д' || e.key === 'Д') {
return true;
}
}
return false;
}
function mossadXvDoubleSizeMatch(e) {
return mossadLargePlayerMatch(e);
}
window.capturingFor = null;
const GROK_LAYOUT_BRIDGE_CODES = ['KeyB', 'Slash'];
window.addEventListener('keydown', function grokLayoutBridge(e) {
if (rootDomain !== 'grok.com' || window.capturingFor !== null) return;
if (e.__mossadLayoutBridge || !(e.ctrlKey || e.metaKey) || e.altKey) return;
if (!GROK_LAYOUT_BRIDGE_CODES.includes(e.code)) return;
const us = mossadUsKeyForCode(e.code);
if (!us || e.key === us || e.key === mossadUsKeyForCode(e.code, true)) return;
const key = mossadUsKeyForCode(e.code, e.shiftKey);
let copy;
try {
copy = new KeyboardEvent('keydown', {
key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: false,
repeat: e.repeat, bubbles: true, cancelable: true, composed: true
});
Object.defineProperty(copy, '__mossadLayoutBridge', { value: true });
const kc = /^Key[A-Z]$/.test(e.code) ? e.code.charCodeAt(3) : (e.keyCode || 0);
Object.defineProperty(copy, 'keyCode', { get: () => kc });
Object.defineProperty(copy, 'which', { get: () => kc });
} catch (err) { return; }
e.stopImmediatePropagation();
const target = (e.target && e.target.dispatchEvent) ? e.target : document;
mossadDebug('hotkey', 'мост раскладки: сочетание сайта', { code: e.code, key: e.key, as: key });
const notCancelled = target.dispatchEvent(copy);
if (!notCancelled) e.preventDefault();
}, true);
function isSlideshowActiveOrPaused() {
if (typeof slideshowActive !== 'undefined' && slideshowActive) return true;
if (typeof slideshowPaused !== 'undefined' && slideshowPaused) return true;
if (window._mossadGalleryActive || window._mossadGalleryPaused) return true;
if (sessionStorage.getItem(SESSION_ACTIVE_KEY) === 'true') return true;
if (sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true') return true;
if (sessionStorage.getItem('mossad_gallery_paused') === 'true') return true;
const rawSs = _gSS.getItem(GALLERY_SS_KEY);
if (rawSs) {
try {
const ss = JSON.parse(rawSs);
if (ss && ss.active) return true;
} catch(e) {}
}
return false;
}
const SLIDESHOW_ONLY_HOTKEYS = ['nextSlide', 'prevSlide', 'nextGroup', 'prevGroup', 'galleryStop', 'rewind', 'duplicateNext'];
function mossadSlideshowHotkeysEnabled() {
return isSlideshowActiveOrPaused();
}
function mossadMatchSlideshowHotkey(e) {
for (const k of SLIDESHOW_ONLY_HOTKEYS) {
const hk = config.hk && config.hk[k];
if (hk && hotkeyMatches(e, hk)) return k;
}
return null;
}
function _postPlayerNav(wasPaused) {
if (wasPaused) {
setSlideshowPaused(true);
sessionStorage.setItem('mossad_gallery_paused', 'true');
window._mossadGalleryPaused = true;
updateGalleryStatusBtn('paused');
if (typeof rafId !== 'undefined' && rafId) cancelAnimationFrame(rafId);
if (typeof slideshowTimeoutId !== 'undefined' && slideshowTimeoutId) clearTimeout(slideshowTimeoutId);
} else {
requestSlideCycle(300, 'manual-step');
}
}
function playerStepSlide(dir) {
cancelSlideTimers();
if (typeof grokResetCycleState === 'function') grokResetCycleState();
const isFwd = (dir === 'next');
const wasPaused = (typeof slideshowPaused !== 'undefined' && slideshowPaused) ||
sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true' ||
sessionStorage.getItem('mossad_gallery_paused') === 'true' ||
!!window._mossadGalleryPaused;
if (rootDomain === 'grok.com') {
const nextRes = grokGetNextSlideItem(isFwd ? 'down' : 'up');
if (nextRes && nextRes.item) {
if (nextRes.circleCompleted) {
playCircleDoneSound();
let ss = {};
try { ss = JSON.parse(_gSS.getItem(GALLERY_SS_KEY) || '{}'); } catch(e) {}
ss.circle = (ss.circle || 1) + 1;
_gSS.setItem(GALLERY_SS_KEY, JSON.stringify(ss));
showToast(`🔄 Круг ${ss.circle} начался!`);
}
const targetItem = nextRes.item;
grokBeginNav(targetItem.url, 'manual:' + dir, true);
grokSyncSlidePosition(targetItem, { source: 'manual:' + dir });
if (targetItem.type) sessionStorage.setItem('mossad_expected_type', targetItem.type);
else sessionStorage.removeItem('mossad_expected_type');
const struct = grokGetPlaylistStructure();
const curPos = (struct) ? grokFindCurrentPosition(struct, targetItem.url) : null;
const posStr = (curPos && curPos.flatIndex !== -1) ? ` ${curPos.flatIndex + 1}/${struct.items.length}` : '';
showToast(`${isFwd ? '⏭' : '⏮'}${posStr} • ${targetItem.type === 'video' ? '📹' : '🖼'}`);
grokSpaNavigate(targetItem.url);
setTimeout(() => {
grokHighlightActivePlaylistItem(targetItem.url);
}, 100);
_postPlayerNav(wasPaused);
return;
}
if (grokStepFilmstrip(isFwd)) {
_postPlayerNav(wasPaused);
return;
}
}
if (rootDomain.includes('pinterest.')) {
selectNextPinterestPin(dir, { isManual: true });
_postPlayerNav(wasPaused);
return;
}
if (rootDomain.includes('redgifs.com')) {
if (window.MOSSAD_ENGINES?.redgifs?.navigate) {
window.MOSSAD_ENGINES.redgifs.navigate(isFwd ? 'down' : 'up');
} else redGifsNavigate(isFwd ? 'down' : 'up');
_postPlayerNav(wasPaused);
return;
}
const dirs = config.slideshowDirections;
const mainDir = (dirs && dirs.length) ? dirs[0] : 'down';
const getOppKey = (d) => {
if (d === 'up') return 'ArrowDown';
if (d === 'down') return 'ArrowUp';
if (d === 'left') return 'ArrowRight';
return 'ArrowLeft';
};
const keyToPress = isFwd ? getArrowKey(mainDir) : getOppKey(mainDir);
document.dispatchEvent(new KeyboardEvent('keydown', { key: keyToPress, bubbles: true }));
document.dispatchEvent(new KeyboardEvent('keyup', { key: keyToPress, bubbles: true }));
triggerUniversalFullScreen();
_postPlayerNav(wasPaused);
}
function grokGalleryPlayPauseKey(e) {
if (window.capturingFor !== null || rootDomain !== 'grok.com') return;
if (!hotkeyMatches(e, config.hk.galleryPlayPause)) return;
const typingKey = typeof e.key === 'string' && e.key.length === 1 && !(e.ctrlKey || e.altKey || e.metaKey);
if (typingKey && isEditableElement(document.activeElement)) return;
e.preventDefault();
e.stopImmediatePropagation();
grokHandleGalleryPlayPause('hotkey');
}
window.addEventListener('keydown', grokGalleryPlayPauseKey, true);
window.addEventListener('pointerdown', function (e) {
if (!e.target) return;
const isInput = !!e.target.closest('input, textarea, [contenteditable="true"], [role="textbox"]');
if (!isInput && document.activeElement) {
const el = document.activeElement;
if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable || el.getAttribute('role') === 'textbox' || !!el.closest('input, textarea, [contenteditable="true"], [role="textbox"]')) {
try { el.blur(); } catch (err) {}
}
}
}, true);
let _grokHomeWarnActive = false;
let _grokHomeWarnTimer = null;
let _grokArrowUpWarnActive = false;
let _grokArrowUpWarnTimer = null;
let _grokArrowDownWarnActive = false;
let _grokArrowDownWarnTimer = null;
function _mossadGrokCtlArrow(e) {
if (e.__mossadGrokCtlArrow) return true;
if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return false;
if (rootDomain === 'grok.com') {
if (typeof grokCycleWhere === 'function') {
const where = grokCycleWhere();
if (where === 'param' || where === 'mode') return true;
}
if (typeof grokComposerArrowCtl === 'function') {
try { return !!grokComposerArrowCtl(e); } catch (err) { return false; }
}
}
return false;
}
function mossadPromptHotkeyPass(e) {
if (!config.promptHotkeysOn || !config.hk) return false;
return String(config.promptHotkeys || '').split(/[\s,;]+/).some(k => k && config.hk[k] && config.hk[k].key && hotkeyMatches(e, config.hk[k]));
}
window.addEventListener('keydown', function handlePlayerSlideKeys(e) {
if (window._mossadPaused) return;
if (window.capturingFor !== null) return;
if (_mossadGrokCtlArrow(e)) return;
const activeEl = document.activeElement;
const isEditing = isEditableElement(activeEl);
const isPrompt = rootDomain === 'grok.com' && (isEditing || (typeof grokIsPromptInput === 'function' && grokIsPromptInput(activeEl)));
if (isPrompt && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
if (e.key === 'ArrowUp') {
if (isCaretAtStart(activeEl)) {
if (!_grokArrowUpWarnActive) {
_grokArrowUpWarnActive = true;
showToast('⚠️ Повторное нажатие ↑ перелистнёт слайд назад', false, 5000);
if (_grokArrowUpWarnTimer) clearTimeout(_grokArrowUpWarnTimer);
_grokArrowUpWarnTimer = setTimeout(() => { _grokArrowUpWarnActive = false; }, 5000);
return;
} else {
_grokArrowUpWarnActive = false;
if (_grokArrowUpWarnTimer) { clearTimeout(_grokArrowUpWarnTimer); _grokArrowUpWarnTimer = null; }
hideToast();
if (activeEl && typeof activeEl.blur === 'function') activeEl.blur();
e.preventDefault();
e.stopImmediatePropagation();
cancelSlideTimers();
playerStepSlide('prev');
return;
}
} else {
_grokArrowUpWarnActive = false;
return;
}
} else if (e.key === 'ArrowDown') {
if (isCaretAtEnd(activeEl)) {
if (!_grokArrowDownWarnActive) {
_grokArrowDownWarnActive = true;
showToast('⚠️ Повторное нажатие ↓ перелистнёт слайд вперёд', false, 5000);
if (_grokArrowDownWarnTimer) clearTimeout(_grokArrowDownWarnTimer);
_grokArrowDownWarnTimer = setTimeout(() => { _grokArrowDownWarnActive = false; }, 5000);
return;
} else {
_grokArrowDownWarnActive = false;
if (_grokArrowDownWarnTimer) { clearTimeout(_grokArrowDownWarnTimer); _grokArrowDownWarnTimer = null; }
hideToast();
if (activeEl && typeof activeEl.blur === 'function') activeEl.blur();
e.preventDefault();
e.stopImmediatePropagation();
cancelSlideTimers();
playerStepSlide('next');
return;
}
} else {
_grokArrowDownWarnActive = false;
return;
}
}
}
const isModKey = ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key);
if (!isModKey && e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'Home') {
if (_grokArrowUpWarnActive || _grokArrowDownWarnActive || _grokHomeWarnActive) {
_grokArrowUpWarnActive = false;
_grokArrowDownWarnActive = false;
_grokHomeWarnActive = false;
hideToast();
}
}
if (isEditing && !mossadPromptHotkeyPass(e)) return;
if (!mossadSlideshowHotkeysEnabled()) return;
const isGrokPost = (rootDomain === 'grok.com' && isGrokPostPage());
const hasGrokCollection = isGrokPost && !!_gSS.getItem(GALLERY_COLLECTION_KEY);
const isNextGrp = hotkeyMatches(e, config.hk.nextGroup);
const isPrevGrp = hotkeyMatches(e, config.hk.prevGroup);
if ((isNextGrp || isPrevGrp) && isGrokPost && hasGrokCollection) {
e.preventDefault();
e.stopImmediatePropagation();
cancelSlideTimers();
const nextRes = grokGetNextSlideItem(isNextGrp ? 'next_grp' : 'prev_grp');
if (nextRes && nextRes.item) {
grokBeginNav(nextRes.item.url, isNextGrp ? 'manual:next_grp' : 'manual:prev_grp', true);
grokSyncSlidePosition(nextRes.item, { source: 'manual:grp' });
if (nextRes.item.type) sessionStorage.setItem('mossad_expected_type', nextRes.item.type);
else sessionStorage.removeItem('mossad_expected_type');
showToast(`📁 Группа: ${isNextGrp ? '↓' : '↑'}`);
grokSpaNavigate(nextRes.item.url);
setTimeout(() => {
grokHighlightActivePlaylistItem(nextRes.item.url);
}, 100);
}
return;
}
const isNext = hotkeyMatches(e, config.hk.nextSlide);
const isPrev = hotkeyMatches(e, config.hk.prevSlide);
if (isNext || isPrev) {
e.preventDefault();
e.stopImmediatePropagation();
cancelSlideTimers();
playerStepSlide(isNext ? 'next' : 'prev');
}
}, true);
window.addEventListener('keydown', function (e) {
if (window.capturingFor !== null) return;
if (window._mossadPaused) {
const sp = config.hk && config.hk.slideshowPanel;
if (sp && sp.key) {
if (hotkeyMatches(e, Object.assign({}, sp, { shift: !sp.shift }))) {
e.preventDefault();
e.stopImmediatePropagation();
if (typeof window.mossadSetScriptPaused === 'function') window.mossadSetScriptPaused(false);
return;
}
if (hotkeyMatches(e, sp)) {
e.preventDefault();
e.stopImmediatePropagation();
if (typeof window.cycleWidgetMenuState === 'function') window.cycleWidgetMenuState();
return;
}
}
return;
}
if (_mossadGrokCtlArrow(e)) return;
const activeEl = document.activeElement;
const isEditing = isEditableElement(activeEl);
if (rootDomain.includes('pinterest.') && (e.key === ' ' || e.key === 'Enter') && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey &&
activeEl && activeEl.closest && activeEl.closest('[data-grid-item]')) return;
if (config.hk.generate && hotkeyMatches(e, config.hk.generate)) {
if (window.MOSSAD_ENGINES?.huggingface?.isSupported()) {
e.preventDefault();
e.stopImmediatePropagation();
window.MOSSAD_ENGINES.huggingface.triggerGenerate();
return;
}
if (rootDomain === 'grok.com') {
e.preventDefault();
e.stopImmediatePropagation();
if (typeof triggerGrokSubmit === 'function') {
triggerGrokSubmit();
}
return;
}
}
if (config.hk && config.hk.grokCycle && hotkeyMatches(e, config.hk.grokCycle)) return;
const isHomeKey = (e.key === 'Home' || e.code === 'Home') && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey;
const isHistoryHk = hotkeyMatches(e, config.hk.history) || isHomeKey;
if (isHistoryHk && rootDomain === 'grok.com') {
const isPrompt = (typeof grokIsPromptInput === 'function' && grokIsPromptInput(activeEl)) || isEditableElement(activeEl);
if (isPrompt) {
const textVal = ((activeEl.value !== undefined) ? String(activeEl.value) : (activeEl.textContent || '')).trim();
if (textVal.length === 0) {
hideToast();
_grokHomeWarnActive = false;
if (_grokHomeWarnTimer) { clearTimeout(_grokHomeWarnTimer); _grokHomeWarnTimer = null; }
e.preventDefault();
e.stopImmediatePropagation();
if (typeof grokNavigateToSaved === 'function') grokNavigateToSaved();
else window.location.href = 'https://grok.com/imagine/saved';
return;
}
if (!isCaretAtStart(activeEl)) {
_grokHomeWarnActive = false;
return;
}
if (!_grokHomeWarnActive) {
_grokHomeWarnActive = true;
const homeDest = (typeof grokEffectiveUiMode === 'function' && grokEffectiveUiMode() === 'new') ? 'Library' : 'Saved';
showToast(`⚠️ Повторное нажатие Home в течение 5 сек перейдёт в ${homeDest}`, false, 5000);
if (_grokHomeWarnTimer) clearTimeout(_grokHomeWarnTimer);
_grokHomeWarnTimer = setTimeout(() => {
_grokHomeWarnActive = false;
}, 5000);
return;
} else {
_grokHomeWarnActive = false;
if (_grokHomeWarnTimer) { clearTimeout(_grokHomeWarnTimer); _grokHomeWarnTimer = null; }
hideToast();
e.preventDefault();
e.stopImmediatePropagation();
if (typeof grokNavigateToSaved === 'function') grokNavigateToSaved();
else window.location.href = 'https://grok.com/imagine/saved';
return;
}
}
hideToast();
_grokHomeWarnActive = false;
e.preventDefault();
e.stopImmediatePropagation();
if (typeof grokNavigateToSaved === 'function') {
grokNavigateToSaved();
} else {
if (location.pathname !== '/imagine/saved') {
window.location.href = 'https://grok.com/imagine/saved';
} else {
window.scrollTo({ top: 0, behavior: 'smooth' });
}
}
return;
}
if (isEditing && !/^F\d+$/.test(e.key) && !(e.ctrlKey || e.altKey || e.metaKey) && !mossadPromptHotkeyPass(e)) return;
const ssKey = mossadMatchSlideshowHotkey(e);
const isUpdateCombo = hotkeyMatches(e, config.hk.updateScript);
if (ssKey && !isUpdateCombo && !mossadSlideshowHotkeysEnabled()) {
const other = ['help', 'slideshowPanel', 'galleryPlayPause', 'slideshowStart', 'download', 'upscale', 'deleteVid', 'sound', 'playPause', 'snapWidget', 'history']
.some(k => config.hk[k] && hotkeyMatches(e, config.hk[k]));
if (!other) { mossadDebug('hotkey', 'хоткей слайдшоу без слайдшоу — пропущен сайту', { hk: ssKey }); return; }
}
if (hotkeyMatches(e, config.hk.help)) {
e.preventDefault();
e.stopImmediatePropagation();
if (document.getElementById('mossad-hk-modal')) { closeSettingsWindow(true); return; }
openSettingsWindow();
return;
}
if (config.hk.openTodos && config.hk.openTodos.key && hotkeyMatches(e, config.hk.openTodos)) {
e.preventDefault();
e.stopImmediatePropagation();
toggleSettingsWindow('todos');
return;
}
if (hotkeyMatches(e, config.hk.slideshowPanel)) {
e.preventDefault();
e.stopImmediatePropagation();
if (typeof window.cycleWidgetMenuState === 'function') {
window.cycleWidgetMenuState();
} else {
if (window.widgetState === 'hidden') window.widgetState = 'panel';
else if (window.widgetState === 'panel') window.widgetState = 'bar';
else window.widgetState = 'hidden';
if (typeof window.updateWidgetUI === 'function') window.updateWidgetUI();
}
return;
}
if (hotkeyMatches(e, config.hk.galleryPlayPause)) {
e.preventDefault();
if (rootDomain === 'grok.com') {
grokHandleGalleryPlayPause('hotkey-bubble');
} else {
startSlideshow();
}
return;
}
if (config.hk.galleryStop && hotkeyMatches(e, config.hk.galleryStop) && mossadSlideshowHotkeysEnabled()) {
e.preventDefault();
if (rootDomain === 'grok.com') {
grokStopGallerySlideshow();
}
stopSlideshow();
return;
}
if (hotkeyMatches(e, config.hk.slideshowStart)) {
e.preventDefault();
startSlideshow();
return;
}
if (hotkeyMatches(e, config.hk.download)) {
if (rootDomain === 'grok.com') {
const canGrokDl = isGrokPostPage()
|| (typeof isGrokLibraryPage === 'function' && isGrokLibraryPage())
|| (typeof grokEffectiveUiMode === 'function' && grokEffectiveUiMode() === 'new' && typeof getGrokMedia === 'function' && !!getGrokMedia());
if (!canGrokDl) return;
}
e.preventDefault();
triggerDownload();
}
if (hotkeyMatches(e, config.hk.upscale)) {
if (rootDomain === 'grok.com' && isGrokPostPage()) {
e.preventDefault();
runGrokUpscale();
}
}
if (hotkeyMatches(e, config.hk.deleteVid)) {
if (rootDomain === 'grok.com' && isGrokPostPage()) {
e.preventDefault();
runSmartDelete();
}
}
if (hotkeyMatches(e, config.hk.sound)) {
e.preventDefault();
if (rootDomain === 'grok.com') {
toggleGrokSound();
} else if (rootDomain.includes('pinterest.')) {
pinterestToggleSound();
} else {
const video = getActiveVideo();
if (video) video.muted = !video.muted;
if (rootDomain.includes('redgifs.com')) {
const btn = document.querySelector('button.SoundButton');
if (btn) btn.click();
}
showToast(video && video.muted ? '🔇 Звук выключен' : '🔊 Звук включен');
}
}
if (rootDomain.includes('pinterest.') && config.hk.pinFullScale && config.hk.pinFullScale.key && hotkeyMatches(e, config.hk.pinFullScale)) {
e.preventDefault();
const fsBtn = pinterestFindFullScaleButton();
if (fsBtn) clickElementFull(fsBtn); else showToast('⚠️ Кнопка «Показать в полном масштабе» не найдена', true);
return;
}
if (mossadLargePlayerMatch(e)) {
e.preventDefault();
mossadToggleLargePlayer();
return;
}
if (mossadExpandHotkeyMatch(e)) {
e.preventDefault();
mossadToggleExpand();
return;
}
if (hotkeyMatches(e, config.hk.playPause)) {
e.preventDefault();
const video = getActiveVideo();
if (video) {
if (video.paused) { video._mossadUserPaused = false; video.play(); }
else { video._mossadUserPaused = true; video.pause(); }
showToast(video.paused ? '▶ Проигрывание' : '⏸ Пауза');
}
}
if (config.hk.playInWindow && config.hk.playInWindow.key && hotkeyMatches(e, config.hk.playInWindow)) {
e.preventDefault();
e.stopImmediatePropagation();
mossadPlayInWindow();
return;
}
if (config.hk.stickyPlayer && hotkeyMatches(e, config.hk.stickyPlayer)) {
e.preventDefault();
e.stopImmediatePropagation();
mossadToggleStickyPlayer();
return;
}
if (hotkeyMatches(e, config.hk.snapWidget)) {
e.preventDefault();
if (typeof window.snapWidgetToCorner === 'function') {
window.snapWidgetToCorner();
}
}
if (hotkeyMatches(e, config.hk.updateScript)) {
e.preventDefault();
if (typeof window.mossadCheckOrWaitUpdate === 'function') {
window.mossadCheckOrWaitUpdate();
} else {
const updateUrl = 'https://raw.githubusercontent.com/eldmans/tm-scripts/grok/mossad.user.js?t=' + Date.now();
if (typeof GM_openInTab === 'function') {
GM_openInTab(updateUrl, { active: true, insert: true });
} else {
window.open(updateUrl, '_blank');
}
}
} else if (hotkeyMatches(e, config.hk.rewind) && !e.metaKey && mossadSlideshowHotkeysEnabled()) {
e.preventDefault();
doRewind();
}
if (hotkeyMatches(e, config.hk.duplicateNext) && mossadSlideshowHotkeysEnabled()) {
e.preventDefault();
if (typeof GM_openInTab === 'function') {
GM_openInTab(location.href, { active: false, insert: true });
showToast('📑 Открыто во вкладке в фоне + Переход...');
} else {
window.open(location.href, '_blank');
showToast('📑 Открыта вкладка + Переход...');
}
triggerNextSlide('hotkey:duplicateNext');
}
}, true);
document.addEventListener('visibilitychange', () => {
if (document.hidden && config.floatOnTabSwitch) {
if (_mossadFloatWin && !_mossadFloatWin.closed) return;
const v = (typeof getActiveVideo === 'function' ? getActiveVideo() : null) || document.querySelector('video');
if (v && !v.paused && !v.ended && v.readyState >= 2) {
mossadPlayInWindow({ fromTabSwitch: true });
}
}
});
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', triggerUniversalFullScreen);
} else {
triggerUniversalFullScreen();
}
if (sessionStorage.getItem('mossad_navigating') === 'true') {
sessionStorage.removeItem('mossad_navigating');
sessionStorage.removeItem(SESSION_PAUSED_KEY);
if (typeof setSlideshowPaused === 'function') setSlideshowPaused(false);
else slideshowPaused = false;
}
const _isPausedOnResume = (typeof slideshowPaused !== 'undefined' && slideshowPaused) ||
sessionStorage.getItem(SESSION_PAUSED_KEY) === 'true' ||
sessionStorage.getItem('mossad_gallery_paused') === 'true';
if (slideshowActive) {
if (!_isPausedOnResume) {
showToast('▶ Слайдшоу возобновлено');
requestSlideCycle(500, 'page-resume');
} else {
showToast('⏸ Слайдшоу на паузе');
}
}
setTimeout(checkAndPullOnStartup, 3000);
if (typeof MossadEngineRegistry !== 'undefined') {
MossadEngineRegistry.initActiveEngine();
}
setTimeout(() => {
try {
if (typeof GM_getValue === 'function') {
const pendD = GM_getValue('mossad_wizard_pending_' + rootDomain, false) ||
GM_getValue('mossad_wizard_pending_' + hostname, false);
if (pendD) {
try {
GM_setValue('mossad_wizard_pending_' + rootDomain, false);
GM_setValue('mossad_wizard_pending_' + hostname, false);
} catch (e1) {}
if (typeof mossadOpenSiteWizard === 'function') {
mossadOpenSiteWizard(hostname);
}
}
}
} catch (e) {}
}, 900);

} // /mossadMain
})();

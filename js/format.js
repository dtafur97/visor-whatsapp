/* Formato de texto, fechas y tamaños para la interfaz. */
(function (global) {
  'use strict';

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ESC[c]);
  }

  const URL_RE = /\b((?:https?:\/\/|www\.)[^\s<>"']*[^\s<>"'.,;:!?)\]}])/gi;
  const STOP = '(?=$|[\\s<).,!?:;"\'¿¡-])';
  const START = '(^|[\\s>(¡¿"\'-])';
  const BOLD = new RegExp(START + '\\*(?=\\S)([^*\\n]*?\\S)\\*' + STOP, 'g');
  const ITALIC = new RegExp(START + '_(?=\\S)([^_\\n]*?\\S)_' + STOP, 'g');
  const STRIKE = new RegExp(START + '~(?=\\S)([^~\\n]*?\\S)~' + STOP, 'g');

  // Formato de WhatsApp sobre texto ya escapado.
  function inline(s) {
    return s
      .replace(/```([\s\S]+?)```/g, '<code class="mono">$1</code>')
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(BOLD, '$1<strong>$2</strong>')
      .replace(ITALIC, '$1<em>$2</em>')
      .replace(STRIKE, '$1<s>$2</s>');
  }

  /** Texto plano → HTML seguro con enlaces y *negrita*, _cursiva_, ~tachado~. */
  function formatText(text) {
    let out = '';
    let last = 0;
    URL_RE.lastIndex = 0;
    let m;
    while ((m = URL_RE.exec(text))) {
      out += inline(esc(text.slice(last, m.index)));
      const url = m[1];
      const href = /^www\./i.test(url) ? 'https://' + url : url;
      out += '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + '</a>';
      last = m.index + m[0].length;
    }
    return out + inline(esc(text.slice(last)));
  }

  const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f|\s)+$/u;
  /** Mensajes de solo 1–3 emojis se muestran en grande. */
  function isJumboEmoji(text) {
    if (!text || text.length > 40 || !EMOJI_ONLY.test(text)) return false;
    const count = (text.match(/\p{Extended_Pictographic}/gu) || []).length;
    return count > 0 && count <= 3;
  }

  const timeFmt = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit' });
  const longDate = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' });
  const weekday = new Intl.DateTimeFormat('es', { weekday: 'long' });
  const shortDate = new Intl.DateTimeFormat('es', { day: '2-digit', month: '2-digit', year: '2-digit' });

  function dayKey(ts) {
    const d = new Date(ts);
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }

  function startOfDay(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function dayLabel(ts) {
    const diff = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / 86400000);
    if (diff === 0) return 'Hoy';
    if (diff === 1) return 'Ayer';
    if (diff > 1 && diff < 7) return cap(weekday.format(ts));
    return longDate.format(ts);
  }

  function listDate(ts) {
    const diff = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / 86400000);
    if (diff === 0) return timeFmt.format(ts);
    if (diff === 1) return 'Ayer';
    if (diff > 1 && diff < 7) return cap(weekday.format(ts));
    return shortDate.format(ts);
  }

  const time = (ts) => timeFmt.format(ts);
  const fullDate = (ts) => longDate.format(ts);

  function bytes(n) {
    if (!Number.isFinite(n)) return '';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return n.toLocaleString('es', { maximumFractionDigits: i ? 1 : 0 }) + ' ' + units[i];
  }

  const num = (n) => n.toLocaleString('es');

  /** Tono de color estable para un nombre (avatares y autores en grupos). */
  function hue(name) {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return (h % 24) * 15;
  }

  function initials(name) {
    const clean = String(name).replace(/[^\p{L}\p{N}\s+]/gu, '').trim();
    if (!clean) return '#';
    if (/^\+?[\d\s]+$/.test(clean)) return '#';
    const parts = clean.split(/\s+/);
    return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }

  const IMAGE = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp']);
  const VIDEO = new Set(['mp4', 'm4v', 'mov', '3gp', 'webm', 'mkv']);
  const AUDIO = new Set(['opus', 'ogg', 'oga', 'm4a', 'mp3', 'aac', 'amr', 'wav']);

  function mediaType(name) {
    const m = /\.([^.]+)$/.exec(name);
    const ext = m ? m[1].toLowerCase() : '';
    if (/^STK-/i.test(name) || (ext === 'webp' && /sticker/i.test(name))) return 'sticker';
    if (IMAGE.has(ext)) return 'image';
    if (VIDEO.has(ext)) return 'video';
    if (AUDIO.has(ext)) return /^PTT-/i.test(name) || /AUDIO/.test(name) ? 'voice' : 'audio';
    return 'document';
  }

  global.Fmt = {
    esc, formatText, isJumboEmoji, dayKey, startOfDay, dayLabel, listDate, time, fullDate,
    bytes, num, hue, initials, mediaType,
  };
})(typeof window !== 'undefined' ? window : globalThis);

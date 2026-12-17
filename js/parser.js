/*
 * Parser del .txt que genera "Exportar chat" de WhatsApp.
 *
 * Formatos soportados (el de Android es el principal):
 *   Android: 17/12/26, 14:05 - Ana: Hola
 *            17/12/2026 2:05 p. m. - Ana: Hola
 *            12/17/26, 2:05 PM - Ana: Hi
 *   iPhone:  [17/12/26, 14:05:33] Ana: Hola
 *
 * El orden día/mes se deduce de las propias fechas del chat.
 */
(function (global) {
  'use strict';

  const DATE = '(\\d{1,4})[/.\\-](\\d{1,2})[/.\\-](\\d{1,4})';
  const TIME = '(\\d{1,2})[:.](\\d{2})(?:[:.](\\d{2}))?(?:\\s*([aApP])\\.?\\s?[mM]\\.?)?';
  const ANDROID_RE = new RegExp('^' + DATE + ',?\\s+' + TIME + '\\s+[-\u2013]\\s(.*)$');
  const IOS_RE = new RegExp('^\\[' + DATE + ',?\\s+' + TIME + '\\]\\s(.*)$');

  // Marcas de dirección y otros caracteres invisibles que mete WhatsApp.
  const INVISIBLE = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

  const ATTACH_WORDS = /^(archivo adjunto|file attached|arquivo anexado|fichier joint|datei angehängt|file allegato|bijlage)$/i;
  const ANDROID_ATTACH_RE = /^(.+?\.[A-Za-z0-9]{1,6})\s\(([^()]+)\)$/;
  const IOS_ATTACH_RE = /^<(?:adjunto|attached|anexado|pièce jointe|anhang|allegato)\s*:\s*(.+?)>$/i;
  const OMITTED_RE = /^(<[^<>]{1,40}\b(omitid[oa]s?|omitted|oculta|ausgeschlossen|omis)>|(imagen|video|vídeo|audio|sticker|gif|documento|tarjeta de contacto|image|document|contact card)\s+(omitid[oa]|omitted))$/i;
  const DELETED_RE = /^(se eliminó este mensaje|eliminaste este mensaje|este mensaje fue eliminado|this message was deleted|you deleted this message|esta mensagem foi apagada|você apagou esta mensagem)\.?$/i;
  const EDITED_RE = /\s*<(se editó este mensaje|this message was edited|mensaje editado|esta mensagem foi editada)\.?>\s*$/i;
  const TITLE_PREFIX = /^(chat de whatsapp con|conversación de whatsapp con|whatsapp chat with|whatsapp chat -|conversa do whatsapp com|discussion whatsapp avec|whatsapp-chat mit|chat whatsapp con|whatsapp-chat met)\s*/i;

  function normalize(s) {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function baseName(name) {
    return String(name).split(/[/\\]/).pop();
  }

  function guessTitle(...names) {
    let fallback = null;
    for (const n of names) {
      if (!n) continue;
      const base = baseName(n).replace(/\.(txt|zip)$/i, '').replace(/\s\(\d+\)$/, '').trim();
      if (TITLE_PREFIX.test(base)) return base.replace(TITLE_PREFIX, '').trim() || 'Chat';
      if (!fallback && base && base !== '_chat') fallback = base;
    }
    return fallback || 'Chat';
  }

  function detectDateOrder(heads) {
    let firstOver12 = false;
    let secondOver12 = false;
    for (const h of heads) {
      if (h.d[0].length === 4) return 'YMD';
      if (+h.d[0] > 12) firstOver12 = true;
      if (+h.d[1] > 12) secondOver12 = true;
    }
    if (secondOver12 && !firstOver12) return 'MDY';
    return 'DMY';
  }

  function toTimestamp(h, order) {
    const [a, b, c] = h.d.map(Number);
    let y, mo, d;
    if (order === 'YMD') { y = a; mo = b; d = c; }
    else if (order === 'MDY') { mo = a; d = b; y = c; }
    else { d = a; mo = b; y = c; }
    if (y < 100) y += 2000;
    let hour = +h.t[0];
    const ap = h.t[3] ? h.t[3].toLowerCase() : null;
    if (ap === 'p' && hour < 12) hour += 12;
    if (ap === 'a' && hour === 12) hour = 0;
    return new Date(y, mo - 1, d, hour, +h.t[1], h.t[2] ? +h.t[2] : 0).getTime();
  }

  function splitAuthor(first) {
    const idx = first.indexOf(': ');
    if (idx > 0) {
      const cand = first.slice(0, idx).trim();
      if (cand && cand.length <= 60 && !/["“”«»]/.test(cand)) {
        return { author: cand, rest: first.slice(idx + 2) };
      }
    }
    const end = /^([^"“”«»:]{1,60}):$/.exec(first); // "Ana:" y el texto empieza en la línea siguiente
    if (end) return { author: end[1].trim(), rest: '' };
    return { author: null, rest: first };
  }

  function classify(msg, body, fileNames) {
    let text = body;
    const ed = EDITED_RE.exec(text);
    if (ed) { msg.edited = true; text = text.slice(0, ed.index); }
    text = text.replace(/\s+$/, '');
    const trimmed = text.trim();

    if (DELETED_RE.test(trimmed)) { msg.kind = 'deleted'; msg.text = ''; return; }
    if (OMITTED_RE.test(trimmed)) { msg.kind = 'omitted'; msg.text = ''; return; }
    if (trimmed === 'null') { msg.kind = 'viewonce'; msg.text = ''; return; }

    const nl = text.indexOf('\n');
    const firstLine = (nl < 0 ? text : text.slice(0, nl)).trim();
    const caption = nl < 0 ? '' : text.slice(nl + 1).trim();
    let name = null;

    const ios = IOS_ATTACH_RE.exec(firstLine);
    if (ios) name = ios[1].trim();
    else {
      const and = ANDROID_ATTACH_RE.exec(firstLine);
      if (and && (ATTACH_WORDS.test(and[2].trim()) || (fileNames && fileNames.has(and[1].toLowerCase())))) {
        name = and[1].trim();
      } else if (fileNames && fileNames.has(firstLine.toLowerCase())) {
        name = firstLine;
      }
    }

    if (name) {
      msg.kind = 'attachment';
      msg.attachment = { name };
      msg.text = caption;
      return;
    }
    msg.kind = 'text';
    msg.text = text;
  }

  /**
   * @param {string} raw contenido del .txt
   * @param {{fileNames?: Set<string>}} opts nombres (en minúsculas) de los archivos del ZIP
   */
  function parseChat(raw, opts) {
    const fileNames = (opts && opts.fileNames) || null;
    const lines = String(raw).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n');

    const heads = [];
    let cur = null;
    for (const rawLine of lines) {
      const line = rawLine.replace(INVISIBLE, '');
      const m = ANDROID_RE.exec(line) || IOS_RE.exec(line);
      if (m) {
        cur = { d: [m[1], m[2], m[3]], t: [m[4], m[5], m[6], m[7]], ios: line[0] === '[', lines: [m[8]] };
        heads.push(cur);
      } else if (cur) {
        cur.lines.push(line);
      }
    }
    if (!heads.length) {
      throw new Error('No se reconoció el formato del chat. ¿Es una exportación de WhatsApp?');
    }

    const dateOrder = detectDateOrder(heads);
    const counts = new Map();
    const messages = heads.map((h, i) => {
      const { author, rest } = splitAuthor(h.lines[0]);
      const body = [rest, ...h.lines.slice(1)].join('\n');
      const msg = { i, ts: toTimestamp(h, dateOrder), author, kind: 'system', text: '', edited: false, attachment: null };
      if (!author) {
        msg.text = body.trim();
      } else {
        counts.set(author, (counts.get(author) || 0) + 1);
        classify(msg, body, fileNames);
      }
      return msg;
    });

    const participants = [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return {
      messages,
      participants,
      dateOrder,
      format: heads[0].ios ? 'ios' : 'android',
    };
  }

  global.ChatParser = { parseChat, guessTitle, normalize };
})(typeof window !== 'undefined' ? window : globalThis);

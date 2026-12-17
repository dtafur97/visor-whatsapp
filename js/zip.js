/*
 * Lector de ZIP mínimo y perezoso.
 *
 * Solo lee el directorio central (al final del archivo) para listar las
 * entradas. El contenido de cada archivo se extrae bajo demanda con
 * Blob.slice(), así que funciona con exportaciones de varios GB sin
 * cargarlas enteras en memoria. Soporta ZIP64, y los métodos "stored" (0)
 * y "deflate" (8), que es lo que usa WhatsApp.
 */
(function (global) {
  'use strict';

  const SIG_EOCD = 0x06054b50;
  const SIG_ZIP64_LOCATOR = 0x07064b50;
  const SIG_ZIP64_EOCD = 0x06064b50;
  const SIG_CENTRAL = 0x02014b50;
  const SIG_LOCAL = 0x04034b50;

  const utf8 = new TextDecoder('utf-8');

  const MIME = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
    webp: 'image/webp', heic: 'image/heic', bmp: 'image/bmp',
    mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', '3gp': 'video/3gpp',
    webm: 'video/webm', mkv: 'video/x-matroska',
    opus: 'audio/ogg; codecs=opus', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4',
    mp3: 'audio/mpeg', aac: 'audio/aac', amr: 'audio/amr', wav: 'audio/wav',
    pdf: 'application/pdf', vcf: 'text/vcard', txt: 'text/plain',
  };

  function extOf(name) {
    const m = /\.([^./\\]+)$/.exec(name);
    return m ? m[1].toLowerCase() : '';
  }

  function baseName(name) {
    return name.split(/[/\\]/).pop();
  }

  function mimeFor(name) {
    return MIME[extOf(name)] || 'application/octet-stream';
  }

  async function readBytes(blob, start, end) {
    return new Uint8Array(await blob.slice(start, end).arrayBuffer());
  }

  function u64(view, offset) {
    const lo = view.getUint32(offset, true);
    const hi = view.getUint32(offset + 4, true);
    return hi * 0x100000000 + lo;
  }

  class ZipArchive {
    constructor(blob, entries) {
      this.blob = blob;
      this.entries = entries;
      this.byName = new Map();
      this.byBase = new Map();
      for (const e of entries) {
        this.byName.set(e.name, e);
        const base = baseName(e.name).toLowerCase();
        if (!this.byBase.has(base)) this.byBase.set(base, e);
      }
    }

    /** Busca una entrada por ruta exacta o, si no, por nombre de archivo. */
    find(name) {
      if (!name) return null;
      return this.byName.get(name) || this.byBase.get(baseName(name).toLowerCase()) || null;
    }

    async getBlob(entry, type) {
      if (entry.encrypted) throw new Error('El archivo está cifrado dentro del ZIP.');
      const header = await readBytes(this.blob, entry.localOffset, entry.localOffset + 30);
      const hv = new DataView(header.buffer);
      if (header.length < 30 || hv.getUint32(0, true) !== SIG_LOCAL) {
        throw new Error('Cabecera dañada en el ZIP: ' + entry.name);
      }
      const start = entry.localOffset + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
      const raw = this.blob.slice(start, start + entry.compSize);
      const mime = type || mimeFor(entry.name);

      if (entry.method === 0) return raw.slice(0, raw.size, mime);
      if (entry.method === 8) {
        if (typeof DecompressionStream === 'undefined') {
          throw new Error('Tu navegador no soporta descompresión (DecompressionStream). Actualízalo.');
        }
        const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const out = await new Response(stream).blob();
        return new Blob([out], { type: mime });
      }
      throw new Error('Método de compresión no soportado (' + entry.method + '): ' + entry.name);
    }

    async getText(entry) {
      const blob = await this.getBlob(entry, 'text/plain');
      return (await blob.text()).replace(/^\ufeff/, '');
    }
  }

  async function openZip(blob) {
    const size = blob.size;
    if (size < 22) throw new Error('El archivo no es un ZIP válido.');

    // El registro EOCD está en los últimos 22 bytes + comentario (máx. 64 KB).
    const tailLen = Math.min(size, 22 + 0xffff);
    const tail = await readBytes(blob, size - tailLen, size);
    const tv = new DataView(tail.buffer);
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tv.getUint32(i, true) === SIG_EOCD) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('No parece un ZIP válido (¿archivo dañado o incompleto?).');

    let count = tv.getUint16(eocd + 10, true);
    let cdSize = tv.getUint32(eocd + 12, true);
    let cdOffset = tv.getUint32(eocd + 16, true);

    if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      const loc = eocd - 20;
      if (loc >= 0 && tv.getUint32(loc, true) === SIG_ZIP64_LOCATOR) {
        const z64 = u64(tv, loc + 8);
        const rec = await readBytes(blob, z64, z64 + 56);
        const rv = new DataView(rec.buffer);
        if (rv.getUint32(0, true) !== SIG_ZIP64_EOCD) throw new Error('ZIP64 dañado.');
        count = u64(rv, 32);
        cdSize = u64(rv, 40);
        cdOffset = u64(rv, 48);
      }
    }

    const cd = await readBytes(blob, cdOffset, cdOffset + cdSize);
    const cv = new DataView(cd.buffer);
    const entries = [];
    let p = 0;
    for (let n = 0; n < count && p + 46 <= cd.length; n++) {
      if (cv.getUint32(p, true) !== SIG_CENTRAL) break;
      const flags = cv.getUint16(p + 8, true);
      const method = cv.getUint16(p + 10, true);
      let compSize = cv.getUint32(p + 20, true);
      let fileSize = cv.getUint32(p + 24, true);
      const nameLen = cv.getUint16(p + 28, true);
      const extraLen = cv.getUint16(p + 30, true);
      const commentLen = cv.getUint16(p + 32, true);
      let localOffset = cv.getUint32(p + 42, true);
      const name = utf8.decode(cd.subarray(p + 46, p + 46 + nameLen));

      // Campo extra ZIP64 (id 0x0001) para tamaños/offsets > 4 GB.
      let e = p + 46 + nameLen;
      const extraEnd = e + extraLen;
      while (e + 4 <= extraEnd) {
        const id = cv.getUint16(e, true);
        const len = cv.getUint16(e + 2, true);
        if (id === 0x0001) {
          let q = e + 4;
          if (fileSize === 0xffffffff) { fileSize = u64(cv, q); q += 8; }
          if (compSize === 0xffffffff) { compSize = u64(cv, q); q += 8; }
          if (localOffset === 0xffffffff) { localOffset = u64(cv, q); q += 8; }
        }
        e += 4 + len;
      }
      p = extraEnd + commentLen;

      if (name.endsWith('/')) continue; // carpeta
      entries.push({ name, method, compSize, size: fileSize, localOffset, encrypted: (flags & 1) === 1 });
    }

    return new ZipArchive(blob, entries);
  }

  global.Zip = { openZip, mimeFor, extOf, baseName, ZipArchive };
})(typeof window !== 'undefined' ? window : globalThis);

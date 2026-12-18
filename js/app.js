/* Interfaz del visor: carga de archivos, lista de chats, mensajes, búsqueda y multimedia. */
(function () {
  'use strict';

  const { openZip, baseName, extOf } = window.Zip;
  const { parseChat, guessTitle, normalize } = window.ChatParser;
  const F = window.Fmt;
  const esc = F.esc;

  const CHUNK = 120;            // mensajes que se agregan al hacer scroll
  const MAX_RENDERED = 720;     // máximo de mensajes en el DOM a la vez
  const CONT_GAP = 10 * 60e3;   // agrupa mensajes del mismo autor dentro de 10 min
  const GALLERY_MAX = 300;

  // ---------- Íconos ----------
  const P = {
    logo: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
    dots: '<circle cx="12" cy="5" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.7" fill="currentColor" stroke="none"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    clip: '<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
    once: '<circle cx="12" cy="12" r="9"/><path d="M10.5 9 13 7.5V16"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
  };
  const icon = (name) =>
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[name] + '</svg>';

  document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });

  // ---------- Elementos ----------
  const $ = (id) => document.getElementById(id);
  const els = {
    app: $('app'), chatList: $('chatList'), chatFilter: $('chatFilter'), sideEmpty: $('sideEmpty'),
    welcome: $('welcome'), chat: $('chat'), chatAvatar: $('chatAvatar'), chatTitle: $('chatTitle'), chatSub: $('chatSub'),
    meSelect: $('meSelect'), meBanner: $('meBanner'), meBannerSelect: $('meBannerSelect'),
    messages: $('messages'), list: $('msgList'), btnBottom: $('btnBottom'), floatDay: $('floatDay'),
    searchBar: $('searchBar'), searchInput: $('searchInput'), searchCount: $('searchCount'),
    datePop: $('datePop'), dateInput: $('dateInput'), dateRange: $('dateRange'), btnDate: $('btnDate'),
    info: $('infoPanel'), infoBody: $('infoBody'),
    viewer: $('viewer'), viewerTitle: $('viewerTitle'), viewerSub: $('viewerSub'), viewerCount: $('viewerCount'),
    viewerMedia: $('viewerMedia'), viewerCaption: $('viewerCaption'), viewerPrev: $('viewerPrev'), viewerNext: $('viewerNext'),
    fileInput: $('fileInput'), dropOverlay: $('dropOverlay'), loading: $('loading'), loadingText: $('loadingText'),
    toasts: $('toasts'), btnTheme: $('btnTheme'),
  };

  const state = {
    chats: [],
    current: null,
    start: 0,
    end: 0,
    atBottom: true,
    search: { q: '', hits: [], pos: -1 },
    viewerPos: 0,
  };
  let nextId = 1;

  // ---------- Utilidades ----------
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } },
  };
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function toast(text, kind) {
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    els.toasts.append(el);
    setTimeout(() => el.remove(), kind === 'error' ? 7000 : 3500);
  }

  function showLoading(text) { els.loadingText.textContent = text; els.loading.hidden = false; }
  function hideLoading() { els.loading.hidden = true; }

  function avatarHtml(name, cls) {
    return '<span class="avatar' + (cls ? ' ' + cls : '') + '" style="--h:' + F.hue(name) + '">' + esc(F.initials(name)) + '</span>';
  }

  // ---------- Tema ----------
  function currentTheme() {
    return document.documentElement.dataset.theme ||
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  // Hay un botón en la lista y otro en la bienvenida (la lista no se ve ahí en el teléfono).
  const themeButtons = document.querySelectorAll('[data-theme-toggle]');
  function paintThemeButton() {
    const html = icon(currentTheme() === 'dark' ? 'sun' : 'moon');
    themeButtons.forEach((b) => { b.innerHTML = html; });
  }
  themeButtons.forEach((b) => b.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    store.set('visor:theme', next);
    paintThemeButton();
  }));
  paintThemeButton();

  // ---------- Carga de archivos ----------
  function pickChatEntry(entries) {
    const txts = entries.filter((e) => /\.txt$/i.test(e.name));
    if (!txts.length) return null;
    const named = txts.find((e) => /^(_chat|chat de whatsapp|conversaci[oó]n de whatsapp|whatsapp chat|conversa do whatsapp)/i.test(baseName(e.name)));
    if (named) return named;
    const root = txts.filter((e) => !e.name.includes('/'));
    return (root.length ? root : txts).sort((a, b) => b.size - a.size)[0];
  }

  function guessMe(chat) {
    const saved = store.get('visor:me:' + chat.title);
    if (saved && chat.participants.some((p) => p.name === saved)) return saved;
    if (chat.participants.length === 2) {
      const t = normalize(chat.title);
      const contact = chat.participants.find((p) => normalize(p.name) === t);
      if (contact) return chat.participants.find((p) => p !== contact).name;
    }
    return null;
  }

  function buildChat({ title, fileName, size, archive, parsed }) {
    const chat = {
      id: nextId++,
      title,
      fileName,
      size,
      archive,
      ...parsed,
      isGroup: parsed.participants.length > 2 ||
        parsed.messages.some((m) => m.kind === 'system' && /grupo|group/i.test(m.text)),
      me: null,
      mediaUrls: new Map(),
      norm: null,
      media: null,
    };
    chat.me = guessMe(chat);
    return chat;
  }

  async function loadFile(file) {
    let archive = null;
    let text;
    let txtName;
    if (/\.txt$/i.test(file.name)) {
      text = (await file.text()).replace(/^\ufeff/, '');
      txtName = file.name;
    } else {
      archive = await openZip(file);
      const entry = pickChatEntry(archive.entries);
      if (!entry) throw new Error('el ZIP no contiene el .txt del chat.');
      text = await archive.getText(entry);
      txtName = entry.name;
    }
    const fileNames = archive ? new Set(archive.entries.map((e) => baseName(e.name).toLowerCase())) : null;
    const parsed = parseChat(text, { fileNames });
    return buildChat({ title: guessTitle(txtName, file.name), fileName: file.name, size: file.size, archive, parsed });
  }

  function addChat(chat) {
    // Si ya estaba abierto el mismo archivo, se reemplaza.
    const dup = state.chats.find((c) => c.fileName === chat.fileName && c.size === chat.size);
    if (dup) removeChat(dup, true);
    state.chats.unshift(chat);
  }

  async function handleFiles(fileList) {
    const files = [...fileList];
    if (!files.length) return;
    let last = null;
    for (const file of files) {
      showLoading('Leyendo ' + file.name + '…');
      await nextFrame();
      try {
        const chat = await loadFile(file);
        addChat(chat);
        last = chat;
      } catch (err) {
        console.error(err);
        toast('No se pudo abrir «' + file.name + '»: ' + err.message, 'error');
      }
    }
    hideLoading();
    renderChatList();
    if (last) {
      openChat(last);
      const media = last.archive ? last.archive.entries.length - 1 : 0;
      toast(F.num(last.messages.length) + ' mensajes' + (media > 0 ? ' · ' + F.num(media) + ' archivos' : ''));
    }
  }

  function loadDemo() {
    const parsed = parseChat(window.Demo.text());
    const chat = buildChat({ title: guessTitle(window.Demo.fileName), fileName: window.Demo.fileName, size: 0, archive: null, parsed });
    if (!chat.me) chat.me = window.Demo.me;
    addChat(chat);
    renderChatList();
    openChat(chat);
  }

  els.fileInput.addEventListener('change', () => {
    handleFiles(els.fileInput.files);
    els.fileInput.value = '';
  });
  $('btnAdd').addEventListener('click', () => els.fileInput.click());
  $('btnDemo').addEventListener('click', loadDemo);

  // Arrastrar y soltar en cualquier parte de la ventana.
  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    els.dropOverlay.hidden = false;
  });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) els.dropOverlay.hidden = true;
  });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    els.dropOverlay.hidden = true;
    handleFiles(e.dataTransfer.files);
  });

  // ---------- Lista de chats ----------
  function previewText(m) {
    switch (m.kind) {
      case 'attachment': {
        const t = F.mediaType(m.attachment.name);
        const label = {
          image: '📷 Foto', sticker: '💟 Sticker', video: '🎥 Video', voice: '🎤 Nota de voz', audio: '🎵 Audio',
        }[t] || '📄 ' + m.attachment.name;
        return m.text ? label + ': ' + m.text : label;
      }
      case 'omitted': return '📎 Multimedia omitida';
      case 'deleted': return '🚫 Mensaje eliminado';
      case 'viewonce': return '⏱️ Visualización única';
      default: return m.text;
    }
  }

  function lastPreview(chat) {
    for (let i = chat.messages.length - 1; i >= 0; i--) {
      const m = chat.messages[i];
      if (m.kind === 'system') continue;
      const who = m.author === chat.me ? 'Tú' : m.author;
      return { ts: m.ts, text: (chat.isGroup || m.author === chat.me ? who + ': ' : '') + previewText(m).split('\n')[0] };
    }
    const m = chat.messages[chat.messages.length - 1];
    return { ts: m.ts, text: m.text };
  }

  function renderChatList() {
    const f = normalize(els.chatFilter.value.trim());
    els.chatList.innerHTML = state.chats
      .filter((c) => !f || normalize(c.title).includes(f))
      .map((c) => {
        const last = lastPreview(c);
        return '<li><button type="button" class="chat-item' + (c === state.current ? ' active' : '') + '" data-id="' + c.id + '">' +
          avatarHtml(c.title) +
          '<span class="ci-body"><span class="ci-top"><span class="ci-title">' + esc(c.title) + '</span>' +
          '<span class="ci-date">' + esc(F.listDate(last.ts)) + '</span></span>' +
          '<span class="ci-last">' + esc(last.text) + '</span></span></button>' +
          '<button type="button" class="ci-close" data-close="' + c.id + '" aria-label="Cerrar ' + esc(c.title) + '" title="Cerrar chat">' + icon('close') + '</button></li>';
      })
      .join('');
    els.sideEmpty.hidden = state.chats.length > 0;
    els.app.classList.toggle('no-chats', state.chats.length === 0);
  }

  els.chatFilter.addEventListener('input', renderChatList);
  els.chatList.addEventListener('click', (e) => {
    const close = e.target.closest('[data-close]');
    if (close) { removeChat(state.chats.find((c) => c.id === +close.dataset.close)); return; }
    const item = e.target.closest('[data-id]');
    if (item) openChat(state.chats.find((c) => c.id === +item.dataset.id));
  });

  // ---------- Historial (gesto "Atrás" del móvil) ----------
  // Con una sola columna, el chat (nivel 1) y la información (nivel 2) se apilan sobre la lista
  // como pantallas. Cada nivel agrega una entrada al historial para que el botón o gesto Atrás
  // del sistema vuelva a la pantalla anterior en lugar de salir de la página.
  // Los anchos coinciden con los min-width de css/styles.css.
  const singleColumn = matchMedia('(max-width: 759.98px)');
  const infoOverlay = matchMedia('(max-width: 1099.98px)');
  const screenDepth = () => (history.state && history.state.visorDepth) || 0;
  function pushScreen(depth) {
    if (screenDepth() < depth) history.pushState({ visorDepth: depth }, '');
  }
  function popScreensTo(depth) {
    if (screenDepth() > depth) history.go(depth - screenDepth());
  }
  window.addEventListener('popstate', () => {
    const depth = screenDepth();
    if (depth < 2 && infoOverlay.matches && !els.info.hidden) closeInfo();
    if (depth < 1 && singleColumn.matches) els.app.classList.remove('show-chat');
  });
  // Una recarga conserva history.state: se parte siempre de la lista.
  if (screenDepth()) history.replaceState(null, '');

  function releaseMedia(chat) {
    for (const p of chat.mediaUrls.values()) p.then((url) => url && URL.revokeObjectURL(url), () => {});
    chat.mediaUrls.clear();
  }

  function removeChat(chat, silent) {
    if (!chat) return;
    state.chats = state.chats.filter((c) => c !== chat);
    releaseMedia(chat);
    if (state.current === chat) {
      state.current = null;
      lazyObserver.disconnect();
      els.list.replaceChildren();
      els.chat.hidden = true;
      els.welcome.hidden = false;
      els.app.classList.remove('show-chat');
      closeInfo();
      popScreensTo(0);
      document.title = 'Visor de chats';
    }
    if (!silent) renderChatList();
  }

  // ---------- Abrir chat ----------
  function fillMeSelects(chat) {
    const opts = '<option value="">— Nadie —</option>' +
      chat.participants.map((p) => '<option value="' + esc(p.name) + '">' + esc(p.name) + '</option>').join('');
    els.meSelect.innerHTML = opts;
    els.meBannerSelect.innerHTML = opts;
    els.meSelect.value = chat.me || '';
    els.meBannerSelect.value = '';
    els.meBanner.hidden = !!chat.me || chat.participants.length === 0;
  }

  function openChat(chat) {
    if (!chat) return;
    if (state.current !== chat) {
      closeSearch();
      state.current = chat;
    }
    els.welcome.hidden = true;
    els.chat.hidden = false;
    els.app.classList.add('show-chat');
    if (singleColumn.matches) pushScreen(1);
    document.title = chat.title + ' · Visor de chats';

    els.chatAvatar.outerHTML = avatarHtml(chat.title).replace('class="avatar"', 'class="avatar" id="chatAvatar"');
    els.chatAvatar = $('chatAvatar');
    els.chatTitle.textContent = chat.title;
    const n = chat.messages.length;
    els.chatSub.textContent = (chat.isGroup ? chat.participants.length + ' participantes · ' : '') +
      F.num(n) + ' mensajes · desde ' + F.fullDate(chat.messages[0].ts);
    fillMeSelects(chat);

    els.dateInput.min = isoDay(chat.messages[0].ts);
    els.dateInput.max = isoDay(chat.messages[n - 1].ts);
    els.dateInput.value = '';

    scrollToBottom(true);
    renderChatList();
    if (!els.info.hidden) renderInfo();
  }

  els.chatFilter.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const first = els.chatList.querySelector('[data-id]'); if (first) first.click(); }
  });
  $('btnBack').addEventListener('click', () => {
    if (screenDepth() > 0) popScreensTo(0); // popstate quita show-chat
    else els.app.classList.remove('show-chat');
  });

  // ---------- Quién soy ----------
  function setMe(name) {
    const chat = state.current;
    if (!chat) return;
    chat.me = name || null;
    store.set('visor:me:' + chat.title, chat.me);
    fillMeSelects(chat);
    mutate(() => renderRange(state.start, state.end));
    renderChatList();
    if (!els.info.hidden) renderInfo();
  }
  els.meSelect.addEventListener('change', () => setMe(els.meSelect.value));
  els.meBannerSelect.addEventListener('change', () => setMe(els.meBannerSelect.value));

  // ---------- Render de mensajes ----------
  const spacer = (m) => '<span class="spacer' + (m.edited ? ' wide' : '') + '"></span>';
  const metaHtml = (m) => '<span class="meta">' + (m.edited ? '<span class="edited">Editado</span>' : '') +
    '<time>' + F.time(m.ts) + '</time></span>';

  function attachmentHtml(chat, m, cls) {
    const name = m.attachment.name;
    const n = esc(name);
    const entry = chat.archive && chat.archive.find(name);
    const type = F.mediaType(name);
    const caption = m.text ? '<div class="text">' + F.formatText(m.text) + spacer(m) + '</div>' : '';
    const filler = '<div class="text">' + spacer(m) + '</div>';

    if (!entry) {
      return '<div class="file missing"><span class="file-ico">' + icon('clip') + '</span><span class="file-info"><b>' + n +
        '</b><small>No incluido en la exportación</small></span></div>' + (caption || filler);
    }
    switch (type) {
      case 'sticker':
        cls.push('sticker', 'nocap');
        return '<img class="sticker-img" data-lazy="' + n + '" alt="Sticker">' + caption;
      case 'image':
        cls.push('visual');
        if (!caption) cls.push('nocap');
        return '<button type="button" class="media img" data-lazy="' + n + '" data-view="' + m.i + '" aria-label="Ver foto"></button>' + caption;
      case 'video':
        cls.push('visual');
        if (!caption) cls.push('nocap');
        // Si el video no está comprimido se puede previsualizar sin coste; si no, se carga al abrirlo.
        return '<button type="button" class="media vid"' + (entry.method === 0 ? ' data-lazy="' + n + '"' : '') +
          ' data-view="' + m.i + '" aria-label="Ver video"><span class="play">' + icon('play') + '</span>' +
          '<span class="badge">' + F.bytes(entry.size) + '</span></button>' + caption;
      case 'voice':
      case 'audio':
        return '<div class="audio"><span class="audio-ico">' + icon(type === 'voice' ? 'mic' : 'music') + '</span>' +
          '<audio controls preload="none" data-lazy="' + n + '"></audio></div>' + (caption || filler);
      default:
        return '<button type="button" class="file" data-download="' + n + '"><span class="file-ico">' + icon('file') + '</span>' +
          '<span class="file-info"><b>' + n + '</b><small>' + esc(extOf(name).toUpperCase() || 'Archivo') + ' · ' + F.bytes(entry.size) +
          '</small></span><span class="file-dl">' + icon('download') + '</span></button>' + (caption || filler);
    }
  }

  function bodyHtml(chat, m, out, cls) {
    const muted = (ico, text) => { cls.push('muted'); return '<div class="text"><span class="ico">' + icon(ico) + '</span>' + text + spacer(m) + '</div>'; };
    switch (m.kind) {
      case 'deleted': return muted('ban', out ? 'Eliminaste este mensaje' : 'Se eliminó este mensaje');
      case 'omitted': return muted('clip', 'Multimedia no incluida en la exportación');
      case 'viewonce': return muted('once', 'Foto o video de visualización única');
      case 'attachment': return attachmentHtml(chat, m, cls);
      default:
        if (F.isJumboEmoji(m.text)) cls.push('jumbo');
        return '<div class="text">' + F.formatText(m.text) + spacer(m) + '</div>';
    }
  }

  function msgHtml(chat, i) {
    const m = chat.messages[i];
    const prev = i > 0 ? chat.messages[i - 1] : null;
    const sameDay = prev && F.dayKey(prev.ts) === F.dayKey(m.ts);
    let html = sameDay ? '' : '<div class="day" data-i="' + i + '"><span>' + esc(F.dayLabel(m.ts)) + '</span></div>';

    if (m.kind === 'system') {
      return html + '<div class="sys" data-i="' + i + '"><span class="text">' + F.formatText(m.text) + '</span></div>';
    }
    const out = chat.me != null && m.author === chat.me;
    const cont = sameDay && prev.kind !== 'system' && prev.author === m.author && m.ts - prev.ts < CONT_GAP;
    const cls = ['msg', out ? 'out' : 'in', cont ? 'cont' : 'first'];
    let inner = '';
    if (!out && chat.isGroup && !cont) {
      inner += '<div class="author" style="--h:' + F.hue(m.author) + '">' + esc(m.author) + '</div>';
    }
    inner += bodyHtml(chat, m, out, cls) + metaHtml(m);
    return html + '<div class="' + cls.join(' ') + '" data-i="' + i + '"><div class="bubble">' + inner + '</div></div>';
  }

  function buildRange(chat, s, e) {
    let html = '';
    for (let i = s; i < e; i++) html += msgHtml(chat, i);
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const frag = tpl.content;
    const lazies = [...frag.querySelectorAll('[data-lazy]')];
    if (state.search.q) frag.querySelectorAll('.text').forEach((t) => highlight(t, state.search.q));
    return { frag, lazies };
  }

  const observeAll = (list) => list.forEach((el) => lazyObserver.observe(el));
  const unobserveIn = (el) => el.querySelectorAll('[data-lazy]').forEach((x) => lazyObserver.unobserve(x));

  function renderRange(s, e) {
    const { frag, lazies } = buildRange(state.current, s, e);
    lazyObserver.disconnect();
    els.list.replaceChildren(frag);
    observeAll(lazies);
    state.start = s;
    state.end = e;
  }

  // Mantiene fijo en pantalla el mensaje visible mientras cambia el DOM por encima.
  function captureAnchor() {
    const top = els.messages.getBoundingClientRect().top;
    for (const el of els.list.children) {
      if (el.classList.contains('day')) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom > top) return { i: el.dataset.i, top: r.top };
    }
    return null;
  }
  function mutate(fn) {
    const a = captureAnchor();
    fn();
    if (!a) return;
    const el = els.list.querySelector('[data-i="' + a.i + '"]:not(.day)');
    if (el) els.messages.scrollTop += el.getBoundingClientRect().top - a.top;
  }
  // Para cambios de tamaño (imágenes que terminan de cargar).
  function resize(fn) {
    if (state.atBottom) { fn(); els.messages.scrollTop = els.messages.scrollHeight; }
    else mutate(fn);
  }

  function trimStart(newStart) {
    let el = els.list.firstElementChild;
    while (el && +el.dataset.i < newStart) { const next = el.nextElementSibling; unobserveIn(el); el.remove(); el = next; }
    state.start = newStart;
  }
  function trimEnd(newEnd) {
    let el = els.list.lastElementChild;
    while (el && +el.dataset.i >= newEnd) { const prev = el.previousElementSibling; unobserveIn(el); el.remove(); el = prev; }
    state.end = newEnd;
  }

  function loadOlder() {
    const s = Math.max(0, state.start - CHUNK);
    const { frag, lazies } = buildRange(state.current, s, state.start);
    mutate(() => {
      els.list.prepend(frag);
      state.start = s;
      if (state.end - state.start > MAX_RENDERED) trimEnd(state.start + MAX_RENDERED);
    });
    observeAll(lazies);
  }

  function loadNewer() {
    const e = Math.min(state.current.messages.length, state.end + CHUNK);
    const { frag, lazies } = buildRange(state.current, state.end, e);
    mutate(() => {
      els.list.append(frag);
      state.end = e;
      if (state.end - state.start > MAX_RENDERED) trimStart(state.end - MAX_RENDERED);
    });
    observeAll(lazies);
  }

  function onScroll() {
    const chat = state.current;
    if (!chat) return;
    const c = els.messages;
    if (c.scrollTop < 700 && state.start > 0) loadOlder();
    else if (c.scrollHeight - c.scrollTop - c.clientHeight < 700 && state.end < chat.messages.length) loadNewer();
    const fromBottom = c.scrollHeight - c.scrollTop - c.clientHeight;
    state.atBottom = state.end === chat.messages.length && fromBottom < 60;
    els.btnBottom.hidden = state.atBottom;
    updateFloatDay();
  }

  // Primer elemento visible de la lista (búsqueda binaria por offsetTop), o null si está vacía.
  function firstVisibleIndex() {
    const kids = els.list.children;
    const top = els.messages.scrollTop + 8;
    let lo = 0;
    let hi = kids.length - 1;
    if (hi < 0) return -1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const k = kids[mid];
      if (k.offsetTop + k.offsetHeight <= top) lo = mid + 1; else hi = mid;
    }
    return lo;
  }

  // Muestra la fecha del primer mensaje visible.
  function updateFloatDay() {
    const kids = els.list.children;
    const lo = firstVisibleIndex();
    if (lo < 0) { els.floatDay.hidden = true; return; }
    const top = els.messages.scrollTop + 8;
    const el = kids[lo];
    const next = kids[lo + 1];
    const nearDay = el.classList.contains('day') ||
      (next && next.classList.contains('day') && next.offsetTop - top < 36);
    if (els.messages.scrollTop < 20 || nearDay) { els.floatDay.hidden = true; return; }
    els.floatDay.firstElementChild.textContent = F.dayLabel(state.current.messages[+el.dataset.i].ts);
    els.floatDay.hidden = false;
  }
  let scrollQueued = false;
  els.messages.addEventListener('scroll', () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; onScroll(); });
  }, { passive: true });

  function scrollToBottom(force) {
    const n = state.current.messages.length;
    if (force || state.end < n) renderRange(Math.max(0, n - CHUNK), n);
    els.messages.scrollTop = els.messages.scrollHeight;
    state.atBottom = true;
    els.btnBottom.hidden = true;
  }
  els.btnBottom.addEventListener('click', () => scrollToBottom(false));

  function flashEl(el) {
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  function jumpTo(i, flash = true) {
    const n = state.current.messages.length;
    if (i < state.start || i >= state.end) {
      let s = Math.max(0, i - CHUNK / 2);
      const e = Math.min(n, s + CHUNK);
      s = Math.max(0, e - CHUNK);
      renderRange(s, e);
    }
    const el = els.list.querySelector('[data-i="' + i + '"]:not(.day)');
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    if (flash) flashEl(el);
    onScroll();
  }

  // ---------- Multimedia ----------
  function mediaUrl(chat, name) {
    if (!chat.archive) return Promise.resolve(null);
    let p = chat.mediaUrls.get(name);
    if (!p) {
      p = (async () => {
        const entry = chat.archive.find(name);
        if (!entry) return null;
        return URL.createObjectURL(await chat.archive.getBlob(entry));
      })();
      p.catch(() => chat.mediaUrls.delete(name));
      chat.mediaUrls.set(name, p);
    }
    return p;
  }

  async function hydrate(el, chat) {
    let url;
    try { url = await mediaUrl(chat, el.dataset.lazy); } catch (err) { console.error(err); el.classList.add('broken'); return; }
    if (!url || !el.isConnected) return;

    if (el.tagName === 'AUDIO') { el.src = url; el.preload = 'metadata'; return; }
    if (el.tagName === 'IMG') { el.src = url; return; }

    if (el.classList.contains('img') || el.classList.contains('thumb-img')) {
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.onload = () => {
        if (!el.isConnected) return;
        const ar = clamp(img.naturalWidth / img.naturalHeight, 0.6, 1.8);
        const apply = () => { el.style.setProperty('--ar', ar.toFixed(3)); el.prepend(img); el.classList.add('loaded'); };
        el.closest('.msg-list') ? resize(apply) : apply();
      };
      img.onerror = () => el.classList.add('broken');
      img.src = url;
      return;
    }
    if (el.classList.contains('vid')) {
      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.preload = 'metadata';
      v.src = url + '#t=0.1';
      v.addEventListener('loadedmetadata', () => {
        if (!el.isConnected || !v.videoWidth) return;
        const ar = clamp(v.videoWidth / v.videoHeight, 0.6, 1.8);
        const apply = () => el.style.setProperty('--ar', ar.toFixed(3));
        el.closest('.msg-list') ? resize(apply) : apply();
      }, { once: true });
      el.prepend(v);
    }
  }

  const lazyObserver = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      lazyObserver.unobserve(e.target);
      hydrate(e.target, state.current);
    }
  }, { root: els.messages, rootMargin: '900px 0px' });

  const galleryObserver = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      galleryObserver.unobserve(e.target);
      hydrate(e.target, state.current);
    }
  }, { root: els.infoBody, rootMargin: '400px 0px' });

  async function downloadFile(chat, name) {
    try {
      const url = await mediaUrl(chat, name);
      if (!url) return;
      if (/\.pdf$/i.test(name)) { window.open(url, '_blank', 'noopener'); return; }
      const a = document.createElement('a');
      a.href = url;
      a.download = baseName(name);
      a.click();
    } catch (err) {
      toast('No se pudo extraer el archivo: ' + err.message, 'error');
    }
  }

  els.list.addEventListener('click', (e) => {
    const view = e.target.closest('[data-view]');
    if (view) { openViewer(+view.dataset.view); return; }
    const dl = e.target.closest('[data-download]');
    if (dl) downloadFile(state.current, dl.dataset.download);
  });

  // ---------- Visor de fotos/videos ----------
  function mediaList(chat) {
    if (!chat.media) {
      chat.media = chat.archive
        ? chat.messages.filter((m) => m.kind === 'attachment' &&
          /^(image|video)$/.test(F.mediaType(m.attachment.name)) && chat.archive.find(m.attachment.name)).map((m) => m.i)
        : [];
    }
    return chat.media;
  }

  function openViewer(i) {
    const list = mediaList(state.current);
    state.viewerPos = Math.max(0, list.indexOf(i));
    if (!els.viewer.open) els.viewer.showModal();
    showViewerItem();
  }

  async function showViewerItem() {
    const chat = state.current;
    const list = mediaList(chat);
    const pos = state.viewerPos;
    const m = chat.messages[list[pos]];
    els.viewerTitle.textContent = m.author === chat.me ? 'Tú' : m.author;
    els.viewerSub.textContent = F.fullDate(m.ts) + ', ' + F.time(m.ts);
    els.viewerCount.textContent = (pos + 1) + ' / ' + list.length;
    els.viewerPrev.disabled = pos === 0;
    els.viewerNext.disabled = pos === list.length - 1;
    els.viewerCaption.textContent = m.text;
    els.viewerCaption.hidden = !m.text;
    els.viewerMedia.innerHTML = '<div class="spinner"></div>';

    let url;
    try { url = await mediaUrl(chat, m.attachment.name); } catch (err) { url = null; }
    if (state.viewerPos !== pos || !els.viewer.open) return;
    if (!url) { els.viewerMedia.textContent = 'No se pudo cargar el archivo.'; return; }

    let el;
    if (F.mediaType(m.attachment.name) === 'video') {
      el = document.createElement('video');
      el.controls = true;
      el.autoplay = true;
      el.playsInline = true;
    } else {
      el = document.createElement('img');
      el.alt = m.text || 'Foto';
    }
    el.src = url;
    els.viewerMedia.replaceChildren(el);
  }

  function viewerStep(d) {
    const list = mediaList(state.current);
    const pos = clamp(state.viewerPos + d, 0, list.length - 1);
    if (pos === state.viewerPos) return;
    state.viewerPos = pos;
    showViewerItem();
  }

  els.viewerPrev.addEventListener('click', () => viewerStep(-1));
  els.viewerNext.addEventListener('click', () => viewerStep(1));
  $('viewerClose').addEventListener('click', () => els.viewer.close());
  $('viewerDownload').addEventListener('click', () => {
    const m = state.current.messages[mediaList(state.current)[state.viewerPos]];
    downloadFile(state.current, m.attachment.name);
  });
  $('viewerGoto').addEventListener('click', () => {
    const i = mediaList(state.current)[state.viewerPos];
    els.viewer.close();
    closeInfoIfOverlay();
    jumpTo(i);
  });
  els.viewer.addEventListener('close', () => els.viewerMedia.replaceChildren());
  els.viewer.addEventListener('click', (e) => { if (e.target === els.viewer || e.target === els.viewerMedia) els.viewer.close(); });
  els.viewer.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') viewerStep(-1);
    if (e.key === 'ArrowRight') viewerStep(1);
  });

  // Deslizar con un dedo para cambiar de foto (en móvil no hay flechas).
  let swipe = null;
  els.viewerMedia.addEventListener('touchstart', (e) => {
    swipe = e.touches.length === 1 && !e.target.closest('video')
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  els.viewerMedia.addEventListener('touchmove', (e) => { if (e.touches.length > 1) swipe = null; }, { passive: true });
  els.viewerMedia.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe.x;
    const dy = t.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) viewerStep(dx < 0 ? 1 : -1);
  });

  // ---------- Búsqueda ----------
  function normMap(s) {
    let out = '';
    const map = [];
    for (let k = 0; k < s.length; k++) {
      const n = normalize(s[k]);
      for (let j = 0; j < n.length; j++) { out += n[j]; map.push(k); }
    }
    return { out, map };
  }

  function highlight(root, q) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const { out, map } = normMap(node.nodeValue);
      const ranges = [];
      let from = 0;
      let idx;
      while ((idx = out.indexOf(q, from)) !== -1) {
        ranges.push([map[idx], map[idx + q.length - 1] + 1]);
        from = idx + q.length;
      }
      for (let r = ranges.length - 1; r >= 0; r--) {
        const [a, b] = ranges[r];
        const mid = node.splitText(a);
        mid.splitText(b - a);
        const mark = document.createElement('mark');
        mark.className = 'hl';
        mid.replaceWith(mark);
        mark.append(mid);
      }
    }
  }

  function clearHighlights() {
    els.list.querySelectorAll('mark.hl').forEach((m) => {
      const parent = m.parentNode;
      m.replaceWith(...m.childNodes);
      parent.normalize();
    });
  }

  function updateSearchCount() {
    const { q, hits, pos } = state.search;
    els.searchCount.textContent = !q ? '' : hits.length ? (pos + 1) + ' de ' + F.num(hits.length) : 'Sin resultados';
  }

  function setQuery(raw) {
    const chat = state.current;
    const q = normalize(raw.trim());
    state.search.q = q;
    state.search.hits = [];
    state.search.pos = -1;
    clearHighlights();
    if (q && chat) {
      if (!chat.norm) chat.norm = chat.messages.map((m) => normalize(m.text || (m.attachment ? m.attachment.name : '')));
      for (let i = 0; i < chat.norm.length; i++) if (chat.norm[i].includes(q)) state.search.hits.push(i);
      els.list.querySelectorAll('.text').forEach((t) => highlight(t, q));
      state.search.pos = state.search.hits.length - 1; // empieza por el más reciente
      if (state.search.hits.length) jumpTo(state.search.hits[state.search.pos]);
    }
    updateSearchCount();
  }

  function searchStep(d) {
    const s = state.search;
    if (!s.hits.length) return;
    s.pos = (s.pos + d + s.hits.length) % s.hits.length;
    updateSearchCount();
    jumpTo(s.hits[s.pos]);
  }

  function openSearch() {
    if (!state.current) return;
    els.searchBar.hidden = false;
    els.searchInput.focus();
    els.searchInput.select();
  }
  function closeSearch() {
    els.searchBar.hidden = true;
    if (els.searchInput.value || state.search.q) {
      els.searchInput.value = '';
      setQuery('');
    }
  }

  let searchTimer;
  els.searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => setQuery(els.searchInput.value), 220);
  });
  els.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (normalize(els.searchInput.value.trim()) !== state.search.q) { clearTimeout(searchTimer); setQuery(els.searchInput.value); }
      else searchStep(e.shiftKey ? 1 : -1);
    } else if (e.key === 'Escape') {
      closeSearch();
    }
  });
  $('btnSearch').addEventListener('click', () => (els.searchBar.hidden ? openSearch() : closeSearch()));
  $('searchPrev').addEventListener('click', () => searchStep(-1));
  $('searchNext').addEventListener('click', () => searchStep(1));
  $('searchClose').addEventListener('click', closeSearch);

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && state.current && !els.viewer.open) {
      e.preventDefault();
      openSearch();
    }
  });

  // ---------- Ir a fecha ----------
  const popoverSupported = typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype;
  // Se abre bajo la cabecera del chat, alineado a la derecha (anclaje CSS; sin él, lo coloca placeDatePop).
  const isoDay = (ts) => {
    const d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  const chatHead = document.querySelector('.chat-head');

  function placeDatePop() {
    if (CSS.supports('position-area: block-end')) return;
    const r = chatHead.getBoundingClientRect();
    els.datePop.style.top = r.bottom + 6 + 'px';
    els.datePop.style.right = Math.max(8, innerWidth - r.right + 8) + 'px';
  }
  // Al abrir: el calendario empieza en el día que se está leyendo, no en el mes actual.
  function prepareDatePop() {
    const chat = state.current;
    if (!chat) return;
    const msgs = chat.messages;
    els.dateRange.textContent = 'Mensajes del ' + F.fullDate(msgs[0].ts) + ' al ' + F.fullDate(msgs[msgs.length - 1].ts);
    const k = firstVisibleIndex();
    const el = k >= 0 ? els.list.children[k] : null;
    if (el && el.dataset.i) els.dateInput.value = isoDay(msgs[+el.dataset.i].ts);
    placeDatePop();
  }
  function openDatePop() {
    if (popoverSupported) { els.datePop.showPopover(); return; } // beforetoggle/toggle hacen el resto
    prepareDatePop();
    els.datePop.classList.add('open');
    els.dateInput.focus();
  }
  function hideDatePop() {
    if (popoverSupported) { try { els.datePop.hidePopover(); } catch { /* ya cerrado */ } }
    else els.datePop.classList.remove('open');
  }

  if (popoverSupported) {
    els.datePop.addEventListener('beforetoggle', (e) => { if (e.newState === 'open') prepareDatePop(); });
    els.datePop.addEventListener('toggle', (e) => { if (e.newState === 'open') els.dateInput.focus(); });
  } else {
    els.btnDate.addEventListener('click', () => (els.datePop.classList.contains('open') ? hideDatePop() : openDatePop()));
  }
  $('dateClose').addEventListener('click', hideDatePop);

  // Con el teclado, el campo dispara "change" en cada parte que se escribe: entonces solo se
  // previsualiza (el chat salta, el panel sigue abierto) y Enter confirma. Con el calendario se cierra.
  let dateTypedAt = 0;
  els.dateInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); goToDate(true); return; }
    dateTypedAt = Date.now();
  });
  els.dateInput.addEventListener('change', () => goToDate(Date.now() - dateTypedAt > 1000));

  function goToDate(final) {
    const chat = state.current;
    const v = els.dateInput.value;
    if (!chat || !v) return;
    if (v < els.dateInput.min || v > els.dateInput.max) {
      if (final) toast('Elige un día entre el ' + F.fullDate(chat.messages[0].ts) + ' y el ' + F.fullDate(chat.messages[chat.messages.length - 1].ts) + '.');
      return;
    }
    const [y, mo, d] = v.split('-').map(Number);
    const t = new Date(y, mo - 1, d).getTime();
    let lo = 0;
    let hi = chat.messages.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (chat.messages[mid].ts < t) lo = mid + 1; else hi = mid;
    }
    if (final) hideDatePop();
    jumpTo(lo);
    if (final && isoDay(chat.messages[lo].ts) !== v) {
      toast('No hay mensajes el ' + F.fullDate(t) + '. Se muestra el ' + F.fullDate(chat.messages[lo].ts) + '.');
    }
  }

  els.datePop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-jump]');
    if (!b || !state.current) return;
    hideDatePop();
    if (b.dataset.jump === 'start') jumpTo(0);
    else scrollToBottom(false);
  });

  // ---------- Menú ⋮ (chat angosto) ----------
  // Popover nativo abierto con command="toggle-popover"; popovertarget donde no hay invocadores
  // y una clase .open donde no hay popover (como el de "Ir a fecha").
  const moreMenu = $('moreMenu');
  const btnMore = $('btnMore');
  const moreItems = () => [...moreMenu.querySelectorAll('[data-cmd]')];
  const isMoreOpen = () => (popoverSupported ? moreMenu.matches(':popover-open') : moreMenu.classList.contains('open'));
  let morePointer = false; // abierto con dedo o ratón: no se enfoca el primer elemento

  function onMoreToggle(open) {
    btnMore.setAttribute('aria-expanded', String(open));
    if (open) {
      if (!CSS.supports('position-area: block-end')) placeMore();
      if (!morePointer) moreItems()[0].focus();
    }
    morePointer = false;
  }
  // Sin anclaje CSS: se coloca bajo el botón, alineado a su borde derecho.
  function placeMore() {
    const r = btnMore.getBoundingClientRect();
    moreMenu.style.top = r.bottom + 4 + 'px';
    moreMenu.style.right = Math.max(8, innerWidth - r.right) + 'px';
  }
  function closeMore() {
    btnMore.focus();
    if (popoverSupported) { try { moreMenu.hidePopover(); } catch { /* ya cerrado */ } }
    else if (isMoreOpen()) { moreMenu.classList.remove('open'); onMoreToggle(false); }
  }

  if (popoverSupported) {
    if (!('command' in HTMLButtonElement.prototype)) btnMore.setAttribute('popovertarget', 'moreMenu');
    moreMenu.addEventListener('toggle', (e) => onMoreToggle(e.newState === 'open'));
  } else {
    btnMore.addEventListener('click', () => onMoreToggle(moreMenu.classList.toggle('open')));
    document.addEventListener('click', (e) => {
      if (isMoreOpen() && !moreMenu.contains(e.target) && !btnMore.contains(e.target)) closeMore();
    });
  }
  btnMore.addEventListener('pointerdown', () => { morePointer = true; });
  btnMore.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown') return;
    e.preventDefault();
    if (isMoreOpen()) moreItems()[0].focus();
    else btnMore.click();
  });

  // Flechas, Inicio y Fin entre opciones. Con focusgroup nativo lo hace el navegador.
  if (!('focusGroup' in HTMLElement.prototype)) {
    const list = moreMenu.querySelector('[focusgroup]');
    list.setAttribute('role', 'menu');
    moreItems().forEach((b) => b.setAttribute('role', 'menuitem'));
    list.addEventListener('keydown', (e) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      const items = moreItems();
      const cur = items.indexOf(document.activeElement);
      if (cur < 0) return;
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
        : (cur + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
      e.preventDefault();
      items[next].focus({ preventScroll: true });
    });
  }
  moreMenu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !popoverSupported) closeMore();
  });
  // El puntero sobre una opción la enfoca, para que hover y foco sean la misma.
  moreMenu.addEventListener('pointermove', (e) => {
    const item = e.target.closest('[data-cmd]');
    if (item && e.pointerType === 'mouse' && document.activeElement !== item) item.focus({ preventScroll: true });
  });
  // Tab fuera del menú lo cierra.
  document.addEventListener('focusin', (e) => {
    if (isMoreOpen() && !moreMenu.contains(e.target) && e.target !== btnMore) {
      if (popoverSupported) moreMenu.hidePopover(); else { moreMenu.classList.remove('open'); onMoreToggle(false); }
    }
  });

  moreMenu.addEventListener('click', (e) => {
    const item = e.target.closest('[data-cmd]');
    if (!item) return;
    closeMore();
    if (item.dataset.cmd === 'info') {
      if (els.info.hidden) openInfo();
    } else {
      openDatePop();
    }
  });

  // ---------- Panel de información ----------
  function computeStats(chat) {
    const media = { image: 0, video: 0, voice: 0, audio: 0, sticker: 0, document: 0, omitted: 0 };
    const days = new Set();
    let total = 0;
    for (const m of chat.messages) {
      if (m.kind === 'system') continue;
      total++;
      days.add(F.dayKey(m.ts));
      if (m.kind === 'attachment') media[F.mediaType(m.attachment.name)]++;
      else if (m.kind === 'omitted') media.omitted++;
    }
    return { total, media, days: days.size };
  }

  function renderInfo() {
    const chat = state.current;
    if (!chat) return;
    const st = computeStats(chat);
    const first = chat.messages[0].ts;
    const last = chat.messages[chat.messages.length - 1].ts;
    const mediaTotal = st.media.image + st.media.video + st.media.voice + st.media.audio + st.media.sticker + st.media.document + st.media.omitted;

    const people = chat.participants.map((p) => {
      const pct = st.total ? Math.round((p.count / st.total) * 100) : 0;
      const isMe = p.name === chat.me;
      return '<li class="person">' + avatarHtml(p.name, 'sm') +
        '<div class="person-body"><div class="person-name"><span>' + esc(p.name) + '</span>' + (isMe ? '<span class="tag">Tú</span>' : '') + '</div>' +
        '<small>' + F.num(p.count) + ' mensajes · ' + pct + ' %</small></div>' +
        (isMe ? '<button type="button" data-me="">No soy yo</button>'
          : '<button type="button" data-me="' + esc(p.name) + '">Soy yo</button>') + '</li>';
    }).join('');

    const list = mediaList(chat);
    const recent = list.slice(-GALLERY_MAX).reverse();
    const gallery = recent.map((i) => {
      const m = chat.messages[i];
      const video = F.mediaType(m.attachment.name) === 'video';
      const entry = chat.archive.find(m.attachment.name);
      if (video) {
        return '<button type="button" class="thumb vid"' + (entry.method === 0 ? ' data-lazy="' + esc(m.attachment.name) + '"' : '') +
          ' data-view="' + i + '" aria-label="Ver video"><span class="play">' + icon('play') + '</span></button>';
      }
      return '<button type="button" class="thumb thumb-img" data-lazy="' + esc(m.attachment.name) + '" data-view="' + i + '" aria-label="Ver foto"></button>';
    }).join('');

    const breakdown = [
      ['📷', st.media.image, 'foto'], ['🎥', st.media.video, 'video'], ['🎤', st.media.voice + st.media.audio, 'audio'],
      ['💟', st.media.sticker, 'sticker'], ['📄', st.media.document, 'documento'], ['📎', st.media.omitted, 'omitido'],
    ].filter((x) => x[1]).map((x) => x[0] + ' ' + F.num(x[1]) + ' ' + x[2] + (x[1] === 1 ? '' : 's')).join(' · ');

    els.infoBody.innerHTML =
      '<section class="info-card info-hero">' + avatarHtml(chat.title, 'lg') +
      '<h2>' + esc(chat.title) + '</h2><p>' + (chat.isGroup ? 'Grupo · ' + chat.participants.length + ' participantes' : 'Chat individual') + '</p>' +
      '<p>' + esc(chat.fileName) + (chat.size ? ' · ' + F.bytes(chat.size) : '') + '</p></section>' +
      '<section class="info-card"><h3>Resumen</h3><div class="stats">' +
      '<div class="stat"><b>' + F.num(st.total) + '</b><span>mensajes</span></div>' +
      '<div class="stat"><b>' + F.num(mediaTotal) + '</b><span>multimedia</span></div>' +
      '<div class="stat"><b>' + F.num(st.days) + '</b><span>días con mensajes</span></div>' +
      '<div class="stat"><b>' + F.num(st.days ? Math.round(st.total / st.days) : 0) + '</b><span>mensajes por día activo</span></div>' +
      '</div>' + (breakdown ? '<p class="range">' + breakdown + '</p>' : '') +
      '<p class="range">Del ' + esc(F.fullDate(first)) + ' al ' + esc(F.fullDate(last)) + '</p></section>' +
      '<section class="info-card"><h3>' + chat.participants.length + ' participantes</h3><ul class="people">' + people + '</ul></section>' +
      (list.length
        ? '<section class="info-card"><h3>Fotos y videos (' + F.num(list.length) + ')</h3><div class="gallery">' + gallery + '</div>' +
          (list.length > GALLERY_MAX ? '<p class="note">Se muestran los ' + GALLERY_MAX + ' más recientes.</p>' : '') + '</section>'
        : '');

    galleryObserver.disconnect();
    els.infoBody.querySelectorAll('[data-lazy]').forEach((el) => galleryObserver.observe(el));
  }

  function openInfo() {
    els.info.hidden = false;
    els.app.classList.add('show-info');
    if (infoOverlay.matches) pushScreen(2);
    renderInfo();
  }
  // Cierre pedido por el usuario: si el panel tiene entrada en el historial, se sale de ella.
  function dismissInfo() {
    if (screenDepth() === 2) history.back(); // popstate llama a closeInfo
    else closeInfo();
  }
  function closeInfo() {
    els.info.hidden = true;
    els.app.classList.remove('show-info');
    galleryObserver.disconnect();
  }
  function closeInfoIfOverlay() {
    if (getComputedStyle(els.info).position === 'fixed') dismissInfo();
  }

  $('btnInfo').addEventListener('click', () => (els.info.hidden ? openInfo() : dismissInfo()));
  $('btnTitle').addEventListener('click', () => (els.info.hidden ? openInfo() : dismissInfo()));
  $('infoClose').addEventListener('click', dismissInfo);
  els.infoBody.addEventListener('click', (e) => {
    const me = e.target.closest('[data-me]');
    if (me) { setMe(me.dataset.me); return; }
    const view = e.target.closest('[data-view]');
    if (view) openViewer(+view.dataset.view);
  });

  // ---------- Inicio ----------
  renderChatList();
  if (/[?&]demo\b/.test(location.search)) loadDemo();
})();

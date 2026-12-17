'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadScript } = require('./helpers');

loadScript('js/format.js');
const { formatText, isJumboEmoji, mediaType, initials } = globalThis.Fmt;

test('escapa HTML', () => {
  assert.equal(formatText('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
});

test('aplica *negrita*, _cursiva_ y ~tachado~', () => {
  assert.equal(formatText('hola *mundo* _lindo_ ~feo~'), 'hola <strong>mundo</strong> <em>lindo</em> <s>feo</s>');
});

test('no formatea asteriscos sueltos ni guiones bajos dentro de palabras', () => {
  assert.equal(formatText('2 * 3 * 4'), '2 * 3 * 4');
  assert.equal(formatText('mi_archivo_final'), 'mi_archivo_final');
});

test('convierte enlaces sin romper los guiones bajos de la URL', () => {
  const html = formatText('mira https://ej.com/a_b_c. y www.test.pe');
  assert.match(html, /<a href="https:\/\/ej.com\/a_b_c"[^>]*>https:\/\/ej.com\/a_b_c<\/a>\. y /);
  assert.match(html, /<a href="https:\/\/www.test.pe"/);
});

test('detecta mensajes de solo emojis', () => {
  assert.equal(isJumboEmoji('👏👏👏'), true);
  assert.equal(isJumboEmoji('👍🏽'), true);
  assert.equal(isJumboEmoji('🏔️'), true);
  assert.equal(isJumboEmoji('👏👏👏👏'), false);
  assert.equal(isJumboEmoji('ok 👍'), false);
  assert.equal(isJumboEmoji('123'), false);
});

test('clasifica archivos de WhatsApp por tipo', () => {
  assert.equal(mediaType('IMG-20261217-WA0001.jpg'), 'image');
  assert.equal(mediaType('STK-20261217-WA0002.webp'), 'sticker');
  assert.equal(mediaType('PTT-20261217-WA0003.opus'), 'voice');
  assert.equal(mediaType('AUD-20261217-WA0004.mp3'), 'audio');
  assert.equal(mediaType('VID-20261217-WA0005.mp4'), 'video');
  assert.equal(mediaType('Contrato.pdf'), 'document');
});

test('iniciales para avatares', () => {
  assert.equal(initials('Ana Torres'), 'AT');
  assert.equal(initials('Viaje a Cusco 🏔️'), 'VC');
  assert.equal(initials('+51 987 654 321'), '#');
});

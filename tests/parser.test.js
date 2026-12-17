'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadScript } = require('./helpers');

loadScript('js/parser.js');
const { parseChat, guessTitle, normalize } = globalThis.ChatParser;

const NNBSP = '\u202f';
const LRM = '\u200e';

const android = [
  '17/12/26, 08:00 - Los mensajes y las llamadas están cifrados de extremo a extremo. Nadie fuera de este chat puede leerlos.',
  '17/12/26, 08:01 - Ana creó el grupo "Viaje: Cusco"',
  '17/12/26, 08:02 - Ana: Hola a todos',
  '17/12/26, 08:03 - Luis: Hola!',
  'Esta es una segunda línea',
  '',
  'y una tercera',
  `17/12/26, 08:04 - Ana: ${LRM}IMG-20261217-WA0001.jpg (archivo adjunto)`,
  'Mira esta foto',
  '17/12/26, 08:05 - Luis: <Multimedia omitido>',
  '17/12/26, 08:06 - Ana: Se eliminó este mensaje.',
  '17/12/26, 08:07 - Luis: Llego tarde <Se editó este mensaje.>',
  '18/12/26, 13:30 - Ana: null',
  '18/12/26, 13:31 - Luis: Hora: 10 en punto',
  '18/12/26, 13:32 - Luis: El párrafo fue omitido',
].join('\r\n');

test('parsea mensajes de Android con líneas múltiples', () => {
  const chat = parseChat(android);
  assert.equal(chat.format, 'android');
  assert.equal(chat.messages.length, 11);
  const luis = chat.messages[3];
  assert.equal(luis.author, 'Luis');
  assert.equal(luis.text, 'Hola!\nEsta es una segunda línea\n\ny una tercera');
});

test('detecta mensajes del sistema aunque tengan dos puntos entre comillas', () => {
  const chat = parseChat(android);
  assert.equal(chat.messages[0].kind, 'system');
  assert.equal(chat.messages[1].kind, 'system');
  assert.equal(chat.messages[1].author, null);
  assert.match(chat.messages[1].text, /Viaje: Cusco/);
});

test('clasifica adjuntos, omitidos, eliminados, editados y de una sola vista', () => {
  const m = parseChat(android).messages;
  assert.equal(m[4].kind, 'attachment');
  assert.equal(m[4].attachment.name, 'IMG-20261217-WA0001.jpg');
  assert.equal(m[4].text, 'Mira esta foto');
  assert.equal(m[5].kind, 'omitted');
  assert.equal(m[6].kind, 'deleted');
  assert.equal(m[7].kind, 'text');
  assert.equal(m[7].edited, true);
  assert.equal(m[7].text, 'Llego tarde');
  assert.equal(m[8].kind, 'viewonce');
  assert.equal(m[9].text, 'Hora: 10 en punto');
  assert.equal(m[10].kind, 'text');
});

test('fechas día/mes y hora local', () => {
  const m = parseChat(android).messages;
  const d = new Date(m[9].ts);
  assert.deepEqual([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()], [2026, 12, 18, 13, 31]);
});

test('formato 12 h en español con espacio fino ("p. m.")', () => {
  const txt = [
    `3/1/2026, 2:05${NNBSP}p.${NNBSP}m. - Ana: tarde`,
    `3/1/2026, 12:10${NNBSP}a.${NNBSP}m. - Ana: medianoche`,
    `25/1/2026, 12:00${NNBSP}p.${NNBSP}m. - Ana: mediodía`,
  ].join('\n');
  const m = parseChat(txt).messages;
  assert.equal(new Date(m[0].ts).getHours(), 14);
  assert.equal(new Date(m[1].ts).getHours(), 0);
  assert.equal(new Date(m[2].ts).getHours(), 12);
  assert.equal(new Date(m[0].ts).getMonth(), 0); // enero: día primero
});

test('deduce formato mes/día (inglés)', () => {
  const txt = ['12/17/26, 2:05 PM - John: hi', '12/18/26, 9:00 AM - Mary: hey'].join('\n');
  const chat = parseChat(txt);
  assert.equal(chat.dateOrder, 'MDY');
  const d = new Date(chat.messages[0].ts);
  assert.deepEqual([d.getMonth() + 1, d.getDate(), d.getHours()], [12, 17, 14]);
});

test('formato iPhone con corchetes y adjuntos', () => {
  const txt = [
    '[17/12/26, 14:05:33] Ana: Hola',
    `[17/12/26, 14:06:00] Ana: ${LRM}<adjunto: 00000012-PHOTO-2026-12-17-14-06-00.jpg>`,
    `[17/12/26, 14:07:00] Luis: ${LRM}imagen omitida`,
  ].join('\n');
  const chat = parseChat(txt);
  assert.equal(chat.format, 'ios');
  assert.equal(chat.messages[1].kind, 'attachment');
  assert.equal(chat.messages[1].attachment.name, '00000012-PHOTO-2026-12-17-14-06-00.jpg');
  assert.equal(chat.messages[2].kind, 'omitted');
  assert.equal(new Date(chat.messages[0].ts).getSeconds(), 33);
});

test('reconoce adjuntos con texto en otro idioma si el archivo está en el ZIP', () => {
  const txt = '17/12/26, 08:04 - Ana: informe final.pdf (ficheiro anexo)';
  const chat = parseChat(txt, { fileNames: new Set(['informe final.pdf']) });
  assert.equal(chat.messages[0].kind, 'attachment');
});

test('participantes ordenados por cantidad de mensajes', () => {
  const chat = parseChat(android);
  assert.deepEqual(chat.participants.map((p) => p.name), ['Luis', 'Ana']);
});

test('lanza error si el texto no es un chat', () => {
  assert.throws(() => parseChat('hola\nesto no es un chat'), /formato/);
});

test('guessTitle usa el nombre del .txt o del .zip', () => {
  assert.equal(guessTitle('Chat de WhatsApp con Viaje a Cusco.txt'), 'Viaje a Cusco');
  assert.equal(guessTitle('_chat.txt', 'WhatsApp Chat - Ana (2).zip'), 'Ana');
  assert.equal(guessTitle('_chat.txt', 'mis cosas.zip'), 'mis cosas');
});

test('normalize quita tildes y mayúsculas', () => {
  assert.equal(normalize('Canción ÑANDÚ'), 'cancion nandu');
});

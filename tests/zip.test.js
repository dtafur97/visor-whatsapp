'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadScript, makeZip } = require('./helpers');

loadScript('js/zip.js');
const { openZip, mimeFor } = globalThis.Zip;

const chatText = '\ufeff17/12/26, 14:05 - Ana: Hola ñandú 😀\n';
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5]);

function zipBlob() {
  return new Blob([makeZip([
    { name: 'Chat de WhatsApp con Ana.txt', data: chatText, deflate: true },
    { name: 'IMG-20261217-WA0001.jpg', data: png },
    { name: 'carpeta/DOC-informe.pdf', data: 'x'.repeat(5000), deflate: true },
  ])]);
}

test('lista las entradas del ZIP', async () => {
  const zip = await openZip(zipBlob());
  assert.deepEqual(zip.entries.map((e) => e.name), [
    'Chat de WhatsApp con Ana.txt',
    'IMG-20261217-WA0001.jpg',
    'carpeta/DOC-informe.pdf',
  ]);
});

test('extrae texto comprimido (deflate) y quita el BOM', async () => {
  const zip = await openZip(zipBlob());
  const text = await zip.getText(zip.find('Chat de WhatsApp con Ana.txt'));
  assert.equal(text, '17/12/26, 14:05 - Ana: Hola ñandú 😀\n');
});

test('extrae archivos sin comprimir con su tipo MIME', async () => {
  const zip = await openZip(zipBlob());
  const blob = await zip.getBlob(zip.find('IMG-20261217-WA0001.jpg'));
  assert.equal(blob.type, 'image/jpeg');
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()), png);
});

test('encuentra archivos por nombre aunque estén en subcarpetas', async () => {
  const zip = await openZip(zipBlob());
  const entry = zip.find('doc-informe.PDF');
  assert.ok(entry);
  const blob = await zip.getBlob(entry);
  assert.equal(blob.size, 5000);
});

test('rechaza archivos que no son ZIP', async () => {
  await assert.rejects(openZip(new Blob(['esto no es un zip, solo texto plano'])), /ZIP/);
});

test('mimeFor reconoce notas de voz opus', () => {
  assert.match(mimeFor('PTT-20261217-WA0002.opus'), /^audio\/ogg/);
});

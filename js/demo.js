/* Chat de ejemplo (formato Android en español) para probar el visor sin subir nada. */
(function (global) {
  'use strict';

  const NNBSP = '\u202f';

  // [días atrás, hora, minuto, "Autor: texto" | texto de sistema]
  const SCRIPT = [
    [9, 9, 12, 'Los mensajes y las llamadas están cifrados de extremo a extremo. Nadie fuera de este chat, ni siquiera WhatsApp, puede leerlos ni escucharlos.'],
    [9, 9, 12, 'Ana Torres creó el grupo "Viaje a Cusco 🏔️"'],
    [9, 9, 13, 'Ana Torres añadió a Luis y a Marco'],
    [9, 9, 15, 'Ana Torres: ¡Hola! Armé este grupo para organizar el viaje ✈️'],
    [9, 9, 16, 'Luis: Por fin 🙌'],
    [9, 9, 16, 'Luis: ¿Ya tenemos fechas?'],
    [9, 9, 20, 'Marco: Yo puedo del *14 al 21* de enero'],
    [9, 9, 21, 'Marco: Después tengo trabajo sí o sí'],
    [9, 9, 30, 'Ana Torres: Perfecto, del 14 al 21 entonces.\nLista de pendientes:\n1. Vuelos\n2. Hospedaje\n3. Boleto turístico\n4. Tren a Machu Picchu'],
    [8, 18, 2, 'Luis: Encontré vuelos baratos, miren 👇\nhttps://www.ejemplo.com/vuelos/lima-cusco'],
    [8, 18, 5, 'Marco: <Multimedia omitido>'],
    [8, 18, 5, 'Marco: Este es el hostal que les decía, queda a dos cuadras de la Plaza de Armas'],
    [8, 18, 9, 'Ana Torres: Se ve bonito. ¿Tiene desayuno?'],
    [8, 18, 10, 'Marco: Sí, incluido. Y agua caliente todo el día 😅'],
    [8, 18, 12, 'Luis: Se eliminó este mensaje.'],
    [8, 18, 12, 'Luis: Me apunto al hostal'],
    [5, 21, 40, 'Ana Torres: Recordatorio: hay que llevar _pastillas para la altura_ y bloqueador'],
    [5, 21, 41, 'Marco: Y casaca, que en la noche hace frío 🥶'],
    [5, 21, 44, 'Luis: <Multimedia omitido>'],
    [5, 21, 45, 'Luis: Ya compré el tren a Aguas Calientes, salimos 6:10 a.m. <Se editó este mensaje.>'],
    [5, 21, 46, 'Ana Torres: 👏👏👏'],
    [1, 10, 3, 'Ana Torres cambió el ícono de este grupo'],
    [1, 10, 5, 'Marco: ¿Alguien tiene el link del boleto turístico?'],
    [1, 10, 9, 'Ana Torres: Está aquí: www.ejemplo.com/boleto-turistico\nEl integral cubre 16 sitios, ~el parcial no~ no conviene'],
    [1, 10, 10, 'Marco: Gracias!'],
    [0, 8, 30, 'Luis: Buenos días ☀️ ¿A qué hora nos vemos en el aeropuerto?'],
    [0, 8, 34, 'Ana Torres: 5:30 a.m. en la puerta 3'],
    [0, 8, 35, 'Marco: Ahí estaré ⏰'],
    [0, 8, 36, 'Marco: 🏔️'],
  ];

  function pad(n) { return String(n).padStart(2, '0'); }

  function line(daysAgo, h, mi, body) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const h12 = h % 12 || 12;
    const ap = h < 12 ? 'a.' + NNBSP + 'm.' : 'p.' + NNBSP + 'm.';
    return d.getDate() + '/' + (d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) +
      ', ' + h12 + ':' + pad(mi) + NNBSP + ap + ' - ' + body;
  }

  function demoChatText() {
    return SCRIPT.map((s) => line(s[0], s[1], s[2], s[3])).join('\n') + '\n';
  }

  global.Demo = { text: demoChatText, fileName: 'Chat de WhatsApp con Viaje a Cusco 🏔️.txt', me: 'Marco' };
})(typeof window !== 'undefined' ? window : globalThis);

# Visor de chats de WhatsApp

Página web para abrir las exportaciones de chats de WhatsApp (`.zip` o `.txt`) y leerlas con una interfaz parecida a la de WhatsApp.

Todo se procesa **en tu navegador**: los archivos no se suben a ningún servidor.

## Uso

1. En WhatsApp para Android, abre el chat y ve a **⋮ → Más → Exportar chat**. Elige **Incluir archivos** si quieres ver fotos, audios y videos.
2. Pasa el `.zip` a tu computadora (Drive, correo, cable…).
3. Abre `index.html` en el navegador (doble clic) y arrastra el `.zip` a la ventana.

Para verlo sin un chat propio, usa **Probar con un chat de ejemplo** o abre `index.html?demo`.

No requiere instalación ni servidor. Funciona en Chrome, Edge, Firefox y Safari actuales.

## Funciones

- Burbujas estilo chat, con mensajes agrupados por autor, separadores de día y fecha flotante.
- Formato de WhatsApp: `*negrita*`, `_cursiva_`, `~tachado~`, `` `código` `` y enlaces.
- Fotos, videos, notas de voz, stickers y documentos. Cada archivo se extrae del ZIP solo cuando aparece en pantalla.
- Mensajes eliminados, editados, de una sola vista y multimedia omitida.
- Búsqueda en el chat (sin distinguir tildes ni mayúsculas) con navegación entre resultados.
- Ir a una fecha concreta.
- Panel de información: participantes, estadísticas y galería de fotos y videos.
- Visor de fotos y videos a pantalla completa, con flechas del teclado.
- Elección de "quién soy yo", para que tus mensajes aparezcan a la derecha. Se recuerda por chat.
- Tema claro u oscuro.
- Diseño pensado primero para móvil: el gesto Atrás del sistema vuelve del chat a la lista, se desliza para pasar de foto en el visor y los botones tienen tamaño táctil. En tablet y escritorio, la lista y el chat se ven lado a lado.
- Varios chats abiertos a la vez.

## Cómo funciona

| Archivo | Qué hace |
|---|---|
| `js/zip.js` | Lector de ZIP propio. Lee solo el índice del archivo y descomprime cada archivo bajo demanda (`Blob.slice` + `DecompressionStream`). Soporta ZIP64, así que funciona con exportaciones de varios GB. |
| `js/parser.js` | Convierte el `.txt` en mensajes. Deduce si la fecha es día/mes o mes/día, maneja formato de 12/24 h, mensajes de varias líneas, mensajes del sistema y adjuntos. Entiende Android (principal) y iPhone. |
| `js/format.js` | Formato de texto, fechas, tamaños y tipos de archivo. |
| `js/app.js` | Interfaz: muestra los mensajes por bloques (máx. ~720 en pantalla), con scroll infinito en ambos sentidos. |
| `js/demo.js` | Chat de ejemplo. |

No usa dependencias ni proceso de build. Son scripts clásicos, por eso la página funciona abriéndola directamente desde el disco (`file://`).

## Pruebas

```sh
npm test
```

Usa el runner nativo de Node (`node --test`), sin dependencias.

## Privacidad

- Los chats no se envían a ningún lado. Solo se guarda en `localStorage` el tema elegido y quién eres en cada chat.
- El `.gitignore` excluye `*.zip` y `*.txt` para no subir exportaciones reales por accidente.

## Ideas para más adelante

- Publicarlo en GitHub Pages para usarlo desde cualquier dispositivo, sigue siendo 100 % local.
- Convertirlo en PWA con *share target*, para enviar el ZIP desde "Compartir" en Android directamente al visor.
- Guardar los chats abiertos entre sesiones (IndexedDB).
- Estadísticas con gráficos: actividad por hora o día, palabras y emojis más usados.

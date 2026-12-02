# Stands y tarjetas NFC — prototipo

Cada chip NFC (y su QR de respaldo) guarda una URL fija: `https://<dominio>/t/?id=<ID>`.
La página `t/` busca el ID en `data/links.json` y redirige al destino. Para cambiar a dónde lleva un stand, solo se edita el JSON.

- `index.html` — plan paso a paso + simulador con QR
- `demo.html` — demo visual del recorrido: teléfono simulado + diagrama de arquitectura
- `clientes/` — sitios de clientes ficticios (reseña, carta por mesa, agenda)
- `grabar.html` — graba chips NTAG215 con Web NFC (Chrome Android)
- `t/index.html` — puente quezito.net: modo directo (pantalla breve y salto) o modo menú (ficha con opciones). `&debug` muestra el registro, `&fast` salta sin pausa
- `data/links.json` — registro de chips y destinos
- `vendor/qrcode.js` — librería qrcode-generator (MIT)

## Publicar
Settings > Pages > Deploy from branch > `main` / root. Para dominio propio, agrega un CNAME en Cloudflare apuntando a `<usuario>.github.io` y configúralo en Pages.

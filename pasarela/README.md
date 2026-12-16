# Pasarela con contador (prototipo)

Una tarjeta NFC, un QR y un enlace llevan a la misma pasarela, que cuenta cada visita según su
origen y salta a la ficha del negocio de esa tarjeta. Cada negocio tiene una ficha con botones
(reseña, carta, WhatsApp…) y un panel con las visitas y los botones tocados. Corre en
Cloudflare Workers con una base D1. Es un prototipo: la API es pública y el panel también.

Publicado en **https://nfc.quezito.net** (dominio personalizado del Worker; el subdominio
de `workers.dev` sigue activo como respaldo).

## Estructura

| Ruta | Qué es |
|---|---|
| `wrangler.jsonc` | Configuración del Worker `nfc-pasarela` (assets + base D1 `nfc-contador`) |
| `src/index.js` | Worker: atiende `/api/*` (API), `/n/*` (ficha genérica) y `/panel/*` (panel genérico); lo demás lo sirven los archivos de `public/` |
| `src/api.js` | API de conteo |
| `src/registro.js` | Lee `public/registro.json` (vía `env.ASSETS`) para validar tarjetas, negocios y acciones |
| `src/plantillas.js` | Registro versión 2: catálogo de tipos de botón, botones de un negocio con plantilla y validación del registro |
| `registro-pruebas.json` | Lo que el entorno de pruebas agrega al registro de producción: plantillas, catálogo de botones, contenidos, negocios de prueba y tarjetas 10 a 19. No se publica en producción |
| `src/dispositivo.js` | Clasifica el User-Agent en android, iphone, computador u otro |
| `public/t/` | Pasarela: cuenta la visita con `sendBeacon` y salta al destino con `location.replace` |
| `public/destino/` | Página de llegada: muestra el origen (NFC, QR o enlace) y si la visita se contó |
| `public/contador/` | Contador público en vivo: total, barras por origen y últimas lecturas; consulta la API cada 3 s |
| `public/registro.json` | Registro de negocios y tarjetas: a dónde lleva cada tarjeta y en qué modo |
| `public/aviso/` | Aviso para una tarjeta desconocida, inactiva o mal configurada (no se cuenta la visita) |
| `public/l/negocio.css`, `negocio.js` | Estilo y comportamiento comunes de las páginas de un negocio: conservan la tarjeta al navegar, cuentan los botones y muestran la franja de prueba |
| `public/l/dental-puerto-blanco/` | Clínica Dental Puerto Blanco (ficticia): ficha, `resena/`, `carta/` (servicios y valores), `externo/` (agendar por WhatsApp o Instagram, simulados); sin "Guardar contacto". Tiene las tarjetas 01 y 02 |
| `public/l/cafe-alero/` | Café Alero (ficticio): ficha, `resena/`, `carta/`, `externo/` y `.vcf`. Sin tarjetas asignadas por ahora |
| `src/ficha.js` | Ficha genérica `/n/<negocio>/` de los negocios con plantilla, armada por el Worker desde el registro (ver abajo) |
| `public/ficha/resena.js` | Script de la reseña simulada de `/n/<negocio>/resena/` |
| `public/estilo.css` | Estilo común (colores, tema claro y oscuro, Figtree) |
| `public/fuentes/` | Figtree vendorizada (licencia OFL en `OFL.txt`) |
| `migrations/` | Esquema de la base D1, aplicado con `wrangler d1 migrations` |
| `sql/` | Consultas de mantenimiento (vaciar el contador) |
| `scripts/generar-qr.cjs` | Genera los QR de la pasarela con `vendor/qrcode.js` |
| `scripts/validar.js` | Valida el registro de producción y el combinado de pruebas; con `--armar-pruebas` arma `dist-pruebas/` |
| `scripts/validar.test.js` | Pruebas del validador con errores puestos a propósito (`npm test`) |
| `public/panel/_generico/` | Panel del negocio en vivo, uno solo para todos (el Worker lo entrega en `/panel/<negocio>/`, por ejemplo `/panel/dental-puerto-blanco/`): visitas de hoy y 7 días, reseñas, cómo llegaron, qué tocaron, por tarjeta y actividad reciente. Consulta `/api/negocio/<id>` cada 3 s (se pausa con la pestaña oculta). Público mientras dure la demo |
| `scripts/worker.test.js` | Pruebas del enrutamiento de `/panel/` en el Worker (`npm test`) |
| `scripts/api.test.js` | Pruebas de la API con una base simulada; fija lo que se guarda para las tarjetas 01 y 02 (`npm test`) |
| `scripts/ficha.test.js` | Pruebas de la ficha genérica `/n/` (`npm test`) |
| `scripts/pasarela-t.test.js` | Ejecuta el script de `/t/` con el registro real y revisa a dónde salta cada tarjeta; fija el salto de la 01 y la 02 (`npm test` y `verificar:01`) |
| `scripts/verificar-01.cjs` | Verifica que la tarjeta 01 siga igual, en local y en producción: entrada del registro, salto de `/t/`, ficha con sus 4 botones y textos, panel y API. No escribe nada |
| `qr/` | QR listos para imprimir, en SVG (vectorial) y PNG (1200 px): `pasarela-qr` (`/t/?s=q`, prototipo) y `tarjeta-01-qr` (`/t/?c=01&s=q`, stand de la tarjeta 01) |

## Comandos

Desde esta carpeta, con `npm install` hecho y la sesión de `npx wrangler login` iniciada:

```
npm run deploy            # verifica la tarjeta 01, publica el Worker y vuelve a verificar en producción
npm run verificar:01      # verifica la tarjeta 01 en los archivos locales y en producción (no escribe nada)
npm run db:migrar         # aplica migraciones pendientes en la base remota
npm test                  # pruebas: validador, /t/, ficha /n/, API y Worker (no tocan ninguna base)
npm run validar           # valida el registro de producción y el de pruebas
npm run dev               # servidor local (usa una base D1 local)
npm run db:migrar-local   # aplica migraciones en la base local
npm run db:vaciar-local       # deja el contador local en cero (borra todas las visitas)
npm run db:vaciar-demo-local  # borra visitas y acciones de las tarjetas 01 y 02 en la base local
npm run qr                # regenera los QR (SVG y PNG; el PNG requiere rsvg-convert)
```

**La base de producción tiene datos reales** (evento del 10 y 11 de diciembre de 2026, tarjeta 01):
no hay comandos para vaciarla. Los vaciados son solo locales o del entorno de pruebas.

### Entorno de pruebas

Un segundo Worker, `nfc-pasarela-pruebas`, con su propia base D1 `nfc-pruebas`, publicado solo
en su dirección de `workers.dev` (sin dominio personalizado). Usa el mismo código y las mismas
rutas que producción, pero nada de lo que se haga ahí toca `nfc.quezito.net` ni sus datos. Está
definido como `env.pruebas` en `wrangler.jsonc`.

```
npm run deploy:pruebas      # valida, arma dist-pruebas/ y publica en pruebas (sin verificar la tarjeta 01)
npm run db:migrar:pruebas   # aplica migraciones en nfc-pruebas
npm run db:vaciar:pruebas   # borra todas las visitas y acciones de nfc-pruebas
```

Pruebas publica `dist-pruebas/`: una copia de `public/` cuyo `registro.json` es el de producción
más `registro-pruebas.json`. Las entradas de producción (tarjetas 00, 01 y 02, la clínica y el
café) no se pueden reemplazar desde ahí.

Las tarjetas `10` a `19` son para probar plantillas y solo existen en el entorno de pruebas.
Para probar desde el teléfono basta abrir `<pruebas>.workers.dev/t/?c=10&s=n`. Si se graba una
tarjeta en blanco con una URL de pruebas, no se bloquea nunca.

### Ficha genérica `/n/` (negocios con plantilla)

Los negocios del registro con `plantilla` (por ahora solo en pruebas: Fogón Sur, Navaja & Peine
y `dental-plantilla`) no tienen páginas escritas a mano: el Worker arma su ficha desde el registro.

| Ruta | Qué muestra |
|---|---|
| `/n/<negocio>/` | Ficha: logo con iniciales, nombre, giro y los botones en orden; el primero con el color del local |
| `/n/<negocio>/contenido/?b=<botón>` | Carta, servicios u otro bloque de `contenidos`, con precios en CLP |
| `/n/<negocio>/resena/` | Reseña simulada (negocio ficticio) |
| `/n/<negocio>/externo/?b=<botón>` | "Aquí se abriría…" para WhatsApp, enlaces, Instagram, mapa o llamada (negocio ficticio) |
| `/n/<negocio>/contacto/` | Tarjeta de contacto `.vcf`, si el negocio tiene botón de contacto |
| `/n/<negocio>/ir/?b=<botón>` | Salta al destino del botón; lo usa `/t/` en modo directo |

Con `"ficticio": true`, ningún botón sale a un destino real. Con `false`, los botones llevan
directo a WhatsApp, Google, Instagram, el mapa, el teléfono o la URL del botón.

`/t/` envía a `/n/` solo las tarjetas cuyo negocio tiene `plantilla`. Las demás (la 01 y la 02
de la clínica) siguen yendo a `/l/` como siempre; `scripts/pasarela-t.test.js` lo comprueba.
Cualquier negocio sin plantilla, o que no existe, responde 404 en `/n/`. En producción, hoy
ningún negocio tiene plantilla.

Usa el mismo estilo y conteo de botones que `/l/` (`/l/negocio.css` y `/l/negocio.js`).

### Panel genérico

`/panel/<negocio>/` muestra `public/panel/_generico/` para **todos** los negocios del registro,
incluida la clínica de la tarjeta 01. Es un solo panel que toma de `/api/negocio/<id>` el
nombre, el color, los textos de los botones (`botones`) y los conteos. "Reseñas iniciadas" suma
los botones de tipo `resena`.

Los textos de los botones salen del registro en los negocios con plantilla. En los que no la
tienen (la clínica y el café), la API los lee del HTML de su ficha propia (`/l/<negocio>/`), así
el panel dice lo mismo que la ficha sin tocar el registro de producción.

El Worker atiende `/panel/*` para entregar el panel genérico; si el registro no se puede leer,
lo entrega igual (el panel muestra "Sin conexión" y reintenta). `verificar:01` revisa el panel
y los textos de los botones de la clínica en producción.

### Acciones por botón (migración 0003)

`migrations/0003_acciones_por_boton.sql` reconstruye la tabla `acciones` sin la lista fija de
5 acciones (SQLite no permite quitar un `CHECK`), conserva todas las filas con su id y agrega
la columna `tipo`. La validación queda en la API, contra el registro:

- Negocio con plantilla: `/api/accion` acepta solo los botones visibles del negocio de la
  tarjeta (por ejemplo `reservar` o `ubicacion` en Fogón Sur) y guarda también su tipo.
- Negocio sin plantilla (la clínica de las tarjetas 01 y 02): igual que antes, con la misma
  consulta SQL, sin `tipo`. Así la API nueva funciona con la tabla de antes o la de después.

Aplicada en `nfc-pruebas` y en `nfc-contador` (producción, 16 de diciembre de 2026, paso 6),
después de exportar los datos del evento fuera del repo y anotar el punto de Time Travel. Las
25 visitas y 11 acciones del evento quedaron idénticas.

### Validar el registro

```
npm run validar   # valida public/registro.json y el registro combinado de pruebas
npm test          # pruebas del validador (rompen el registro a propósito)
```

`npm run deploy` y `npm run deploy:pruebas` validan antes de publicar: si hay errores, no
se despliega. Revisa claves mal escritas, plantillas y botones que no existen, los datos que
necesita cada tipo de botón (por ejemplo `datos.whatsapp` para uno de tipo `whatsapp`),
colores `#rrggbb` (avisa si tienen poco contraste con texto blanco), precios en pesos como
enteros, y que ninguna tarjeta apunte a un negocio, acción o botón inexistente.

**Tarjeta 01:** está bloqueada (su URL es permanente) y la tiene un cliente. `npm run deploy`
corre `scripts/verificar-01.cjs` antes de publicar: si la entrada `"01"` de `registro.json`
cambió o la ficha `/l/dental-puerto-blanco/` no tiene sus 4 botones, no se despliega. Después
de publicar lo comprueba en producción. Para la API envía un aviso inválido que se rechaza sin
guardar nada.

`package.json` autoriza (`allowScripts`) los scripts de instalación de `workerd` y `esbuild`,
que `wrangler dev` necesita para correr en local.

## URL de la pasarela

| Origen | URL | Va a |
|---|---|---|
| NFC | `/t/?s=n` | `/destino/?s=n` |
| QR | `/t/?s=q` | `/destino/?s=q` |
| Enlace | `/t/` | `/destino/` |

El QR apunta a `https://nfc.quezito.net/t/?s=q` (versión 3, corrección Q, 29 × 29 módulos más
4 de margen). Para imprimir, conviene que mida al menos 3 × 3 cm y que conserve el margen blanco.

Al grabar una tarjeta, escribir la URL a mano. Copiarla de la barra del navegador deja
`/destino/?s=n`, que se salta la pasarela y no cuenta la visita.

La marca tolera mayúsculas y signos pegados al final, que aparecen al copiar una URL de un
chat: `?s=q.`, `?s=q)` o `?s=Q` cuentan como QR, y el destino queda con la URL limpia
(`/destino/?s=q`). Un valor de `s` desconocido se cuenta como enlace. Si el mismo navegador vuelve a pasar por
la pasarela antes de 10 segundos (por ejemplo, una doble lectura del chip), no se cuenta;
la marca se guarda en `localStorage`, con `sessionStorage` de respaldo. Abrir `/destino/`
directamente no cuenta nada.

## Tarjetas y registro

Una tarjeta se identifica con `c` en la URL: `/t/?c=01&s=n`. Sin `c` (o con `c=00`) es la
tarjeta del prototipo, que ya está grabada con `/t/?s=n` y sigue el mismo camino de siempre,
sin cargar nada extra. Para el resto, la pasarela lee `public/registro.json` y decide:

| Modo | Va a |
|---|---|
| `prototipo` | `/destino/?s=…` |
| `menu` | Ficha del negocio: `/l/<negocio>/?c=01&s=n` (sin plantilla) o `/n/<negocio>/?c=10&s=n` (con plantilla) |
| `directo` | Sin plantilla, la acción de la tarjeta: `resena` y `carta` a `/l/<negocio>/<accion>/`, `whatsapp` e `instagram` a `/l/<negocio>/externo/?a=…`, `contacto` a la ficha. Con plantilla, `/n/<negocio>/ir/?b=<botón>`, que salta al destino del botón |

### Registro versión 2: plantillas por negocio (negocios de prueba por ahora)

`registro-pruebas.json` usa el formato nuevo. Una **plantilla** define los botones típicos de un
rubro, en orden (`restoran`, `peluqueria`, `clinica`, `cafeteria`). Un negocio con `"plantilla"`
solo declara lo que cambia: nombre, giro, color, `ficticio`, `datos` (`place_id`, `whatsapp`,
`instagram`, `mapa`, `telefono`…), ajustes de algunos `botones` (texto, mensaje, tipo, contenido o
url) y, si quiere, su propio `orden`. Los textos y tipos por defecto de cada botón están en el
catálogo `botones` del registro, y las cartas y listas de servicios en `contenidos`.

| Tipo de botón | Necesita |
|---|---|
| `resena` | `datos.place_id` |
| `contenido` | `contenido`: id de un bloque de `contenidos` |
| `whatsapp` | `datos.whatsapp` (dígitos con código de país); `mensaje` opcional |
| `enlace` | `url` con https |
| `instagram` | `datos.instagram` (usuario sin @) |
| `mapa` | `datos.mapa` con https |
| `llamar` | `datos.telefono` |
| `contacto` | `datos.telefono` o `datos.whatsapp` |

En modo directo, una tarjeta de un negocio con plantilla usa `"boton"` en vez de `"accion"`. Los
negocios sin plantilla (la clínica de la tarjeta 01 y el café) conservan el formato anterior y sus
páginas en `/l/`. Negocios de prueba: Fogón Sur (tarjeta 10), Navaja & Peine (11) y
`dental-plantilla` (12, la clínica rehecha con la plantilla), activas en el entorno de pruebas.
El campo opcional `iniciales` fija las letras del logo (por ejemplo `"PB"`); sin él se toman las
iniciales de las dos primeras palabras del nombre.

### Páginas del negocio

- Cada botón de la ficha avisa a `/api/accion` con `sendBeacon` y sigue a su página
  (Guardar contacto descarga el `.vcf`). Sin `?c=` en la URL (ficha abierta desde un enlace
  suelto) los botones no se cuentan.
- En modo directo la acción la cuenta la pasarela, junto con la visita y solo si la visita se
  contó: recargar la página o una doble lectura no la suman de nuevo.
- Todo es simulado: la reseña no se envía a ningún lado, WhatsApp e Instagram muestran
  "aquí se abriría…" y el contacto no tiene teléfono ni correo. Todas las páginas llevan al pie
  "Negocio ficticio de demostración".
- Con `&debug` en la URL de la pasarela (`/t/?c=01&s=n&debug`) la página del negocio muestra
  una franja con la tarjeta, el origen y si la visita se contó; se conserva al navegar.

| Tarjeta | Negocio | Modo | URL grabada |
|---|---|---|---|
| `00` | (prototipo) | `prototipo` | `/t/?s=n` |
| `01` | Clínica Dental Puerto Blanco (ficticia), recepción | `menu` | `/t/?c=01&s=n` |
| `02` | Clínica Dental Puerto Blanco (ficticia), sala de espera | `directo` a `resena` | `/t/?c=02&s=n` |

- Cambiar el destino o el modo de una tarjeta es editar `registro.json` y desplegar; el chip no
  se toca. Los archivos estáticos se sirven con `max-age=0, must-revalidate` y la pasarela pide
  el registro con `cache: 'no-cache'`, así que el cambio se ve apenas termina el despliegue.
- Tarjeta que no está en el registro, inactiva (`"activa": false`) o con un negocio o acción
  inválidos: va a `/aviso/` y la visita no se cuenta.
- Si el registro no responde en 1,5 s o falla, la visita se cuenta igual y se sigue a `/destino/`.
- El filtro de 10 segundos es por tarjeta: leer la 01 y enseguida la 02 cuenta las dos.
- `c` tolera mayúsculas y signos pegados al final, igual que `s`.

### Grabar las tarjetas de la demo

| Tarjeta | URL a grabar | QR |
|---|---|---|
| 01 · Recepción | `https://nfc.quezito.net/t/?c=01&s=n` | `qr/tarjeta-01-qr` (`…/t/?c=01&s=q`, versión 4, 33 × 33 módulos, corrección Q) |
| 02 · Sala de espera | `https://nfc.quezito.net/t/?c=02&s=n` | (sin QR) |

- Escribir la URL a mano en NFC Tools (registro URL), sin copiarla de la barra del navegador.
- No bloquear los chips. Anotar el número a mano en el reverso.
- El QR, al menos 3 × 3 cm y con su margen blanco intacto.
- Probar cada una desde el S22 con Samsung Internet y con Chrome. Con `&debug` al final de la
  URL (solo para probar, no se graba) la ficha muestra la tarjeta y el origen.
- El aviso a la API incluye la tarjeta (`{"origen": "nfc", "tarjeta": "01"}`). La API la
  valida contra el registro y la guarda; la tarjeta 00 se acepta aunque el registro falle.

## API

| Método y ruta | Qué hace | Respuesta |
|---|---|---|
| `POST /api/visita` | Registra una visita. Cuerpo JSON `{"origen": "nfc", "tarjeta": "01"}` (origen `nfc`, `qr` o `enlace`; `tarjeta` opcional, por defecto `00`); se acepta como `text/plain` para que funcione con `sendBeacon` | `204` si se guardó; `400` si el origen no es válido o la tarjeta no está en el registro o está inactiva |
| `POST /api/accion` | Registra un botón tocado en la página del negocio. Cuerpo `{"tarjeta": "01", "accion": "resena"}`, también como `text/plain`. Negocio sin plantilla: una de sus acciones (`resena`, `carta`, `whatsapp`, `instagram` o `contacto`). Con plantilla: el id de uno de sus botones visibles (por ejemplo `reservar`), que se guarda con su tipo | `204` si se guardó; `400` si la tarjeta no está activa, no tiene negocio o su negocio no tiene ese botón |
| `GET /api/negocio/<id>` | Resumen para el panel del negocio: visitas y acciones de hoy (desde la medianoche en Chile) y de los últimos 7 días, por origen, por tarjeta y por acción, más las 10 lecturas más recientes entre visitas y acciones, y los `botones` del negocio (id, texto y tipo, en orden). Solo cuenta las tarjetas del negocio (no la 00) | `{"ok":true,"ahora":"…","desde":{"hoy":"…","semana":"…"},"negocio":{…},"tarjetas":[{"id":"01","etiqueta":"Mesón de caja","modo":"menu","activa":true}],"visitas":{"hoy":3,"semana":4,"origenes":{…},"tarjetas":{"01":3,"02":1}},"acciones":{"hoy":3,"semana":4,"acciones":{"resena":2,…},"tarjetas":{…}},"ultima":{…},"recientes":[{"tipo":"accion","fecha":"…","tarjeta":"02","detalle":"resena","dispositivo":"android"}],"botones":[{"id":"resena","texto":"Dejar reseña en Google","tipo":"resena"},…]}`; `404` si el negocio no existe |
| `GET /api/contador` | Totales por origen, total general, última visita y las 10 lecturas más recientes. `ahora` es la hora del servidor, para calcular "hace X s" sin depender del reloj del teléfono | `{"ok":true,"ahora":"…","total":4,"origenes":{"nfc":2,"qr":1,"enlace":1},"ultima":{"fecha":"…","origen":"enlace"},"recientes":[{"id":4,"fecha":"…","origen":"enlace","dispositivo":"android"}]}` |
| `GET /api/salud` | Verifica que el Worker llega a la base | `{"ok":true,"base":"nfc-contador","visitas":0}` |

Otros métodos responden `405`; otras rutas de `/api/`, `404`. El dispositivo se deduce del
User-Agent y solo se guarda la categoría; no se guarda la IP ni el User-Agent completo.

`/api/contador` sigue mostrando el total general de todas las tarjetas. La migración
`0002_tarjetas_y_acciones.sql` agrega la columna `tarjeta` a `visitas` (las visitas anteriores
quedan como `00`) y crea la tabla `acciones`. Es compatible con la versión anterior del Worker:
si se aplica antes de desplegar, las visitas nuevas siguen entrando como tarjeta `00`.

## Estado

Avance según el plan del prototipo:

1. Base en Cloudflare: Worker y base D1 creados. `GET /api/salud` confirma que el Worker llega a la base.
2. API de conteo: `POST /api/visita` y `GET /api/contador`, con validación del origen.
3. Pasarela y destino: `/t/` y `/destino/`, con el filtro de 10 segundos.
4. Página del contador: `/contador/`, se actualiza sola cada 3 s (se pausa con la pestaña oculta).
5. Subdominio: `nfc.quezito.net` asociado al Worker como dominio personalizado, con HTTPS.
6. Tarjeta, QR y enlace: tarjeta grabada con `/t/?s=n` y probada desde el S22; QR generado en `qr/`.
7. Pruebas (2026-12-05, desde un Samsung Galaxy S22 con Samsung Internet):

| Prueba | Resultado |
|---|---|
| Toque NFC | Cuenta como NFC · Android |
| QR con la cámara | Cuenta como QR · Android |
| Enlace sin marca | Cuenta como enlace |
| Enlace pegado en WhatsApp sin abrirlo | No suma: WhatsApp solo pide el ícono y no ejecuta la página |
| Doble lectura de la tarjeta | La segunda sale como "Lectura repetida" y no suma |
| Velocidad con datos móviles | Del toque al destino sin demora perceptible |
| iPhone | Funciona (confirmado por Felipe el 11 de diciembre) |

### Plan de plantillas por negocio (11 al 16 de diciembre de 2026)

| Paso | Qué | Estado |
|---|---|---|
| 0 | Resguardo de la tarjeta 01, `verificar:01` y retiro de los vaciados de producción | Hecho (PR #17) |
| 1 | Entorno de pruebas aparte (`nfc-pasarela-pruebas` + `nfc-pruebas`) | Hecho (PR #18) |
| 2 | Registro v2 (plantillas, catálogo de botones, contenidos) y validador | Hecho (PR #19) |
| 3 | Ficha genérica `/n/` y salto desde `/t/` | Hecho (PR #20) |
| 4 | Acciones por botón (migración 0003) | Hecho (PR #21) |
| 5 | Panel genérico para todos los negocios, incluida la clínica | Hecho (PR #22 y #23) |
| 6 | Paso a producción | Desplegado el 16 de diciembre con `verificar:01` en OK; falta la prueba física de la tarjeta 01 y del QR del stand |

En producción ya están la ficha `/n/`, la API por botón, la migración 0003 y el panel genérico.
Ningún negocio de producción usa plantilla todavía: la clínica (tarjetas 01 y 02) sigue con su
ficha propia en `/l/`. Moverla a la plantilla queda para cuando Felipe lo decida.

## Límites y observaciones

- La API es pública: cualquiera puede sumar visitas. Algunos escáneres de enlaces ejecutan
  JavaScript y también suman (se vio un Chrome de Windows haciéndolo); los que no lo ejecutan,
  como WhatsApp, no.
- Una URL de la tarjeta copiada y abierta a mano cuenta como NFC.
- En el S22 la tarjeta se abre con Samsung Internet, no con Chrome.
- El QR deja de leerse si se tapa una de sus tres esquinas, aunque sea un poco: la corrección
  de errores no protege esos cuadros. En el stand nada debe taparlo, incluido su margen blanco.
- La base D1 quedó en la región ENAM (este de Norteamérica). No afecta al toque, porque el aviso
  no se espera, pero hace un poco más lenta la página del contador.

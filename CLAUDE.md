# CLAUDE.md — nfc-stands

Contexto para Claude Code. Léelo completo antes de tocar código o infraestructura.

## Roles

- **Claude Code (terminal):** programa, despliega y automatiza.
- **Claude (app de chat):** planifica y hace los mockups. Los planes y mockups llegan acá como archivos o como cambios en este documento.
- **Felipe:** decide y aprueba. Se avanza **paso a paso**: no empieces un paso del plan sin su OK explícito, y al terminar uno muéstrale el resultado y espera.

## Quién y qué

- Felipe Quezada (GitHub `Quezo149`, marca `quezito.net`), estudiante de último año de Ingeniería en Informática (Duoc UC, Chile). Su socio en este proyecto es Luis Casado.
- El negocio: stands y tarjetas NFC/QR para locales (reseñas de Google, carta por mesa, agenda en peluquerías, tarjeta de contacto), parecido a TukCards. Referencia de Tuk: el chip abre una minipágina del cliente en su dominio (nombre, rubro, "Guardar contacto", "Dejar reseña en Google", "Powered by", botón flotante para captar datos).
- Idea central de la arquitectura: **el chip guarda una URL fija de quezito.net y nunca apunta directo al destino**. Un puente/pasarela decide a dónde ir, así el destino se cambia sin reprogramar chips.

## Convenciones

- Interfaz y textos en español de Chile. Montos en CLP con formato `$12.000`.
- **Sin emojis** en interfaces, textos ni mensajes. Para enfatizar, usar otros recursos (negrita, color, tamaño).
- Diseño sobrio. Fuente Figtree. Acento verde quezito `#2f6f5e` (claro) / `#6cc0a6` (oscuro). Las páginas deben verse bien en celular (se prueban desde un Galaxy S22).
- Páginas autocontenidas cuando se pueda; librerías vendorizadas en `vendor/` en vez de CDN.
- Al insertar datos en HTML, escapar siempre (ver la función `esc` de los archivos existentes).
- El repo es público: no agregar datos personales de Felipe más allá de los que ya están (no publicar su teléfono).
- Clientes y dominios de la demo son **ficticios** y deben seguir marcados como tales. No imitar la interfaz de Google ni de marcas reales.
- Trabajar en ramas y abrir PR; no hacer push directo a `main` salvo que Felipe lo pida.

## Estado actual del repo (GitHub Pages)

Publicado en https://quezo149.github.io/nfc-stands/ desde `main`, raíz.

| Ruta | Qué es |
|---|---|
| `index.html` | Plan original (11 pasos, casillas en localStorage), simulador con QR y referencia técnica |
| `demo.html` | Demo visual: teléfono simulado + diagrama de 5 pasos (stand, chip, puente, registro, cliente) |
| `t/index.html` | Puente de la demo: modo `directo` (splash quezito.net 1,6 s y redirige) o modo `menu` (ficha estilo Tuk). Parámetros: `?id=`, `&debug`, `&fast` |
| `clientes/index.html` | Sitios ficticios: `?c=cafe-alero`, `fogon-sur` o `navaja-peine`, y `&v=resena`, `carta`, `agenda` o `externo` |
| `data/links.json` | Registro de la demo: `clientes` y `dispositivos` (id, modo, activo, destino o acciones) |
| `grabar.html` | Grabador Web NFC (Chrome Android): graba y verifica la URL de un dispositivo |
| `vendor/qrcode.js` | qrcode-generator 1.4.4 (MIT) |

Esto es la demo simulada y **no se modifica** como parte del prototipo de contador, salvo que Felipe lo pida.

## Hardware y pruebas ya hechas

- Tarjetas NTAG215 negras (504 bytes útiles). Felipe tiene **5** en mano.
- Grabó una con la URL de su página web: funciona.
- Lee a través de una funda MagSafe para tarjetas. **No** lee dentro de un tarjetero (probable forro anti-RFID o varias tarjetas con chip juntas).
- Conclusión: legible a través de vinilo adhesivo normal. **No** usar vinilo metalizado, cromado, espejo ni algunos holográficos (llevan aluminio).
- Pendiente: probar con iPhone, sobre o cerca de metal y a través del acrílico de los stands.
- No bloquear (lock) ningún chip: es permanente.

## Proyecto en curso: pasarela con contador (prueba de concepto)

### Alcance decidido

- **Cloudflare** (Workers + D1), en el subdominio **`nfc.quezito.net`**.
- **Una sola tarjeta**, sin negocio. Es solo prueba de concepto.
- Pasarela y destino son **páginas estáticas**; una API mínima cuenta las visitas.
- Contador de tres orígenes: **NFC, QR y enlace directo**.
- **Página pública que solo muestra el contador** (pública únicamente durante el prototipo).
- Fuera de alcance por ahora: negocios, varias tarjetas, modo menú, panel con gráficos y filtros, acceso privado, conectar la demo de GitHub.

### Cómo se distingue el origen

Para el servidor un toque NFC y un clic son iguales, así que cada medio lleva una marca en la URL:

| Origen | URL | Dónde va |
|---|---|---|
| NFC | `https://nfc.quezito.net/t/?s=n` | Grabada en la tarjeta |
| QR | `https://nfc.quezito.net/t/?s=q` | Código QR |
| Enlace | `https://nfc.quezito.net/t/` | Lo que se comparte por chat o redes |

Con varias tarjetas en el futuro se agrega un ID: `/t/?c=01&s=n`. **No cambiar este formato sin aprobación**: lo que se graba en un chip queda en terreno.

### Arquitectura

Un solo proyecto de Cloudflare Workers con archivos estáticos (assets) más una API, y una base D1.

| Pieza | Qué hace |
|---|---|
| `/t/` (estática) | Lee `s`, envía el aviso con `navigator.sendBeacon('/api/visita', ...)` y redirige al instante a `/destino/?s=...` con `location.replace`. Ignora una segunda lectura del mismo navegador en menos de 10 s (marca en `sessionStorage`/`localStorage` con try/catch) |
| `/destino/` (estática) | Página de llegada que muestra por dónde llegó la visita (NFC, QR o enlace), para verificar cada prueba |
| `/contador/` (estática, pública) | Total grande, barras NFC / QR / enlace, "última visita: hace X s · por NFC". Se actualiza sola cada pocos segundos consultando la API |
| `POST /api/visita` (Worker) | Valida que el origen sea `nfc`, `qr` o `enlace` (rechaza el resto) e inserta una fila |
| `GET /api/contador` (Worker) | Devuelve totales por origen, total general y fecha y origen de la última visita |
| D1 `nfc-contador`, tabla `visitas` | `id`, `fecha` (ISO o epoch), `origen`, `dispositivo` (android, iphone, computador u otro, derivado del User-Agent). **Sin IP ni datos personales** |

Notas de diseño:

- El aviso sale desde JavaScript, así que las vistas previas de WhatsApp, Instagram, etc. (que no ejecutan JS) no cuentan. Esto es deseado.
- `sendBeacon` permite redirigir sin esperar la respuesta: el toque no debe sentirse más lento (meta: menos de 1 s del toque al destino con datos móviles).
- Límites aceptados: la API es pública y se puede inflar; navegadores sin JS no cuentan; una URL copiada del chip contaría como NFC.

### Plan paso a paso (estado al 2026-12-05)

Cada paso requiere el OK de Felipe antes de empezar.

1. **Base en Cloudflare** — *esperando OK.* Crear la base D1 `nfc-contador` con la tabla `visitas` y un Worker `nfc-pasarela` con assets estáticos, respondiendo en `workers.dev`.
2. **API de conteo** — `POST /api/visita` y `GET /api/contador`; validar origen. Listo cuando una visita de prueba suba el contador correcto.
3. **Pasarela y destino** — `/t/` y `/destino/`, con el filtro de 10 s. Listo cuando las tres URL lleguen al destino con su origen correcto.
4. **Página del contador** — `/contador/`. Listo cuando muestre lo mismo que la base.
5. **Subdominio** — asociar `nfc.quezito.net` al Worker (dominio personalizado). Listo cuando abra con HTTPS.
6. **Tarjeta, QR y enlace** — regrabar una tarjeta con `?s=n` (con `grabar.html` o NFC Tools), generar el QR con `?s=q`, tener el enlace sin marca.
7. **Pruebas** — partir de cero y comparar:

| Prueba | Acción | Esperado |
|---|---|---|
| Toque Android | Tarjeta con el S22, 5 veces con pausas | NFC 5 |
| Toque iPhone | Tarjeta con un iPhone prestado, 3 veces | NFC 8 |
| QR | Escanear el QR, 3 veces | QR 3 |
| Enlace | Abrir el enlace sin marca, 2 veces | Enlace 2 |
| Vista previa | Pegar el enlace en WhatsApp sin abrirlo | Sin cambio |
| Doble lectura | Dejar el teléfono sobre la tarjeta hasta que lea dos veces | Suma 1 |
| Velocidad | Del toque al destino con datos móviles | Menos de 1 s |

### Dónde va el código

- Carpeta **`pasarela/`** de este repo (Worker, `wrangler.jsonc` o equivalente, y `public/` con `t/`, `destino/`, `contador/`).
- Despliegue con `wrangler` desde la terminal. La publicación automática desde GitHub (Workers Builds) requiere que Felipe conecte el repo una vez en el panel de Cloudflare; es opcional y para después.

## Cloudflare: estado de la cuenta (verificado 2026-12-05)

- Una sola cuenta de Cloudflare (la personal de Felipe), account id `31a47a1963a8dbd63c255f5623bb8ef9`.
- Zona `quezito.net` activa en Cloudflare (dominio registrado en Cloudflare Registrar).
- Workers existentes: **`quezito-net`** (el portafolio de Felipe; su código está en el repo privado `Quezo149/quezito.net`). **No tocarlo.**
- Bases D1: ninguna todavía.
- Nada del prototipo de contador existe aún.

## Ideas para después (no hacer ahora)

- Varias tarjetas con ID y registro en D1 en vez de `links.json`.
- Modo menú estilo Tuk en la pasarela real, botón flotante de captación de datos.
- Panel privado con Cloudflare Access, gráficos y filtros (bots, repetidas).
- Contador interno y espejo de UID de los chips NTAG21x para confirmar toques físicos (verificar primero con NFC Tools en estas tarjetas).
- Conectar la demo de GitHub Pages a la pasarela real.

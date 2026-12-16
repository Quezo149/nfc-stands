// Ficha genérica de un negocio con plantilla (registro v2), armada por el Worker.
//
//   /n/<negocio>/                       ficha con los botones del negocio, en orden
//   /n/<negocio>/contenido/?b=<botón>   carta, servicios u otro bloque de contenidos
//   /n/<negocio>/resena/                reseña simulada (negocio ficticio)
//   /n/<negocio>/externo/?b=<botón>     "Aquí se abriría…" (negocio ficticio)
//   /n/<negocio>/contacto/              tarjeta de contacto (.vcf)
//   /n/<negocio>/ir/?b=<botón>          salta al destino del botón (lo usa /t/ en modo directo)
//
// Solo atiende negocios con "plantilla". Los demás (la clínica de la tarjeta 01, el café)
// siguen en sus páginas propias de /l/ y aquí responden 404.
// Reutiliza /l/negocio.css y /l/negocio.js sin cambios: mismo aspecto y mismo conteo de botones.

import { botonesDeNegocio, esNegocioV2 } from './plantillas.js';

const FONDO = [0x0f, 0x13, 0x12];               // --fondo de negocio.css
const PARAMETROS_PASO = ['c', 's'];             // se conservan al saltar (más debug)
const propio = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export function esc(valor) {
  return String(valor).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Precio en CLP: 15900 → $15.900
export function pesos(n) {
  return '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// Tono oscuro del color del local para el degradado de fondo (20 % sobre el fondo).
export function colorFondo(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return '#' + c.map((v, i) => Math.round(FONDO[i] + (v - FONDO[i]) * 0.2).toString(16).padStart(2, '0')).join('');
}

// Tono claro del color del local para los títulos de sección (45 % hacia el blanco).
export function colorClaro(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return '#' + c.map((v) => Math.round(v + (255 - v) * 0.45).toString(16).padStart(2, '0')).join('');
}

// "Fogón Sur" → "FS", "Navaja & Peine" → "NP". Se puede fijar con "iniciales" en el registro.
export function iniciales(local) {
  if (local.iniciales) return local.iniciales;
  const palabras = local.nombre.split(/\s+/).map((p) => p.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  return palabras.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

// Íconos por id de botón y, si no hay, por tipo.
const SVG = (cuerpo, relleno = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"${relleno} aria-hidden="true">${cuerpo}</svg>`;
const ICONOS = {
  estrella: SVG('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'),
  calendario: SVG('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h3"/>'),
  documento: SVG('<path d="M5 3h11l3 3v15H5z"/><path d="M8 9h8M8 13h8M8 17h5"/>'),
  globo: SVG('<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/>'),
  instagram: SVG('<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.5"/>'),
  contacto: SVG('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M14 10h4M14 13h4M6 16c.6-1.2 1.7-1.8 3-1.8s2.4.6 3 1.8"/>'),
  mapa: SVG('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'),
  telefono: SVG('<path d="M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>'),
  enlace: SVG('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
};
const ICONO_POR_BOTON = { agendar: 'calendario', reservar: 'calendario' };
const ICONO_POR_TIPO = {
  resena: 'estrella', contenido: 'documento', whatsapp: 'globo', enlace: 'enlace',
  instagram: 'instagram', mapa: 'mapa', llamar: 'telefono', contacto: 'contacto',
};
const icono = (b) => ICONOS[ICONO_POR_BOTON[b.id] || ICONO_POR_TIPO[b.tipo]] || ICONOS.enlace;

// Texto de la página simulada de cada tipo de destino externo.
const SIMULADO = {
  whatsapp: (b, l) => ({
    titulo: 'Aquí se abriría WhatsApp',
    detalle: `Con un negocio real, «${b.texto}» abre una conversación con ${l.nombre}`
           + (b.mensaje ? `, con el mensaje «${b.mensaje}» ya escrito.` : '.'),
  }),
  enlace: (b) => ({
    titulo: 'Aquí se abriría otra página',
    detalle: `Con un negocio real, «${b.texto}» lleva a su sitio (${new URL(b.url).hostname}).`,
  }),
  instagram: (b, l) => ({ titulo: 'Aquí se abriría Instagram', detalle: `Con un negocio real, este botón abre el perfil de ${l.nombre} en Instagram.` }),
  mapa: (b, l) => ({ titulo: 'Aquí se abriría el mapa', detalle: `Con un negocio real, este botón muestra cómo llegar a ${l.nombre}.` }),
  llamar: (b, l) => ({ titulo: 'Aquí se haría la llamada', detalle: `Con un negocio real, este botón llama a ${l.nombre}.` }),
};

// A dónde lleva un botón: { ruta, extra } dentro de /n/ (conserva la tarjeta al navegar)
// o { url } externa. Un negocio ficticio nunca sale a un destino real.
export function destino(idNegocio, local, b) {
  const base = `/n/${idNegocio}/`;
  const datos = local.datos || {};
  if (b.tipo === 'contenido') return { ruta: base + 'contenido/', extra: 'b=' + encodeURIComponent(b.id) };
  if (b.tipo === 'contacto') return { ruta: base + 'contacto/', descarga: true };
  if (local.ficticio !== false) {
    if (b.tipo === 'resena') return { ruta: base + 'resena/' };
    return { ruta: base + 'externo/', extra: 'b=' + encodeURIComponent(b.id) };
  }
  switch (b.tipo) {
    case 'resena': return { url: 'https://search.google.com/local/writereview?placeid=' + encodeURIComponent(datos.place_id) };
    case 'whatsapp': return { url: `https://wa.me/${datos.whatsapp}` + (b.mensaje ? '?text=' + encodeURIComponent(b.mensaje) : '') };
    case 'enlace': return { url: b.url };
    case 'instagram': return { url: `https://www.instagram.com/${datos.instagram}/` };
    case 'mapa': return { url: datos.mapa };
    case 'llamar': return { url: 'tel:' + datos.telefono };
    default: return null;
  }
}

function pagina({ local, titulo, estilo = '', cuerpo, scripts = '' }) {
  return `<!DOCTYPE html>
<html lang="es-CL">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#0f1312">
<title>${esc(titulo)}</title>
<link rel="preload" href="/fuentes/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/l/negocio.css">
<style>:root { --local: ${local.color}; --local-fondo: ${colorFondo(local.color)}; }${estilo}</style>
</head>
<body>
<main>
${cuerpo}
  <p class="prueba" id="prueba" hidden></p>
  <p class="powered">Powered by <b>quezito.net</b></p>
</main>
${local.ficticio !== false ? '<footer class="ficticio">Negocio ficticio de demostración</footer>\n' : ''}<script src="/l/negocio.js"></script>
${scripts}</body>
</html>
`;
}

const volver = (id, local) =>
  `  <a class="volver" data-ruta="/n/${id}/" href="/n/${id}/">${esc(local.nombre)}</a>\n`;

function encabezado(local, h1, giro, chico) {
  return `  <header class="local${chico ? ' chico' : ''}">
    <div class="logo" aria-hidden="true">${esc(iniciales(local))}</div>
    <h1>${esc(h1)}</h1>
${giro ? `    <p class="giro">${esc(giro)}</p>\n` : ''}  </header>\n`;
}

// "Odontología general y estética · Providencia" → "Providencia"
const comuna = (giro) => (giro && giro.includes('·') ? giro.split('·').pop().trim() : '');

export function htmlFicha(id, local, botones) {
  const items = botones.map((b, i) => {
    const d = destino(id, local, b);
    if (!d) return '';
    const clase = i === 0 ? 'accion principal' : 'accion';
    const atributos = d.url
      ? `href="${esc(d.url)}" rel="noopener"`
      : `data-ruta="${esc(d.ruta)}"${d.extra ? ` data-extra="${esc(d.extra)}"` : ''} href="${esc(d.ruta + (d.extra ? '?' + d.extra : ''))}"${d.descarga ? ' download' : ''}`;
    return `    <li><a class="${clase}" data-accion="${esc(b.id)}" ${atributos}>
      ${icono(b)}
      <span>${esc(b.texto)}</span></a></li>`;
  }).filter(Boolean).join('\n');
  const rubro = local.giro ? local.giro.split('·')[0].trim() : '';
  return pagina({
    local,
    titulo: local.nombre + (rubro ? ' · ' + rubro : ''),
    cuerpo: encabezado(local, local.nombre, local.giro, false)
          + `\n  <ul class="acciones">\n${items}\n  </ul>\n\n`,
  });
}

export function htmlContenido(id, local, contenido) {
  const secciones = contenido.secciones.map((s) => `  <section class="bloque">
    <h2>${esc(s.nombre)}</h2>
${s.items.map((it) => `    <div class="item"><div><b>${esc(it.nombre)}</b>${it.detalle ? `<small>${esc(it.detalle)}</small>` : ''}</div>`
    + (propio(it, 'precio') ? `<span class="precio">${it.desde ? '<small>desde</small>' : ''}${esc(pesos(it.precio))}</span>` : '')
    + '</div>').join('\n')}
  </section>\n`).join('\n');
  const lugar = comuna(local.giro);
  return pagina({
    local,
    titulo: `${contenido.titulo} · ${local.nombre}`,
    estilo: `
  .bloque h2 { margin-bottom: 8px; color: ${colorClaro(local.color)}; font-size: .8rem; font-weight: 700;
               letter-spacing: .08em; text-transform: uppercase; }
  .item { display: flex; justify-content: space-between; align-items: baseline; gap: 12px;
          padding: 10px 0; border-top: 1px solid var(--borde); }
  .item:first-of-type { border-top: 0; }
  .item b { font-weight: 600; }
  .item small { display: block; color: var(--suave); font-size: .85rem; }
  .precio { white-space: nowrap; font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; }
  .precio small { display: block; color: var(--suave); font-weight: 400; font-size: .75rem; }`,
    cuerpo: volver(id, local)
          + '\n' + encabezado(local, contenido.titulo, local.nombre + (lugar ? ' · ' + lugar : ''), true)
          + '\n' + secciones
          + (contenido.nota ? `\n  <p class="simulacion">${esc(contenido.nota)}</p>\n` : ''),
  });
}

export function htmlResena(id, local) {
  return pagina({
    local,
    titulo: `Dejar reseña · ${local.nombre}`,
    estilo: `
  .estrellas { display: flex; justify-content: center; gap: 6px; margin: 18px 0 4px; border: 0; padding: 0; }
  .estrellas legend { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .estrellas input { position: absolute; opacity: 0; pointer-events: none; }
  .estrellas label { padding: 4px; cursor: pointer; color: #3a4441; transition: color .12s ease; }
  .estrellas label.on { color: #e0a45e; }
  .estrellas input:focus-visible + label { outline: 2px solid var(--quezito); outline-offset: 2px; border-radius: 8px; }
  .estrellas svg { width: 40px; height: 40px; display: block; }
  .nota { min-height: 1.5em; margin: 0; text-align: center; color: var(--suave); font-size: .9rem; }
  .nota.campo { display: block; margin-top: 10px; text-align: left; }
  textarea {
    width: 100%; min-height: 110px; margin: 14px 0 0; padding: 12px 14px;
    border: 1px solid var(--borde); border-radius: 12px;
    background: var(--fondo); color: var(--texto);
    font: inherit; resize: vertical;
  }
  textarea:focus { outline: 2px solid var(--local); outline-offset: 1px; }
  .listo { text-align: center; }
  .listo .check { width: 56px; height: 56px; margin: 0 auto 12px; display: grid; place-items: center;
                  border-radius: 50%; background: var(--local); color: #fff; }
  .listo .check svg { width: 28px; height: 28px; }
  .listo[hidden], form[hidden] { display: none; }`,
    cuerpo: volver(id, local) + '\n'
      + encabezado(local, '¿Cómo fue tu experiencia?', 'Tu opinión ayuda a otras personas a encontrarnos', true)
      + `
  <form class="bloque" id="formulario" novalidate>
    <fieldset class="estrellas" id="estrellas">
      <legend>Calificación de 1 a 5 estrellas</legend>
    </fieldset>
    <p class="nota" id="nota" aria-live="polite">Toca las estrellas para calificar</p>
    <label for="comentario" class="nota campo">Comentario (opcional)</label>
    <textarea id="comentario" maxlength="500" placeholder="¿Qué te pareció? ¿Qué destacarías?"></textarea>
    <button class="boton" id="publicar" type="submit" disabled>Publicar reseña</button>
  </form>

  <section class="bloque listo" id="listo" hidden>
    <div class="check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
    <h2>Gracias por tu reseña</h2>
    <p>Esto es una demostración: no se publicó nada y tu comentario no salió de este teléfono.</p>
    <a class="boton secundario" data-ruta="/n/${id}/" href="/n/${id}/">Volver</a>
  </section>

  <p class="simulacion">Simulación. Con un negocio real, este botón abre directamente la página para dejar una reseña en Google del negocio.</p>
`,
    scripts: '<script src="/ficha/resena.js"></script>\n',
  });
}

export function htmlExterno(id, local, b) {
  const { titulo, detalle } = SIMULADO[b.tipo](b, local);
  return pagina({
    local,
    titulo: `${b.texto} · ${local.nombre}`,
    estilo: `
  .bloque { text-align: center; }
  .icono { width: 56px; height: 56px; margin: 0 auto 12px; display: grid; place-items: center;
           border-radius: 50%; border: 1px solid var(--borde); color: var(--texto); }
  .icono svg { width: 26px; height: 26px; }`,
    cuerpo: volver(id, local) + '\n'
      + encabezado(local, local.nombre, local.giro, true)
      + `
  <section class="bloque">
    <div class="icono" aria-hidden="true">${icono(b)}</div>
    <h2>${esc(titulo)}</h2>
    <p>${esc(detalle)}</p>
    <a class="boton secundario" data-ruta="/n/${id}/" href="/n/${id}/">Volver</a>
  </section>

  <p class="simulacion">Simulación: este negocio es ficticio y no tiene cuentas reales.</p>
`,
  });
}

// vCard 3.0 del negocio.
export function vcf(id, local, origen) {
  const v = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const datos = local.datos || {};
  const tel = datos.telefono || (datos.whatsapp ? '+' + datos.whatsapp : '');
  const lineas = [
    'BEGIN:VCARD', 'VERSION:3.0',
    `N:;${v(local.nombre)};;;`, `FN:${v(local.nombre)}`, `ORG:${v(local.nombre)}`,
    local.giro ? `TITLE:${v(local.giro.split('·')[0].trim())}` : '',
    tel ? `TEL;TYPE=WORK,VOICE:${v(tel)}` : '',
    datos.correo ? `EMAIL;TYPE=WORK:${v(datos.correo)}` : '',
    datos.direccion ? `ADR;TYPE=WORK:;;${v(datos.direccion)};;;;Chile` : '',
    `URL:${origen}/n/${id}/`,
    local.ficticio !== false ? 'NOTE:Negocio ficticio de demostración de quezito.net. No es un local real.' : '',
    'END:VCARD',
  ];
  return lineas.filter(Boolean).join('\r\n') + '\r\n';
}

const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' };

function noEncontrada() {
  return new Response('<!DOCTYPE html><html lang="es-CL"><meta charset="utf-8"><meta name="robots" content="noindex">'
    + '<title>No encontrada</title><p style="font-family:system-ui,sans-serif;padding:24px">Página no encontrada.</p></html>',
    { status: 404, headers: HTML });
}

// Consulta para un salto interno: conserva tarjeta, origen y debug.
function consultaDePaso(url, extra) {
  const partes = [];
  for (const k of PARAMETROS_PASO) {
    const valor = url.searchParams.get(k);
    if (valor) partes.push(`${k}=${encodeURIComponent(valor)}`);
  }
  if (extra) partes.push(extra);
  if (url.searchParams.has('debug')) partes.push('debug');
  return partes.length ? '?' + partes.join('&') : '';
}

const RUTA = /^\/n\/([a-z0-9-]{1,40})(\/(?:(contenido|resena|externo|contacto|ir)\/)?)?$/;

// Atiende /n/*. registro: el registro ya leído (ver leerRegistro).
export function atenderFicha(request, registro) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Método no permitido', { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  const url = new URL(request.url);
  const m = url.pathname.match(RUTA);
  if (!m) return noEncontrada();
  const [, id, resto, sub] = m;
  const local = propio(registro.negocios, id) ? registro.negocios[id] : null;
  if (!esNegocioV2(local)) return noEncontrada();
  if (!resto) return Response.redirect(`${url.origin}/n/${id}/${url.search}`, 301);

  const botones = botonesDeNegocio(registro, id);
  const pedido = url.searchParams.get('b');
  const boton = botones.find((b) => b.id === pedido) || null;
  const html = (cuerpo) => new Response(cuerpo, { headers: HTML });

  switch (sub) {
    case undefined:
      return html(htmlFicha(id, local, botones));
    case 'contenido': {
      const contenido = boton && boton.tipo === 'contenido' ? registro.contenidos?.[boton.contenido] : null;
      return contenido ? html(htmlContenido(id, local, contenido)) : noEncontrada();
    }
    case 'resena':
      if (!botones.some((b) => b.tipo === 'resena')) return noEncontrada();
      if (local.ficticio === false) {
        return Response.redirect(destino(id, local, botones.find((b) => b.tipo === 'resena')).url, 302);
      }
      return html(htmlResena(id, local));
    case 'externo':
      if (!boton || !propio(SIMULADO, boton.tipo)) return noEncontrada();
      if (local.ficticio === false) return Response.redirect(destino(id, local, boton).url, 302);
      return html(htmlExterno(id, local, boton));
    case 'contacto':
      if (!botones.some((b) => b.tipo === 'contacto')) return noEncontrada();
      return new Response(vcf(id, local, url.origin), {
        headers: {
          'content-type': 'text/vcard; charset=utf-8',
          'content-disposition': `attachment; filename="${id}.vcf"`,
          'cache-control': 'no-cache',
        },
      });
    case 'ir': {
      if (!boton) return noEncontrada();
      // contacto es una descarga: en modo directo se abre la ficha.
      if (boton.tipo === 'contacto') return Response.redirect(`${url.origin}/n/${id}/${consultaDePaso(url)}`, 302);
      const d = destino(id, local, boton);
      if (!d) return noEncontrada();
      if (d.url) return Response.redirect(d.url, 302);
      return Response.redirect(url.origin + d.ruta + consultaDePaso(url, d.extra), 302);
    }
  }
  return noEncontrada();
}

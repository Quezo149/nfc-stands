// API de conteo de la pasarela.
//   POST /api/visita         registra una visita: {"origen": "nfc" | "qr" | "enlace", "tarjeta": "01"}
//                            (tarjeta opcional; sin ella es la 00 del prototipo)
//   POST /api/accion         registra un botón tocado en la página del negocio: {"tarjeta": "01", "accion": "resena"}
//                            (negocio sin plantilla: una de las 5 acciones de la versión 1 que tenga el negocio;
//                            con plantilla: el id de uno de sus botones visibles, por ejemplo "reservar")
//   GET  /api/contador       totales por origen, total general, última visita y lecturas recientes (todas las tarjetas)
//   GET  /api/negocio/<id>   resumen del negocio para su panel: hoy y 7 días, por origen, tarjeta y acción
//   GET  /api/salud          verifica que el Worker llega a la base

import { tipoDispositivo } from './dispositivo.js';
import {
  TARJETA_PROTOTIPO, leerRegistro, idValido, tarjetaActiva, negocio, tarjetasDeNegocio,
} from './registro.js';
import { botonesDeNegocio, esNegocioV2, FORMATO_BOTON } from './plantillas.js';

export const ORIGENES = ['nfc', 'qr', 'enlace'];
export const ACCIONES = ['resena', 'carta', 'whatsapp', 'instagram', 'contacto'];

// Cuántas lecturas recientes devuelven /api/contador y /api/negocio.
const RECIENTES = 10;

// "Hoy" del panel es el día en Chile, no en UTC.
const ZONA = 'America/Santiago';
const DIAS_SEMANA = 7;

// El aviso es diminuto; cualquier cuerpo más grande se rechaza sin leerlo entero.
const MAX_CUERPO = 1024;

function json(datos, estado = 200, cabeceras = {}) {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...cabeceras,
    },
  });
}

function error(estado, mensaje, cabeceras = {}) {
  return json({ ok: false, error: mensaje }, estado, cabeceras);
}

function metodoNoPermitido(permitido) {
  return error(405, 'Método no permitido', { allow: permitido });
}

const sinContenido = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

// sendBeacon envía el cuerpo como text/plain, así que se lee como texto
// y se interpreta como JSON sin exigir el content-type.
async function leerCuerpo(request) {
  const largo = Number(request.headers.get('content-length') || 0);
  if (largo > MAX_CUERPO) return null;
  const texto = await request.text();
  if (texto.length > MAX_CUERPO) return null;
  try {
    const datos = JSON.parse(texto);
    return datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : null;
  } catch {
    return null;
  }
}

async function registrarVisita(request, env) {
  const cuerpo = await leerCuerpo(request);
  const origen = cuerpo?.origen;
  if (!ORIGENES.includes(origen)) {
    return error(400, 'Origen inválido: debe ser nfc, qr o enlace');
  }

  // La tarjeta 00 no depende del registro: la del prototipo cuenta aunque el registro falle.
  const tarjeta = cuerpo.tarjeta ?? TARJETA_PROTOTIPO;
  if (tarjeta !== TARJETA_PROTOTIPO) {
    const registro = await leerRegistro(env, request.url);
    if (!tarjetaActiva(registro, tarjeta)) {
      return error(400, 'Tarjeta desconocida o inactiva');
    }
  }

  const dispositivo = tipoDispositivo(request.headers.get('user-agent'));
  await env.DB.prepare('INSERT INTO visitas (origen, dispositivo, tarjeta) VALUES (?, ?, ?)')
    .bind(origen, dispositivo, tarjeta)
    .run();
  return sinContenido();
}

async function registrarAccion(request, env) {
  const cuerpo = await leerCuerpo(request);
  const accion = cuerpo?.accion;
  if (typeof accion !== 'string' || !FORMATO_BOTON.test(accion)) {
    return error(400, 'Acción inválida');
  }

  const registro = await leerRegistro(env, request.url);
  const datos = tarjetaActiva(registro, cuerpo.tarjeta);
  const local = datos && negocio(registro, datos.negocio);
  if (!local) {
    return error(400, 'Tarjeta desconocida, inactiva o sin negocio');
  }
  const dispositivo = tipoDispositivo(request.headers.get('user-agent'));

  // Negocio con plantilla: cualquier botón visible del negocio; se guarda también su tipo.
  // Requiere la migración 0003 (columna tipo, sin la lista fija de acciones).
  if (esNegocioV2(local)) {
    const boton = botonesDeNegocio(registro, datos.negocio).find((b) => b.id === accion);
    if (!boton) {
      return error(400, 'El negocio de esta tarjeta no tiene ese botón');
    }
    await env.DB.prepare('INSERT INTO acciones (tarjeta, accion, tipo, dispositivo) VALUES (?, ?, ?, ?)')
      .bind(cuerpo.tarjeta, accion, boton.tipo, dispositivo)
      .run();
    return sinContenido();
  }

  // Negocio sin plantilla (la clínica de las tarjetas 01 y 02): igual que antes, con la
  // misma consulta, así funciona con la tabla de antes o la de después de la migración 0003.
  if (!ACCIONES.includes(accion)) {
    return error(400, `Acción inválida: debe ser ${ACCIONES.join(', ')}`);
  }
  if (!Array.isArray(local.acciones) || !local.acciones.includes(accion)) {
    return error(400, 'El negocio de esta tarjeta no tiene esa acción');
  }
  await env.DB.prepare('INSERT INTO acciones (tarjeta, accion, dispositivo) VALUES (?, ?, ?)')
    .bind(cuerpo.tarjeta, accion, dispositivo)
    .run();
  return sinContenido();
}

async function leerContador(env) {
  const [porOrigen, recientes] = await env.DB.batch([
    env.DB.prepare('SELECT origen, COUNT(*) AS n FROM visitas GROUP BY origen'),
    env.DB.prepare('SELECT id, fecha, origen, dispositivo FROM visitas ORDER BY id DESC LIMIT ?')
      .bind(RECIENTES),
  ]);

  const origenes = Object.fromEntries(ORIGENES.map((o) => [o, 0]));
  for (const fila of porOrigen.results) origenes[fila.origen] = fila.n;
  const total = ORIGENES.reduce((suma, o) => suma + origenes[o], 0);

  const ultima = recientes.results[0];
  return json({
    ok: true,
    // Hora del servidor: la página calcula "hace X s" con ella, sin depender del reloj del teléfono.
    ahora: new Date().toISOString(),
    total,
    origenes,
    ultima: ultima ? { fecha: ultima.fecha, origen: ultima.origen } : null,
    recientes: recientes.results,
  });
}

// Instante (UTC) de la medianoche en Chile de hace `diasAtras` días, con el mismo
// formato ISO que guarda la base, para comparar fechas como texto.
function medianocheChile(ahora, diasAtras = 0) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONA, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(ahora).map((p) => [p.type, Number(p.value)]),
  );
  const localComoUtc = Date.UTC(partes.year, partes.month - 1, partes.day,
                                partes.hour, partes.minute, partes.second);
  const desfase = localComoUtc - Math.floor(ahora.getTime() / 1000) * 1000;
  const medianoche = Date.UTC(partes.year, partes.month - 1, partes.day - diasAtras) - desfase;
  return new Date(medianoche).toISOString();
}

const ceros = (claves) => Object.fromEntries(claves.map((c) => [c, 0]));

// Negocios sin plantilla (la clínica y el café): sus botones no tienen texto en el registro.
// El panel muestra los mismos textos de su ficha propia (/l/<negocio>/), leídos de su HTML,
// así no hay que tocar el registro ni la ficha. Si no se puede leer, quedan textos genéricos.
const TIPO_V1 = { resena: 'resena', carta: 'contenido', whatsapp: 'whatsapp', instagram: 'instagram', contacto: 'contacto' };
const TEXTO_V1 = { resena: 'Reseña', carta: 'Carta', whatsapp: 'WhatsApp', instagram: 'Instagram', contacto: 'Contacto' };
const VIGENCIA_TEXTOS_MS = 30_000;
const textosGuardados = new Map();

export function textosDeFicha(html) {
  const textos = {};
  const enlaces = html.matchAll(/<a class="accion[^"]*" data-accion="([a-z]+)"[^>]*>[\s\S]*?<span>([^<]+)<\/span><\/a>/g);
  for (const [, accion, texto] of enlaces) if (!(accion in textos)) textos[accion] = texto.trim();
  return textos;
}

async function botonesV1(env, urlBase, id, acciones) {
  let guardado = textosGuardados.get(id);
  if (!guardado || Date.now() - guardado.en > VIGENCIA_TEXTOS_MS) {
    let textos = {};
    try {
      const r = await env.ASSETS.fetch(new Request(new URL(`/l/${id}/`, urlBase)));
      if (r.ok) textos = textosDeFicha(await r.text());
    } catch (e) {
      console.error('Panel: no se pudo leer la ficha', id, e);
    }
    guardado = { textos, en: Date.now() };
    textosGuardados.set(id, guardado);
  }
  return acciones.map((a) => ({
    id: a,
    texto: Object.prototype.hasOwnProperty.call(guardado.textos, a) ? guardado.textos[a] : TEXTO_V1[a],
    tipo: TIPO_V1[a],
  }));
}

async function leerNegocio(request, env, id) {
  const registro = await leerRegistro(env, request.url);
  const local = negocio(registro, id);
  if (!local) return error(404, 'Negocio no encontrado');

  const ahora = new Date();
  const hoy = medianocheChile(ahora);
  const semana = medianocheChile(ahora, DIAS_SEMANA - 1);
  const tarjetas = tarjetasDeNegocio(registro, id).filter(idValido);
  // Con plantilla: los botones visibles del negocio. Sin plantilla: sus acciones de la versión 1.
  const conPlantilla = esNegocioV2(local);
  const acciones = conPlantilla
    ? botonesDeNegocio(registro, id).map((b) => b.id)
    : (local.acciones || []).filter((a) => ACCIONES.includes(a));
  // Textos y tipos de los botones para el panel: del registro con plantilla, de la ficha sin ella.
  const botones = conPlantilla
    ? botonesDeNegocio(registro, id).map((b) => ({ id: b.id, texto: b.texto, tipo: b.tipo }))
    : await botonesV1(env, request.url, id, acciones);

  const visitas = { hoy: 0, semana: 0, origenes: ceros(ORIGENES), tarjetas: ceros(tarjetas) };
  const toques = { hoy: 0, semana: 0, acciones: ceros(acciones), tarjetas: ceros(tarjetas) };
  let recientes = [];

  if (tarjetas.length) {
    const lista = tarjetas.map(() => '?').join(', ');
    const [porVisita, porAccion, ultimas] = await env.DB.batch([
      env.DB.prepare(
        `SELECT origen, tarjeta, COUNT(*) AS n, SUM(fecha >= ?) AS hoy
           FROM visitas WHERE tarjeta IN (${lista}) AND fecha >= ?
          GROUP BY origen, tarjeta`,
      ).bind(hoy, ...tarjetas, semana),
      env.DB.prepare(
        `SELECT accion, tarjeta, COUNT(*) AS n, SUM(fecha >= ?) AS hoy
           FROM acciones WHERE tarjeta IN (${lista}) AND fecha >= ?
          GROUP BY accion, tarjeta`,
      ).bind(hoy, ...tarjetas, semana),
      env.DB.prepare(
        `SELECT 'visita' AS tipo, fecha, tarjeta, origen AS detalle, dispositivo
           FROM visitas WHERE tarjeta IN (${lista})
         UNION ALL
         SELECT 'accion' AS tipo, fecha, tarjeta, accion AS detalle, dispositivo
           FROM acciones WHERE tarjeta IN (${lista})
         ORDER BY fecha DESC LIMIT ?`,
      ).bind(...tarjetas, ...tarjetas, RECIENTES),
    ]);

    for (const f of porVisita.results) {
      visitas.semana += f.n;
      visitas.hoy += f.hoy;
      visitas.origenes[f.origen] += f.n;
      visitas.tarjetas[f.tarjeta] += f.n;
    }
    for (const f of porAccion.results) {
      toques.semana += f.n;
      toques.hoy += f.hoy;
      // Una acción que el negocio ya no ofrece se sigue sumando al total, sin barra propia.
      if (f.accion in toques.acciones) toques.acciones[f.accion] += f.n;
      toques.tarjetas[f.tarjeta] += f.n;
    }
    recientes = ultimas.results;
  }

  return json({
    ok: true,
    ahora: ahora.toISOString(),
    desde: { hoy, semana },
    negocio: {
      id,
      nombre: local.nombre,
      giro: local.giro,
      color: local.color,
      ficticio: local.ficticio === true,
    },
    tarjetas: tarjetas.map((t) => ({
      id: t,
      etiqueta: registro.tarjetas[t].etiqueta ?? null,
      modo: registro.tarjetas[t].modo,
      activa: registro.tarjetas[t].activa === true,
    })),
    // Conteos de los últimos 7 días (incluido hoy); "hoy" desde la medianoche en Chile.
    visitas,
    acciones: toques,
    ultima: recientes[0] ?? null,
    recientes,
    // Textos y tipos de los botones, en orden, para el panel genérico.
    botones,
  });
}

async function salud(env) {
  const fila = await env.DB.prepare('SELECT COUNT(*) AS visitas FROM visitas').first();
  return json({ ok: true, base: 'nfc-contador', visitas: fila.visitas });
}

export async function atenderApi(request, env) {
  const { pathname } = new URL(request.url);
  const metodo = request.method;

  if (pathname === '/api/visita') {
    return metodo === 'POST' ? registrarVisita(request, env) : metodoNoPermitido('POST');
  }
  if (pathname === '/api/accion') {
    return metodo === 'POST' ? registrarAccion(request, env) : metodoNoPermitido('POST');
  }
  if (pathname === '/api/contador') {
    return metodo === 'GET' ? leerContador(env) : metodoNoPermitido('GET');
  }
  if (pathname === '/api/salud') {
    return metodo === 'GET' ? salud(env) : metodoNoPermitido('GET');
  }
  const ruta = pathname.match(/^\/api\/negocio\/([^/]+)\/?$/);
  if (ruta) {
    return metodo === 'GET' ? leerNegocio(request, env, ruta[1]) : metodoNoPermitido('GET');
  }
  return error(404, 'Ruta no encontrada');
}

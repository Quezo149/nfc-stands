// API de conteo de la pasarela.
//   POST /api/visita    registra una visita: cuerpo JSON {"origen": "nfc" | "qr" | "enlace"}
//   GET  /api/contador  totales por origen, total general, última visita y lecturas recientes
//   GET  /api/salud     verifica que el Worker llega a la base

import { tipoDispositivo } from './dispositivo.js';

export const ORIGENES = ['nfc', 'qr', 'enlace'];

// Cuántas lecturas recientes devuelve /api/contador.
const RECIENTES = 10;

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

// sendBeacon envía el cuerpo como text/plain, así que se lee como texto
// y se interpreta como JSON sin exigir el content-type.
async function leerOrigen(request) {
  const largo = Number(request.headers.get('content-length') || 0);
  if (largo > MAX_CUERPO) return null;
  const texto = await request.text();
  if (texto.length > MAX_CUERPO) return null;
  try {
    const datos = JSON.parse(texto);
    return typeof datos?.origen === 'string' ? datos.origen : null;
  } catch {
    return null;
  }
}

async function registrarVisita(request, env) {
  const origen = await leerOrigen(request);
  if (!ORIGENES.includes(origen)) {
    return error(400, 'Origen inválido: debe ser nfc, qr o enlace');
  }
  const dispositivo = tipoDispositivo(request.headers.get('user-agent'));
  await env.DB.prepare('INSERT INTO visitas (origen, dispositivo) VALUES (?, ?)')
    .bind(origen, dispositivo)
    .run();
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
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
  if (pathname === '/api/contador') {
    return metodo === 'GET' ? leerContador(env) : metodoNoPermitido('GET');
  }
  if (pathname === '/api/salud') {
    return metodo === 'GET' ? salud(env) : metodoNoPermitido('GET');
  }
  return error(404, 'Ruta no encontrada');
}

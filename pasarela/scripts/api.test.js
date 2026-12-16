// Pruebas de la API de conteo (src/api.js) con una base y unos archivos simulados:
// node --test scripts/   (npm test)
//
// Lo principal: lo que guarda la API para las tarjetas 01 y 02 (la clínica) no cambia,
// ni siquiera la consulta SQL, así la API nueva funciona con la tabla de antes o la de después
// de la migración 0003.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { combinarRegistros } from '../src/plantillas.js';
import { atenderApi } from '../src/api.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCCION = JSON.parse(fs.readFileSync(path.join(RAIZ, 'public', 'registro.json'), 'utf8'));
const EXTRA = JSON.parse(fs.readFileSync(path.join(RAIZ, 'registro-pruebas.json'), 'utf8'));
// El registro se guarda en memoria del módulo por 30 s: todas las pruebas usan el mismo,
// el de pruebas, que contiene las entradas de producción sin cambios.
const PRUEBAS = combinarRegistros(PRODUCCION, EXTRA).combinado;

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S901B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';

function entorno() {
  const escrituras = [];
  return {
    escrituras,
    ASSETS: {
      fetch: async (req) => {
        const ruta = new URL(req.url).pathname;
        if (ruta === '/registro.json') {
          return new Response(JSON.stringify(PRUEBAS), { headers: { 'content-type': 'application/json' } });
        }
        // Ficha propia de un negocio sin plantilla (el panel lee de ahí los textos de los botones).
        const ficha = ruta.match(/^\/l\/([a-z0-9-]+)\/$/);
        assert.ok(ficha, `ruta inesperada ${ruta}`);
        const archivo = path.join(RAIZ, 'public', 'l', ficha[1], 'index.html');
        return fs.existsSync(archivo) ? new Response(fs.readFileSync(archivo, 'utf8')) : new Response('', { status: 404 });
      },
    },
    DB: {
      prepare(sql) {
        return { bind: (...valores) => ({ run: async () => { escrituras.push({ sql, valores }); return { success: true }; } }) };
      },
    },
  };
}

async function enviar(ruta, cuerpo) {
  const env = entorno();
  const r = await atenderApi(new Request('https://pruebas.example' + ruta, {
    method: 'POST', body: JSON.stringify(cuerpo), headers: { 'user-agent': ANDROID, 'content-type': 'text/plain' },
  }), env);
  return { estado: r.status, escrituras: env.escrituras };
}

const SQL_ACCION_V1 = 'INSERT INTO acciones (tarjeta, accion, dispositivo) VALUES (?, ?, ?)';

test('tarjeta 01: cada botón de la clínica se guarda igual que antes', async () => {
  for (const accion of ['resena', 'whatsapp', 'carta', 'instagram']) {
    assert.deepEqual(await enviar('/api/accion', { tarjeta: '01', accion }), {
      estado: 204, escrituras: [{ sql: SQL_ACCION_V1, valores: ['01', accion, 'android'] }],
    }, accion);
  }
});

test('tarjeta 02: la reseña del modo directo se guarda igual que antes', async () => {
  assert.deepEqual(await enviar('/api/accion', { tarjeta: '02', accion: 'resena' }), {
    estado: 204, escrituras: [{ sql: SQL_ACCION_V1, valores: ['02', 'resena', 'android'] }],
  });
});

test('tarjeta 01: se rechazan acciones que la clínica no tiene, sin guardar', async () => {
  for (const accion of ['contacto', 'reservar', 'ubicacion', 'x', '', null, 5]) {
    const r = await enviar('/api/accion', { tarjeta: '01', accion });
    assert.equal(r.estado, 400, String(accion));
    assert.deepEqual(r.escrituras, [], String(accion));
  }
});

test('tarjeta 01: la visita se guarda igual que antes', async () => {
  assert.deepEqual(await enviar('/api/visita', { origen: 'nfc', tarjeta: '01' }), {
    estado: 204,
    escrituras: [{ sql: 'INSERT INTO visitas (origen, dispositivo, tarjeta) VALUES (?, ?, ?)', valores: ['nfc', 'android', '01'] }],
  });
});

test('tarjeta desconocida o sin negocio: no se guarda nada', async () => {
  for (const tarjeta of ['99', '00', '__proto__', undefined]) {
    const r = await enviar('/api/accion', { tarjeta, accion: 'resena' });
    assert.equal(r.estado, 400, String(tarjeta));
    assert.deepEqual(r.escrituras, []);
  }
});

// Negocios con plantilla (paso 4): cualquier botón visible, guardado con su tipo.
const SQL_ACCION_V2 = 'INSERT INTO acciones (tarjeta, accion, tipo, dispositivo) VALUES (?, ?, ?, ?)';

test('con plantilla: "Reservar mesa" y "Cómo llegar" se cuentan con su tipo', async () => {
  const casos = [
    ['10', 'reservar', 'whatsapp'], ['10', 'ubicacion', 'mapa'], ['10', 'carta', 'contenido'], ['10', 'resena', 'resena'],
    ['11', 'agendar', 'enlace'], ['11', 'servicios', 'contenido'], ['11', 'instagram', 'instagram'],
    ['12', 'agendar', 'whatsapp'], ['12', 'servicios', 'contenido'],
  ];
  for (const [tarjeta, accion, tipo] of casos) {
    assert.deepEqual(await enviar('/api/accion', { tarjeta, accion }), {
      estado: 204, escrituras: [{ sql: SQL_ACCION_V2, valores: [tarjeta, accion, tipo, 'android'] }],
    }, `${tarjeta} ${accion}`);
  }
});

test('con plantilla: se rechazan botones que el negocio no muestra, sin guardar', async () => {
  for (const [tarjeta, accion] of [
    ['10', 'instagram'],      // está en la plantilla de restorán, pero no en el orden de Fogón Sur
    ['10', 'agendar'], ['11', 'reservar'], ['12', 'carta'], ['10', 'contacto'],
    ['10', 'Reservar'], ['10', 'a'.repeat(41)], ['10', '__proto__'], ['10', 'constructor'],
  ]) {
    const r = await enviar('/api/accion', { tarjeta, accion });
    assert.equal(r.estado, 400, `${tarjeta} ${accion}`);
    assert.deepEqual(r.escrituras, [], `${tarjeta} ${accion}`);
  }
});

// Resumen para el panel (/api/negocio/<id>), con una base que devuelve filas fijas.
async function resumen(id) {
  const env = entorno();
  env.DB.batch = async (consultas) => {
    assert.equal(consultas.length, 3);
    return [
      { results: [{ origen: 'nfc', tarjeta: '01', n: 3, hoy: 1 }, { origen: 'qr', tarjeta: '01', n: 2, hoy: 0 }] },
      { results: [{ accion: 'resena', tarjeta: '01', n: 2, hoy: 1 }, { accion: 'carta', tarjeta: '01', n: 1, hoy: 0 }] },
      { results: [{ tipo: 'accion', fecha: '2026-12-11T19:00:00.000Z', tarjeta: '01', detalle: 'resena', dispositivo: 'android' }] },
    ];
  };
  const r = await atenderApi(new Request(`https://pruebas.example/api/negocio/${id}`), env);
  return { estado: r.status, datos: await r.json() };
}

test('resumen de la clínica (panel de la tarjeta 01): mismas claves y conteos que antes', async () => {
  const { estado, datos } = await resumen('dental-puerto-blanco');
  assert.equal(estado, 200);
  // Desde que la clínica usa el panel genérico se agrega "botones"; lo demás no cambia.
  assert.deepEqual(Object.keys(datos), ['ok', 'ahora', 'desde', 'negocio', 'tarjetas', 'visitas', 'acciones', 'ultima', 'recientes', 'botones']);
  assert.deepEqual(datos.negocio, {
    id: 'dental-puerto-blanco', nombre: 'Clínica Dental Puerto Blanco',
    giro: 'Odontología general y estética · Providencia', color: '#2a6f97', ficticio: true,
  });
  assert.deepEqual(datos.tarjetas, [
    { id: '01', etiqueta: 'Recepción', modo: 'menu', activa: true },
    { id: '02', etiqueta: 'Sala de espera', modo: 'directo', activa: true },
  ]);
  assert.deepEqual(datos.visitas, { hoy: 1, semana: 5, origenes: { nfc: 3, qr: 2, enlace: 0 }, tarjetas: { '01': 5, '02': 0 } });
  assert.deepEqual(datos.acciones, {
    hoy: 1, semana: 3, acciones: { resena: 2, whatsapp: 0, carta: 1, instagram: 0 }, tarjetas: { '01': 3, '02': 0 },
  });
});

test('resumen de un negocio con plantilla: botones con texto y tipo, en orden', async () => {
  const { estado, datos } = await resumen('fogon-sur');
  assert.equal(estado, 200);
  assert.deepEqual(datos.botones, [
    { id: 'carta', texto: 'Ver la carta', tipo: 'contenido' },
    { id: 'reservar', texto: 'Reservar mesa', tipo: 'whatsapp' },
    { id: 'resena', texto: 'Dejar reseña en Google', tipo: 'resena' },
    { id: 'ubicacion', texto: 'Cómo llegar', tipo: 'mapa' },
  ]);
  assert.deepEqual(Object.keys(datos.acciones.acciones), ['carta', 'reservar', 'resena', 'ubicacion']);
  assert.deepEqual(datos.tarjetas.map((t) => t.id), ['10']);
});

test('resumen de la clínica: los botones llevan los mismos textos de su ficha, en orden', async () => {
  const { datos } = await resumen('dental-puerto-blanco');
  assert.deepEqual(datos.botones, [
    { id: 'resena', texto: 'Dejar reseña en Google', tipo: 'resena' },
    { id: 'whatsapp', texto: 'Agendar hora por WhatsApp', tipo: 'whatsapp' },
    { id: 'carta', texto: 'Servicios y valores', tipo: 'contenido' },
    { id: 'instagram', texto: 'Instagram', tipo: 'instagram' },
  ]);
  const cafe = await resumen('cafe-alero');
  assert.deepEqual(cafe.datos.botones.map((b) => b.texto),
    ['Dejar reseña en Google', 'Ver la carta', 'Escríbenos por WhatsApp', 'Instagram', 'Guardar contacto']);
});

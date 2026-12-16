// Pruebas de la pasarela /t/ (public/t/index.html): node --test scripts/   (npm test)
//
// Ejecuta el script de la página en un entorno simulado (sin navegador) con el registro real
// y revisa a dónde salta cada tarjeta y qué avisos envía. Lo principal: las tarjetas 01 y 02
// deben seguir yendo exactamente a donde iban antes del plan de plantillas.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { combinarRegistros } from '../src/plantillas.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTML = fs.readFileSync(path.join(RAIZ, 'public', 't', 'index.html'), 'utf8');
const SCRIPT = HTML.match(/<script>([\s\S]*?)<\/script>/)[1];
const PRODUCCION = JSON.parse(fs.readFileSync(path.join(RAIZ, 'public', 'registro.json'), 'utf8'));
const EXTRA = JSON.parse(fs.readFileSync(path.join(RAIZ, 'registro-pruebas.json'), 'utf8'));
const PRUEBAS = combinarRegistros(PRODUCCION, EXTRA).combinado;

function almacen() {
  const datos = new Map();
  return {
    getItem: (k) => (datos.has(k) ? datos.get(k) : null),
    setItem: (k, v) => datos.set(k, String(v)),
    removeItem: (k) => datos.delete(k),
  };
}

// Corre la pasarela con una consulta (?c=..&s=..) y un registro; resuelve con el salto y los avisos.
export function pasarela(consulta, registro) {
  return new Promise((resolver, rechazar) => {
    const avisos = [];
    const relojes = [];
    const contexto = {
      URLSearchParams,
      JSON,
      Date,
      Number,
      String,
      Math,
      Object,
      encodeURIComponent,
      location: {
        search: consulta,
        replace(ruta) {
          relojes.forEach(clearTimeout);
          resolver({ ruta, avisos });
        },
      },
      navigator: {
        sendBeacon(ruta, cuerpo) { avisos.push({ ruta, datos: JSON.parse(cuerpo) }); return true; },
      },
      localStorage: almacen(),
      sessionStorage: almacen(),
      setTimeout(fn, ms) { const r = setTimeout(fn, ms); relojes.push(r); return r; },
      clearTimeout,
      fetch(ruta) {
        if (ruta !== '/registro.json') return Promise.reject(new Error(`fetch inesperado a ${ruta}`));
        return Promise.resolve({ ok: true, json: () => Promise.resolve(structuredClone(registro)) });
      },
    };
    contexto.window = contexto;
    try { vm.runInNewContext(SCRIPT, contexto); } catch (e) { rechazar(e); }
  });
}

// Lo que hacían las tarjetas de producción antes del paso 3 (no debe cambiar).
const ESPERADO_PRODUCCION = [
  { consulta: '?c=01&s=n', ruta: '/l/dental-puerto-blanco/?c=01&s=n',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'nfc', tarjeta: '01' } }] },
  { consulta: '?c=01&s=q', ruta: '/l/dental-puerto-blanco/?c=01&s=q',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'qr', tarjeta: '01' } }] },
  { consulta: '?c=01', ruta: '/l/dental-puerto-blanco/?c=01',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'enlace', tarjeta: '01' } }] },
  { consulta: '?c=01&s=n&debug', ruta: '/l/dental-puerto-blanco/?c=01&s=n&debug',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'nfc', tarjeta: '01' } }] },
  { consulta: '?c=02&s=n', ruta: '/l/dental-puerto-blanco/resena/?c=02&s=n',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'nfc', tarjeta: '02' } },
             { ruta: '/api/accion', datos: { tarjeta: '02', accion: 'resena' } }] },
  { consulta: '?s=n', ruta: '/destino/?s=n',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'nfc', tarjeta: '00' } }] },
  { consulta: '?c=99&s=n', ruta: '/aviso/?c=99&m=desconocida', avisos: [] },
];

for (const registro of [['producción', PRODUCCION], ['pruebas', PRUEBAS]]) {
  for (const caso of ESPERADO_PRODUCCION) {
    test(`/t/${caso.consulta} con el registro de ${registro[0]} salta igual que antes`, async () => {
      assert.deepEqual(await pasarela(caso.consulta, registro[1]), { ruta: caso.ruta, avisos: caso.avisos });
    });
  }
}

// Tarjetas de prueba con plantilla (paso 3): van a la ficha genérica /n/.
const ESPERADO_PLANTILLAS = [
  { consulta: '?c=10&s=n', ruta: '/n/fogon-sur/?c=10&s=n',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'nfc', tarjeta: '10' } }] },
  { consulta: '?c=10&s=q&debug', ruta: '/n/fogon-sur/?c=10&s=q&debug',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'qr', tarjeta: '10' } }] },
  { consulta: '?c=11&s=n', ruta: '/n/navaja-peine/ir/?c=11&s=n&b=agendar',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'nfc', tarjeta: '11' } },
             { ruta: '/api/accion', datos: { tarjeta: '11', accion: 'agendar' } }] },
  { consulta: '?c=12', ruta: '/n/dental-plantilla/?c=12',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'enlace', tarjeta: '12' } }] },
];

for (const caso of ESPERADO_PLANTILLAS) {
  test(`/t/${caso.consulta} con plantilla va a la ficha genérica`, async () => {
    assert.deepEqual(await pasarela(caso.consulta, PRUEBAS), { ruta: caso.ruta, avisos: caso.avisos });
  });
}

test('/t/ en modo directo con un botón que el negocio no muestra da aviso de configuración', async () => {
  const r = structuredClone(PRUEBAS);
  r.tarjetas['11'].boton = 'ubicacion';
  assert.deepEqual(await pasarela('?c=11&s=n', r), { ruta: '/aviso/?c=11&m=configuracion', avisos: [] });
});

test('/t/ en modo directo con un botón de contacto abre la ficha sin contar acción', async () => {
  const r = structuredClone(PRUEBAS);
  r.negocios['fogon-sur'].orden = ['contacto', 'carta'];
  r.negocios['fogon-sur'].datos.telefono = '+56900000000';
  r.tarjetas['10'] = { ...r.tarjetas['10'], modo: 'directo', boton: 'contacto' };
  assert.deepEqual(await pasarela('?c=10&s=n', r), {
    ruta: '/n/fogon-sur/ir/?c=10&s=n&b=contacto',
    avisos: [{ ruta: '/api/visita', datos: { origen: 'nfc', tarjeta: '10' } }],
  });
});

// Pruebas del enrutamiento del Worker (src/index.js) para /panel/: node --test scripts/   (npm test)
//
// Lo principal: el panel de la clínica (tarjeta 01) se sigue sirviendo tal cual desde los
// archivos estáticos, aunque el registro no se pueda leer. Solo los negocios con plantilla
// reciben el panel genérico.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { combinarRegistros } from '../src/plantillas.js';
import worker from '../src/index.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCCION = JSON.parse(fs.readFileSync(path.join(RAIZ, 'public', 'registro.json'), 'utf8'));
const EXTRA = JSON.parse(fs.readFileSync(path.join(RAIZ, 'registro-pruebas.json'), 'utf8'));
const PRUEBAS = combinarRegistros(PRODUCCION, EXTRA).combinado;
const ORIGEN = 'https://pruebas.example';

// Archivos simulados: anota qué ruta se pidió y responde con ella.
function entorno(registroFalla = false) {
  const pedidos = [];
  return {
    pedidos,
    ASSETS: {
      fetch: async (req) => {
        const ruta = new URL(req.url).pathname;
        if (ruta === '/registro.json') {
          if (registroFalla) return new Response('falla', { status: 500 });
          return new Response(JSON.stringify(PRUEBAS));
        }
        pedidos.push(ruta);
        return new Response(`archivo ${ruta}`);
      },
    },
  };
}

async function pedir(ruta, env) {
  const r = await worker.fetch(new Request(ORIGEN + ruta), env);
  return { estado: r.status, ubicacion: r.headers.get('location'), cuerpo: await r.text(), pedidos: env.pedidos };
}

// Va primero: el registro se guarda en memoria del módulo y aquí todavía no hay copia.
test('si el registro falla, los paneles se sirven tal cual', async () => {
  const r = await pedir('/panel/dental-puerto-blanco/', entorno(true));
  assert.deepEqual([r.estado, r.pedidos], [200, ['/panel/dental-puerto-blanco/']]);
});

test('el panel de la clínica y el del café se sirven tal cual desde los archivos', async () => {
  for (const ruta of ['/panel/dental-puerto-blanco/', '/panel/cafe-alero/', '/panel/dental-puerto-blanco']) {
    const r = await pedir(ruta, entorno());
    assert.deepEqual([r.estado, r.pedidos, r.cuerpo], [200, [ruta], `archivo ${ruta}`], ruta);
  }
});

test('los negocios con plantilla reciben el panel genérico', async () => {
  for (const id of ['fogon-sur', 'navaja-peine', 'dental-plantilla']) {
    const r = await pedir(`/panel/${id}/`, entorno());
    assert.deepEqual([r.estado, r.pedidos], [200, ['/panel/_generico/']], id);
  }
  const sinBarra = await pedir('/panel/fogon-sur?x=1', entorno());
  assert.deepEqual([sinBarra.estado, sinBarra.ubicacion], [301, `${ORIGEN}/panel/fogon-sur/?x=1`]);
});

test('lo demás de /panel/ pasa a los archivos sin cambios', async () => {
  for (const ruta of ['/panel/no-existe/', '/panel/__proto__/', '/panel/_generico/', '/panel/fogon-sur/otra/', '/panel/']) {
    const r = await pedir(ruta, entorno());
    assert.deepEqual(r.pedidos, [ruta], ruta);
  }
});

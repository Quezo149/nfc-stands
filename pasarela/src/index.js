// Worker nfc-pasarela.
// Las rutas /api/*, /n/* y /panel/* pasan por aquí (ver run_worker_first en wrangler.jsonc);
// el resto lo sirven los archivos estáticos de public/.

import { atenderApi } from './api.js';
import { atenderFicha } from './ficha.js';
import { leerRegistro, negocio } from './registro.js';
import { esNegocioV2 } from './plantillas.js';

const PANEL = /^\/panel\/([a-z0-9-]{1,40})(\/)?$/;
const PANEL_GENERICO = '/panel/_generico/';

// /panel/<negocio>/ de un negocio con plantilla: el panel genérico (lee todo de /api/negocio).
// Cualquier otra ruta de /panel/, incluidos los paneles propios de la clínica y el café,
// se sirve tal cual desde los archivos estáticos, también si el registro no se puede leer.
async function atenderPanel(request, env, pathname) {
  const m = pathname.match(PANEL);
  if (m && (request.method === 'GET' || request.method === 'HEAD')) {
    let conPlantilla = false;
    try {
      conPlantilla = esNegocioV2(negocio(await leerRegistro(env, request.url), m[1]));
    } catch (e) {
      console.error('Panel: no se pudo leer el registro', e);
    }
    if (conPlantilla) {
      const url = new URL(request.url);
      if (!m[2]) return Response.redirect(`${url.origin}/panel/${m[1]}/${url.search}`, 301);
      return env.ASSETS.fetch(new Request(new URL(PANEL_GENERICO, url), request));
    }
  }
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/')) {
      try {
        return await atenderApi(request, env);
      } catch (e) {
        console.error('Error en la API', e);
        return new Response(JSON.stringify({ ok: false, error: 'Error interno' }), {
          status: 500,
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
        });
      }
    }
    if (pathname.startsWith('/n/')) {
      try {
        return atenderFicha(request, await leerRegistro(env, request.url));
      } catch (e) {
        console.error('Error en la ficha', e);
        return new Response('Error interno', { status: 500, headers: { 'cache-control': 'no-store' } });
      }
    }
    if (pathname.startsWith('/panel/')) return atenderPanel(request, env, pathname);
    return env.ASSETS.fetch(request);
  },
};

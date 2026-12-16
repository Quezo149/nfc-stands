// Worker nfc-pasarela.
// Las rutas /api/*, /n/* y /panel/* pasan por aquí (ver run_worker_first en wrangler.jsonc);
// el resto lo sirven los archivos estáticos de public/.

import { atenderApi } from './api.js';
import { atenderFicha } from './ficha.js';
import { leerRegistro, negocio } from './registro.js';

const PANEL = /^\/panel\/([a-z0-9-]{1,40})(\/)?$/;
const PANEL_GENERICO = '/panel/_generico/';

// /panel/<negocio>/ de cualquier negocio del registro: el panel genérico, que lee todo de
// /api/negocio (nombre, color, textos de los botones y conteos). Si el registro no se puede
// leer, se entrega igual: el panel mostrará "Sin conexión" y reintentará. Lo demás de /panel/
// se sirve desde los archivos.
async function atenderPanel(request, env, pathname) {
  const m = pathname.match(PANEL);
  if (m && (request.method === 'GET' || request.method === 'HEAD')) {
    let existe = true;
    try {
      existe = Boolean(negocio(await leerRegistro(env, request.url), m[1]));
    } catch (e) {
      console.error('Panel: no se pudo leer el registro', e);
    }
    if (existe) {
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

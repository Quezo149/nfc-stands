// Worker nfc-pasarela.
// Las rutas /api/* y /n/* pasan por aquí (ver run_worker_first en wrangler.jsonc);
// el resto lo sirven los archivos estáticos de public/.

import { atenderApi } from './api.js';
import { atenderFicha } from './ficha.js';
import { leerRegistro } from './registro.js';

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
    return env.ASSETS.fetch(request);
  },
};

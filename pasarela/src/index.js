// Worker nfc-pasarela. Paso 1: solo la base.
// Las rutas /api/* pasan por aquí; el resto lo sirven los archivos de public/.
// La API de conteo (/api/visita y /api/contador) se agrega en el paso 2.

function json(datos, estado = 200) {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Verificación del paso 1: el Worker responde y alcanza la base D1.
    if (url.pathname === '/api/salud') {
      const fila = await env.DB.prepare('SELECT COUNT(*) AS visitas FROM visitas').first();
      return json({ ok: true, base: 'nfc-contador', visitas: fila.visitas });
    }

    if (url.pathname.startsWith('/api/')) {
      return json({ ok: false, error: 'Ruta no encontrada' }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};

// Registro de negocios y tarjetas (public/registro.json), leído desde los archivos
// estáticos. Es el mismo archivo que usa la pasarela /t/ para decidir el destino.

// El registro solo cambia al desplegar (y un despliegue arranca instancias nuevas);
// la espera corta es para que en local se note una edición sin reiniciar.
const VIGENCIA_MS = 30_000;

export const TARJETA_PROTOTIPO = '00';
const FORMATO_ID = /^[a-z0-9-]{1,40}$/;

let guardado = null;
let leidoEn = 0;

export async function leerRegistro(env, urlBase) {
  if (guardado && Date.now() - leidoEn < VIGENCIA_MS) return guardado;
  const respuesta = await env.ASSETS.fetch(new Request(new URL('/registro.json', urlBase)));
  if (!respuesta.ok) throw new Error(`registro.json respondió ${respuesta.status}`);
  const datos = await respuesta.json();
  if (!datos || typeof datos.tarjetas !== 'object' || typeof datos.negocios !== 'object') {
    throw new Error('registro.json sin tarjetas o negocios');
  }
  guardado = datos;
  leidoEn = Date.now();
  return datos;
}

export function idValido(id) {
  return typeof id === 'string' && FORMATO_ID.test(id);
}

const propio = (objeto, clave) => Object.prototype.hasOwnProperty.call(objeto, clave);

// Datos de una tarjeta activa, o null si no está en el registro o está inactiva.
export function tarjetaActiva(registro, id) {
  if (!idValido(id) || !propio(registro.tarjetas, id)) return null;
  const tarjeta = registro.tarjetas[id];
  return tarjeta && tarjeta.activa === true ? tarjeta : null;
}

export function negocio(registro, id) {
  return idValido(id) && propio(registro.negocios, id) ? registro.negocios[id] : null;
}

// Ids de las tarjetas de un negocio (activas o no: el historial se sigue mostrando).
export function tarjetasDeNegocio(registro, id) {
  return Object.keys(registro.tarjetas).filter((t) => registro.tarjetas[t]?.negocio === id);
}

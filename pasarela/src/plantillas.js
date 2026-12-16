// Registro versión 2: plantillas por rubro, catálogo de tipos de botón y validación.
//
// Lo usan el validador (scripts/validar.js, antes de cada despliegue) y, desde el paso 3
// del plan de plantillas, la ficha genérica /n/, la API y el panel.
//
// El registro v2 es compatible hacia atrás: un negocio sin "plantilla" conserva el formato
// de la versión 1 (lista "acciones" y páginas propias en /l/<negocio>/), como la clínica
// de la tarjeta 01.

// Tipos de botón: qué datos necesita cada uno. El tipo define a dónde lleva el botón;
// el id del botón (por ejemplo "reservar") es lo que se cuenta en el panel.
export const TIPOS = {
  resena:    { necesita: 'datos.place_id' },
  contenido: { necesita: 'un bloque de contenidos (botón.contenido)' },
  whatsapp:  { necesita: 'datos.whatsapp (mensaje opcional)' },
  enlace:    { necesita: 'una URL https (botón.url)' },
  instagram: { necesita: 'datos.instagram' },
  mapa:      { necesita: 'datos.mapa (URL https)' },
  llamar:    { necesita: 'datos.telefono' },
  contacto:  { necesita: 'datos.telefono o datos.whatsapp' },
};

// Claves de la versión 1 (las del CHECK de la tabla acciones antes de la migración 0003).
export const ACCIONES_V1 = ['resena', 'carta', 'whatsapp', 'instagram', 'contacto'];

export const FORMATO_TARJETA = /^[a-z0-9-]{1,40}$/;
export const FORMATO_NEGOCIO = /^[a-z0-9-]{1,40}$/;
export const FORMATO_BOTON = /^[a-z][a-z0-9-]{0,39}$/;
export const TARJETAS_DE_PRUEBA = /^1[0-9]$/;          // 10 a 19
const COLOR = /^#[0-9a-fA-F]{6}$/;
const WHATSAPP = /^[0-9]{8,15}$/;                      // con código de país, sin +
const TELEFONO = /^\+?[0-9]{8,15}$/;
const INSTAGRAM = /^[A-Za-z0-9._]{1,30}$/;
const MODOS = ['prototipo', 'menu', 'directo'];
const INICIALES = /^[\p{Lu}\p{N}&]{1,3}$/u;               // logo de la ficha, por ejemplo "PB"

const CLAVES = {
  registro:   ['version', 'botones', 'plantillas', 'contenidos', 'negocios', 'tarjetas'],
  negocioV1:  ['nombre', 'giro', 'color', 'ficticio', 'acciones'],
  negocioV2:  ['plantilla', 'nombre', 'iniciales', 'giro', 'color', 'ficticio', 'datos', 'botones', 'orden'],
  datos:      ['place_id', 'whatsapp', 'instagram', 'mapa', 'telefono', 'correo', 'direccion'],
  boton:      ['tipo', 'texto', 'mensaje', 'contenido', 'url'],
  catalogo:   ['tipo', 'texto'],
  plantilla:  ['botones'],
  tarjeta:    ['negocio', 'modo', 'etiqueta', 'activa', 'accion', 'boton'],
  contenido:  ['titulo', 'nota', 'secciones'],
  seccion:    ['nombre', 'items'],
  item:       ['nombre', 'detalle', 'precio', 'desde'],
};

const propio = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const texto = (v) => typeof v === 'string' && v.trim() !== '';

function urlHttps(v) {
  if (typeof v !== 'string') return false;
  try { return new URL(v).protocol === 'https:'; } catch { return false; }
}

// Contraste con texto blanco (WCAG): el botón principal de la ficha usa el color del local.
export function contrasteConBlanco(hex) {
  const canal = (i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
  return 1.05 / (l + 0.05);
}

export function esNegocioV2(local) {
  return esObjeto(local) && propio(local, 'plantilla');
}

// Botones visibles de un negocio v2, en orden, ya combinados:
// catálogo del registro + ajustes del negocio. Devuelve [{ id, tipo, texto, ... }].
// No valida: para eso está validarRegistro.
export function botonesDeNegocio(registro, idNegocio) {
  const local = registro?.negocios?.[idNegocio];
  if (!esNegocioV2(local)) return [];
  const plantilla = registro.plantillas?.[local.plantilla];
  const orden = Array.isArray(local.orden) ? local.orden : (plantilla?.botones || []);
  return orden.map((id) => ({
    id,
    ...(registro.botones?.[id] || {}),
    ...(local.botones?.[id] || {}),
  }));
}

// Valida un registro completo. Devuelve { errores: [], avisos: [] } con textos en español.
// opciones.existePagina(idNegocio): si se entrega, revisa que los negocios v1 con tarjetas
// tengan su página /l/<negocio>/.
export function validarRegistro(registro, opciones = {}) {
  const errores = [];
  const avisos = [];
  const error = (donde, msg) => errores.push(`${donde}: ${msg}`);
  const aviso = (donde, msg) => avisos.push(`${donde}: ${msg}`);
  const clavesExtra = (obj, permitidas, donde) => {
    for (const k of Object.keys(obj)) if (!permitidas.includes(k)) error(donde, `clave desconocida "${k}"`);
  };

  if (!esObjeto(registro)) return { errores: ['el registro no es un objeto JSON'], avisos };
  clavesExtra(registro, CLAVES.registro, 'registro');
  if (!esObjeto(registro.negocios)) error('registro', 'falta "negocios"');
  if (!esObjeto(registro.tarjetas)) error('registro', 'falta "tarjetas"');
  if (errores.length) return { errores, avisos };

  const v2 = ['botones', 'plantillas', 'contenidos'].some((k) => propio(registro, k))
          || Object.values(registro.negocios).some(esNegocioV2);
  if (propio(registro, 'version') && registro.version !== 2) error('registro', '"version" debe ser 2');
  if (v2 && registro.version !== 2) error('registro', 'usa plantillas: debe declarar "version": 2');

  const catalogo = esObjeto(registro.botones) ? registro.botones : {};
  const plantillas = esObjeto(registro.plantillas) ? registro.plantillas : {};
  const contenidos = esObjeto(registro.contenidos) ? registro.contenidos : {};
  for (const k of ['botones', 'plantillas', 'contenidos']) {
    if (propio(registro, k) && !esObjeto(registro[k])) error('registro', `"${k}" debe ser un objeto`);
  }

  // Catálogo de botones: id → tipo y texto por defecto.
  for (const [id, b] of Object.entries(catalogo)) {
    const donde = `botón "${id}" del catálogo`;
    if (!FORMATO_BOTON.test(id)) error(donde, 'id inválido (minúsculas, números y guiones, hasta 40)');
    if (!esObjeto(b)) { error(donde, 'debe ser un objeto'); continue; }
    clavesExtra(b, CLAVES.catalogo, donde);
    if (!propio(TIPOS, b.tipo)) error(donde, `tipo desconocido "${b.tipo}"`);
    if (!texto(b.texto)) error(donde, 'falta "texto"');
  }

  // Plantillas: lista ordenada de botones del catálogo.
  for (const [id, p] of Object.entries(plantillas)) {
    const donde = `plantilla "${id}"`;
    if (!esObjeto(p)) { error(donde, 'debe ser un objeto'); continue; }
    clavesExtra(p, CLAVES.plantilla, donde);
    if (!Array.isArray(p.botones) || p.botones.length === 0) { error(donde, '"botones" debe ser una lista no vacía'); continue; }
    if (new Set(p.botones).size !== p.botones.length) error(donde, 'botón repetido');
    for (const b of p.botones) if (!propio(catalogo, b)) error(donde, `botón "${b}" no está en el catálogo`);
  }

  // Contenidos: páginas internas con secciones e ítems (precios en CLP, enteros).
  const contenidosUsados = new Set();
  for (const [id, c] of Object.entries(contenidos)) {
    const donde = `contenido "${id}"`;
    if (!esObjeto(c)) { error(donde, 'debe ser un objeto'); continue; }
    clavesExtra(c, CLAVES.contenido, donde);
    if (!texto(c.titulo)) error(donde, 'falta "titulo"');
    if (propio(c, 'nota') && !texto(c.nota)) error(donde, '"nota" debe ser texto');
    if (!Array.isArray(c.secciones) || c.secciones.length === 0) { error(donde, '"secciones" debe ser una lista no vacía'); continue; }
    c.secciones.forEach((s, i) => {
      const ds = `${donde}, sección ${i + 1}`;
      if (!esObjeto(s)) { error(ds, 'debe ser un objeto'); return; }
      clavesExtra(s, CLAVES.seccion, ds);
      if (!texto(s.nombre)) error(ds, 'falta "nombre"');
      if (!Array.isArray(s.items) || s.items.length === 0) { error(ds, '"items" debe ser una lista no vacía'); return; }
      s.items.forEach((it, j) => {
        const di = `${ds}, ítem ${j + 1}`;
        if (!esObjeto(it)) { error(di, 'debe ser un objeto'); return; }
        clavesExtra(it, CLAVES.item, di);
        if (!texto(it.nombre)) error(di, 'falta "nombre"');
        if (propio(it, 'detalle') && typeof it.detalle !== 'string') error(di, '"detalle" debe ser texto');
        if (propio(it, 'precio') && !(Number.isInteger(it.precio) && it.precio >= 0)) {
          error(di, '"precio" debe ser un entero en pesos, sin puntos (por ejemplo 15900)');
        }
        if (propio(it, 'desde') && typeof it.desde !== 'boolean') error(di, '"desde" debe ser true o false');
        if (it.desde === true && !propio(it, 'precio')) error(di, '"desde" sin "precio"');
      });
    });
  }

  // Negocios.
  const botonesPorNegocio = {};
  for (const [id, n] of Object.entries(registro.negocios)) {
    const donde = `negocio "${id}"`;
    if (!FORMATO_NEGOCIO.test(id)) error(donde, 'id inválido (minúsculas, números y guiones)');
    if (!esObjeto(n)) { error(donde, 'debe ser un objeto'); continue; }
    if (!texto(n.nombre)) error(donde, 'falta "nombre"');
    if (propio(n, 'giro') && !texto(n.giro)) error(donde, '"giro" debe ser texto');
    if (propio(n, 'iniciales') && !INICIALES.test(n.iniciales || '')) {
      error(donde, '"iniciales" debe tener de 1 a 3 letras o números (por ejemplo "PB")');
    }
    if (!COLOR.test(n.color || '')) error(donde, `"color" debe ser #rrggbb (hay ${JSON.stringify(n.color)})`);
    else if (contrasteConBlanco(n.color) < 4.5) {
      aviso(donde, `el color ${n.color} tiene poco contraste con texto blanco (${contrasteConBlanco(n.color).toFixed(1)}:1, mínimo 4,5:1)`);
    }
    if (propio(n, 'ficticio') && typeof n.ficticio !== 'boolean') error(donde, '"ficticio" debe ser true o false');

    if (!esNegocioV2(n)) {
      clavesExtra(n, CLAVES.negocioV1, donde);
      if (!Array.isArray(n.acciones) || n.acciones.length === 0) error(donde, '"acciones" debe ser una lista no vacía');
      else for (const a of n.acciones) if (!ACCIONES_V1.includes(a)) error(donde, `acción desconocida "${a}"`);
      continue;
    }

    clavesExtra(n, CLAVES.negocioV2, donde);
    if (typeof n.ficticio !== 'boolean') error(donde, 'falta "ficticio" (true o false)');
    if (!propio(plantillas, n.plantilla)) { error(donde, `plantilla "${n.plantilla}" no existe`); continue; }
    const datos = esObjeto(n.datos) ? n.datos : {};
    if (propio(n, 'datos') && !esObjeto(n.datos)) error(donde, '"datos" debe ser un objeto');
    clavesExtra(datos, CLAVES.datos, `${donde}, datos`);
    const ajustes = esObjeto(n.botones) ? n.botones : {};
    if (propio(n, 'botones') && !esObjeto(n.botones)) error(donde, '"botones" debe ser un objeto');
    if (propio(n, 'orden')) {
      if (!Array.isArray(n.orden) || n.orden.length === 0) error(donde, '"orden" debe ser una lista no vacía');
      else if (new Set(n.orden).size !== n.orden.length) error(donde, 'botón repetido en "orden"');
    }
    if (datos.place_id === 'SIMULADO' && n.ficticio === false) error(donde, 'negocio real con place_id "SIMULADO"');

    for (const [b, ajuste] of Object.entries(ajustes)) {
      const db = `${donde}, botón "${b}"`;
      if (!FORMATO_BOTON.test(b)) error(db, 'id inválido (minúsculas, números y guiones, hasta 40)');
      if (!esObjeto(ajuste)) { error(db, 'debe ser un objeto'); continue; }
      clavesExtra(ajuste, CLAVES.boton, db);
    }

    const visibles = Array.isArray(n.orden) || !propio(n, 'orden') ? botonesDeNegocio(registro, id) : [];
    botonesPorNegocio[id] = visibles.map((b) => b.id);
    for (const b of visibles) {
      const db = `${donde}, botón "${b.id}"`;
      if (!propio(catalogo, b.id) && !propio(ajustes, b.id)) { error(db, 'no está en el catálogo ni definido en el negocio'); continue; }
      if (!propio(TIPOS, b.tipo)) { error(db, `tipo desconocido "${b.tipo}"`); continue; }
      if (!texto(b.texto)) error(db, 'falta "texto"');
      if (propio(b, 'mensaje') && (typeof b.mensaje !== 'string' || b.mensaje.length > 300)) error(db, '"mensaje" debe ser texto de hasta 300 caracteres');
      switch (b.tipo) {
        case 'resena':
          if (!texto(datos.place_id)) error(db, 'tipo resena necesita datos.place_id');
          break;
        case 'contenido':
          if (!texto(b.contenido)) error(db, 'tipo contenido necesita "contenido" (id de un bloque de contenidos)');
          else if (!propio(contenidos, b.contenido)) error(db, `contenido "${b.contenido}" no existe`);
          else contenidosUsados.add(b.contenido);
          break;
        case 'whatsapp':
          if (!WHATSAPP.test(datos.whatsapp || '')) error(db, 'tipo whatsapp necesita datos.whatsapp (solo dígitos con código de país, por ejemplo 56912345678)');
          break;
        case 'enlace':
          if (!urlHttps(b.url)) error(db, 'tipo enlace necesita "url" con https');
          break;
        case 'instagram':
          if (!INSTAGRAM.test(datos.instagram || '')) error(db, 'tipo instagram necesita datos.instagram (usuario sin @)');
          break;
        case 'mapa':
          if (!urlHttps(datos.mapa)) error(db, 'tipo mapa necesita datos.mapa con https');
          break;
        case 'llamar':
          if (!TELEFONO.test(datos.telefono || '')) error(db, 'tipo llamar necesita datos.telefono');
          break;
        case 'contacto':
          if (!TELEFONO.test(datos.telefono || '') && !WHATSAPP.test(datos.whatsapp || '')) {
            error(db, 'tipo contacto necesita datos.telefono o datos.whatsapp');
          }
          break;
      }
    }
    for (const b of Object.keys(ajustes)) {
      if (!botonesPorNegocio[id].includes(b)) aviso(`${donde}, botón "${b}"`, 'tiene ajustes pero no está en el orden: no se muestra');
    }
  }
  for (const c of Object.keys(contenidos)) if (!contenidosUsados.has(c)) aviso(`contenido "${c}"`, 'ningún botón lo usa');

  // Tarjetas.
  const conTarjeta = new Set();
  for (const [id, t] of Object.entries(registro.tarjetas)) {
    const donde = `tarjeta "${id}"`;
    if (!FORMATO_TARJETA.test(id)) error(donde, 'id inválido (minúsculas, números y guiones)');
    if (!esObjeto(t)) { error(donde, 'debe ser un objeto'); continue; }
    clavesExtra(t, CLAVES.tarjeta, donde);
    if (typeof t.activa !== 'boolean') error(donde, '"activa" debe ser true o false');
    if (!texto(t.etiqueta)) error(donde, 'falta "etiqueta"');
    if (!MODOS.includes(t.modo)) { error(donde, `modo desconocido "${t.modo}"`); continue; }
    if (t.modo === 'prototipo') {
      if (t.negocio !== null) error(donde, 'el modo prototipo no lleva negocio (negocio: null)');
      continue;
    }
    if (!propio(registro.negocios, t.negocio)) { error(donde, `apunta al negocio "${t.negocio}", que no existe`); continue; }
    conTarjeta.add(t.negocio);
    const local = registro.negocios[t.negocio];
    if (t.modo === 'menu') {
      if (propio(t, 'accion') || propio(t, 'boton')) error(donde, 'el modo menú no lleva "accion" ni "boton"');
    } else if (esNegocioV2(local)) {
      if (propio(t, 'accion')) error(donde, 'el negocio usa plantilla: el modo directo usa "boton", no "accion"');
      if (!(botonesPorNegocio[t.negocio] || []).includes(t.boton)) error(donde, `botón "${t.boton}" no está entre los del negocio`);
    } else {
      if (propio(t, 'boton')) error(donde, 'el negocio no usa plantilla: el modo directo usa "accion", no "boton"');
      if (!Array.isArray(local.acciones) || !local.acciones.includes(t.accion)) error(donde, `acción "${t.accion}" no está entre las del negocio`);
    }
    if (!esNegocioV2(local) && opciones.existePagina && !opciones.existePagina(t.negocio)) {
      error(donde, `el negocio "${t.negocio}" no tiene página en /l/${t.negocio}/`);
    }
  }
  for (const id of Object.keys(registro.negocios)) if (!conTarjeta.has(id)) aviso(`negocio "${id}"`, 'no tiene tarjetas');

  return { errores, avisos };
}

// Registro del entorno de pruebas: el de producción más lo que trae registro-pruebas.json.
// Las entradas de producción no se pueden reemplazar, y las tarjetas nuevas van del 10 al 19.
export function combinarRegistros(produccion, extra) {
  const errores = [];
  const combinado = structuredClone(produccion);
  for (const k of Object.keys(extra)) {
    if (k === 'version') { combinado.version = extra.version; continue; }
    if (!esObjeto(extra[k])) { errores.push(`registro de pruebas: "${k}" debe ser un objeto`); continue; }
    combinado[k] = combinado[k] || {};
    for (const [id, valor] of Object.entries(extra[k])) {
      if (propio(combinado[k], id)) errores.push(`registro de pruebas: ${k} "${id}" ya existe en producción y no se reemplaza`);
      else if (k === 'tarjetas' && !TARJETAS_DE_PRUEBA.test(id)) errores.push(`registro de pruebas: la tarjeta "${id}" no es de prueba (usar 10 a 19)`);
      else combinado[k][id] = valor;
    }
  }
  return { combinado, errores };
}

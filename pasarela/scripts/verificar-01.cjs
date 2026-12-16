// Verifica que la tarjeta 01 (la de Luis, bloqueada) siga funcionando igual.
//
//   node scripts/verificar-01.cjs               archivos locales (lo que se va a desplegar)
//   node scripts/verificar-01.cjs --produccion  https://nfc.quezito.net
//   node scripts/verificar-01.cjs --todo        ambos
//
// npm run deploy lo corre antes (local; si falla no se despliega) y después (producción).
// No escribe nada en la base: para la API se envía un aviso inválido que se rechaza sin guardar,
// así no se ensucian los datos del evento.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const PRODUCCION = 'https://nfc.quezito.net';
const PUBLICO = path.join(__dirname, '..', 'public');

// Lo que debe seguir igual hasta nuevo aviso de Felipe.
const TARJETA = '01';
const ENTRADA_01 = { negocio: 'dental-puerto-blanco', modo: 'menu', etiqueta: 'Recepción', activa: true };
const FICHA = '/l/dental-puerto-blanco/';
const BOTONES = ['resena', 'whatsapp', 'carta', 'instagram'];   // en este orden, sin contacto
const TEXTOS = ['Dejar reseña en Google', 'Agendar hora por WhatsApp', 'Servicios y valores', 'Instagram'];

let fallas = 0;
function revisar(ok, texto, detalle) {
  console.log(`${ok ? 'OK   ' : 'FALLA'} ${texto}${!ok && detalle ? `\n      ${detalle}` : ''}`);
  if (!ok) fallas++;
}

// Comparación exacta: mismas claves y mismos valores, sin importar el orden de las claves.
function igual(a, b) {
  if (!a || typeof a !== 'object') return false;
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]);
}

function revisarRegistro(registro, donde) {
  const entrada = registro && registro.tarjetas && registro.tarjetas[TARJETA];
  revisar(igual(entrada, ENTRADA_01), `${donde}: la entrada "${TARJETA}" del registro no cambió`,
          `esperada ${JSON.stringify(ENTRADA_01)}, hay ${JSON.stringify(entrada)}`);
  const negocio = registro && registro.negocios && registro.negocios[ENTRADA_01.negocio];
  revisar(Boolean(negocio), `${donde}: el negocio "${ENTRADA_01.negocio}" existe`);
  const acciones = negocio && Array.isArray(negocio.acciones) ? negocio.acciones : [];
  revisar(BOTONES.every((b) => acciones.includes(b)),
          `${donde}: el negocio acepta las acciones de sus 4 botones (${BOTONES.join(', ')})`,
          `acciones en el registro: ${JSON.stringify(acciones)}`);
}

function revisarFicha(html, donde) {
  const botones = [...html.matchAll(/class="accion[^"]*"\s+data-accion="([a-z]+)"/g)].map((m) => m[1]);
  revisar(JSON.stringify(botones) === JSON.stringify(BOTONES),
          `${donde}: la ficha tiene sus 4 botones en orden (${BOTONES.join(', ')})`,
          `botones encontrados: ${JSON.stringify(botones)}`);
  revisar(html.includes('Clínica Dental Puerto Blanco'), `${donde}: la ficha es la de la clínica`);
  const textos = [...html.matchAll(/<span>([^<]+)<\/span><\/a><\/li>/g)].map((m) => m[1].trim());
  revisar(JSON.stringify(textos) === JSON.stringify(TEXTOS), `${donde}: los botones de la ficha dicen ${TEXTOS.join(', ')}`,
          `textos encontrados: ${JSON.stringify(textos)}`);
}

function local() {
  console.log('Archivos locales (pasarela/public)');
  const leer = (ruta) => fs.readFileSync(path.join(PUBLICO, ruta), 'utf8');
  let registro = null;
  try { registro = JSON.parse(leer('registro.json')); } catch (e) { revisar(false, 'local: registro.json se lee', e.message); }
  if (registro) revisarRegistro(registro, 'local');
  try { revisarFicha(leer('l/dental-puerto-blanco/index.html'), 'local'); }
  catch (e) { revisar(false, 'local: la ficha existe', e.message); }
  revisar(fs.existsSync(path.join(PUBLICO, 't', 'index.html')), 'local: la pasarela /t/ existe');
  // Ejecuta el script de /t/ con el registro real: la 01 y la 02 saltan a donde siempre.
  const prueba = spawnSync(process.execPath, ['--test', path.join(__dirname, 'pasarela-t.test.js')], { encoding: 'utf8' });
  revisar(prueba.status === 0, 'local: /t/ lleva la tarjeta 01 a la ficha de la clínica, igual que antes',
          (prueba.stdout || '').split('\n').filter((l) => l.startsWith('not ok')).join('\n      ') || prueba.stderr);
}

async function produccion() {
  console.log(`Producción (${PRODUCCION})`);
  const pedir = async (ruta, opciones) => {
    try { return await fetch(PRODUCCION + ruta, { cache: 'no-store', ...opciones }); }
    catch (e) { revisar(false, `produccion: ${ruta} responde`, e.message); return null; }
  };

  // Solo se descarga la página de /t/: sin ejecutar su JavaScript no cuenta ninguna visita.
  const t = await pedir(`/t/?c=${TARJETA}&s=n`);
  if (t) revisar(t.status === 200, `produccion: /t/?c=${TARJETA}&s=n responde 200`, `respondió ${t.status}`);

  const r = await pedir('/registro.json');
  if (r) {
    let registro = null;
    try { registro = await r.json(); } catch (e) { revisar(false, 'produccion: registro.json se lee', e.message); }
    if (registro) revisarRegistro(registro, 'produccion');
  }

  const f = await pedir(FICHA);
  if (f) {
    revisar(f.status === 200, `produccion: ${FICHA} responde 200`, `respondió ${f.status}`);
    revisarFicha(await f.text(), 'produccion');
  }

  // Origen inválido: la API lo rechaza antes de leer la tarjeta y no guarda nada.
  const v = await pedir('/api/visita', { method: 'POST', body: JSON.stringify({ origen: 'verificacion', tarjeta: TARJETA }) });
  if (v) revisar(v.status === 400, 'produccion: /api/visita responde (aviso de verificación rechazado, sin guardar)',
                 `respondió ${v.status}`);

  // Panel de la clínica: el propio (hasta el paso 6) o el genérico (después). Ambos sirven.
  const p = await pedir(`/panel/${ENTRADA_01.negocio}/`);
  if (p) {
    const html = await p.text();
    const propio = html.includes('<h1 id="nombre">Clínica Dental Puerto Blanco</h1>');
    const generico = html.includes('Panel genérico de todos los negocios del registro');
    revisar(p.status === 200 && (propio || generico),
            `produccion: /panel/${ENTRADA_01.negocio}/ responde con el panel de la clínica (${generico ? 'genérico' : 'propio'})`,
            `respondió ${p.status}`);
  }

  const n = await pedir(`/api/negocio/${ENTRADA_01.negocio}`);
  if (n) {
    let datos = null;
    try { datos = await n.json(); } catch {}
    const t01 = datos && Array.isArray(datos.tarjetas) && datos.tarjetas.find((x) => x.id === TARJETA);
    revisar(n.status === 200 && t01 && t01.activa === true,
            `produccion: el panel de la clínica incluye la tarjeta ${TARJETA} activa`, `respondió ${n.status}`);
    // Con el panel genérico, la API entrega los textos de los botones: los mismos de la ficha.
    if (datos && Array.isArray(datos.botones)) {
      revisar(JSON.stringify(datos.botones.map((b) => b.texto)) === JSON.stringify(TEXTOS),
              'produccion: el panel muestra los textos de los 4 botones de la ficha', JSON.stringify(datos.botones));
    }
  }
}

(async () => {
  const args = process.argv.slice(2);
  if (!args.includes('--produccion') || args.includes('--todo')) local();
  if (args.includes('--produccion') || args.includes('--todo')) await produccion();
  console.log(fallas ? `\n${fallas} falla(s): la tarjeta ${TARJETA} podría verse afectada.` : `\nTarjeta ${TARJETA}: todo igual.`);
  process.exit(fallas ? 1 : 0);
})();

// Valida los registros antes de desplegar.
//
//   node scripts/validar.js                  registro de producción y el combinado de pruebas
//   node scripts/validar.js --armar-pruebas  además arma dist-pruebas/ (lo que publica deploy:pruebas)
//
// Producción: public/registro.json tal cual. Pruebas: public/registro.json más
// registro-pruebas.json (plantillas, contenidos, negocios y tarjetas 10 a 19).
// Si hay errores, sale con código 1 y el despliegue no sigue.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validarRegistro, combinarRegistros } from '../src/plantillas.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICO = path.join(RAIZ, 'public');
const DIST_PRUEBAS = path.join(RAIZ, 'dist-pruebas');

function leerJson(ruta) {
  try { return JSON.parse(fs.readFileSync(ruta, 'utf8')); }
  catch (e) { console.error(`FALLA ${path.relative(RAIZ, ruta)} no se puede leer: ${e.message}`); process.exit(1); }
}

const existePagina = (id) => fs.existsSync(path.join(PUBLICO, 'l', id, 'index.html'));

function informar(nombre, { errores, avisos }) {
  for (const a of avisos) console.log(`aviso ${nombre}: ${a}`);
  for (const e of errores) console.log(`FALLA ${nombre}: ${e}`);
  console.log(errores.length ? `${nombre}: ${errores.length} error(es)` : `${nombre}: registro válido`);
  return errores.length;
}

const produccion = leerJson(path.join(PUBLICO, 'registro.json'));
let fallas = informar('produccion', validarRegistro(produccion, { existePagina }));

const extra = leerJson(path.join(RAIZ, 'registro-pruebas.json'));
const { combinado, errores } = combinarRegistros(produccion, extra);
const resultado = validarRegistro(combinado, { existePagina });
resultado.errores.unshift(...errores);
fallas += informar('pruebas', resultado);

if (fallas) process.exit(1);

if (process.argv.includes('--armar-pruebas')) {
  fs.rmSync(DIST_PRUEBAS, { recursive: true, force: true });
  fs.cpSync(PUBLICO, DIST_PRUEBAS, { recursive: true });
  fs.writeFileSync(path.join(DIST_PRUEBAS, 'registro.json'), JSON.stringify(combinado, null, 2) + '\n');
  console.log(`dist-pruebas/ armado con el registro combinado (${Object.keys(combinado.tarjetas).length} tarjetas)`);
}

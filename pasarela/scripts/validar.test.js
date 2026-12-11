// Pruebas del validador del registro: node --test scripts/   (npm test)
// Cada caso rompe a propósito una copia del registro y espera el error correspondiente.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validarRegistro, combinarRegistros, botonesDeNegocio } from '../src/plantillas.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCCION = JSON.parse(fs.readFileSync(path.join(RAIZ, 'public', 'registro.json'), 'utf8'));
const EXTRA = JSON.parse(fs.readFileSync(path.join(RAIZ, 'registro-pruebas.json'), 'utf8'));
const PRUEBAS = combinarRegistros(PRODUCCION, EXTRA).combinado;

const copia = (r) => structuredClone(r);
const errores = (r, op) => validarRegistro(r, op).errores;
function falla(registro, texto, opciones) {
  const e = errores(registro, opciones);
  assert.ok(e.some((x) => x.includes(texto)), `se esperaba un error con "${texto}"; hubo: ${JSON.stringify(e)}`);
}

test('acepta el registro de producción sin cambios', () => {
  assert.deepEqual(errores(PRODUCCION, { existePagina: () => true }), []);
});

test('acepta el registro combinado de pruebas', () => {
  assert.deepEqual(combinarRegistros(PRODUCCION, EXTRA).errores, []);
  assert.deepEqual(errores(PRUEBAS), []);
});

test('combinar no toca el registro de producción', () => {
  const antes = JSON.stringify(PRODUCCION);
  combinarRegistros(PRODUCCION, EXTRA);
  assert.equal(JSON.stringify(PRODUCCION), antes);
  assert.deepEqual(PRUEBAS.tarjetas['01'], PRODUCCION.tarjetas['01']);
});

test('resuelve los botones con el orden del negocio o el de la plantilla', () => {
  assert.deepEqual(botonesDeNegocio(PRUEBAS, 'fogon-sur').map((b) => b.id), ['carta', 'reservar', 'resena', 'ubicacion']);
  const navaja = botonesDeNegocio(PRUEBAS, 'navaja-peine');
  assert.deepEqual(navaja.map((b) => b.id), ['agendar', 'servicios', 'whatsapp', 'resena', 'instagram']);
  assert.equal(navaja[0].tipo, 'enlace');                      // el negocio cambió el tipo
  assert.equal(navaja[2].texto, 'Escríbenos por WhatsApp');    // texto del catálogo
  assert.deepEqual(botonesDeNegocio(PRODUCCION, 'dental-puerto-blanco'), []);   // v1: sin plantilla
});

test('tarjeta que apunta a un negocio inexistente', () => {
  const r = copia(PRUEBAS); r.tarjetas['10'].negocio = 'no-existe';
  falla(r, 'apunta al negocio "no-existe"');
});

test('plantilla inexistente', () => {
  const r = copia(PRUEBAS); r.negocios['fogon-sur'].plantilla = 'heladeria';
  falla(r, 'plantilla "heladeria" no existe');
});

test('botón desconocido en el orden', () => {
  const r = copia(PRUEBAS); r.negocios['fogon-sur'].orden.push('delivery');
  falla(r, 'botón "delivery": no está en el catálogo');
});

test('botón repetido en el orden', () => {
  const r = copia(PRUEBAS); r.negocios['fogon-sur'].orden.push('carta');
  falla(r, 'botón repetido en "orden"');
});

test('color inválido y color con poco contraste', () => {
  const r = copia(PRUEBAS); r.negocios['fogon-sur'].color = 'rojo';
  falla(r, '"color" debe ser #rrggbb');
  const r2 = copia(PRUEBAS); r2.negocios['fogon-sur'].color = '#f5d000';
  assert.ok(validarRegistro(r2).avisos.some((a) => a.includes('poco contraste')));
});

test('falta el dato obligatorio de un tipo', () => {
  const r = copia(PRUEBAS); delete r.negocios['fogon-sur'].datos.whatsapp;
  falla(r, 'tipo whatsapp necesita datos.whatsapp');
  const r2 = copia(PRUEBAS); r2.negocios['fogon-sur'].datos.whatsapp = '+56 9 0000 0000';
  falla(r2, 'tipo whatsapp necesita datos.whatsapp');
  const r3 = copia(PRUEBAS); delete r3.negocios['fogon-sur'].datos.place_id;
  falla(r3, 'tipo resena necesita datos.place_id');
  const r4 = copia(PRUEBAS); r4.negocios['fogon-sur'].datos.mapa = 'http://maps.example/x';
  falla(r4, 'tipo mapa necesita datos.mapa con https');
});

test('enlace sin https', () => {
  const r = copia(PRUEBAS); r.negocios['navaja-peine'].botones.agendar.url = 'http://reservas.example/x';
  falla(r, 'tipo enlace necesita "url" con https');
});

test('contenido inexistente', () => {
  const r = copia(PRUEBAS); r.negocios['fogon-sur'].botones.carta.contenido = 'carta-vieja';
  falla(r, 'contenido "carta-vieja" no existe');
});

test('precio con puntos o como texto', () => {
  const r = copia(PRUEBAS); r.contenidos['carta-fogon'].secciones[0].items[0].precio = '3.200';
  falla(r, '"precio" debe ser un entero en pesos');
  const r2 = copia(PRUEBAS); r2.contenidos['carta-fogon'].secciones[0].items[0].precio = 3.2;
  falla(r2, '"precio" debe ser un entero en pesos');
});

test('modo directo con un botón que el negocio no tiene', () => {
  const r = copia(PRUEBAS); r.tarjetas['11'].boton = 'carta';
  falla(r, 'botón "carta" no está entre los del negocio');
});

test('modo directo con la clave equivocada según la versión del negocio', () => {
  const r = copia(PRUEBAS); r.tarjetas['11'] = { ...r.tarjetas['11'], accion: 'resena' };
  falla(r, 'el modo directo usa "boton", no "accion"');
  const r2 = copia(PRUEBAS); r2.tarjetas['02'] = { ...r2.tarjetas['02'], boton: 'resena' };
  falla(r2, 'el modo directo usa "accion", no "boton"');
});

test('clave mal escrita', () => {
  const r = copia(PRUEBAS); r.negocios['fogon-sur'].orde = r.negocios['fogon-sur'].orden;
  falla(r, 'clave desconocida "orde"');
  const r2 = copia(PRODUCCION); r2.tarjetas['01'].activo = true;
  falla(r2, 'clave desconocida "activo"');
});

test('negocio de la versión 1 con una acción desconocida', () => {
  const r = copia(PRODUCCION); r.negocios['dental-puerto-blanco'].acciones.push('reservar');
  falla(r, 'acción desconocida "reservar"');
});

test('tarjeta de un negocio v1 sin página en /l/', () => {
  falla(PRODUCCION, 'no tiene página en /l/dental-puerto-blanco/', { existePagina: () => false });
});

test('usa plantillas sin declarar la versión 2', () => {
  const r = copia(PRUEBAS); delete r.version;
  falla(r, 'debe declarar "version": 2');
});

test('negocio real con place_id simulado', () => {
  const r = copia(PRUEBAS); r.negocios['fogon-sur'].ficticio = false;
  falla(r, 'place_id "SIMULADO"');
});

test('el registro de pruebas no puede reemplazar producción ni usar ids fuera de 10 a 19', () => {
  const extra = copia(EXTRA);
  extra.tarjetas['01'] = { negocio: 'fogon-sur', modo: 'menu', etiqueta: 'x', activa: true };
  extra.tarjetas['03'] = { negocio: 'fogon-sur', modo: 'menu', etiqueta: 'x', activa: true };
  extra.negocios['dental-puerto-blanco'] = extra.negocios['fogon-sur'];
  const { errores: e, combinado } = combinarRegistros(PRODUCCION, extra);
  assert.ok(e.some((x) => x.includes('tarjetas "01" ya existe en producción')));
  assert.ok(e.some((x) => x.includes('la tarjeta "03" no es de prueba')));
  assert.ok(e.some((x) => x.includes('negocios "dental-puerto-blanco" ya existe')));
  assert.deepEqual(combinado.tarjetas['01'], PRODUCCION.tarjetas['01']);
});

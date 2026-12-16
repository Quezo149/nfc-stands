// Pruebas de la ficha genérica /n/ (src/ficha.js): node --test scripts/   (npm test)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { combinarRegistros, validarRegistro } from '../src/plantillas.js';
import { atenderFicha, colorFondo, esc, iniciales, pesos } from '../src/ficha.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRODUCCION = JSON.parse(fs.readFileSync(path.join(RAIZ, 'public', 'registro.json'), 'utf8'));
const EXTRA = JSON.parse(fs.readFileSync(path.join(RAIZ, 'registro-pruebas.json'), 'utf8'));
const PRUEBAS = combinarRegistros(PRODUCCION, EXTRA).combinado;
const ORIGEN = 'https://pruebas.example';

const pedir = (ruta, registro = PRUEBAS, metodo = 'GET') =>
  atenderFicha(new Request(ORIGEN + ruta, { method: metodo }), registro);
const botones = (html) => [...html.matchAll(/class="accion[^"]*" data-accion="([a-z0-9-]+)"/g)].map((m) => m[1]);
const textos = (html) => [...html.matchAll(/<span>([^<]*)<\/span><\/a><\/li>/g)].map((m) => m[1]);

test('las fichas de los tres negocios de prueba muestran sus botones en orden', async () => {
  const casos = {
    'fogon-sur': [['carta', 'reservar', 'resena', 'ubicacion'],
                  ['Ver la carta', 'Reservar mesa', 'Dejar reseña en Google', 'Cómo llegar']],
    'navaja-peine': [['agendar', 'servicios', 'whatsapp', 'resena', 'instagram'],
                     ['Agendar hora en línea', 'Servicios y valores', 'Escríbenos por WhatsApp', 'Dejar reseña en Google', 'Instagram']],
    'dental-plantilla': [['resena', 'agendar', 'servicios', 'instagram'],
                         ['Dejar reseña en Google', 'Agendar hora por WhatsApp', 'Servicios y valores', 'Instagram']],
  };
  for (const [id, [ids, txt]] of Object.entries(casos)) {
    const r = await pedir(`/n/${id}/`);
    assert.equal(r.status, 200, id);
    const html = await r.text();
    assert.deepEqual(botones(html), ids, id);
    assert.deepEqual(textos(html), txt, id);
    assert.ok(html.includes('Negocio ficticio de demostración'), id);
    assert.equal((html.match(/class="accion principal"/g) || []).length, 1, `${id}: un solo botón destacado`);
  }
});

test('la clínica con plantilla tiene los mismos textos, colores y logo que la ficha original', async () => {
  const original = fs.readFileSync(path.join(RAIZ, 'public', 'l', 'dental-puerto-blanco', 'index.html'), 'utf8');
  const html = await (await pedir('/n/dental-plantilla/')).text();
  assert.deepEqual(textos(html), textos(original));
  for (const trozo of ['<div class="logo" aria-hidden="true">PB</div>', '<h1>Clínica Dental Puerto Blanco</h1>',
    '<p class="giro">Odontología general y estética · Providencia</p>', '--local: #2a6f97;']) {
    assert.ok(original.includes(trozo) && html.includes(trozo), trozo);
  }
  // Mismos íconos, en el mismo orden.
  const iconos = (h) => [...h.matchAll(/<svg[^>]*>(.*?)<\/svg>/g)].map((m) => m[1]);
  assert.deepEqual(iconos(html), iconos(original));
});

test('un negocio ficticio nunca enlaza a un destino real', async () => {
  for (const id of ['fogon-sur', 'navaja-peine', 'dental-plantilla']) {
    const html = await (await pedir(`/n/${id}/`)).text();
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((h) => !h.startsWith('/'));
    assert.deepEqual(hrefs, [], `${id}: ${hrefs}`);
  }
});

test('subpáginas: carta con precios en CLP, reseña y destinos simulados', async () => {
  const carta = await (await pedir('/n/fogon-sur/contenido/?b=carta&c=10')).text();
  assert.ok(carta.includes('<b>Lomo vetado 300 g</b>') && carta.includes('$15.900') && carta.includes('$29.900'));
  const servicios = await (await pedir('/n/dental-plantilla/contenido/?b=servicios')).text();
  assert.ok(servicios.includes('<small>desde</small>$45.000'));
  assert.ok(servicios.includes('<p class="giro">Clínica Dental Puerto Blanco · Providencia</p>'));

  const resena = await pedir('/n/fogon-sur/resena/');
  assert.equal(resena.status, 200);
  assert.ok((await resena.text()).includes('/ficha/resena.js'));

  const reservar = await (await pedir('/n/fogon-sur/externo/?b=reservar')).text();
  assert.ok(reservar.includes('Aquí se abriría WhatsApp'));
  assert.ok(reservar.includes('Hola, quiero reservar una mesa para hoy'));
  const agendar = await (await pedir('/n/navaja-peine/externo/?b=agendar')).text();
  assert.ok(agendar.includes('reservas.example'));
  const mapa = await (await pedir('/n/fogon-sur/externo/?b=ubicacion')).text();
  assert.ok(mapa.includes('Aquí se abriría el mapa'));
});

test('/ir/ salta al destino del botón conservando tarjeta, origen y debug', async () => {
  const r = await pedir('/n/navaja-peine/ir/?c=11&s=n&b=agendar&debug');
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), `${ORIGEN}/n/navaja-peine/externo/?c=11&s=n&b=agendar&debug`);
  const carta = await pedir('/n/fogon-sur/ir/?c=10&s=q&b=carta');
  assert.equal(carta.headers.get('location'), `${ORIGEN}/n/fogon-sur/contenido/?c=10&s=q&b=carta`);
  const resena = await pedir('/n/fogon-sur/ir/?c=10&b=resena');
  assert.equal(resena.headers.get('location'), `${ORIGEN}/n/fogon-sur/resena/?c=10`);
});

test('responde 404 a lo que no es una ficha con plantilla', async () => {
  for (const ruta of [
    '/n/dental-puerto-blanco/',      // clínica de la tarjeta 01: sigue en /l/
    '/n/cafe-alero/',
    '/n/no-existe/',
    '/n/fogon-sur/otra/',
    '/n/fogon-sur/contenido/',       // sin botón
    '/n/fogon-sur/contenido/?b=reservar',
    '/n/fogon-sur/externo/?b=instagram',   // instagram no está en el orden de Fogón Sur
    '/n/fogon-sur/contacto/',
    '/n/fogon-sur/ir/?b=nada',
    '/n/__proto__/',
    '/n/constructor/',
  ]) {
    assert.equal((await pedir(ruta)).status, 404, ruta);
  }
  assert.equal((await pedir('/n/fogon-sur/', PRUEBAS, 'POST')).status, 405);
});

test('con el registro de producción /n/ no muestra nada', async () => {
  for (const id of ['dental-puerto-blanco', 'cafe-alero', 'fogon-sur']) {
    assert.equal((await pedir(`/n/${id}/`, PRODUCCION)).status, 404, id);
  }
});

test('sin barra final redirige a la ficha', async () => {
  const r = await pedir('/n/fogon-sur?c=10');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), `${ORIGEN}/n/fogon-sur/?c=10`);
});

test('escapa los textos del registro', async () => {
  const r = structuredClone(PRUEBAS);
  r.negocios['fogon-sur'].nombre = 'Fogón <script>alert(1)</script> "Sur"';
  r.negocios['fogon-sur'].botones.reservar.texto = '<img src=x onerror=alert(1)>';
  r.contenidos['carta-fogon'].secciones[0].items[0].nombre = '</b><script>x</script>';
  const html = await (await pedir('/n/fogon-sur/', r)).text();
  assert.ok(!html.includes('<script>alert') && !html.includes('<img'));
  assert.ok(html.includes('Fogón &lt;script&gt;alert(1)&lt;/script&gt; &quot;Sur&quot;'));
  const carta = await (await pedir('/n/fogon-sur/contenido/?b=carta', r)).text();
  assert.ok(!carta.includes('<script>x'));
  const externo = await (await pedir('/n/fogon-sur/externo/?b=reservar', r)).text();
  assert.ok(!externo.includes('<img') && !externo.includes('<script>alert'));
});

test('tarjeta de contacto (.vcf) solo para negocios con botón de contacto', async () => {
  const r = structuredClone(PRUEBAS);
  r.negocios['fogon-sur'].orden.push('contacto');
  r.negocios['fogon-sur'].datos.telefono = '+56900000000';
  const v = await pedir('/n/fogon-sur/contacto/', r);
  assert.equal(v.status, 200);
  assert.match(v.headers.get('content-type'), /text\/vcard/);
  const texto = await v.text();
  assert.ok(texto.includes('FN:Fogón Sur') && texto.includes('TEL;TYPE=WORK,VOICE:+56900000000'));
  assert.ok(texto.includes('NOTE:Negocio ficticio'));
  assert.deepEqual(validarRegistro(r).errores, []);
});

test('negocio real: los botones llevan a sus destinos reales', async () => {
  const r = structuredClone(PRUEBAS);
  const local = r.negocios['fogon-sur'];
  local.ficticio = false;
  local.datos.place_id = 'ChIJ-ejemplo';
  const html = await (await pedir('/n/fogon-sur/', r)).text();
  assert.ok(html.includes('href="https://wa.me/56900000000?text=Hola%2C%20quiero%20reservar%20una%20mesa%20para%20hoy"'));
  assert.ok(html.includes('href="https://search.google.com/local/writereview?placeid=ChIJ-ejemplo"'));
  assert.ok(html.includes('href="https://maps.example/fogon-sur"'));
  assert.ok(!html.includes('Negocio ficticio'));
  const ir = await pedir('/n/fogon-sur/ir/?c=10&b=reservar', r);
  assert.equal(ir.status, 302);
  assert.match(ir.headers.get('location'), /^https:\/\/wa\.me\/56900000000\?text=/);
});

test('utilidades: pesos, iniciales, color de fondo y escape', () => {
  assert.equal(pesos(15900), '$15.900');
  assert.equal(pesos(180000), '$180.000');
  assert.equal(pesos(500), '$500');
  assert.equal(iniciales({ nombre: 'Fogón Sur' }), 'FS');
  assert.equal(iniciales({ nombre: 'Navaja & Peine' }), 'NP');
  assert.equal(iniciales({ nombre: 'Clínica Dental Puerto Blanco', iniciales: 'PB' }), 'PB');
  assert.match(colorFondo('#2a6f97'), /^#[0-9a-f]{6}$/);
  assert.equal(esc(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});

test('el validador revisa "iniciales"', () => {
  const r = structuredClone(PRUEBAS);
  r.negocios['fogon-sur'].iniciales = 'ABCD';
  assert.ok(validarRegistro(r).errores.some((e) => e.includes('"iniciales"')));
  r.negocios['fogon-sur'].iniciales = 'F&S';
  assert.deepEqual(validarRegistro(r).errores, []);
});

// Común a las páginas de un negocio (/l/<negocio>/...).
//  - Enlaces internos (data-ruta): conservan la tarjeta (?c=) y ?debug al navegar.
//  - Botones de acción (data-accion): avisan a /api/accion con sendBeacon y siguen su camino.
//    Sin tarjeta en la URL (página abierta desde un enlace suelto) no se cuenta nada.
//  - ?debug: franja con la tarjeta, el origen y si la pasarela contó la visita.
(function () {
  var ORIGENES = { n: 'NFC', q: 'QR' };
  var ESTADOS = {
    contada: 'visita contada',
    repetida: 'lectura repetida, no se contó',
    'sin-envio': 'no se pudo enviar el aviso'
  };
  var propio = Object.prototype.hasOwnProperty;

  function normalizar(valor) {
    return (valor || '').toLowerCase().replace(/[^a-z0-9]+$/, '');
  }
  var q = new URLSearchParams(location.search);
  var tarjeta = normalizar(q.get('c'));
  if (!/^[a-z0-9-]{1,40}$/.test(tarjeta)) tarjeta = '';
  var s = normalizar(q.get('s'));
  var debug = q.has('debug');

  // El resultado lo deja la pasarela; se borra al leerlo para que una recarga no lo repita.
  var resultado = null;
  try {
    resultado = sessionStorage.getItem('pasarela:resultado');
    sessionStorage.removeItem('pasarela:resultado');
  } catch (e) {}

  function consulta(extra) {
    var partes = [];
    if (tarjeta) partes.push('c=' + encodeURIComponent(tarjeta));
    if (extra) partes.push(extra);
    if (debug) partes.push('debug');
    return partes.length ? '?' + partes.join('&') : '';
  }

  function avisar(accion) {
    if (!tarjeta) return;
    var cuerpo = JSON.stringify({ tarjeta: tarjeta, accion: accion });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon('/api/accion', cuerpo)) return;
    } catch (e) {}
    try {
      fetch('/api/accion', { method: 'POST', body: cuerpo, keepalive: true,
                             headers: { 'content-type': 'text/plain' } });
    } catch (e) {}
  }

  var enlaces = document.querySelectorAll('a[data-ruta]');
  for (var i = 0; i < enlaces.length; i++) {
    var a = enlaces[i];
    a.href = a.getAttribute('data-ruta') + consulta(a.getAttribute('data-extra'));
  }

  document.addEventListener('click', function (evento) {
    var boton = evento.target.closest && evento.target.closest('[data-accion]');
    if (boton) avisar(boton.getAttribute('data-accion'));
  });

  var franja = document.getElementById('prueba');
  if (debug && franja) {
    var partes = ['Prueba', tarjeta ? 'tarjeta ' + tarjeta : 'sin tarjeta'];
    if (propio.call(ORIGENES, s)) partes.push(ORIGENES[s]);
    if (propio.call(ESTADOS, resultado)) partes.push(ESTADOS[resultado]);
    if (!tarjeta) partes.push('los botones no se cuentan');
    franja.textContent = partes.join(' · ');
    franja.hidden = false;
  }

  window.Negocio = { tarjeta: tarjeta, consulta: consulta, avisar: avisar };
})();

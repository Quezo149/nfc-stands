// Provisorio (paso 1 de la demo con negocio): muestra con qué tarjeta y origen se llegó
// y si la pasarela contó la visita. Se reemplaza por la ficha real en el paso 3.
(function () {
  var ORIGENES = { n: 'NFC', q: 'QR' };
  var ESTADOS = {
    contada: 'Visita contada',
    repetida: 'Lectura repetida: no se contó',
    'sin-envio': 'No se pudo enviar el aviso'
  };
  var propio = Object.prototype.hasOwnProperty;
  var q = new URLSearchParams(location.search);
  var s = (q.get('s') || '').toLowerCase();
  var c = (q.get('c') || '').slice(0, 20);

  var resultado = null;
  try {
    resultado = sessionStorage.getItem('pasarela:resultado');
    sessionStorage.removeItem('pasarela:resultado');
  } catch (e) {}

  function poner(id, texto) {
    var el = document.getElementById(id);
    if (el) el.textContent = texto;
  }
  poner('v-tarjeta', c || 'sin número');
  poner('v-origen', propio.call(ORIGENES, s) ? ORIGENES[s] : 'enlace');
  poner('v-estado', propio.call(ESTADOS, resultado) ? ESTADOS[resultado] : 'Página abierta directamente: no pasó por la pasarela');
})();

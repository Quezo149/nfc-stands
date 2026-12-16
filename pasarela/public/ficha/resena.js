// Reseña simulada de la ficha genérica (/n/<negocio>/resena/). Igual a la de /l/:
// la reseña no se envía a ningún lado, solo se muestra el agradecimiento.
(function () {
  var NOTAS = ['', 'Muy mala', 'Mala', 'Regular', 'Buena', 'Excelente'];
  var ESTRELLA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>';
  var grupo = document.getElementById('estrellas');
  var etiquetas = [];
  var elegida = 0;

  function pintar(n) {
    for (var i = 0; i < etiquetas.length; i++) etiquetas[i].classList.toggle('on', i < n);
  }

  for (var n = 1; n <= 5; n++) {
    var entrada = document.createElement('input');
    entrada.type = 'radio';
    entrada.name = 'estrellas';
    entrada.id = 'e' + n;
    entrada.value = String(n);
    var etiqueta = document.createElement('label');
    etiqueta.htmlFor = entrada.id;
    etiqueta.title = n + (n === 1 ? ' estrella' : ' estrellas');
    etiqueta.setAttribute('aria-label', etiqueta.title + ': ' + NOTAS[n]);
    etiqueta.innerHTML = ESTRELLA;
    grupo.appendChild(entrada);
    grupo.appendChild(etiqueta);
    etiquetas.push(etiqueta);
    entrada.addEventListener('change', function (e) {
      elegida = Number(e.target.value);
      pintar(elegida);
      document.getElementById('nota').textContent = NOTAS[elegida];
      document.getElementById('publicar').disabled = false;
    });
  }

  // La reseña no se envía a ningún lado: solo se muestra el agradecimiento.
  document.getElementById('formulario').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!elegida) return;
    document.getElementById('formulario').hidden = true;
    document.getElementById('listo').hidden = false;
  });
})();

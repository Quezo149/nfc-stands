// Genera los QR de la pasarela como SVG (vectorial, para imprenta) y PNG de 1200 px.
// Uso: npm run qr   (desde pasarela/; el PNG requiere rsvg-convert)
//
// Usa la librería vendorizada del repo (vendor/qrcode.js, MIT).
// No cambiar las URL sin aprobación: lo impreso queda en terreno.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const qrcode = require('../../vendor/qrcode.js');

const QRS = [
  { archivo: 'pasarela-qr', url: 'https://nfc.quezito.net/t/?s=q',
    titulo: 'QR de la pasarela' },                                   // tarjeta 00 (prototipo)
  { archivo: 'tarjeta-01-qr', url: 'https://nfc.quezito.net/t/?c=01&s=q',
    titulo: 'QR del stand de la tarjeta 01 (Recepción, Clínica Dental Puerto Blanco, negocio ficticio)' },
];
const CORRECCION = 'Q';   // ~25 % de recuperación: aguanta rayas o un stand algo gastado
const MARGEN = 4;         // zona silenciosa mínima del estándar, en módulos
const PNG_PX = 1200;
const CARPETA = path.join(__dirname, '..', 'qr');

const escapar = (texto) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

for (const { archivo, url, titulo } of QRS) {
  const qr = qrcode(0, CORRECCION);   // 0 = versión mínima que alcance
  qr.addData(url, 'Byte');
  qr.make();

  const n = qr.getModuleCount();
  const lado = n + MARGEN * 2;

  // Un solo path con un cuadrado por módulo oscuro: nítido a cualquier tamaño.
  let trazo = '';
  for (let fila = 0; fila < n; fila++) {
    for (let col = 0; col < n; col++) {
      if (qr.isDark(fila, col)) trazo += `M${col + MARGEN} ${fila + MARGEN}h1v1h-1z`;
    }
  }

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" width="${lado * 10}" height="${lado * 10}" shape-rendering="crispEdges">
<title>${escapar(titulo)}: ${escapar(url)}</title>
<rect width="${lado}" height="${lado}" fill="#ffffff"/>
<path fill="#000000" d="${trazo}"/>
</svg>
`;

  const rutaSvg = path.join(CARPETA, `${archivo}.svg`);
  const rutaPng = path.join(CARPETA, `${archivo}.png`);
  fs.writeFileSync(rutaSvg, svg);
  execFileSync('rsvg-convert', ['-w', String(PNG_PX), '-h', String(PNG_PX), rutaSvg, '-o', rutaPng]);
  console.log(`${url}\n  ${n}x${n} módulos (versión ${(n - 17) / 4}, corrección ${CORRECCION}) -> ` +
              `${path.relative(process.cwd(), rutaSvg)} y .png`);
}

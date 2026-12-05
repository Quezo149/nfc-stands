// Genera el QR de la pasarela como SVG (vectorial, para imprenta).
// Uso: npm run qr   (desde pasarela/; también crea el PNG con rsvg-convert)
//
// Usa la librería vendorizada del repo (vendor/qrcode.js, MIT).
// No cambiar la URL sin aprobación: lo impreso queda en terreno.

const fs = require('fs');
const path = require('path');
const qrcode = require('../../vendor/qrcode.js');

const URL_QR = 'https://nfc.quezito.net/t/?s=q';
const CORRECCION = 'Q';   // ~25 % de recuperación: aguanta rayas o un stand algo gastado
const MARGEN = 4;         // zona silenciosa mínima del estándar, en módulos
const SALIDA = path.join(__dirname, '..', 'qr', 'pasarela-qr.svg');

const qr = qrcode(0, CORRECCION);   // 0 = versión mínima que alcance
qr.addData(URL_QR, 'Byte');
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
<title>QR de la pasarela: ${URL_QR}</title>
<rect width="${lado}" height="${lado}" fill="#ffffff"/>
<path fill="#000000" d="${trazo}"/>
</svg>
`;

fs.writeFileSync(SALIDA, svg);
console.log(`QR ${n}x${n} módulos (versión ${(n - 17) / 4}, corrección ${CORRECCION}) -> ${path.relative(process.cwd(), SALIDA)}`);

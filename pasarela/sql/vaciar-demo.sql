-- Deja el panel de Café Alero en cero antes de mostrar la demo: borra las visitas y
-- acciones de las tarjetas 01 y 02. No toca la tarjeta 00 (prototipo, /t/?s=n).
-- Uso: npm run db:vaciar-demo-local   (solo base local; en producción no hay comando: tiene datos reales)
DELETE FROM visitas  WHERE tarjeta IN ('01', '02');
DELETE FROM acciones WHERE tarjeta IN ('01', '02');

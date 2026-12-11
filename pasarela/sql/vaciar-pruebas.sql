-- Deja en cero la base del entorno de pruebas (nfc-pruebas): borra todas las visitas y acciones.
-- Uso: npm run db:vaciar:pruebas   (solo nfc-pruebas; producción no tiene comando de vaciado)
DELETE FROM visitas;
DELETE FROM acciones;

-- Deja el contador en cero (borra todas las visitas y reinicia los id).
-- Uso: npm run db:vaciar-local   (solo base local; en producción no hay comando: tiene datos reales)
DELETE FROM visitas;
DELETE FROM sqlite_sequence WHERE name = 'visitas';

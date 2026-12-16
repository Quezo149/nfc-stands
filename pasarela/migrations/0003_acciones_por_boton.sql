-- Plantillas por negocio: la tabla acciones guarda cualquier id de botón del registro
-- (por ejemplo "reservar" o "ubicacion"), no solo las 5 claves de la versión 1.
-- La validación pasa a la API, contra el registro: /api/accion acepta solo los botones
-- del negocio de la tarjeta.
--
-- SQLite no permite quitar un CHECK, así que la tabla se reconstruye conservando todas
-- las filas con su id, fecha, tarjeta, acción y dispositivo. Se agrega "tipo" (el tipo de
-- botón: resena, contenido, whatsapp...), vacío en las filas anteriores.
--
-- Primero en nfc-pruebas. En nfc-contador (producción), solo con OK de Felipe y después de
-- exportar los datos del evento a CSV y anotar el punto de Time Travel.

CREATE TABLE acciones_v2 (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  tarjeta     TEXT    NOT NULL,
  accion      TEXT    NOT NULL CHECK (length(accion) BETWEEN 1 AND 40),
  tipo        TEXT,
  dispositivo TEXT    NOT NULL DEFAULT 'otro'
                      CHECK (dispositivo IN ('android', 'iphone', 'computador', 'otro'))
);

INSERT INTO acciones_v2 (id, fecha, tarjeta, accion, dispositivo)
  SELECT id, fecha, tarjeta, accion, dispositivo FROM acciones;

DROP TABLE acciones;
ALTER TABLE acciones_v2 RENAME TO acciones;

CREATE INDEX IF NOT EXISTS idx_acciones_tarjeta ON acciones (tarjeta, fecha);

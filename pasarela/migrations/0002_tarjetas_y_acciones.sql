-- Demo con negocio: cada visita sabe de qué tarjeta vino, y se registran los botones
-- que se tocan en la página del negocio. Sin IP ni datos personales.

-- Las visitas existentes quedan como tarjeta 00 (la del prototipo, /t/?s=n).
ALTER TABLE visitas ADD COLUMN tarjeta TEXT NOT NULL DEFAULT '00';
CREATE INDEX IF NOT EXISTS idx_visitas_tarjeta ON visitas (tarjeta, fecha);

CREATE TABLE IF NOT EXISTS acciones (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  tarjeta     TEXT    NOT NULL,
  accion      TEXT    NOT NULL CHECK (accion IN ('resena', 'carta', 'whatsapp', 'instagram', 'contacto')),
  dispositivo TEXT    NOT NULL DEFAULT 'otro'
                      CHECK (dispositivo IN ('android', 'iphone', 'computador', 'otro'))
);

CREATE INDEX IF NOT EXISTS idx_acciones_tarjeta ON acciones (tarjeta, fecha);

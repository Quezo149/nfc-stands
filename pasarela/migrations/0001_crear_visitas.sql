-- Tabla de visitas de la pasarela. Sin IP ni datos personales.
CREATE TABLE IF NOT EXISTS visitas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  origen      TEXT    NOT NULL CHECK (origen IN ('nfc', 'qr', 'enlace')),
  dispositivo TEXT    NOT NULL DEFAULT 'otro'
                      CHECK (dispositivo IN ('android', 'iphone', 'computador', 'otro'))
);

CREATE INDEX IF NOT EXISTS idx_visitas_origen ON visitas (origen);
CREATE INDEX IF NOT EXISTS idx_visitas_fecha  ON visitas (fecha);

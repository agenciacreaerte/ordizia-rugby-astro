-- Biblioteca de medios (plan §5.1, fase L8): una fila por objeto de R2.
-- Los archivos importados se dan de alta con scripts/register-media.mjs; los nuevos, al subirlos desde el panel.
CREATE TABLE media (
  key TEXT PRIMARY KEY,                                        -- clave de R2: <bucket>/<archivo> (URL /media/<key>)
  name TEXT NOT NULL,                                          -- nombre del archivo
  type TEXT NOT NULL,                                          -- tipo MIME
  size INTEGER NOT NULL,                                       -- bytes
  width INTEGER, height INTEGER,                               -- píxeles (NULL en vídeos)
  alt TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(alt)),       -- texto alternativo {"es","eu","en"}
  created_at INTEGER NOT NULL,                                 -- ms
  created_by TEXT                                              -- email de Access o «importación»
);
CREATE INDEX media_created_idx ON media(created_at);

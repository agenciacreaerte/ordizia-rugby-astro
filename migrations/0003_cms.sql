-- Panel tipo CMS (2) (plan §5.1, fase L9): borradores, papelera, revisiones y SEO tipo Yoast.
-- Las noticias existentes quedan publicadas (valor por defecto). Solo las publicadas y fuera de la papelera salen en /api/export.
ALTER TABLE news ADD COLUMN status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('draft','published'));
ALTER TABLE news ADD COLUMN deleted_at INTEGER;                -- ms; no NULL = en la papelera (se vacía sola a los 30 días)
CREATE INDEX news_status_idx ON news(status, deleted_at);

-- Versiones guardadas de noticias y páginas (pages_content): las 20 últimas por elemento.
CREATE TABLE revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK(type IN ('news','page')),
  item_id TEXT NOT NULL,                                       -- news.id o pages_content.slug
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),          -- contenido guardado
  author TEXT NOT NULL,                                        -- email de Access
  created_at INTEGER NOT NULL                                  -- ms
);
CREATE INDEX revisions_item_idx ON revisions(type, item_id, id);

-- SEO por noticia (item_id = news.id) y por página fija (item_id = clave de shared/routes.ts: HOME, HISTORY…), en cada idioma.
-- Sin fila = valores por defecto (shared/seo.ts para las páginas; título y resumen para las noticias).
CREATE TABLE seo (
  type TEXT NOT NULL CHECK(type IN ('news','page')),
  item_id TEXT NOT NULL,
  lang TEXT NOT NULL CHECK(lang IN ('es','eu','en')),
  title TEXT NOT NULL DEFAULT '',                              -- título SEO (<title>)
  description TEXT NOT NULL DEFAULT '',                        -- metadescripción
  keyphrase TEXT NOT NULL DEFAULT '',                          -- frase clave
  image TEXT,                                                  -- imagen para redes (/media/…)
  noindex INTEGER NOT NULL DEFAULT 0 CHECK(noindex IN (0,1)),
  updated_at INTEGER NOT NULL,                                 -- ms
  PRIMARY KEY (type, item_id, lang)
);

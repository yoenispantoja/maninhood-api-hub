-- Esquema inicial de administración (02-ARQUITECTURA, «Modelo mínimo D1»).
-- D1 guarda identidades, claves y catálogo; nunca datos informativos ni claves en claro.

CREATE TABLE usuarios (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,            -- normalizado en minúsculas antes de insertar
  estado TEXT NOT NULL CHECK (estado IN ('activo', 'suspendido')),
  rol TEXT NOT NULL CHECK (rol IN ('consumidor', 'administrador')),
  creado_en TEXT NOT NULL
);

CREATE TABLE planes (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  limite_diario INTEGER NOT NULL,        -- unidades por aplicación y día UTC
  limite_minuto INTEGER NOT NULL,        -- peticiones por aplicación y minuto
  limite_publico_diario INTEGER NOT NULL,-- parte del diario usable con claves públicas
  max_aplicaciones INTEGER NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE aplicaciones (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  nombre TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('activa', 'suspendida', 'revocada')),
  plan_id TEXT NOT NULL REFERENCES planes(id),
  creado_en TEXT NOT NULL
);
CREATE INDEX idx_aplicaciones_usuario ON aplicaciones(usuario_id, estado);

CREATE TABLE claves_api (
  id TEXT PRIMARY KEY,
  aplicacion_id TEXT NOT NULL REFERENCES aplicaciones(id),
  prefijo_visible TEXT NOT NULL,         -- p. ej. mhhub_pub_Ab12Cd34, para identificarla en el panel
  hash TEXT NOT NULL UNIQUE,             -- HMAC-SHA-256 con SECRETO_CLAVES
  version_secreto INTEGER NOT NULL DEFAULT 1,
  tipo TEXT NOT NULL CHECK (tipo IN ('privada', 'publica')),
  estado TEXT NOT NULL CHECK (estado IN ('activa', 'revocada')),
  expira_en TEXT,
  creada_en TEXT NOT NULL,
  revocada_en TEXT
);
CREATE INDEX idx_claves_aplicacion ON claves_api(aplicacion_id, estado);

CREATE TABLE servicios (
  id TEXT PRIMARY KEY,                   -- slug público, p. ej. hora
  estado TEXT NOT NULL CHECK (estado IN ('activo', 'suspendido', 'pendiente')),
  politica_json TEXT NOT NULL DEFAULT '{}',
  licencia_estado TEXT NOT NULL CHECK (licencia_estado IN ('no_aplica', 'pendiente', 'aprobada', 'rechazada'))
);

CREATE TABLE permisos_clave (
  clave_id TEXT NOT NULL REFERENCES claves_api(id),
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  PRIMARY KEY (clave_id, servicio_id)
) WITHOUT ROWID;

CREATE TABLE dominios_clave (
  clave_id TEXT NOT NULL REFERENCES claves_api(id),
  origen TEXT NOT NULL,                  -- esquema://host[:puerto] exacto, sin comodines
  PRIMARY KEY (clave_id, origen)
) WITHOUT ROWID;
CREATE INDEX idx_dominios_origen ON dominios_clave(origen);

CREATE TABLE proveedores (
  id TEXT PRIMARY KEY,
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  estado TEXT NOT NULL CHECK (estado IN ('candidato', 'aprobado', 'retirado')),
  url_documentacion TEXT NOT NULL,
  licencia TEXT NOT NULL,
  aprobada_en TEXT,
  limite TEXT,
  atribucion TEXT
);

CREATE TABLE ejecuciones (
  id TEXT PRIMARY KEY,
  servicio_id TEXT NOT NULL REFERENCES servicios(id),
  inicio TEXT NOT NULL,
  fin TEXT,
  resultado TEXT,
  llamadas INTEGER NOT NULL DEFAULT 0,
  escritura INTEGER NOT NULL DEFAULT 0,
  error_sanitizado TEXT
);
CREATE INDEX idx_ejecuciones_servicio ON ejecuciones(servicio_id, inicio);

CREATE TABLE consumo_diario (
  aplicacion_id TEXT NOT NULL REFERENCES aplicaciones(id),
  fecha_utc TEXT NOT NULL,
  servicio_id TEXT NOT NULL,
  unidades INTEGER NOT NULL,
  peticiones INTEGER NOT NULL,
  PRIMARY KEY (aplicacion_id, fecha_utc, servicio_id)
) WITHOUT ROWID;

CREATE TABLE incidencias (
  id TEXT PRIMARY KEY,
  servicio_id TEXT REFERENCES servicios(id),
  severidad TEXT NOT NULL,
  estado TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  fecha TEXT NOT NULL
);

CREATE TABLE eventos_auditoria (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  tipo TEXT NOT NULL,
  objeto_id TEXT,
  fecha TEXT NOT NULL,
  detalles_sanitizados TEXT
);

-- Catálogo inicial. hora es cálculo local (sin licencia de terceros).
-- efemerides queda «pendiente» hasta revisar el catálogo: solo se activa en local con la semilla.
INSERT INTO servicios (id, estado, licencia_estado) VALUES
  ('hora', 'activo', 'no_aplica'),
  ('efemerides', 'pendiente', 'pendiente');

-- Plan beta conservador de 06-SEGURIDAD-Y-CUOTAS (propuesta, ajustable tras medir).
INSERT INTO planes (id, nombre, limite_diario, limite_minuto, limite_publico_diario, max_aplicaciones) VALUES
  ('beta', 'Beta gratuita', 200, 10, 100, 1);

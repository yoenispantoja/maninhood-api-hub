// Crea (o renueva) UNA aplicación de prueba en la D1 REMOTA de staging con una clave
// privada y otra pública. Reutiliza el esquema de claves de la semilla local, pero:
//  - el secreto HMAC sale de .dev.vars.staging (el mismo valor que se subió con
//    `wrangler secret put SECRETO_CLAVES --env staging`; Git lo ignora),
//  - las claves se guardan SOLO en .claves-staging.txt (Git lo ignora) y no se imprimen,
//    salvo la pública, que es visible por diseño.
// No activa servicios pendientes ni carga fixtures: staging sirve solo lo que ya está activo.
// Uso: npm run semilla:staging
import { createHmac, randomBytes } from 'node:crypto';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const ruta = (relativa: string) => new URL(relativa, raiz).pathname.replace(/^\/([A-Za-z]:)/, '$1');

const archivoSecreto = ruta('.dev.vars.staging');
if (!existsSync(archivoSecreto)) throw new Error('Falta .dev.vars.staging con SECRETO_CLAVES (el mismo valor subido a staging).');
const secreto = /^SECRETO_CLAVES=(.+)$/m.exec(readFileSync(archivoSecreto, 'utf8'))?.[1]?.trim();
if (!secreto) throw new Error('.dev.vars.staging no contiene SECRETO_CLAVES');

const clave = (prefijo: string, bytes: number) => prefijo + randomBytes(bytes).toString('base64url');
const privada = clave('mhhub_live_', 32);
const publica = clave('mhhub_pub_', 24);
const hash = (valor: string) => createHmac('sha256', secreto).update(valor).digest('hex');
const prefijo = (valor: string) => valor.slice(0, (valor.startsWith('mhhub_live_') ? 11 : 10) + 8);
const ahora = new Date().toISOString();
const origenes = ['https://maninhood-api-hub.pages.dev', 'http://localhost:4200'];

const sql = `
DELETE FROM permisos_clave WHERE clave_id IN ('stg-clave-privada', 'stg-clave-publica');
DELETE FROM dominios_clave WHERE clave_id IN ('stg-clave-privada', 'stg-clave-publica');
DELETE FROM claves_api WHERE id IN ('stg-clave-privada', 'stg-clave-publica');
INSERT OR REPLACE INTO usuarios VALUES ('stg-usuario', 'staging@maninhood.invalid', 'activo', 'administrador', '${ahora}');
INSERT OR REPLACE INTO aplicaciones VALUES ('stg-aplicacion', 'stg-usuario', 'Aplicación de prueba (staging)', 'activa', 'beta', '${ahora}');
INSERT INTO claves_api (id, aplicacion_id, prefijo_visible, hash, tipo, estado, creada_en) VALUES
  ('stg-clave-privada', 'stg-aplicacion', '${prefijo(privada)}', '${hash(privada)}', 'privada', 'activa', '${ahora}'),
  ('stg-clave-publica', 'stg-aplicacion', '${prefijo(publica)}', '${hash(publica)}', 'publica', 'activa', '${ahora}');
INSERT INTO permisos_clave SELECT c.id, s.id FROM (SELECT 'stg-clave-privada' AS id UNION ALL SELECT 'stg-clave-publica') c
  CROSS JOIN servicios s;
INSERT INTO dominios_clave VALUES ${origenes.map((o) => `('stg-clave-publica', '${o}')`).join(', ')};
`;
mkdirSync(ruta('.wrangler/tmp'), { recursive: true });
const archivoSql = ruta('.wrangler/tmp/semilla-staging.sql');
writeFileSync(archivoSql, sql);
execSync(`npx wrangler d1 execute maninhood-registro-staging --env staging --remote --yes --file "${archivoSql}"`, {
  cwd: ruta('.'),
  stdio: 'inherit',
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});

writeFileSync(
  ruta('.claves-staging.txt'),
  `# Claves de STAGING (secretas, ignoradas por Git). Generadas ${ahora}\nPRIVADA=${privada}\nPUBLICA=${publica}\nORIGENES=${origenes.join(',')}\n`,
);
console.warn(`Staging listo. Clave pública (widgets): ${publica}\nLa privada está en aplicaciones/api/.claves-staging.txt`);

// Prepara el entorno LOCAL: secreto en .dev.vars, migraciones D1, una aplicación de
// desarrollo con dos claves y el fixture de efemérides en KV. Nunca toca Cloudflare:
// todos los comandos de Wrangler llevan --local. Uso: npm run semilla
import { createHmac, randomBytes } from 'node:crypto';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const ruta = (relativa: string) => new URL(relativa, raiz).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const wrangler = (args: string) => execSync(`npx wrangler ${args}`, { cwd: ruta('.'), stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });

// 1. Secreto HMAC local (aleatorio, solo en .dev.vars, que Git ignora).
const devVars = ruta('.dev.vars');
if (!existsSync(devVars)) writeFileSync(devVars, `SECRETO_CLAVES=${randomBytes(32).toString('hex')}\n`);
const secreto = /^SECRETO_CLAVES=(.+)$/m.exec(readFileSync(devVars, 'utf8'))?.[1]?.trim();
if (!secreto) throw new Error('.dev.vars no contiene SECRETO_CLAVES');

// 2. Esquema D1 local.
wrangler('d1 migrations apply REGISTRO_D1 --local');

// 3. Aplicación de desarrollo con una clave privada y otra pública (origen del portal local).
const clave = (prefijo: string, bytes: number) => prefijo + randomBytes(bytes).toString('base64url');
const privada = clave('mhhub_live_', 32);
const publica = clave('mhhub_pub_', 24);
const hash = (valor: string) => createHmac('sha256', secreto).update(valor).digest('hex');
// Tipo + 8 caracteres, medido desde el prefijo fijo (el sufijo puede contener «_»).
const prefijo = (valor: string) => valor.slice(0, (valor.startsWith('mhhub_live_') ? 11 : 10) + 8);
const ahora = new Date().toISOString();
const origenes = ['http://localhost:4200', 'http://127.0.0.1:8080'];
const sql = `
DELETE FROM permisos_clave WHERE clave_id IN ('dev-clave-privada', 'dev-clave-publica');
DELETE FROM dominios_clave WHERE clave_id IN ('dev-clave-privada', 'dev-clave-publica');
DELETE FROM claves_api WHERE id IN ('dev-clave-privada', 'dev-clave-publica');
INSERT OR REPLACE INTO usuarios VALUES ('dev-usuario', 'desarrollo@localhost', 'activo', 'administrador', '${ahora}');
INSERT OR REPLACE INTO aplicaciones VALUES ('dev-aplicacion', 'dev-usuario', 'Aplicación de desarrollo', 'activa', 'beta', '${ahora}');
INSERT INTO claves_api (id, aplicacion_id, prefijo_visible, hash, tipo, estado, creada_en) VALUES
  ('dev-clave-privada', 'dev-aplicacion', '${prefijo(privada)}', '${hash(privada)}', 'privada', 'activa', '${ahora}'),
  ('dev-clave-publica', 'dev-aplicacion', '${prefijo(publica)}', '${hash(publica)}', 'publica', 'activa', '${ahora}');
INSERT INTO permisos_clave SELECT c.id, s.id FROM (SELECT 'dev-clave-privada' AS id UNION ALL SELECT 'dev-clave-publica') c
  CROSS JOIN servicios s;
INSERT INTO dominios_clave VALUES ${origenes.map((o) => `('dev-clave-publica', '${o}')`).join(', ')};
-- Solo en local: los servicios pendientes se activan para servir fixtures.
UPDATE servicios SET estado = 'activo' WHERE estado = 'pendiente';
`;
mkdirSync(ruta('.wrangler/tmp'), { recursive: true });
const archivoSql = ruta('.wrangler/tmp/semilla-local.sql');
writeFileSync(archivoSql, sql);
wrangler(`d1 execute REGISTRO_D1 --local --file "${archivoSql}"`);

// 4. Fixtures (datos ficticios, marcados con esFixture). Las divisas también las puede
// publicar el recolector local con su adaptador simulado.
const fixtures = {
  'datos:1:efemerides:07-22': 'efemerides/fixture-07-22.json',
  'datos:1:divisas:internacional': 'divisas/fixture-internacional.json',
};
for (const [claveKv, archivo] of Object.entries(fixtures)) {
  wrangler(`kv key put ${claveKv} --binding DATOS_KV --local --path "${ruta(`../../pruebas/fixtures/${archivo}`)}"`);
}

console.warn(`
Entorno local listo. Estas claves solo existen en tu D1 local y no se volverán a mostrar:
  Privada (backend):  ${privada}
  Pública (widgets):  ${publica}   orígenes: ${origenes.join(', ')}

Prueba:  npm run dev   y en otra terminal:
  curl.exe -H "X-API-Key: ${privada}" "http://127.0.0.1:8787/v1/hora?zonas=America/Havana,Europe/Madrid"
`);

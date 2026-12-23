// Crea (o renueva) UNA aplicación de prueba en la D1 REMOTA de staging con una clave
// privada y otra pública. Reutiliza el esquema de claves de la semilla local, pero:
//  - el secreto HMAC sale de .dev.vars.staging (el mismo valor que se subió con
//    `wrangler secret put SECRETO_CLAVES --env staging`; Git lo ignora),
//  - las claves se guardan SOLO en .claves-staging.txt (Git lo ignora) y no se imprimen,
//    salvo la pública, que es visible por diseño.
// No activa servicios pendientes ni carga fixtures: staging sirve solo lo que ya está activo.
// Uso: npm run semilla:staging | npm run semilla:produccion (misma lógica con --produccion:
// .dev.vars.produccion, D1 de producción, prefijo «prd-», origen hub.manin-hood.com, .claves-produccion.txt).
import { createHmac, randomBytes } from 'node:crypto';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const ruta = (relativa: string) => new URL(relativa, raiz).pathname.replace(/^\/([A-Za-z]:)/, '$1');

const produccion = process.argv.includes('--produccion');
const entorno = produccion ? 'produccion' : 'staging';
const id = produccion ? 'prd' : 'stg';
const archivoSecreto = ruta(`.dev.vars.${entorno}`);
if (!existsSync(archivoSecreto)) throw new Error(`Falta .dev.vars.${entorno} con SECRETO_CLAVES (el mismo valor subido a ${entorno}).`);
const secreto = /^SECRETO_CLAVES=(.+)$/m.exec(readFileSync(archivoSecreto, 'utf8'))?.[1]?.trim();
if (!secreto) throw new Error(`.dev.vars.${entorno} no contiene SECRETO_CLAVES`);

const clave = (prefijo: string, bytes: number) => prefijo + randomBytes(bytes).toString('base64url');
const privada = clave('mhhub_live_', 32);
const publica = clave('mhhub_pub_', 24);
const hash = (valor: string) => createHmac('sha256', secreto).update(valor).digest('hex');
const prefijo = (valor: string) => valor.slice(0, (valor.startsWith('mhhub_live_') ? 11 : 10) + 8);
const ahora = new Date().toISOString();
const origenes = produccion ? ['https://hub.manin-hood.com'] : ['https://staging.maninhood-api-hub.pages.dev', 'https://maninhood-api-hub.pages.dev', 'http://localhost:4200'];

const sql = `
DELETE FROM permisos_clave WHERE clave_id IN ('${id}-clave-privada', '${id}-clave-publica');
DELETE FROM dominios_clave WHERE clave_id IN ('${id}-clave-privada', '${id}-clave-publica');
DELETE FROM claves_api WHERE id IN ('${id}-clave-privada', '${id}-clave-publica');
INSERT OR REPLACE INTO usuarios VALUES ('${id}-usuario', '${entorno}@maninhood.invalid', 'activo', 'administrador', '${ahora}');
INSERT OR REPLACE INTO aplicaciones VALUES ('${id}-aplicacion', '${id}-usuario', 'Portal ManinHood API Hub (${entorno})', 'activa', '${produccion ? 'propio' : 'beta'}', '${ahora}');
INSERT INTO claves_api (id, aplicacion_id, prefijo_visible, hash, tipo, estado, creada_en) VALUES
  ('${id}-clave-privada', '${id}-aplicacion', '${prefijo(privada)}', '${hash(privada)}', 'privada', 'activa', '${ahora}'),
  ('${id}-clave-publica', '${id}-aplicacion', '${prefijo(publica)}', '${hash(publica)}', 'publica', 'activa', '${ahora}');
INSERT INTO permisos_clave SELECT c.id, s.id FROM (SELECT '${id}-clave-privada' AS id UNION ALL SELECT '${id}-clave-publica') c
  CROSS JOIN servicios s;
INSERT INTO dominios_clave VALUES ${origenes.map((o) => `('${id}-clave-publica', '${o}')`).join(', ')};
`;
mkdirSync(ruta('.wrangler/tmp'), { recursive: true });
const archivoSql = ruta(`.wrangler/tmp/semilla-${entorno}.sql`);
writeFileSync(archivoSql, sql);
execSync(`npx wrangler d1 execute maninhood-registro-${entorno} --env ${entorno} --remote --yes --file "${archivoSql}"`, {
  cwd: ruta('.'),
  stdio: 'inherit',
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});

writeFileSync(
  ruta(`.claves-${entorno}.txt`),
  `# Claves de ${entorno.toUpperCase()} (secretas, ignoradas por Git). Generadas ${ahora}\nPRIVADA=${privada}\nPUBLICA=${publica}\nORIGENES=${origenes.join(',')}\n`,
);
console.warn(`${entorno} listo. Clave pública (widgets): ${publica}\nLa privada está en aplicaciones/api/.claves-${entorno}.txt`);

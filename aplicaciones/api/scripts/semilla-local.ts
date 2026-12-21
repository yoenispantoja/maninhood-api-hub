// Prepara el entorno LOCAL: secretos en .dev.vars, migraciones D1, una aplicación de
// desarrollo con dos claves, los DATOS REALES de staging (solo lectura, ver sincronizar-datos.ts) y el
// manifiesto del catálogo en KV. Las escrituras son siempre locales (--local); de Cloudflare solo se
// lee, y si no hay conexión el entorno queda listo igualmente, sin datos. Uso: npm run semilla
import { createHmac, randomBytes } from 'node:crypto';
import { execSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { sincronizar } from './sincronizar-datos.ts';
import { CLAVE_MANIFIESTO, entradaCatalogo, esquemaFichaServicio, type ManifiestoCatalogo } from '../../../paquetes/contratos/src/index.ts';

const raiz = new URL('..', import.meta.url);
const ruta = (relativa: string) => new URL(relativa, raiz).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const wrangler = (args: string) => execSync(`npx wrangler ${args}`, { cwd: ruta('.'), stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });

// 1. Secreto HMAC local (aleatorio, solo en .dev.vars, que Git ignora).
// SECRETO_ADMIN (token del panel /admin) y SECRETO_INTERNO (API ↔ recolectores) se
// añaden si faltan; el interno se copia al .dev.vars del recolector.
const devVars = ruta('.dev.vars');
if (!existsSync(devVars)) writeFileSync(devVars, '');
const leerVar = (nombre: string) => new RegExp(`^${nombre}=(.+)$`, 'm').exec(readFileSync(devVars, 'utf8'))?.[1]?.trim();
let adminNuevo = false;
for (const nombre of ['SECRETO_CLAVES', 'SECRETO_ADMIN', 'SECRETO_INTERNO', 'SECRETO_INGESTA_ZONADESTRIKE']) {
  if (leerVar(nombre)) continue;
  appendFileSync(devVars, `${nombre}=${randomBytes(32).toString('hex')}\n`);
  if (nombre === 'SECRETO_ADMIN') adminNuevo = true;
}
const secreto = leerVar('SECRETO_CLAVES');
if (!secreto) throw new Error('.dev.vars no contiene SECRETO_CLAVES');
writeFileSync(ruta('../recolectores/.dev.vars'), `SECRETO_INTERNO=${leerVar('SECRETO_INTERNO')}\n`);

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
const origenes = ['http://localhost:4200', 'http://127.0.0.1:4200', 'http://127.0.0.1:8080'];
// --conservar-claves: no regenera las claves de desarrollo (útil para aplicar solo
// migraciones y datos del motor sin invalidar las claves que ya usas). Sí concede
// permiso a las claves existentes sobre los servicios nuevos.
const conservarClaves = process.argv.includes('--conservar-claves');
const sqlClaves = conservarClaves
  ? `INSERT OR IGNORE INTO permisos_clave SELECT c.id, s.id FROM claves_api c CROSS JOIN servicios s WHERE c.id IN ('dev-clave-privada', 'dev-clave-publica');\n`
  : `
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
`;
const sql = `${sqlClaves}
-- Fuentes de EJEMPLO de los colectores (host reservado .test, solo MODO local). Quedan PAUSADAS: los datos
-- locales son los reales copiados de staging y un colector local no debe pisarlos con titulares inventados.
-- Fuentes de EJEMPLO de los colectores de servicios.
INSERT OR REPLACE INTO fuentes_servicio (id, servicio_id, rol, nombre, url, url_sitio, url_terminos, formato, licencia, atribucion, notas_terminos, estado, es_ejemplo, actualizado_en) VALUES
  ('ejemplo-tiempo', 'tiempo', 'principal', 'Ejemplo tiempo (fixture)', 'https://fixtures.maninhood.test/tiempo/compact', 'https://fixtures.maninhood.test/', NULL, 'json', 'Fixture', 'Datos de ejemplo', 'Fixture local: pronóstico sintético.', 'pausado', 1, '${ahora}'),
  ('ejemplo-efemerides-es', 'efemerides', 'principal', 'Ejemplo efemérides es (fixture)', 'https://fixtures.maninhood.test/efemerides/es', 'https://fixtures.maninhood.test/', NULL, 'json', 'Fixture', 'Datos de ejemplo', 'Fixture local: acontecimientos inventados.', 'pausado', 1, '${ahora}'),
  ('ejemplo-efemerides-en', 'efemerides', 'cotejo', 'Ejemplo efemérides en (fixture)', 'https://fixtures.maninhood.test/efemerides/en', 'https://fixtures.maninhood.test/', NULL, 'json', 'Fixture', 'Datos de ejemplo', 'Fixture local: cotejo inventado.', 'pausado', 1, '${ahora}');
-- Las fuentes REALES también se pausan en local: los datos llegan de staging y así no se llama dos veces a los
-- proveedores. Para probar un colector contra un proveedor, reanuda esa fuente desde /admin.
UPDATE fuentes_servicio SET estado = 'pausado' WHERE es_ejemplo = 0 AND estado = 'aprobado';
UPDATE fuentes_noticias SET estado = 'pausado' WHERE es_ejemplo = 0 AND estado = 'aprobado';

-- Fuentes de EJEMPLO servidas desde pruebas/fixtures (host reservado .test; titulares
-- inventados). Solo funcionan en MODO local y marcan la edición como datos de prueba.
INSERT OR REPLACE INTO fuentes_noticias (id, nombre, editor, url_feed, url_sitio, url_terminos, formato, idioma, categorias_json,
  etiquetas_json, uso_permitido, permite_imagen, frecuencia_minutos, notas_terminos, estado, es_ejemplo, actualizado_en) VALUES
  ('ejemplo-cuba', 'Ejemplo Cuba (fixture)', 'Fixture local', 'https://fixtures.maninhood.test/cuba.xml', 'https://ejemplo-cuba.maninhood.test/', NULL,
   'auto', 'es', '["cuba"]', '[]', 'titular_enlace_resumen', 1, 60, 'Fixture de pruebas: titulares inventados.', 'pausado', 1, '${ahora}'),
  ('ejemplo-deportes', 'Ejemplo Deportes (fixture)', 'Fixture local', 'https://fixtures.maninhood.test/deportes.xml', 'https://ejemplo-deportes.maninhood.test/', NULL,
   'atom', 'es', '["deportes"]', '[]', 'titular_enlace_resumen', 0, 60, 'Fixture de pruebas: titulares inventados.', 'pausado', 1, '${ahora}'),
  ('ejemplo-json', 'Ejemplo JSON Feed (fixture)', 'Fixture local', 'https://fixtures.maninhood.test/feed.json', 'https://ejemplo-json.maninhood.test/', NULL,
   'jsonfeed', 'es', '[]', '[]', 'titular_enlace', 0, 60, 'Fixture de pruebas: titulares inventados.', 'pausado', 1, '${ahora}');
`;
mkdirSync(ruta('.wrangler/tmp'), { recursive: true });
const archivoSql = ruta('.wrangler/tmp/semilla-local.sql');
writeFileSync(archivoSql, sql);
wrangler(`d1 execute REGISTRO_D1 --local --file "${archivoSql}"`);

// La clave PÚBLICA de desarrollo la lee el portal local (widgets y consola) de un archivo ignorado
// por Git; la privada nunca sale de la terminal.
if (!conservarClaves) writeFileSync(ruta('../portal/public/clave-publica.json'), `${JSON.stringify({ clavePublica: publica })}\n`);

// 4. Datos reales: copia de solo lectura desde staging (un listado y una lectura por lotes). Si no hay
// conexión, los servicios quedan publicados pero sin instantáneas (503 honesto), nunca con datos inventados.
if (!(await sincronizar())) {
  wrangler(`d1 execute REGISTRO_D1 --local --command "UPDATE fichas_servicio SET ciclo = 'publicado' WHERE id IN ('efemerides', 'divisas', 'noticias', 'tiempo'); UPDATE fichas_servicio SET visibilidad = 'visible' WHERE id IN ('noticias', 'tiempo');"`);
}

// 5. Manifiesto del catálogo (lo que leen /catalogo y /openapi.json), desde las fichas de D1.
const salida = execSync('npx wrangler d1 execute REGISTRO_D1 --local --json --command "SELECT * FROM fichas_servicio"', {
  cwd: ruta('.'),
  env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
}).toString();
const filas = (JSON.parse(salida) as { results: Record<string, unknown>[] }[])[0]?.results ?? [];
const manifiesto: ManifiestoCatalogo = {
  version: 1,
  generadoEn: new Date().toISOString(),
  servicios: filas.flatMap((f) => {
    const ficha = esquemaFichaServicio.parse({
      id: f['id'], nombre: f['nombre'], dominio: f['dominio'], descripcion: f['descripcion'], contrato: f['contrato'],
      filtros: JSON.parse(String(f['filtros_json'])), origen: f['origen'], fuente: JSON.parse(String(f['fuente_json'])),
      frescura: JSON.parse(String(f['frescura_json'])), ciclo: f['ciclo'], visibilidad: f['visibilidad'], widget: f['widget'] === 1,
      datosDePrueba: f['datos_prueba'] === 1, unidades: f['unidades'], actualizadoEn: f['actualizado_en'],
    });
    return entradaCatalogo(ficha) ?? [];
  }),
};
const archivoManifiesto = ruta('.wrangler/tmp/manifiesto.json');
writeFileSync(archivoManifiesto, JSON.stringify(manifiesto));
wrangler(`kv key put ${CLAVE_MANIFIESTO} --binding DATOS_KV --local --path "${archivoManifiesto}"`);

console.warn(`
Entorno local listo.${conservarClaves ? ' Claves de desarrollo conservadas.' : `
Estas claves solo existen en tu D1 local y no se volverán a mostrar:
  Privada (backend):  ${privada}
  Pública (widgets):  ${publica}   orígenes: ${origenes.join(', ')}`}

${adminNuevo ? `Token del panel /admin (SECRETO_ADMIN, guardado en aplicaciones/api/.dev.vars):\n  ${leerVar('SECRETO_ADMIN')}\n` : 'Token del panel /admin: el SECRETO_ADMIN que ya tenías en aplicaciones/api/.dev.vars.\n'}
Reinicia npm run dev y npm run dev:recolectores para que lean los secretos nuevos.

Prueba:  npm run dev   y en otra terminal:
  curl.exe -H "X-API-Key: <clave privada>" "http://127.0.0.1:8787/v1/noticias?categoria=deportes"
`);

// Build del portal para staging (Cloudflare Pages). Compila los widgets con la URL de la
// API de staging en un archivo aparte (dist/v1.staging.js) para no contaminar el bundle
// local, y luego el portal con la configuración `staging`. Salida: aplicaciones/portal/dist/portal/browser (se comprueba que no contenga rastros locales).
// URL de la API: MH_URL_API (por defecto, la de staging de configuracion.staging.ts).
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('../../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const fuente = readFileSync(new URL('../src/app/nucleo/configuracion.staging.ts', import.meta.url), 'utf8');
const urlApi = process.env['MH_URL_API'] ?? /URL_API = '([^']+)'/.exec(fuente)?.[1];
const clavePublica = /CLAVE_PUBLICA_PORTAL: string \| null = '(mhhub_pub_[^']+)'/.exec(fuente)?.[1];
if (!clavePublica) throw new Error('Falta la clave pública del portal en configuracion.staging.ts.');
if (!urlApi) throw new Error('No se pudo determinar la URL de la API de staging.');

const salida = `${raiz}aplicaciones/widgets/dist/v1.staging.js`;
const entorno = { ...process.env, MH_URL_API: urlApi, MH_SALIDA: salida, MH_WIDGETS: salida };
execSync('npm run build --workspace aplicaciones/widgets', { cwd: raiz, stdio: 'inherit', env: entorno });
execSync('node scripts/preparar-recursos.ts && npx ng build -c staging', { cwd: `${raiz}aplicaciones/portal`, stdio: 'inherit', env: entorno });
// La clave pública del portal también la lee el ejemplo en HTML plano (public/ejemplos).
writeFileSync(`${raiz}aplicaciones/portal/dist/portal/browser/clave-publica.json`, `${JSON.stringify({ clavePublica })}\n`);
// El build publicable no puede delatar una máquina de desarrollo (localhost, 127.0.0.1, «npm run»).
execSync(`node scripts/comprobar-sin-local.ts "${raiz}aplicaciones/portal/dist/portal/browser"`, { cwd: `${raiz}aplicaciones/portal`, stdio: 'inherit' });

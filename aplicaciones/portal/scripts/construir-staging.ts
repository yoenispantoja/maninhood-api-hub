// Build del portal para staging o producción (Cloudflare Pages); producción con el argumento «produccion». Compila los widgets con la URL de la
// API de staging en un archivo aparte (dist/v1.staging.js) para no contaminar el bundle
// local, y luego el portal con la configuración `staging`. Salida: aplicaciones/portal/dist/portal/browser (se comprueba que no contenga rastros locales).
// URL de la API: MH_URL_API (por defecto, la de staging de configuracion.staging.ts).
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('../../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const entorno = process.argv.includes('produccion') ? 'produccion' : 'staging';
const fuente = readFileSync(new URL(`../src/app/nucleo/configuracion.${entorno}.ts`, import.meta.url), 'utf8');
const urlApi = process.env['MH_URL_API'] ?? /URL_API = '([^']+)'/.exec(fuente)?.[1];
const clavePublica = /CLAVE_PUBLICA_PORTAL: string \| null = '(mhhub_pub_[^']+)'/.exec(fuente)?.[1];
if (!clavePublica) throw new Error(`Falta la clave pública del portal en configuracion.${entorno}.ts.`);
if (!urlApi) throw new Error(`No se pudo determinar la URL de la API de ${entorno}.`);

const salida = `${raiz}aplicaciones/widgets/dist/v1.${entorno}.js`;
const variables = { ...process.env, MH_URL_API: urlApi, MH_SALIDA: salida, MH_WIDGETS: salida };
execSync('npm run build --workspace aplicaciones/widgets', { cwd: raiz, stdio: 'inherit', env: variables });
execSync(`node scripts/preparar-recursos.ts && npx ng build -c ${entorno}`, { cwd: `${raiz}aplicaciones/portal`, stdio: 'inherit', env: variables });
// La clave pública del portal también la lee el ejemplo en HTML plano (public/ejemplos).
writeFileSync(`${raiz}aplicaciones/portal/dist/portal/browser/clave-publica.json`, `${JSON.stringify({ clavePublica })}\n`);
// En producción, la dirección pages.dev del proyecto lleva al dominio propio (la clave pública solo admite ese origen).
if (entorno === 'produccion') {
  const indice = `${raiz}aplicaciones/portal/dist/portal/browser/index.html`;
  const salto = "<script>if(location.hostname==='maninhood-api-hub.pages.dev')location.replace('https://hub.manin-hood.com'+location.pathname+location.search+location.hash)</script>";
  writeFileSync(indice, readFileSync(indice, 'utf8').replace('<head>', `<head>${salto}`));
}
// Copias de index.html con su vista previa para compartir (widgets.html, servicios.html…).
execSync(`node scripts/metadatos-compartir.ts "${raiz}aplicaciones/portal/dist/portal/browser"`, { cwd: `${raiz}aplicaciones/portal`, stdio: 'inherit' });
// El build publicable no puede delatar una máquina de desarrollo (localhost, 127.0.0.1, «npm run»).
execSync(`node scripts/comprobar-sin-local.ts "${raiz}aplicaciones/portal/dist/portal/browser"`, { cwd: `${raiz}aplicaciones/portal`, stdio: 'inherit' });

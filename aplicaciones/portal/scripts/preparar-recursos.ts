// Copia al directorio public/ los recursos que el portal sirve como estáticos:
// el contrato OpenAPI (fuente única en documentacion/), Scalar autohospedado y
// el bundle de widgets. Se ejecuta antes de dev/build/test; las copias están en .gitignore.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const desde = (ruta: string) => new URL(ruta, import.meta.url);
// MH_WIDGETS permite usar un bundle compilado para otro entorno (staging) sin tocar dist/v1.js.
const widgets = process.env['MH_WIDGETS'] ? new URL(`file:///${process.env['MH_WIDGETS'].replace(/\\/g, '/')}`) : desde('../../widgets/dist/v1.js');
if (!existsSync(widgets)) execSync('npm run build --workspace aplicaciones/widgets', { cwd: desde('../../../'), stdio: 'inherit' });

mkdirSync(desde('../public/vendor/scalar/'), { recursive: true });
mkdirSync(desde('../public/widgets/'), { recursive: true });
// El contrato versionado no conoce el entorno: la copia del portal declara como servidor la API
// del propio build (MH_URL_API en staging; la local solo en desarrollo).
// Con MH_URL_API se usa el que publica esa API: solo ella sabe qué servicios están publicados ahora.
const urlApi = process.env['MH_URL_API'];
async function leerContrato(): Promise<Record<string, unknown>> {
  if (!urlApi) return JSON.parse(readFileSync(desde('../../../documentacion/openapi.json'), 'utf8')) as Record<string, unknown>;
  const respuesta = await fetch(`${urlApi}/openapi.json`, { signal: AbortSignal.timeout(20_000) });
  if (!respuesta.ok) throw new Error(`La API no devolvió su contrato OpenAPI (HTTP ${respuesta.status}).`);
  return (await respuesta.json()) as Record<string, unknown>;
}
const contrato = await leerContrato();
contrato['servers'] = [{ url: urlApi ?? 'http://127.0.0.1:8787', description: 'API de ManinHood API Hub.' }];
writeFileSync(desde('../public/openapi.json'), `${JSON.stringify(contrato, null, 2)}\n`);
copyFileSync(desde('../../../node_modules/@scalar/api-reference/dist/browser/standalone.js'), desde('../public/vendor/scalar/standalone.js'));
copyFileSync(widgets, desde('../public/widgets/v1.js'));

// Copia al directorio public/ los recursos que el portal sirve como estáticos:
// el contrato OpenAPI (fuente única en documentacion/), Scalar autohospedado y
// el bundle de widgets. Se ejecuta antes de dev/build/test; las copias están en .gitignore.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';

const desde = (ruta: string) => new URL(ruta, import.meta.url);
// MH_WIDGETS permite usar un bundle compilado para otro entorno (staging) sin tocar dist/v1.js.
const widgets = process.env['MH_WIDGETS'] ? new URL(`file:///${process.env['MH_WIDGETS'].replace(/\\/g, '/')}`) : desde('../../widgets/dist/v1.js');
if (!existsSync(widgets)) execSync('npm run build --workspace aplicaciones/widgets', { cwd: desde('../../../'), stdio: 'inherit' });

mkdirSync(desde('../public/vendor/scalar/'), { recursive: true });
mkdirSync(desde('../public/widgets/'), { recursive: true });
copyFileSync(desde('../../../documentacion/openapi.json'), desde('../public/openapi.json'));
copyFileSync(desde('../../../node_modules/@scalar/api-reference/dist/browser/standalone.js'), desde('../public/vendor/scalar/standalone.js'));
copyFileSync(widgets, desde('../public/widgets/v1.js'));

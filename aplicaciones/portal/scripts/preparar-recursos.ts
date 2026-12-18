// Copia al directorio public/ los recursos que el portal sirve como estáticos:
// el contrato OpenAPI (fuente única en documentacion/) y Scalar autohospedado.
// Se ejecuta antes de dev/build/test; las copias están en .gitignore.
import { copyFileSync, mkdirSync } from 'node:fs';

const desde = (ruta: string) => new URL(ruta, import.meta.url);
mkdirSync(desde('../public/vendor/scalar/'), { recursive: true });
copyFileSync(desde('../../../documentacion/openapi.json'), desde('../public/openapi.json'));
copyFileSync(desde('../../../node_modules/@scalar/api-reference/dist/browser/standalone.js'), desde('../public/vendor/scalar/standalone.js'));

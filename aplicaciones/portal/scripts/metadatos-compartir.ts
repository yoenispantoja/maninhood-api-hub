// Genera una copia de index.html por página principal con su título, descripción y URL para
// la vista previa al compartir (los rastreadores de redes no ejecutan el JS de Angular).
// Cloudflare Pages sirve /widgets desde widgets.html antes que la regla SPA de _redirects.
// Uso: node scripts/metadatos-compartir.ts <carpeta del build>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const carpeta = process.argv[2];
if (!carpeta) throw new Error('Falta la carpeta del build.');
const base = readFileSync(join(carpeta, 'index.html'), 'utf8');
const dominio = 'https://hub.manin-hood.com';

const paginas: { ruta: string; titulo: string; descripcion: string }[] = [
  { ruta: 'widgets', titulo: 'Galería de widgets', descripcion: 'Widgets en vivo para tu web: tasas de cambio, apagones, noticias, béisbol cubano, tiempo y más. Elige, personaliza y copia una sola línea.' },
  { ruta: 'servicios', titulo: 'Servicios', descripcion: 'Catálogo de APIs REST con datos de Cuba y del mundo, con su fuente y frescura en cada respuesta.' },
  { ruta: 'documentacion', titulo: 'Documentación', descripcion: 'Guía en español para integrar las APIs: autenticación, cuotas, errores y ejemplos listos para copiar.' },
  { ruta: 'consola', titulo: 'Consola', descripcion: 'Prueba las APIs desde el navegador y mira la respuesta real al momento.' },
  { ruta: 'fuentes', titulo: 'Fuentes de datos', descripcion: 'De dónde salen los datos de ManinHood API Hub y cómo se citan.' },
];

const escapar = (texto: string) => texto.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const reemplazar = (html: string, patron: RegExp, valor: string) => {
  if (!patron.test(html)) throw new Error(`No se encontró ${patron} en index.html.`);
  return html.replace(patron, valor);
};

for (const { ruta, titulo, descripcion } of paginas) {
  const url = `${dominio}/${ruta}`;
  const tituloCompleto = escapar(`${titulo} · ManinHood API Hub`);
  const desc = escapar(descripcion);
  let html = base;
  html = reemplazar(html, /<title>[^<]*<\/title>/, `<title>${tituloCompleto}</title>`);
  html = reemplazar(html, /(<meta name="description" content=")[^"]*/, `$1${desc}`);
  html = reemplazar(html, /(<link rel="canonical" href=")[^"]*/, `$1${url}`);
  html = reemplazar(html, /(<meta property="og:url" content=")[^"]*/, `$1${url}`);
  html = reemplazar(html, /(<meta property="og:title" content=")[^"]*/, `$1${tituloCompleto}`);
  html = reemplazar(html, /(<meta property="og:description" content=")[^"]*/, `$1${desc}`);
  html = reemplazar(html, /(<meta name="twitter:title" content=")[^"]*/, `$1${tituloCompleto}`);
  html = reemplazar(html, /(<meta name="twitter:description" content=")[^"]*/, `$1${desc}`);
  writeFileSync(join(carpeta, `${ruta}.html`), html);
}
console.warn(`Metadatos para compartir: ${paginas.length} páginas.`);

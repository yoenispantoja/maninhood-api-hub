import type { Operacion } from '../nucleo/contrato';
import { URL_API } from '../nucleo/configuracion';

/** Parámetros de paginación y forma: no aportan a un primer ejemplo. */
const PARAMETROS_DE_FORMA = new Set(['campos', 'cantidad', 'pagina']);

/**
 * Consultas que devuelven datos hoy, una por servicio. Fijas donde el ejemplo del contrato
 * no basta (p. ej. el día de las efemérides es el de hoy; el tiempo usa el id de ciudad
 * del catálogo). Un servicio nuevo sin entrada aquí usa los ejemplos del contrato.
 */
export function consultasDeHoy(hoy: Date = new Date()): Record<string, string> {
  return {
    hora: 'zonas=America/Havana,Europe/Madrid',
    divisas: '',
    efemerides: `dia=${hoy.getDate()}&mes=${hoy.getMonth() + 1}&cantidad=5`,
    noticias: 'cantidad=5',
    tiempo: 'ciudadId=la-habana-cu',
    apagones: '',
    marcadores: '',
    'beisbol-cubano': '',
    'noticias-deportes': 'deporte=beisbol&cantidad=5',
    horoscopo: 'signo=cancer',
    paises: 'codigo=CU',
    ciudades: 'pais=CU&q=Habana',
    'codigos-postales': 'pais=ES&codigo=28',
  };
}

/** Variantes que merecen un botón en la consola (p. ej. los mercados de divisas). */
export function variantesDeConsulta(slug: string): { texto: string; consulta: string }[] {
  return slug === 'divisas'
    ? [
        { texto: 'Todas las tasas del día', consulta: '' },
        { texto: 'Solo oficiales (BCC)', consulta: 'mercado=oficial-cuba' },
        { texto: 'Solo informales (CiberCuba)', consulta: 'mercado=informal-cuba' },
      ]
    : [];
}

/**
 * Consulta de ejemplo: la de `consultasDeHoy` y, si el servicio no está allí, los obligatorios y, si no hay, un único filtro con ejemplo.
 * Combinar todos los ejemplos del contrato suele dar filtros incompatibles entre sí
 * (p. ej. codigo=CU con continente=SA) y una respuesta vacía.
 */
export function consultaEjemplo(operacion: Operacion, hoy?: Date): string {
  const deHoy = consultasDeHoy(hoy)[operacion.slug];
  if (deHoy !== undefined) return deHoy;
  const conValor = (p: Operacion['parameters'][number]) => [p.name, p.schema.example ?? (p.name === 'dia' ? '22' : p.name === 'mes' ? '7' : '1')];
  const obligatorios = operacion.parameters.filter((p) => p.required);
  const elegidos = obligatorios.length > 0 ? obligatorios : operacion.parameters.filter((p) => p.schema.example && !PARAMETROS_DE_FORMA.has(p.name)).slice(0, 1);
  return new URLSearchParams(elegidos.map(conValor)).toString();
}

/** Fragmentos por lenguaje. Las claves son marcadores: nunca se insertan claves reales. */
export function fragmentos(operacion: Operacion): { titulo: string; codigo: string }[] {
  const consulta = consultaEjemplo(operacion);
  const url = `${URL_API}${operacion.ruta}${consulta ? `?${consulta}` : ''}`;
  return [
    { titulo: 'curl (servidor, clave privada)', codigo: `curl '${url}' \\\n  -H "X-API-Key: \${MH_CLAVE_API}"` },
    {
      titulo: 'JavaScript en navegador (clave pública)',
      codigo: `// La clave pública es visible: restringe servicio, cuota y origen en tu cuenta.
const respuesta = await fetch('${url}', {
  headers: { 'X-API-Key': clavePublica },
});
if (!respuesta.ok) throw new Error('No se pudo consultar ${operacion.slug}');
const { datos, metadatos } = await respuesta.json();`,
    },
    {
      titulo: 'Angular (clave pública)',
      codigo: `// Nunca pongas la clave privada en environment.ts.
private readonly http = inject(HttpClient);

consultar() {
  return this.http.get('${url}', {
    headers: { 'X-API-Key': environment.clavePublicaManinHood },
  });
}`,
    },
    {
      titulo: 'Python (servidor, clave privada)',
      codigo: `import os, requests

r = requests.get('${url}',
                 headers={'X-API-Key': os.environ['MH_CLAVE_API']}, timeout=10)
r.raise_for_status()
datos = r.json()['datos']`,
    },
    {
      titulo: 'PHP / Laravel (servidor, clave privada)',
      codigo: `$respuesta = Http::withHeaders(['X-API-Key' => config('services.maninhood.clave')])
    ->timeout(10)
    ->get('${url}');

$datos = $respuesta->throw()->json('datos');`,
    },
  ];
}

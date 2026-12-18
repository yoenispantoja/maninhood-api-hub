import type { Operacion } from '../nucleo/contrato';
import { URL_API } from '../nucleo/configuracion';

/** Consulta de ejemplo a partir de los ejemplos y parámetros obligatorios del contrato. */
export function consultaEjemplo(operacion: Operacion): string {
  const pares = operacion.parameters
    .filter((p) => p.required || p.schema.example)
    .map((p) => [p.name, p.schema.example ?? (p.name === 'dia' ? '22' : p.name === 'mes' ? '7' : '1')]);
  return new URLSearchParams(pares).toString();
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

import { z } from 'zod';
import { enteroTexto, listaCsv } from '../comunes.ts';

/**
 * /v1/paises: ficha de cada país (ISO 3166-1), calculada localmente desde un
 * catálogo compilado con la API (GeoNames + CLDR). Sin proveedor ni recolección.
 */

export const MAXIMO_CODIGOS_PAIS = 50;
export const continentesPais = ['AF', 'AN', 'AS', 'EU', 'NA', 'OC', 'SA'] as const;
export const camposPais = [
  'codigo', 'codigoAlfa3', 'nombre', 'capital', 'continente', 'continenteCodigo', 'poblacion', 'superficieKm2',
  'moneda', 'idiomas', 'prefijoTelefonico', 'dominio', 'zonasHorarias', 'bandera',
] as const;

const patronCodigo = /^[A-Za-z]{2}$/;

export const esquemaConsultaPaises = z.strictObject({
  codigo: z
    .string()
    .max(200)
    .transform((texto) => [...new Set(texto.split(',').map((v) => v.trim().toUpperCase()))].sort())
    .pipe(z.array(z.string().regex(patronCodigo)).min(1).max(MAXIMO_CODIGOS_PAIS))
    .optional()
    .meta({ description: `Códigos ISO 3166-1 alfa-2 separados por comas (máximo ${MAXIMO_CODIGOS_PAIS}).`, example: 'CU,ES' }),
  continente: z
    .string()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(continentesPais))
    .optional()
    .meta({ description: 'Código de continente: AF (África), AN (Antártida), AS (Asia), EU (Europa), NA (América del Norte y Central), OC (Oceanía), SA (América del Sur).', example: 'SA' }),
  q: z.string().trim().min(2).max(40).optional().meta({ description: 'Texto contenido en el nombre del país en español (sin importar acentos ni mayúsculas).', example: 'domini' }),
  campos: listaCsv(camposPais, camposPais.length)
    .optional()
    .meta({ description: `Campos a devolver, separados por comas: ${camposPais.join(', ')}. Siempre se incluye codigo.` }),
  cantidad: enteroTexto(1, 50).optional().meta({ description: 'Resultados por página (1–50). Por defecto 50.', example: '20' }),
  pagina: enteroTexto(1, 10).optional().meta({ description: 'Página (1–10). Por defecto 1.', example: '1' }),
});

export const esquemaPais = z.object({
  codigo: z.string().length(2),
  codigoAlfa3: z.string().length(3),
  nombre: z.string(),
  /** Nombre en español si existe; vacío en territorios sin capital. */
  capital: z.string(),
  continente: z.string(),
  continenteCodigo: z.enum(continentesPais),
  poblacion: z.int().min(0),
  superficieKm2: z.number().min(0),
  /** Código ISO 4217; vacío si el territorio no tiene moneda propia. */
  moneda: z.string(),
  idiomas: z.array(z.object({ codigo: z.string(), nombre: z.string() })),
  prefijoTelefonico: z.string(),
  dominio: z.string(),
  zonasHorarias: z.array(z.string()),
  bandera: z.string(),
});
export const esquemaDatosPaises = z.array(esquemaPais.partial().required({ codigo: true }));

import { esquemaConsultaPaises } from '@maninhood/contratos';
import type { z } from 'zod';
import datos from './datos/paises.json' with { type: 'json' };
import type { DefinicionServicio } from './tipos.js';

type ConsultaPaises = z.output<typeof esquemaConsultaPaises>;

// Datos generados por scripts/geo/construir-paises.ts: GeoNames (CC BY 4.0) y nombres en español de CLDR.
interface PaisBase {
  codigo: string;
  codigoAlfa3: string;
  nombre: string;
  capital: string;
  continente: string;
  poblacion: number;
  superficieKm2: number;
  moneda: string;
  idiomas: [string, string][];
  prefijoTelefonico: string;
  dominio: string;
  zonasHorarias: string[];
}
const CONTINENTES: Readonly<Record<string, string>> = datos.continentes;
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Bandera como emoji: cada letra ISO se convierte en su indicador regional Unicode. */
const bandera = (codigo: string) => String.fromCodePoint(...[...codigo].map((l) => 0x1f1a5 + l.charCodeAt(0)));

// Se calcula una vez por aislado del Worker; el orden (por código) hace estables las páginas.
const PAISES = (datos.paises as PaisBase[]).map((p) => ({
  nombreNormalizado: normalizar(p.nombre),
  respuesta: {
    codigo: p.codigo,
    codigoAlfa3: p.codigoAlfa3,
    nombre: p.nombre,
    capital: p.capital,
    continente: CONTINENTES[p.continente] ?? p.continente,
    continenteCodigo: p.continente,
    poblacion: p.poblacion,
    superficieKm2: p.superficieKm2,
    moneda: p.moneda,
    idiomas: p.idiomas.map(([codigo, nombre]) => ({ codigo, nombre })),
    prefijoTelefonico: p.prefijoTelefonico,
    dominio: p.dominio,
    zonasHorarias: p.zonasHorarias,
    bandera: bandera(p.codigo),
  },
}));
const CODIGOS = new Set(PAISES.map((p) => p.respuesta.codigo));

const FUENTES = [
  { nombre: 'GeoNames', enlace: 'https://www.geonames.org/', atribucion: 'Países: GeoNames (CC BY 4.0). Nombres en español: Unicode CLDR.' },
];

export const servicioPaises: DefinicionServicio<ConsultaPaises> = {
  contrato: 'paises',
  camposMinimos: ['codigo'],
  esquemaConsulta: esquemaConsultaPaises,
  async resolver({ codigo, continente, q, cantidad = 50, pagina = 1 }, { reloj }) {
    const texto = q ? normalizar(q) : '';
    const filtrados = PAISES.filter(
      (p) =>
        (!codigo || codigo.includes(p.respuesta.codigo)) &&
        (!continente || p.respuesta.continenteCodigo === continente) &&
        (!texto || p.nombreNormalizado.includes(texto)),
    );
    const desconocidos = (codigo ?? []).filter((c) => !CODIGOS.has(c));
    const ahora = reloj.ahora();
    return {
      datos: filtrados.slice((pagina - 1) * cantidad, pagina * cantidad).map((p) => p.respuesta),
      metadatos: {
        fuentes: FUENTES,
        fechaActualizacion: ahora.toISOString(),
        // Catálogo estático: cambia solo con una nueva versión de la API.
        fechaCaducidad: new Date(ahora.getTime() + 86_400_000).toISOString(),
        desactualizado: false,
        versionDatos: 'catalogo-estatico',
        paginacion: { pagina, cantidad, hayMas: pagina * cantidad < filtrados.length },
        ...(desconocidos.length > 0 && { advertencias: [`Códigos de país no encontrados: ${desconocidos.join(', ')}.`] }),
      },
    };
  },
};

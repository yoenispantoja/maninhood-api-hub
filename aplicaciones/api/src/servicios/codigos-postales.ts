import { esquemaConsultaCodigosPostales } from '@maninhood/contratos';
import type { z } from 'zod';
import { claveInstantanea } from '../almacenamiento/instantaneas-kv.js';
import { normalizar } from './texto.js';
import type { DefinicionServicio } from './tipos.js';

type ConsultaCodigos = z.output<typeof esquemaConsultaCodigosPostales>;

// Fila de GeoNames compilada por scripts/geo/construir-codigos-postales.ts (CC BY 4.0), en KV como
// `datos:1:codigos-postales:{PAIS}:{PREFIJO2}`, ordenada por código y lugar:
// [codigo, lugar, region, subregion, latitud, longitud].
type Fila = readonly [string, string, string, string, number, number];

const FUENTES = [
  { nombre: 'GeoNames', enlace: 'https://www.geonames.org/', atribucion: 'Códigos postales: GeoNames (CC BY 4.0).' },
];

export const servicioCodigosPostales: DefinicionServicio<ConsultaCodigos> = {
  contrato: 'codigos-postales',
  camposMinimos: ['codigo'],
  esquemaConsulta: esquemaConsultaCodigosPostales,
  async resolver({ pais, codigo, q, cantidad = 50, pagina = 1 }, { reloj, instantaneas }, servicio) {
    // Solo se lee la partición del prefijo pedido, después de validar y contar la cuota.
    const bruta = await instantaneas.leer(claveInstantanea(servicio, `${pais}:${codigo.slice(0, 2)}`));
    const filas = Array.isArray(bruta) ? (bruta as readonly Fila[]) : [];
    const texto = q ? normalizar(q) : '';
    const filtradas = filas.filter((f) => f[0].startsWith(codigo) && (!texto || normalizar(f[1]).includes(texto)));
    const ahora = reloj.ahora();
    return {
      datos: filtradas.slice((pagina - 1) * cantidad, pagina * cantidad).map((f) => ({
        pais, codigo: f[0], lugar: f[1], region: f[2], subregion: f[3], latitud: f[4], longitud: f[5],
      })),
      metadatos: {
        fuentes: FUENTES,
        fechaActualizacion: ahora.toISOString(),
        // Catálogo cargado en KV por lote: cambia solo al volver a cargarlo.
        fechaCaducidad: new Date(ahora.getTime() + 86_400_000).toISOString(),
        desactualizado: false,
        versionDatos: 'catalogo-estatico',
        paginacion: { pagina, cantidad, hayMas: pagina * cantidad < filtradas.length },
      },
    };
  },
};

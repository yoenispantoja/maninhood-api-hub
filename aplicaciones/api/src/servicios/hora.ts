import { MAXIMO_ZONAS_HORA, esquemaConsultaHora, esquemaConsultaZonasHora, type HoraZona } from '@maninhood/contratos';
import type { z } from 'zod';
import datos from './datos/zonas-hora.json' with { type: 'json' };
import type { DefinicionServicio, ErrorServicio, ResultadoDatos } from './tipos.js';

type ConsultaHora = z.output<typeof esquemaConsultaHora>;
type ConsultaZonas = z.output<typeof esquemaConsultaZonasHora> & { campos?: undefined };
type Instante = Omit<HoraZona, 'nombre' | 'ciudad' | 'pais'>;

// Datos generados por scripts/geo/construir-zonas.ts: zonas IANA (zone.tab, dominio público)
// con nombre en español (CLDR) y las ciudades más pobladas (GeoNames, CC BY 4.0).
const ZONAS: readonly (readonly [string, string, string])[] = datos.zonas as [string, string, string][];
const CIUDADES: readonly (readonly [string, string, string])[] = datos.ciudades as [string, string, string][];
const PAISES: Readonly<Record<string, string>> = datos.paises;
const ALIAS: Readonly<Record<string, string>> = datos.alias;
const POR_ZONA = new Map(ZONAS.map((z) => [z[0], z]));
const MAXIMO_CIUDADES = 5;

const fuente = (nombre: string, enlace: string, atribucion: string) => ({ nombre, enlace, atribucion });
const FUENTE_IANA = fuente('ManinHood (cálculo local)', 'https://www.iana.org/time-zones', 'Base de datos de zonas horarias IANA incluida en el entorno de ejecución');
const FUENTE_GEONAMES = fuente('GeoNames', 'https://www.geonames.org/', 'Ciudades: GeoNames (CC BY 4.0). Nombres en español: Unicode CLDR.');

function zonaValida(zona: string): boolean {
  try {
    new Intl.DateTimeFormat('es', { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

/** Minúsculas, sin acentos ni signos: «Bogotá», «bogota» y «Bogota_» coinciden. */
const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Índices por nombre normalizado, calculados una vez por aislado del Worker.
const CIUDADES_NORMALIZADAS = CIUDADES.map((c) => normalizar(c[0]));
const ALIAS_NORMALIZADOS = new Map(Object.entries(ALIAS).map(([en, es]) => [normalizar(en), normalizar(es)]));
const ZONAS_NORMALIZADAS = ZONAS.map((z) => [normalizar(z[1]), normalizar(z[0].split('/').at(-1) ?? '')] as const);

interface Coincidencia {
  zona: string;
  ciudad?: string;
}

/** Zonas cuya ciudad coincide con `ciudad`; primero nombre exacto y, si no hay, por prefijo (mín. 3 letras). */
function buscarCiudad(ciudad: string, pais: string | undefined): Coincidencia[] {
  const consulta = normalizar(ciudad);
  const objetivo = ALIAS_NORMALIZADOS.get(consulta) ?? consulta;
  for (const comparar of [(n: string) => n === objetivo, (n: string) => objetivo.length >= 3 && n.startsWith(objetivo)]) {
    const vistas = new Set<string>();
    const encontradas: Coincidencia[] = [];
    const sumar = (zona: string, nombre: string) => {
      if (vistas.has(zona) || encontradas.length >= MAXIMO_CIUDADES) return;
      if (pais && POR_ZONA.get(zona)?.[2] !== pais) return;
      vistas.add(zona);
      encontradas.push({ zona, ciudad: nombre });
    };
    // CIUDADES viene ordenada por población: la más conocida sale primero.
    CIUDADES.forEach((c, i) => comparar(CIUDADES_NORMALIZADAS[i] ?? '') && sumar(c[2], c[0]));
    ZONAS.forEach((z, i) => {
      const [nombre, ultimo] = ZONAS_NORMALIZADAS[i] ?? ['', ''];
      if (comparar(nombre) || comparar(ultimo)) sumar(z[0], z[1]);
    });
    if (encontradas.length > 0) return encontradas;
  }
  return [];
}

type Resolucion = { zonas: Coincidencia[]; advertencias: string[] } | ErrorServicio;
const rechazo = (mensaje: string): ErrorServicio => ({ estado: 422, codigo: 'ZONA_NO_ADMITIDA', mensaje });

/** Zonas pedidas por `zonas`, `ciudad` y `pais`, sin repetir y con tope; todo sin salir del Worker. */
function resolverZonas(consulta: ConsultaHora): Resolucion {
  const { zonas = [], ciudad, pais } = consulta;
  const invalida = zonas.find((zona) => !zonaValida(zona));
  if (invalida) return rechazo(`La zona horaria «${invalida}» no existe.`);
  if (pais && !PAISES[pais]) return rechazo(`El país «${pais}» no tiene zonas horarias en el catálogo.`);
  const lista: Coincidencia[] = zonas.map((zona) => ({ zona }));
  if (ciudad) {
    const encontradas = buscarCiudad(ciudad, pais);
    if (encontradas.length === 0) return rechazo(`No se encontró la ciudad «${ciudad}»${pais ? ` en ${PAISES[pais]}` : ''}. Prueba con /v1/hora/zonas o con una zona IANA.`);
    lista.push(...encontradas);
  } else if (pais) {
    lista.push(...ZONAS.filter((z) => z[2] === pais).map((z) => ({ zona: z[0] })));
  }
  if (lista.length === 0) lista.push({ zona: 'UTC' });
  const unicas = [...new Map(lista.map((c) => [c.zona, c])).values()];
  const advertencias = unicas.length > MAXIMO_ZONAS_HORA ? [`Se devuelven solo las primeras ${MAXIMO_ZONAS_HORA} zonas.`] : [];
  return { zonas: unicas.slice(0, MAXIMO_ZONAS_HORA), advertencias };
}

/** Descompone un instante en la zona dada usando solo Intl (sin dependencias). */
export function horaEnZona(instante: Date, zona: string): Instante {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('es', {
      timeZone: zona,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      weekday: 'long',
      timeZoneName: 'longOffset',
    })
      .formatToParts(instante)
      .map((p) => [p.type, p.value]),
  );
  // longOffset devuelve «GMT-05:00», o solo «GMT» cuando el desplazamiento es cero.
  const desplazamiento = partes['timeZoneName']?.replace('GMT', '') || '+00:00';
  const fecha = `${partes['year']}-${partes['month']}-${partes['day']}`;
  const hora = `${partes['hour']}:${partes['minute']}:${partes['second']}`;
  return {
    zona,
    fechaHora: `${fecha}T${hora}${desplazamiento}`,
    fecha,
    hora,
    desplazamientoUtc: desplazamiento,
    diaSemana: partes['weekday'] as HoraZona['diaSemana'],
  };
}

const servicioZonas: DefinicionServicio<ConsultaZonas> = {
  contrato: 'hora',
  camposMinimos: ['zona'],
  filtros: ['pais', 'q'],
  esquemaConsulta: esquemaConsultaZonasHora,
  validar: ({ pais }) => (pais && !PAISES[pais] ? rechazo(`El país «${pais}» no tiene zonas horarias en el catálogo.`) : null),
  async resolver({ pais, q, cantidad = 50, pagina = 1 }, { reloj }): Promise<ResultadoDatos> {
    const texto = q ? normalizar(q) : '';
    const filtradas = ZONAS.filter((z, i) => {
      if (pais && z[2] !== pais) return false;
      const [nombre, ultimo] = ZONAS_NORMALIZADAS[i] ?? ['', ''];
      return !texto || nombre.includes(texto) || ultimo.includes(texto);
    });
    const ahora = reloj.ahora();
    return {
      datos: filtradas.slice((pagina - 1) * cantidad, pagina * cantidad).map((z) => ({ zona: z[0], nombre: z[1], pais: z[2], paisNombre: PAISES[z[2]] ?? '' })),
      metadatos: {
        fuentes: [FUENTE_IANA, FUENTE_GEONAMES],
        fechaActualizacion: ahora.toISOString(),
        // Catálogo estático: cambia solo con una nueva versión de la API.
        fechaCaducidad: new Date(ahora.getTime() + 86_400_000).toISOString(),
        desactualizado: false,
        versionDatos: 'catalogo-estatico',
        paginacion: { pagina, cantidad, hayMas: pagina * cantidad < filtradas.length },
      },
    };
  },
};

export const servicioHora: DefinicionServicio<ConsultaHora> = {
  contrato: 'hora',
  camposMinimos: ['zona'],
  esquemaConsulta: esquemaConsultaHora,
  subrecursos: { zonas: servicioZonas },
  validar(consulta) {
    const r = resolverZonas(consulta);
    return 'codigo' in r ? r : null;
  },
  async resolver(consulta, { reloj }) {
    const resolucion = resolverZonas(consulta);
    if ('codigo' in resolucion) return resolucion;
    const ahora = reloj.ahora();
    ahora.setUTCMilliseconds(0);
    const porCiudad = resolucion.zonas.some((z) => z.ciudad && consulta.ciudad);
    return {
      datos: resolucion.zonas.map(({ zona, ciudad }) => {
        const info = POR_ZONA.get(zona);
        return {
          ...horaEnZona(ahora, zona),
          ...(info && { nombre: info[1], pais: info[2] }),
          ...(ciudad && consulta.ciudad && { ciudad }),
        };
      }),
      metadatos: {
        fuentes: porCiudad ? [FUENTE_IANA, FUENTE_GEONAMES] : [FUENTE_IANA],
        fechaActualizacion: ahora.toISOString(),
        fechaCaducidad: new Date(ahora.getTime() + 1000).toISOString(),
        desactualizado: false,
        versionDatos: 'calculo-local',
        ...(resolucion.advertencias.length > 0 && { advertencias: resolucion.advertencias }),
      },
    };
  },
};

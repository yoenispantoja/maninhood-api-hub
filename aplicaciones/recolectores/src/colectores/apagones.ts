import { esquemaInstantaneaApagones, maxIncidenciasApagones, maxUnidadesApagones, type DatosApagones } from '@maninhood/contratos';
import { cubaAUtc, desplazamientoCubaMinutos, fechaCivil, MESES_ES, numeroDeMes } from './cuba.js';
import { buscar, analizarHtml, ErrorHtml, hijos, textoDe, atributo, type Documento } from './html.js';
import { ErrorDatos, type Colector, type ContextoColector, type SalidaInstantanea } from './tipos.js';

/**
 * Colector de /v1/apagones: portada del Observatorio de Apagones de CiberCuba
 * (https://www.cibercuba.com/apagones/). Una sola página y una lectura cada 8 h.
 *
 * Solo se extraen hechos (cifras en MW, fechas, estados y lugares); nunca el texto
 * editorial, los titulares ni las imágenes. La página pesa ~360 KB, casi toda CSS y
 * un mapa SVG: en lugar de analizarla entera se recortan con `indexOf` los tres
 * tramos que interesan y solo esos pasan por el analizador (CPU acotada en el plan Free).
 *
 * Aprobada por Yoenis el 19/12/2026 mientras CiberCuba responde a la solicitud de
 * permiso; su aviso legal prohíbe reutilizar sin autorización (ver
 * documentacion/fuentes/apagones.md). Retirable al instante pausando o rechazando la fuente.
 */

const MAX_BYTES = 800_000;
/** La portada se considera caducada si su propia hora de actualización tiene más de esto. */
const ANTIGUEDAD_MAXIMA_MS = 36 * 3_600_000;
const TOLERANCIA_FUTURO_MS = 10 * 60_000;

/** Recorta [desde, hasta) conservando la apertura de la etiqueta que contiene `desde`. Null si falta una marca. */
function tramo(html: string, desde: string, hasta: string, inicioBusqueda = 0): string | null {
  const i = html.indexOf(desde, inicioBusqueda);
  if (i < 0) return null;
  const j = html.indexOf(hasta, i + desde.length);
  if (j < 0) return null;
  const ini = html.lastIndexOf('<', i);
  const fin = html.lastIndexOf('<', j);
  return ini >= 0 && fin >= ini ? html.slice(ini, fin) : null;
}

const mesPorPrefijo = (texto: string): number => {
  const t = texto.toLowerCase();
  const numero = numeroDeMes(t);
  if (numero) return numero;
  return t.length >= 3 ? MESES_ES.findIndex((m) => m.startsWith(t.slice(0, 3))) + 1 : 0;
};

const dos = (n: number) => String(n).padStart(2, '0');
const recortar = (texto: string, max: number) => (texto.length > max ? `${texto.slice(0, max - 1)}…` : texto);

/** «19 de diciembre de 2026» → AAAA-MM-DD, o null. */
function fechaLarga(dia: string, mes: string, anio: string): string | null {
  return fechaCivil(anio, numeroDeMes(mes), dia);
}

/** «19 dic 2026» → AAAA-MM-DD, o null. */
function fechaCorta(texto: string): string | null {
  const m = /^(\d{1,2}) ([a-záéíóú]{3,})\.? (\d{4})$/i.exec(texto);
  return m ? fechaCivil(m[3] as string, mesPorPrefijo(m[2] as string), m[1] as string) : null;
}

interface Medida {
  mw: number;
  fecha: string | null;
}

/** Valor «NNNN MW» y fecha de una tarjeta KPI; null si el valor no tiene esa forma. */
function leerTarjeta(doc: Documento, tarjeta: number): Medida | null {
  const valor = buscar(doc, { etiqueta: 'strong', clase: 'kpi-value' }, tarjeta)[0];
  const m = valor === undefined ? null : /^(\d{1,3}(?:\.\d{3})+|\d{1,5}) MW$/.exec(textoDe(doc, valor, 40));
  if (!m) return null;
  const nota = buscar(doc, { etiqueta: 'p', clase: 'meta-note' }, tarjeta)[0];
  return { mw: Number((m[1] as string).replaceAll('.', '')), fecha: nota === undefined ? null : fechaCorta(textoDe(doc, nota, 40)) };
}

/** Tarjeta KPI con la etiqueta exacta dentro de `raiz` (-1 = todo); null si no hay una sola. */
function medida(doc: Documento, raiz: number, etiqueta: string): Medida | null {
  const tarjetas = buscar(doc, { etiqueta: 'article', clase: 'kpi-card' }, raiz).filter((t) => {
    const rotulo = buscar(doc, { etiqueta: 'p', clase: 'kpi-label' }, t)[0];
    return rotulo !== undefined && textoDe(doc, rotulo, 120) === etiqueta;
  });
  return tarjetas.length === 1 ? leerTarjeta(doc, tarjetas[0] as number) : null;
}

interface Parte {
  parte: DatosApagones['parte'];
  actualizadoEn: Date | null;
}

/** Parte nacional y hora de actualización de la portada. Lo que no se reconoce queda en null. */
function leerParte(html: string): Parte {
  const trozo = tramo(html, 'id="parte"', 'id="centrales"');
  if (trozo === null) return { parte: null, actualizadoEn: null };
  const doc = analizarHtml(trozo);

  let actualizadoEn: Date | null = null;
  const marca = buscar(doc, { etiqueta: 'p', clase: 'home-update' })[0];
  const hora = marca === undefined ? null : /^Actualizado (\d{1,2}) de ([a-záéíóú]+) de (\d{4}) a las (\d{2}):(\d{2})/i.exec(textoDe(doc, marca, 120));
  if (hora) {
    const dia = fechaLarga(hora[1] as string, hora[2] as string, hora[3] as string);
    if (dia) actualizadoEn = cubaAUtc(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)), Number(dia.slice(8, 10)), Number(hora[4]), Number(hora[5]));
  }

  // Grupos «Pronóstico · D de mes de AAAA» y «Datos informados · …», identificados por su título.
  const grupos = buscar(doc, { etiqueta: 'div', clase: 'daily-metric-group' }).flatMap((g) => {
    const titulo = hijos(doc, g, 'h3')[0];
    const m = titulo === undefined ? null : /^(Pronóstico|Datos informados) · (\d{1,2}) de ([a-záéíóú]+) de (\d{4})$/i.exec(textoDe(doc, titulo, 120));
    const fecha = m ? fechaLarga(m[2] as string, m[3] as string, m[4] as string) : null;
    return m && fecha ? [{ tipo: (m[1] as string).toLowerCase(), fecha, g }] : [];
  });
  const pronostico = grupos.filter((g) => g.tipo === 'pronóstico');
  if (pronostico.length !== 1) return { parte: null, actualizadoEn };
  const { fecha, g: grupo } = pronostico[0] as (typeof pronostico)[number];

  // Un valor cuya propia fecha no coincide con la del parte no se acepta.
  const delDia = (etiqueta: string, raiz: number, dia: string): number | null => {
    const m = medida(doc, raiz, etiqueta);
    return m && m.fecha === dia ? m.mw : null;
  };
  const informados = grupos.filter((g) => g.tipo === 'datos informados' && g.fecha === fecha);
  let ultimaMedicion: NonNullable<DatosApagones['parte']>['ultimaMedicion'] = null;
  if (informados.length === 1) {
    const raiz = (informados[0] as (typeof informados)[number]).g;
    const horas = new Set<string>();
    const valores: Record<string, number | null> = {};
    for (const tarjeta of buscar(doc, { etiqueta: 'article', clase: 'kpi-card' }, raiz)) {
      const rotulo = buscar(doc, { etiqueta: 'p', clase: 'kpi-label' }, tarjeta)[0];
      const m = rotulo === undefined ? null : /^(Disponibilidad|Demanda) a las (\d{2}:\d{2})$/.exec(textoDe(doc, rotulo, 120));
      if (!m) continue;
      horas.add(m[2] as string);
      const leida = leerTarjeta(doc, tarjeta);
      valores[m[1] as string] = leida && leida.fecha === fecha ? leida.mw : null;
    }
    const [unica] = [...horas];
    if (horas.size === 1 && unica) ultimaMedicion = { hora: unica, disponibilidadMw: valores['Disponibilidad'] ?? null, demandaMw: valores['Demanda'] ?? null };
  }

  // «Último cierre» = afectación máxima registrada el día anterior (su propia fecha acompaña a la cifra).
  const cierre = medida(doc, -1, 'Último cierre');
  const parte = {
    fecha,
    disponibilidadMw: delDia('Disponibilidad prevista para el pico', grupo, fecha),
    demandaMw: delDia('Demanda prevista para el pico', grupo, fecha),
    deficitMw: delDia('Déficit previsto para el pico', grupo, fecha),
    afectacionPrevistaMw: delDia('Afectación prevista', grupo, fecha),
    ultimaMedicion,
    cierreAnterior: cierre?.fecha ? { fecha: cierre.fecha, afectacionMaximaMw: cierre.mw } : null,
  };
  return { parte, actualizadoEn };
}

/** Estado de la red según el atributo de la página; solo se acepta si hay uno y es coherente con el rótulo. */
function leerRed(html: string): DatosApagones['red'] {
  const desde = html.indexOf('id="centrales"');
  const hasta = html.indexOf('id="eventos"', desde < 0 ? 0 : desde);
  if (desde < 0 || hasta < 0) return { estado: null };
  const atributoRed = 'data-network-state="';
  const i = html.indexOf(atributoRed, desde);
  if (i < 0 || i > hasta) return { estado: null };
  // Más de un atributo en el tramo (o ninguno): la portada cambió y no se afirma nada.
  const otro = html.indexOf(atributoRed, i + 1);
  if (otro !== -1 && otro < hasta) return { estado: null };
  const valor = html.slice(i + atributoRed.length, html.indexOf('"', i + atributoRed.length));
  if (valor === 'disconnected') return { estado: 'caida_total' };
  if (valor === 'recovering') return { estado: 'recuperacion' };
  if (valor !== 'connected') return { estado: null };
  // Cotejo con el rótulo visible del estado del SEN (como hace Chismecitos): si no coincide, no se afirma nada.
  const t = html.indexOf('id="home-sen-status-title"');
  const abre = t < 0 ? -1 : html.indexOf('>', t);
  const cierra = abre < 0 ? -1 : html.indexOf('<', abre);
  return { estado: abre >= 0 && cierra > abre && html.slice(abre + 1, cierra).trim() === 'SEN interconectado' ? 'interconectado' : null };
}

const ESTADOS_UNIDAD = [
  ['por avería', 'averia'],
  ['por mantenimiento', 'mantenimiento'],
  ['desconectada', 'desconectada'],
] as const;

/** Unidades de termoeléctricas con estado reconocido. Null si la lista no existe o no se reconoce ninguna unidad. */
function leerCentrales(html: string): DatosApagones['centrales'] {
  const trozo = tramo(html, '<ul class="preview-unit-list"', '</details>');
  if (trozo === null) return null;
  const doc = analizarHtml(trozo);
  const lista = buscar(doc, { etiqueta: 'ul', clase: 'preview-unit-list' })[0];
  if (lista === undefined) return null;
  const unidades: NonNullable<DatosApagones['centrales']> = [];
  let reconocidas = 0;
  for (const planta of hijos(doc, lista, 'li')) {
    const enlace = hijos(doc, planta, 'a')[0];
    const nombre = enlace === undefined ? '' : textoDe(doc, enlace, 100).replace(/^CTE\s+/, '');
    const interna = hijos(doc, planta, 'ul')[0];
    if (!nombre || interna === undefined) continue;
    for (const unidad of hijos(doc, interna, 'li')) {
      const numero = hijos(doc, unidad, 'strong')[0];
      const estado = hijos(doc, unidad, 'span')[0];
      const m = numero === undefined ? null : /^Unidad (\d{1,2})$/.exec(textoDe(doc, numero, 20));
      if (!m || estado === undefined) continue;
      reconocidas++;
      const texto = textoDe(doc, estado, 100);
      const encontrado = ESTADOS_UNIDAD.find(([clave]) => texto.includes(clave));
      if (encontrado && unidades.length < maxUnidadesApagones) unidades.push({ central: recortar(nombre, 60), unidad: Number(m[1]), estado: encontrado[1] });
    }
  }
  return reconocidas > 0 ? unidades : null;
}

/** AAAA-MM-DDTHH:MM (hora de Cuba) → ISO con desplazamiento, o null. */
function momentoCuba(texto: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(texto);
  if (!m) return null;
  const utc = cubaAUtc(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]));
  if (!utc) return null;
  const minutos = desplazamientoCubaMinutos(utc);
  const signo = minutos < 0 ? '-' : '+';
  const abs = Math.abs(minutos);
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00${signo}${dos(Math.floor(abs / 60))}:${dos(abs % 60)}`;
}

/** Últimas incidencias: hora, tipo, lugar, causa comunicada y entidad. Nunca el titular redactado por el medio. */
function leerIncidencias(html: string): DatosApagones['incidencias'] {
  const trozo = tramo(html, 'id="eventos"', '</ol>');
  if (trozo === null) return null;
  const doc = analizarHtml(trozo);
  if (buscar(doc, { etiqueta: 'ol' }).length === 0) return null;
  const vistos = new Set<string>();
  const incidencias: NonNullable<DatosApagones['incidencias']> = [];
  for (const item of buscar(doc, { etiqueta: 'li', clase: 'timeline-item' })) {
    const hora = buscar(doc, { etiqueta: 'time', atributo: 'datetime' }, item)[0];
    const momento = hora === undefined ? null : momentoCuba(atributo(doc, hora, 'datetime') ?? '');
    const pildora = buscar(doc, { etiqueta: 'span', clase: 'event-type-pill' }, item)[0];
    const lugar = buscar(doc, { etiqueta: 'p', clase: 'event-location' }, item)[0];
    const entidad = buscar(doc, { etiqueta: 'p', clase: 'event-attribution' }, item)[0];
    const tipo = pildora === undefined ? '' : textoDe(doc, pildora, 120);
    const sitio = lugar === undefined ? '' : textoDe(doc, lugar, 400);
    const fuente = entidad === undefined ? '' : textoDe(doc, entidad, 200).replace(/^Fuente:\s*/, '');
    if (!momento || !tipo || !sitio || !fuente) continue;
    let causa: string | null = null;
    for (const detalle of buscar(doc, { etiqueta: 'p', clase: 'event-detail' }, item)) {
      const m = /^Causa comunicada:\s*(.+)$/.exec(textoDe(doc, detalle, 300));
      if (m) causa = recortar(m[1] as string, 120);
    }
    const clave = `${momento}|${sitio.toLowerCase()}|${tipo.toLowerCase()}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const tipoEvento = atributo(doc, item, 'data-event-type');
    incidencias.push({
      momento,
      tipo: recortar(tipo, 60),
      programada: tipoEvento === 'planned_outage' || /programad|planificad/i.test(tipo),
      lugar: recortar(sitio, 200),
      causa,
      fuente: recortar(fuente, 100),
    });
    if (incidencias.length >= maxIncidenciasApagones) break;
  }
  return incidencias;
}

/** Función pura: portada de CiberCuba (no confiable) → hechos para la instantánea. */
export function convertirPortada(html: string, ahora: Date): { datos: DatosApagones; actualizadoEn: Date } {
  let leida: Parte;
  let datos: DatosApagones;
  try {
    leida = leerParte(html);
    datos = { parte: leida.parte, red: leerRed(html), centrales: leerCentrales(html), incidencias: leerIncidencias(html) };
  } catch (error) {
    if (error instanceof ErrorHtml) throw new ErrorDatos(`Portada de apagones no analizable: ${error.message}.`);
    throw error;
  }
  if (datos.parte === null && datos.red.estado === null && datos.centrales === null && datos.incidencias === null) throw new ErrorDatos('La portada de apagones no tiene la estructura esperada.');
  if (!leida.actualizadoEn) throw new ErrorDatos('La portada de apagones no indica su hora de actualización.');
  const edad = ahora.getTime() - leida.actualizadoEn.getTime();
  if (edad < -TOLERANCIA_FUTURO_MS) throw new ErrorDatos('La hora de actualización de la portada está en el futuro.');
  if (edad > ANTIGUEDAD_MAXIMA_MS) throw new ErrorDatos('La portada de apagones está desactualizada.');
  return { datos, actualizadoEn: leida.actualizadoEn };
}

async function recopilar(contexto: ContextoColector): Promise<SalidaInstantanea[]> {
  const fuente = contexto.fuentes.find((f) => f.rol === 'principal');
  if (!fuente) throw new ErrorDatos('La fuente de apagones no está disponible.');
  const lectura = await contexto.leer(fuente, new URL(fuente.url), {
    clave: 'portada',
    tipos: ['text/html'],
    maximoBytes: MAX_BYTES,
    cabeceras: { Accept: 'text/html' },
    // Lectura condicional (ETag): si no cambió, no se reanaliza ni se reescribe nada.
    minimoMinutos: 360,
  });
  if (lectura.estado === 'sin_cambios') return [];
  try {
    const { datos, actualizadoEn } = convertirPortada(lectura.texto, contexto.ahora);
    return [{ segmento: 'nacional', datos, fechaActualizacion: actualizadoEn.toISOString(), fuentesUsadas: [fuente.id] }];
  } catch (error) {
    if (error instanceof ErrorDatos) contexto.descartarLectura(fuente, 'portada');
    throw error;
  }
}

export const colectorApagones: Colector = {
  servicio: 'apagones',
  // Dos o tres lecturas al día como máximo (más 1 de robots.txt): la portada cambia a lo largo del día, no a cada minuto.
  actualizacionMinutos: 480,
  vigenciaSegundos: 12 * 3600,
  antiguedadMaximaSegundos: 36 * 3600,
  respaldo: false,
  esquemaInstantanea: esquemaInstantaneaApagones,
  recopilar,
};

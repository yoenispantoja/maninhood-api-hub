// Publica en ManinHood API Hub las estadísticas que el flujo «Update current season» de ZonaDeStrike ya extrae.
//
// Copia este archivo tal cual a `scripts/publish-hub.mjs` de zonadestrike_stats (no necesita dependencias).
// Lee `data/season-runs/latest.json` y `data/season-runs/standings-latest.json` (los produce el propio flujo),
// los reduce a lo que el hub publica (nombre, equipo, posición y estadísticas; sin fotos ni camisetas) y envía
// hasta cuatro partes firmadas: posiciones, bateo, pitcheo y fildeo (≈ 5–70 KB cada una, tope del hub: 256 KB).
//
// Entorno: HUB_URL (https, p. ej. https://api.…/ sin barra final) y HUB_SECRETO_INGESTA (el secreto de la ingesta).
// Un fallo del hub NO debe romper la publicación de ZonaDeStrike: el paso del flujo lleva `continue-on-error: true`.
import { createHmac, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

/** Columna de la fuente → clave del contrato (hub: paquetes/contratos/src/servicios/beisbol-cubano.ts). */
export const MAPA_COLUMNAS = {
  bateo: { CB: 'cb', VB: 'vb', C: 'c', H: 'h', AVE: 'ave', OBP: 'obp', '2B': 'dobles', '3B': 'triples', HR: 'hr', TB: 'tb', SLU: 'slu', OPS: 'ops', BB: 'bb', BI: 'bi', SO: 'so', BR: 'br', CR: 'cr' },
  pitcheo: { JL: 'jl', JG: 'jg', JP: 'jp', PRO: 'pro', JS: 'js', INN: 'outs', VB: 'vb', H: 'h', AVE: 'ave', CP: 'cp', CL: 'cl', PCL: 'pcl', WHIP: 'whip', SO: 'so', BB: 'bb', HR: 'hr', 'H-9': 'h9', 'SO-9': 'so9', 'BB-9': 'bb9' },
  fildeo: { JJ: 'jj', JI: 'ji', INN: 'outs', O: 'po', A: 'a', E: 'e', TL: 'tl', AVE: 'ave', FR: 'fr', DP: 'dp', PB: 'pb', POSI: 'posiciones' },
};
const GRUPO_FUENTE = { bateo: 'batting', pitcheo: 'pitching', fildeo: 'fielding' };
const EQUIPOS = ['PRI', 'ART', 'IND', 'MAY', 'MTZ', 'IJV', 'CFG', 'VCL', 'SSP', 'CAV', 'CMG', 'LTU', 'HOL', 'GRA', 'SCU', 'GTM'];

const sinAcentos = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Mismo criterio que ZonaDeStrike: el nombre completo normalizado, sin importar el orden de nombres y apellidos. */
const clavePersona = (nombre) => sinAcentos(nombre).toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
const slug = (texto) => sinAcentos(texto).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const numeroONulo = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Roster por nombre normalizado; un nombre repetido en dos equipos se descarta (mejor sin equipo que equivocado). */
function indexarRosters(rosters) {
  const indice = new Map();
  for (const roster of rosters) {
    for (const fila of roster.rows) {
      const clave = clavePersona(fila.name);
      indice.set(clave, indice.has(clave) ? null : { nombre: fila.name.trim(), equipo: roster.team, posicion: fila.position });
    }
  }
  return indice;
}

function jugadoresDe(grupo, temporada, indice) {
  const rejillas = temporada.grids.filter((g) => g.group === GRUPO_FUENTE[grupo]);
  const porClave = new Map();
  for (const rejilla of rejillas) {
    for (const fila of rejilla.rows) {
      const clave = clavePersona(fila.values.Nombre);
      const actual = porClave.get(clave) ?? { nombreFuente: fila.values.Nombre, valores: {} };
      for (const [columna, clavePublica] of Object.entries(MAPA_COLUMNAS[grupo])) {
        if (!(columna in fila.values) || actual.valores[clavePublica] !== undefined) continue;
        const valor = fila.values[columna];
        actual.valores[clavePublica] = clavePublica === 'posiciones' ? (typeof valor === 'string' && valor.trim() ? valor.trim() : null) : numeroONulo(valor);
      }
      if (fila.values.Sigla) actual.sigla = fila.values.Sigla;
      porClave.set(clave, actual);
    }
  }
  const vistos = new Set();
  const jugadores = [];
  for (const [clave, { nombreFuente, valores, sigla }] of porClave) {
    const roster = indice.get(clave) ?? null;
    const equipo = [sigla, roster?.equipo].find((c) => EQUIPOS.includes(c)) ?? null;
    const nombre = roster?.nombre ?? nombreFuente.trim();
    const id = `${(equipo ?? 'sin').toLowerCase()}-${slug(nombre)}`.slice(0, 80);
    if (vistos.has(id)) continue;
    vistos.add(id);
    const estadisticas = Object.fromEntries(Object.values(MAPA_COLUMNAS[grupo]).map((c) => [c, valores[c] ?? null]));
    jugadores.push({ id, nombre, equipo, posicion: roster?.posicion ?? null, estadisticas });
  }
  return jugadores.sort((a, b) => a.id.localeCompare(b.id));
}

function posicionesDe(standings, edicion) {
  const grupos = standings.data.groups.map((g) => ({
    titulo: g.title,
    equipos: g.teams.map((e) => {
      const ultimos = /^\((\d+)-(\d+)\)$/.exec(e.ult10 ?? '');
      const pro = Number.parseFloat(e.pro);
      return {
        equipo: e.team_code,
        jg: Number.parseInt(e.jg, 10),
        jp: Number.parseInt(e.jp, 10),
        jj: Number.parseInt(e.jj, 10),
        pro: Number.isFinite(pro) ? pro : null,
        ultimos10: ultimos ? { jg: Number(ultimos[1]), jp: Number(ultimos[2]) } : null,
        racha: e.racha?.trim() || null,
        dif: e.dif?.trim() || null,
      };
    }),
  }));
  return { edicion, grupos };
}

/**
 * Reduce los archivos del flujo a las partes del hub: { parte, cuerpo } con el cuerpo ya serializado.
 * `temporada` = latest.json; `posiciones` = standings-latest.json (opcional).
 */
export function construirPartes(temporada, standings) {
  // Mismas comprobaciones que publish-season.mjs: una extracción incompleta no se publica.
  if (!temporada?.complete || temporada.grids?.length !== 6 || temporada.rosters?.length !== 16) throw new Error('Extracción de temporada incompleta');
  const indice = indexarRosters(temporada.rosters);
  const partes = [];
  if (standings?.data?.groups?.length) {
    partes.push({ parte: 'posiciones', datos: posicionesDe(standings, temporada.edition), generadoEn: standings.fetched_at });
  }
  for (const grupo of ['bateo', 'pitcheo', 'fildeo']) {
    partes.push({ parte: grupo, datos: { edicion: temporada.edition, grupo, jugadores: jugadoresDe(grupo, temporada, indice) }, generadoEn: temporada.fetched_at });
  }
  return partes.map(({ parte, datos, generadoEn }) => ({ parte, cuerpo: JSON.stringify({ version: 1, generadoEn: new Date(generadoEn).toISOString(), datos }) }));
}

/** Firma del envío: HMAC-SHA256 de `fecha \n nonce \n parte \n cuerpo` (mismo esquema que season-sync). */
export function firmar(secreto, fecha, nonce, parte, cuerpo) {
  return createHmac('sha256', secreto).update(`${fecha}\n${nonce}\n${parte}\n${cuerpo}`).digest('hex');
}

async function enviar(base, secreto, { parte, cuerpo }) {
  for (let intento = 0; intento < 3; intento++) {
    const fecha = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(16).toString('hex');
    try {
      const respuesta = await fetch(`${base}/ingesta/beisbol-cubano/${parte}`, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(60_000),
        body: cuerpo,
        headers: { 'Content-Type': 'application/json', 'X-Ingesta-Fecha': fecha, 'X-Ingesta-Nonce': nonce, 'X-Ingesta-Firma': firmar(secreto, fecha, nonce, parte, cuerpo) },
      });
      if (respuesta.ok) return (await respuesta.json()).datos;
      // 409 (repetido o datos anteriores), 429 y 5xx se reintentan; el resto es un rechazo definitivo.
      if (![409, 429, 502, 503, 504].includes(respuesta.status) || intento === 2) throw new Error(`El hub rechazó «${parte}»: HTTP ${respuesta.status}`);
    } catch (error) {
      if (intento === 2 || String(error.message).startsWith('El hub rechazó')) throw error;
    }
    await new Promise((resolver) => setTimeout(resolver, 15_000));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const base = (process.env.HUB_URL ?? '').replace(/\/+$/, '');
  const secreto = (process.env.HUB_SECRETO_INGESTA ?? '').trim();
  if (!base.startsWith('https://') || secreto.length < 32) throw new Error('Falta HUB_URL (https) o HUB_SECRETO_INGESTA');
  const temporada = JSON.parse(await readFile('data/season-runs/latest.json', 'utf8'));
  const standings = await readFile('data/season-runs/standings-latest.json', 'utf8').then(JSON.parse, () => null);
  for (const parte of construirPartes(temporada, standings)) {
    const resultado = await enviar(base, secreto, parte);
    console.log(`Hub: ${parte.parte} → ${resultado.resultado} (${parte.cuerpo.length} bytes)`);
  }
}

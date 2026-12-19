/**
 * Respeto de robots.txt (RFC 9309). Se aplica el grupo más específico para
 * nuestro agente («maninhoodapihub») o, si no hay, el de «*». Gana la regla
 * Allow/Disallow más larga que case con la ruta; en empate gana Allow.
 */
export const AGENTE_ROBOTS = 'maninhoodapihub';

interface Grupo {
  agentes: string[];
  reglas: { permitir: boolean; ruta: string }[];
}

function grupos(texto: string): Grupo[] {
  const resultado: Grupo[] = [];
  let actual: Grupo | null = null;
  let leyendoAgentes = false;
  for (const lineaBruta of texto.split(/\r?\n/).slice(0, 5000)) {
    const corte = lineaBruta.indexOf('#');
    const linea = (corte === -1 ? lineaBruta : lineaBruta.slice(0, corte)).trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(linea);
    if (!m) continue;
    const campo = (m[1] ?? '').toLowerCase();
    const valor = (m[2] ?? '').trim();
    if (campo === 'user-agent') {
      if (!actual || !leyendoAgentes) {
        actual = { agentes: [], reglas: [] };
        resultado.push(actual);
      }
      actual.agentes.push(valor.toLowerCase());
      leyendoAgentes = true;
    } else if ((campo === 'allow' || campo === 'disallow') && actual) {
      leyendoAgentes = false;
      if (valor) actual.reglas.push({ permitir: campo === 'allow', ruta: valor });
    }
  }
  return resultado;
}

/** Límites para robots.txt hostiles: reglas largas o con muchos comodines se ignoran. */
const MAX_LARGO_REGLA = 512;
const MAX_COMODINES = 10;

/**
 * Coincidencia de prefijo con «*» (cualquier secuencia) y «$» final (fin de ruta),
 * sin RegExp: búsqueda voraz por trozos con indexOf, lineal en la longitud de la
 * ruta por cada comodín (y los comodines están acotados).
 */
export function casa(patron: string, ruta: string): boolean {
  if (patron.length > MAX_LARGO_REGLA) return false;
  const anclado = patron.endsWith('$');
  const trozos = (anclado ? patron.slice(0, -1) : patron).split('*');
  if (trozos.length - 1 > MAX_COMODINES) return false;
  const primero = trozos[0] ?? '';
  if (!ruta.startsWith(primero)) return false;
  let pos = primero.length;
  if (trozos.length === 1) return !anclado || pos === ruta.length;
  for (let i = 1; i < trozos.length; i++) {
    const trozo = trozos[i] ?? '';
    if (i === trozos.length - 1 && anclado) {
      // El último trozo debe cerrar la ruta.
      return ruta.length - trozo.length >= pos && ruta.endsWith(trozo);
    }
    const j = ruta.indexOf(trozo, pos);
    if (j === -1) return false;
    pos = j + trozo.length;
  }
  return true;
}

export function robotsPermite(texto: string, rutaYConsulta: string, agente = AGENTE_ROBOTS): boolean {
  const todos = grupos(texto);
  const propio = todos.filter((g) => g.agentes.some((a) => a !== '*' && agente.includes(a)));
  const aplicables = propio.length ? propio : todos.filter((g) => g.agentes.includes('*'));
  let mejor: { permitir: boolean; largo: number } | null = null;
  for (const regla of aplicables.flatMap((g) => g.reglas)) {
    if (!casa(regla.ruta, rutaYConsulta)) continue;
    const largo = regla.ruta.length;
    if (!mejor || largo > mejor.largo || (largo === mejor.largo && regla.permitir)) mejor = { permitir: regla.permitir, largo };
  }
  return mejor?.permitir ?? true;
}

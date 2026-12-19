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
    const linea = lineaBruta.replace(/#.*$/, '').trim();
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

function casa(patron: string, ruta: string): boolean {
  const expresion = patron.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$|\$$/, '$');
  return new RegExp(`^${expresion}`).test(ruta);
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

import { describe, expect, it } from 'vitest';
import { codigosEquipo, columnasEstadisticas, esquemaIngestaBeisbol, type GrupoEstadisticas, type ParteBeisbol } from '../src/servicios/beisbol-cubano.ts';

// Script que copiará ZonaDeStrike a su repositorio: aquí se prueba que lo que produce cumple el contrato del hub.
// @ts-expect-error módulo .mjs sin declaraciones: se usa solo con los tipos mínimos de abajo
const modulo = (await import('../../../documentacion/fuentes/beisbol-cubano/publicar-en-el-hub.mjs')) as {
  MAPA_COLUMNAS: Record<GrupoEstadisticas, Record<string, string>>;
  construirPartes(temporada: unknown, standings: unknown): { parte: ParteBeisbol; cuerpo: string }[];
  firmar(secreto: string, fecha: string, nonce: string, parte: string, cuerpo: string): string;
};

// Datos SINTÉTICOS con la forma de data/season-runs/latest.json de ZonaDeStrike.
const nombrePropio = (i: number) => `Jugador Ejemplo${i} Apellido${i}`;
const nombreFuente = (i: number) => `APELLIDO${i} Jugador Ejemplo${i}`.replace(/\d/g, (d) => String.fromCharCode(97 + Number(d)));
function temporada(opciones: { completa?: boolean } = {}) {
  const equipos = codigosEquipo.map((team, t) => ({
    edition: 'SERIE DE PRUEBA',
    team,
    rows: [{ source_id: t, name: nombrePropio(t).replace(/\d/g, (d) => String.fromCharCode(97 + Number(d))), team, position: t % 2 ? 'P' : 'IF', photo_url: 'x.jpg', jersey: '1 -' }],
  }));
  const fila = (t: number, valores: Record<string, unknown>): { source_id: number; raw: object; values: Record<string, unknown> } => ({ source_id: t, raw: {}, values: { Nombre: nombreFuente(t), ...valores } });
  const grid = (group: string, valores: (t: number) => Record<string, unknown>) => ({ id: `g-${group}`, group, headers: [], rows: equipos.map((_, t) => fila(t, valores(t))) });
  const grids = [
    grid('batting', () => ({ CB: 30, VB: 25, C: 4, H: 9, AVE: 0.36, OBP: 0.4, '2B': 1, '3B': 0, HR: 2, TB: 15, SLU: 0.6, OPS: 1, BB: 3, BI: 5, SO: 4, BR: 1, CR: 0, 'VB-HR': null, BABIP: 0.3 })),
    grid('batting', () => ({ DB: 1 })),
    grid('pitching', () => ({ JL: 3, JG: 1, JP: 0, PRO: 1, JS: 0, INN: 11, VB: 40, H: 8, AVE: 0.2, CP: 2, CL: 2, PCL: 1.64, WHIP: 1.1, SO: 9, BB: 3, HR: 0, 'H-9': 6, 'SO-9': 7, 'BB-9': 2, L: 12 })),
    grid('pitching', () => ({})),
    grid('pitching', () => ({})),
    grid('fielding', (t) => ({ Sigla: codigosEquipo[t], JJ: 5, JI: 5, INN: 45, O: 12, A: 3, E: 0, TL: 15, AVE: 1, FR: 3, DP: 1, TP: 0, PB: 0, POSI: 'LF,CF', BR: 0 })),
  ];
  return { complete: opciones.completa ?? true, edition: 'SERIE DE PRUEBA', fetched_at: '2026-12-20T04:00:00.000Z', grids, rosters: equipos };
}
const standings = {
  fetched_at: '2026-12-20T17:00:00.000Z',
  data: { groups: [{ title: 'Grupo A', teams: [{ team_code: 'PRI', jg: '10', jp: '2', dif: '-', pro: '.833', ult10: '(9-1)', racha: 'G-2', jj: '12' }, { team_code: 'IND', jg: '6', jp: '6', dif: '4', pro: '.500', ult10: '', racha: '', jj: '12' }] }] },
};

describe('publicar-en-el-hub.mjs (script de ZonaDeStrike)', () => {
  it('su mapa de columnas coincide con el contrato del hub', () => {
    for (const grupo of ['bateo', 'pitcheo', 'fildeo'] as const) {
      const contrato = Object.fromEntries(Object.entries(columnasEstadisticas[grupo]).map(([clave, c]) => [(c as { fuente: string }).fuente, clave]));
      expect(modulo.MAPA_COLUMNAS[grupo]).toEqual(contrato);
    }
  });

  it('produce partes que cumplen el contrato y caben en el tope de la ingesta', () => {
    const partes = modulo.construirPartes(temporada(), standings);
    expect(partes.map((p) => p.parte)).toEqual(['posiciones', 'bateo', 'pitcheo', 'fildeo']);
    for (const { parte, cuerpo } of partes) {
      expect(cuerpo.length).toBeLessThan(262_144);
      expect(esquemaIngestaBeisbol(parte).safeParse(JSON.parse(cuerpo)).error).toBeUndefined();
    }
    const posiciones = JSON.parse(partes[0]?.cuerpo ?? '').datos.grupos[0].equipos;
    expect(posiciones[0]).toMatchObject({ equipo: 'PRI', jg: 10, pro: 0.833, ultimos10: { jg: 9, jp: 1 }, racha: 'G-2' });
    expect(posiciones[1]).toMatchObject({ ultimos10: null, racha: null });
  });

  it('no publica fotos ni camisetas, conserva INN como outs y deja null lo que no hay', () => {
    const partes = modulo.construirPartes(temporada(), standings);
    const todo = partes.map((p) => p.cuerpo).join('');
    expect(todo).not.toMatch(/photo|jersey|\.jpg/);
    const lanzador = JSON.parse(partes[2]?.cuerpo ?? '').datos.jugadores[0];
    expect(lanzador.estadisticas.outs).toBe(11);
    expect(lanzador.estadisticas).not.toHaveProperty('l');
  });

  it('un jugador sin roster queda sin equipo ni posición (nunca se adivina); sin standings no hay posiciones', () => {
    const t = temporada();
    (t.grids[0]?.rows as unknown[]).push({ source_id: 99, raw: {}, values: { Nombre: 'DESCONOCIDO Pedro', CB: 1 } });
    const partes = modulo.construirPartes(t, null);
    expect(partes.map((p) => p.parte)).toEqual(['bateo', 'pitcheo', 'fildeo']);
    const extra = JSON.parse(partes[0]?.cuerpo ?? '').datos.jugadores.find((j: { nombre: string }) => j.nombre === 'DESCONOCIDO Pedro');
    expect(extra).toMatchObject({ equipo: null, posicion: null, id: 'sin-desconocido-pedro' });
    expect(extra.estadisticas.ave).toBeNull();
  });

  it('una extracción incompleta no se publica', () => {
    expect(() => modulo.construirPartes(temporada({ completa: false }), standings)).toThrow('incompleta');
  });

  it('la firma es HMAC-SHA256 hexadecimal de fecha, nonce, parte y cuerpo', () => {
    const firma = modulo.firmar('s'.repeat(64), '1', 'n', 'bateo', '{}');
    expect(firma).toMatch(/^[a-f0-9]{64}$/);
    expect(modulo.firmar('s'.repeat(64), '1', 'n', 'pitcheo', '{}')).not.toBe(firma);
  });
});

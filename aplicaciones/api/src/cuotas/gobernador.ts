import { DurableObject } from 'cloudflare:workers';
import type { ResultadoReserva, SolicitudReserva } from '../dependencias.js';

const MS_DIA = 86_400_000;
const RETENCION_DIAS = 90;

/**
 * Gobernador central de cuotas (Durable Object con SQLite), autoridad única de
 * consumo en la beta. Cada reserva se decide dentro de una transacción síncrona
 * sin awaits intermedios: el objeto procesa una a una y nunca se supera un límite.
 *
 * Esquema compacto: una fila global por día, una por aplicación y día y una por
 * aplicación para la ventana del minuto en curso. Las denegaciones no escriben.
 */
export class GobernadorCuotas extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS global_dia (fecha TEXT PRIMARY KEY, peticiones INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS app_dia (
        aplicacion_id TEXT NOT NULL, fecha TEXT NOT NULL,
        unidades INTEGER NOT NULL, unidades_publicas INTEGER NOT NULL, peticiones INTEGER NOT NULL,
        PRIMARY KEY (aplicacion_id, fecha)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS app_minuto (
        aplicacion_id TEXT PRIMARY KEY, minuto INTEGER NOT NULL, peticiones INTEGER NOT NULL
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS admin_minuto (minuto INTEGER PRIMARY KEY, peticiones INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS admin_fallos (origen TEXT PRIMARY KEY, minuto INTEGER NOT NULL, intentos INTEGER NOT NULL) WITHOUT ROWID;
    `);
  }

  reservar(s: SolicitudReserva): ResultadoReserva {
    return this.ctx.storage.transactionSync(() => this.decidir(s));
  }

  /**
   * Límite de /admin/v1: una ventana por minuto global, separada de las cuotas
   * públicas (no consume unidades ni cuenta en el límite global). Se usa en la
   * instancia «admin» del DO y solo para peticiones ya autenticadas.
   */
  admitirAdmin(ahoraMs: number, limitePorMinuto: number): boolean {
    return this.ctx.storage.transactionSync(() => {
      const sql = this.ctx.storage.sql;
      const minuto = Math.floor(ahoraMs / 60_000);
      sql.exec('DELETE FROM admin_minuto WHERE minuto < ?', minuto);
      const fila = sql.exec<{ peticiones: number }>('SELECT peticiones FROM admin_minuto WHERE minuto = ?', minuto).toArray()[0];
      if ((fila?.peticiones ?? 0) >= limitePorMinuto) return false;
      sql.exec('INSERT INTO admin_minuto (minuto, peticiones) VALUES (?, 1) ON CONFLICT (minuto) DO UPDATE SET peticiones = peticiones + 1', minuto);
      return true;
    });
  }

  /**
   * Intentos con token erróneo por origen (IP) y minuto. Frena la fuerza bruta sin
   * bloquear al operador legítimo, que entra desde otro origen.
   */
  registrarFalloAdmin(origen: string, ahoraMs: number, limitePorMinuto: number): boolean {
    return this.ctx.storage.transactionSync(() => {
      const sql = this.ctx.storage.sql;
      const minuto = Math.floor(ahoraMs / 60_000);
      sql.exec('DELETE FROM admin_fallos WHERE minuto < ?', minuto);
      sql.exec(
        'INSERT INTO admin_fallos (origen, minuto, intentos) VALUES (?, ?, 1) ON CONFLICT (origen) DO UPDATE SET intentos = intentos + 1',
        origen.slice(0, 64),
        minuto,
      );
      const fila = sql.exec<{ intentos: number }>('SELECT intentos FROM admin_fallos WHERE origen = ?', origen.slice(0, 64)).toArray()[0];
      return (fila?.intentos ?? 0) <= limitePorMinuto;
    });
  }

  /** Consumo de una aplicación en un día (para exportar agregados y para pruebas). */
  consumo(aplicacionId: string, fecha: string): { unidades: number; peticiones: number } {
    const fila = this.ctx.storage.sql
      .exec<{ unidades: number; peticiones: number }>(
        'SELECT unidades, peticiones FROM app_dia WHERE aplicacion_id = ? AND fecha = ?',
        aplicacionId,
        fecha,
      )
      .toArray()[0];
    return fila ?? { unidades: 0, peticiones: 0 };
  }

  private decidir(s: SolicitudReserva): ResultadoReserva {
    const sql = this.ctx.storage.sql;
    const fecha = new Date(s.ahoraMs).toISOString().slice(0, 10);
    const inicioDia = Date.parse(`${fecha}T00:00:00Z`);
    const reinicio = (inicioDia + MS_DIA) / 1000;
    const hastaManana = Math.ceil(reinicio - s.ahoraMs / 1000);
    const minuto = Math.floor(s.ahoraMs / 60_000);

    const global = sql.exec<{ peticiones: number }>('SELECT peticiones FROM global_dia WHERE fecha = ?', fecha).toArray()[0];
    const dia = sql
      .exec<{ unidades: number; unidades_publicas: number }>(
        'SELECT unidades, unidades_publicas FROM app_dia WHERE aplicacion_id = ? AND fecha = ?',
        s.aplicacionId,
        fecha,
      )
      .toArray()[0];
    const ventana = sql
      .exec<{ minuto: number; peticiones: number }>('SELECT minuto, peticiones FROM app_minuto WHERE aplicacion_id = ?', s.aplicacionId)
      .toArray()[0];

    const usadasDia = dia?.unidades ?? 0;
    const usadasPublicas = dia?.unidades_publicas ?? 0;
    const peticionesMinuto = ventana && ventana.minuto === minuto ? ventana.peticiones : 0;
    const base = { limite: s.limiteDiario, restante: Math.max(0, s.limiteDiario - usadasDia), reinicio };

    if ((global?.peticiones ?? 0) + 1 > s.limiteGlobal) {
      return { ...base, admitida: false, codigo: 'LIMITE_GLOBAL', reintentarEn: hastaManana };
    }
    if (usadasDia + s.unidades > s.limiteDiario || (s.publica && usadasPublicas + s.unidades > s.limitePublicoDiario)) {
      return { ...base, admitida: false, codigo: 'CUOTA_AGOTADA', reintentarEn: hastaManana };
    }
    if (peticionesMinuto + 1 > s.limitePorMinuto) {
      return { ...base, admitida: false, codigo: 'LIMITE_TEMPORAL', reintentarEn: Math.ceil(((minuto + 1) * 60_000 - s.ahoraMs) / 1000) };
    }

    if (!global) {
      // Primera reserva del día: buen momento para purgar lo que supera la retención.
      const corte = new Date(inicioDia - RETENCION_DIAS * MS_DIA).toISOString().slice(0, 10);
      sql.exec('DELETE FROM global_dia WHERE fecha < ?', corte);
      sql.exec('DELETE FROM app_dia WHERE fecha < ?', corte);
    }
    sql.exec(
      'INSERT INTO global_dia (fecha, peticiones) VALUES (?, 1) ON CONFLICT (fecha) DO UPDATE SET peticiones = peticiones + 1',
      fecha,
    );
    const publicas = s.publica ? s.unidades : 0;
    sql.exec(
      `INSERT INTO app_dia (aplicacion_id, fecha, unidades, unidades_publicas, peticiones) VALUES (?1, ?2, ?3, ?4, 1)
       ON CONFLICT (aplicacion_id, fecha) DO UPDATE SET unidades = unidades + ?3, unidades_publicas = unidades_publicas + ?4, peticiones = peticiones + 1`,
      s.aplicacionId,
      fecha,
      s.unidades,
      publicas,
    );
    sql.exec(
      `INSERT INTO app_minuto (aplicacion_id, minuto, peticiones) VALUES (?1, ?2, 1)
       ON CONFLICT (aplicacion_id) DO UPDATE SET peticiones = CASE WHEN minuto = ?2 THEN peticiones + 1 ELSE 1 END, minuto = ?2`,
      s.aplicacionId,
      minuto,
    );
    return { ...base, admitida: true, restante: base.restante - s.unidades };
  }
}

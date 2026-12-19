/**
 * Hora de Cuba. Se calcula con la base IANA del entorno (la misma que usa
 * /v1/hora): Yoenis confirmó UTC−4 y workerd lo devuelve. Nada de desplazamientos
 * escritos a mano, para que un cambio oficial de horario se aplique solo.
 */
const ZONA = 'America/Havana';

let formato: Intl.DateTimeFormat | undefined;
const partes = (instante: Date) => {
  formato ??= new Intl.DateTimeFormat('en-US', { timeZone: ZONA, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = Object.fromEntries(formato.formatToParts(instante).map((x) => [x.type, x.value]));
  return { anio: Number(p['year']), mes: Number(p['month']), dia: Number(p['day']), hora: Number(p['hour']), minuto: Number(p['minute']), segundo: Number(p['second']) };
};

const dos = (n: number) => String(n).padStart(2, '0');

/** AAAA-MM-DD según el reloj de Cuba. */
export function fechaCuba(instante: Date): string {
  const p = partes(instante);
  return `${p.anio}-${dos(p.mes)}-${dos(p.dia)}`;
}

/** Minutos de desplazamiento de Cuba respecto a UTC en ese instante (−240 = UTC−4). */
export function desplazamientoCubaMinutos(instante: Date): number {
  const p = partes(instante);
  const comoUtc = Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
  return Math.round((comoUtc - Math.floor(instante.getTime() / 1000) * 1000) / 60_000);
}

/** Fecha y hora de pared en Cuba → instante UTC. Null si no existe (p. ej. 31 de febrero). */
export function cubaAUtc(anio: number, mes: number, dia: number, hora: number, minuto: number): Date | null {
  const comprobacion = new Date(Date.UTC(anio, mes - 1, dia, hora, minuto));
  if (comprobacion.getUTCFullYear() !== anio || comprobacion.getUTCMonth() !== mes - 1 || comprobacion.getUTCDate() !== dia || hora > 23 || minuto > 59) return null;
  const nominal = comprobacion.getTime();
  // Dos aproximaciones: el desplazamiento depende del instante, que a su vez depende de él.
  let utc = nominal - desplazamientoCubaMinutos(new Date(nominal)) * 60_000;
  utc = nominal - desplazamientoCubaMinutos(new Date(utc)) * 60_000;
  return new Date(utc);
}

/** Suma días a una fecha AAAA-MM-DD (calendario civil, sin horas). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;

/** Mes en español (nombre completo, sin distinguir mayúsculas) → 1..12, o 0 si no se reconoce. */
export function numeroDeMes(nombre: string): number {
  return MESES_ES.indexOf(nombre.toLowerCase() as (typeof MESES_ES)[number]) + 1;
}

/** AAAA-MM-DD válida a partir de partes numéricas en texto, o null. */
export function fechaCivil(anio: string, mes: number, dia: string): string | null {
  const a = Number(anio);
  const d = Number(dia);
  const comprobacion = new Date(Date.UTC(a, mes - 1, d));
  if (!mes || comprobacion.getUTCFullYear() !== a || comprobacion.getUTCMonth() !== mes - 1 || comprobacion.getUTCDate() !== d) return null;
  return `${a}-${dos(mes)}-${dos(d)}`;
}

/**
 * Política de frescura (05-DATOS-Y-CACHE): tras fechaCaducidad se sirve el
 * último válido marcado como desactualizado; tras fechaLimite ya no se sirve.
 */
export type Frescura = { servible: false } | { servible: true; desactualizado: boolean; advertencias: string[] };

export function evaluarFrescura(
  instantanea: { fechaCaducidad: string; fechaLimite: string; esFixture: boolean },
  ahora: Date,
): Frescura {
  const ms = ahora.getTime();
  if (ms > Date.parse(instantanea.fechaLimite)) return { servible: false };
  const desactualizado = ms > Date.parse(instantanea.fechaCaducidad);
  const advertencias: string[] = [];
  if (desactualizado) advertencias.push('Los datos superan su vigencia; se muestra la última versión válida.');
  if (instantanea.esFixture) advertencias.push('Datos de prueba (fixture), sin validez real.');
  return { servible: true, desactualizado, advertencias };
}

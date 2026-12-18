import type { Respuesta } from '../nucleo/cliente.js';
import type { TipoWidget } from '../nucleo/configuracion.js';

/**
 * Datos de VISTA PREVIA para el configurador sin clave: sintéticos y marcados.
 * No salen de la API ni de ninguna instantánea, así que no exponen datos protegidos.
 */
const metadatos = (): Respuesta['metadatos'] => ({
  fuentes: [{ nombre: 'Vista previa', enlace: 'https://github.com/yoenispantoja/maninhood-api-hub', atribucion: 'Datos de ejemplo' }],
  fechaActualizacion: new Date().toISOString(),
  fechaCaducidad: new Date(Date.now() + 86_400_000).toISOString(),
  desactualizado: false,
  advertencias: ['Vista previa con datos de ejemplo.'],
});

export function respuestaDemostracion(tipo: TipoWidget): Respuesta {
  const datos: Record<TipoWidget, Record<string, unknown>[]> = {
    hora: [
      { zona: 'America/Havana', desplazamientoUtc: '-05:00', fecha: '2026-12-18' },
      { zona: 'Europe/Madrid', desplazamientoUtc: '+01:00', fecha: '2026-12-18' },
    ],
    divisas: [
      { base: 'EUR', moneda: 'USD', tasa: 1.25, fecha: '2026-12-18' },
      { base: 'EUR', moneda: 'MXN', tasa: 9.5, fecha: '2026-12-18' },
    ],
    efemerides: [
      { anio: 1901, titulo: 'Ejemplo: acontecimiento ficticio', categoria: 'historia' },
      { anio: 1975, titulo: 'Ejemplo: otro acontecimiento ficticio', categoria: 'cultura' },
    ],
  };
  return { datos: datos[tipo], metadatos: metadatos() };
}

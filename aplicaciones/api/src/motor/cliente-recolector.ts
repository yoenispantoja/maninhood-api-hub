import type { ClienteRecolector } from '../dependencias.js';

/**
 * Cliente del Worker de recolectores por service binding (sin salir a Internet).
 * El recolector exige además SECRETO_INTERNO: defensa en profundidad por si su
 * fetch quedara expuesto por error.
 */
export function clienteRecolector(binding: Fetcher | undefined, secreto: string | undefined): ClienteRecolector {
  return {
    async ejecutar(accion, cuerpo) {
      if (!binding || !secreto) throw new Error('Recolector no configurado (RECOLECTORES o SECRETO_INTERNO)');
      const respuesta = await binding.fetch(`https://recolectores.interno/interno/${accion}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Secreto-Interno': secreto },
        body: JSON.stringify(cuerpo),
      });
      return { estado: respuesta.status, cuerpo: await respuesta.json() };
    },
  };
}

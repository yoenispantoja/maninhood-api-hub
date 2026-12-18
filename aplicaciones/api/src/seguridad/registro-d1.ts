import type { Autorizacion, RegistroCredenciales } from '../dependencias.js';

interface FilaAutorizacion {
  clave_id: string;
  aplicacion_id: string;
  tipo: 'privada' | 'publica';
  estado_clave: string;
  expira_en: string | null;
  estado_aplicacion: string;
  estado_usuario: string;
  limite_diario: number;
  limite_minuto: number;
  limite_publico_diario: number;
  servicio_permitido: number;
  origen_permitido: number;
  estado_servicio: Autorizacion['estadoServicio'];
}

// Una sola consulta indexada por hash resuelve clave, aplicación, plan, permiso,
// origen y estado del servicio: un viaje a D1 por petición.
const CONSULTA_AUTORIZAR = `
SELECT c.id AS clave_id, c.aplicacion_id, c.tipo, c.estado AS estado_clave, c.expira_en,
       a.estado AS estado_aplicacion, u.estado AS estado_usuario,
       p.limite_diario, p.limite_minuto, p.limite_publico_diario,
       EXISTS (SELECT 1 FROM permisos_clave pc WHERE pc.clave_id = c.id AND pc.servicio_id = ?2) AS servicio_permitido,
       EXISTS (SELECT 1 FROM dominios_clave d WHERE d.clave_id = c.id AND d.origen = ?3) AS origen_permitido,
       (SELECT s.estado FROM servicios s WHERE s.id = ?2) AS estado_servicio
FROM claves_api c
JOIN aplicaciones a ON a.id = c.aplicacion_id
JOIN usuarios u ON u.id = a.usuario_id
JOIN planes p ON p.id = a.plan_id
WHERE c.hash = ?1`;

const CONSULTA_ORIGEN = `
SELECT 1 FROM dominios_clave d JOIN claves_api c ON c.id = d.clave_id
WHERE d.origen = ?1 AND c.estado = 'activa' AND c.tipo = 'publica' LIMIT 1`;

export function registroD1(db: D1Database): RegistroCredenciales {
  return {
    async autorizar(hash, servicio, origen) {
      const fila = await db.prepare(CONSULTA_AUTORIZAR).bind(hash, servicio, origen ?? '').first<FilaAutorizacion>();
      if (!fila) return null;
      return {
        claveId: fila.clave_id,
        aplicacionId: fila.aplicacion_id,
        tipo: fila.tipo,
        claveActiva: fila.estado_clave === 'activa',
        expiraEn: fila.expira_en,
        aplicacionActiva: fila.estado_aplicacion === 'activa' && fila.estado_usuario === 'activo',
        servicioPermitido: fila.servicio_permitido === 1,
        origenPermitido: fila.origen_permitido === 1,
        estadoServicio: fila.estado_servicio,
        limites: { diario: fila.limite_diario, porMinuto: fila.limite_minuto, publicoDiario: fila.limite_publico_diario },
      };
    },
    async origenRegistrado(origen) {
      return (await db.prepare(CONSULTA_ORIGEN).bind(origen).first()) !== null;
    },
  };
}

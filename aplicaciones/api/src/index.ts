import { crearApp } from './aplicacion.js';
import { instantaneasKv } from './almacenamiento/instantaneas-kv.js';
import { clienteRecolector } from './motor/cliente-recolector.js';
import { registroD1 } from './seguridad/registro-d1.js';

export { GobernadorCuotas } from './cuotas/gobernador.js';

/** Implementaciones Cloudflare de las dependencias: D1, DO, KV y el binding del recolector. */
export default crearApp((env) => ({
  registro: registroD1(env.REGISTRO_D1),
  gobernador: env.CUOTAS_DO.getByName('central'),
  limitadorAdmin: env.CUOTAS_DO.getByName('admin'),
  instantaneas: instantaneasKv(env.DATOS_KV),
  reloj: { ahora: () => new Date() },
  secretoClaves: env.SECRETO_CLAVES,
  limiteGlobalDiario: Number(env.LIMITE_GLOBAL_DIARIO),
  recolector: clienteRecolector(env.RECOLECTORES, env.SECRETO_INTERNO),
  secretoAdmin: env.SECRETO_ADMIN,
  origenesAdmin: env.ORIGENES_ADMIN.split(',').map((o) => o.trim()).filter(Boolean),
}));

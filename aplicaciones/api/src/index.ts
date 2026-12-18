import { crearApp } from './aplicacion.js';
import { instantaneasKv } from './almacenamiento/instantaneas-kv.js';
import { registroD1 } from './seguridad/registro-d1.js';

export { GobernadorCuotas } from './cuotas/gobernador.js';

/** Implementaciones Cloudflare de las dependencias: D1, DO y KV. */
export default crearApp((env) => ({
  registro: registroD1(env.REGISTRO_D1),
  gobernador: env.CUOTAS_DO.getByName('central'),
  instantaneas: instantaneasKv(env.DATOS_KV),
  reloj: { ahora: () => new Date() },
  secretoClaves: env.SECRETO_CLAVES,
  limiteGlobalDiario: Number(env.LIMITE_GLOBAL_DIARIO),
}));

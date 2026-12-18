import { ejecutarCiclo } from './ciclo.js';
import { tareas } from './tareas.js';

export default {
  // Sin rutas HTTP: este Worker no atiende peticiones públicas.
  async fetch() {
    return new Response(null, { status: 404 });
  },
  async scheduled(controlador, env) {
    const resumen = await ejecutarCiclo(env, new Date(controlador.scheduledTime), tareas);
    console.warn('Ciclo de recolección', JSON.stringify(resumen));
  },
} satisfies ExportedHandler<Env>;

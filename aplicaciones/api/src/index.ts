import { Hono } from 'hono';
import { responderError } from './errores.js';
import { rutaEstado } from './rutas/estado.js';
import type { Entorno } from './tipos.js';

export { GobernadorCuotas } from './cuotas/gobernador.js';

const app = new Hono<Entorno>();

// Identificador de petición para soporte y trazas; se devuelve siempre.
app.use(async (c, next) => {
  const idPeticion = crypto.randomUUID();
  c.set('idPeticion', idPeticion);
  await next();
  c.header('X-Id-Peticion', idPeticion);
});

app.route('/estado', rutaEstado);

app.notFound((c) => responderError(c, 404, 'SERVICIO_NO_ENCONTRADO', 'El recurso solicitado no existe.'));

// Nunca se expone la traza: solo se registra el error para el operador.
app.onError((error, c) => {
  console.error('Error no controlado', { idPeticion: c.get('idPeticion'), error });
  return responderError(c, 500, 'ERROR_INTERNO', 'Se produjo un error interno.');
});

export default app;

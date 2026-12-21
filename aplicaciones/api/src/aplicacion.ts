import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { responderError } from './errores.js';
import { rutaAdmin } from './rutas/admin/index.js';
import { rutaCatalogo } from './rutas/catalogo.js';
import { rutaDatos } from './rutas/datos.js';
import { rutaEstado } from './rutas/estado.js';
import { rutaIngesta } from './rutas/ingesta.js';
import type { Entorno, FabricaDependencias } from './tipos.js';

/** Construye la app con una fábrica de dependencias inyectable (pruebas de fallos). */
export function crearApp(fabrica: FabricaDependencias) {
  const app = new Hono<Entorno>();

  // Identificador de petición para soporte y trazas; se devuelve siempre.
  app.use(async (c, next) => {
    const idPeticion = crypto.randomUUID();
    c.set('idPeticion', idPeticion);
    c.set('deps', fabrica(c.env));
    await next();
    c.header('X-Id-Peticion', idPeticion);
  });

  // Rutas públicas sin datos protegidos: legibles desde cualquier origen (portal, docs).
  app.use('/estado', cors({ origin: '*', allowMethods: ['GET'] }));
  app.use('/openapi.json', cors({ origin: '*', allowMethods: ['GET'] }));
  app.use('/catalogo', cors({ origin: '*', allowMethods: ['GET'] }));
  app.route('/estado', rutaEstado);
  app.route('/', rutaCatalogo);
  app.route('/v1', rutaDatos);
  // Administración: fuera de /v1, sin cuotas públicas, con su propio secreto y CORS.
  app.route('/admin/v1', rutaAdmin);
  // Ingesta de socios que empujan datos: secreto propio por socio, fuera de claves y cuotas públicas.
  app.route('/ingesta', rutaIngesta);

  app.notFound((c) => responderError(c, 404, 'RECURSO_NO_ENCONTRADO', 'El recurso solicitado no existe.'));

  // Nunca se expone la traza: solo se registra el error para el operador.
  app.onError((error, c) => {
    console.error('Error no controlado', { idPeticion: c.get('idPeticion'), error });
    return responderError(c, 500, 'ERROR_INTERNO', 'Se produjo un error interno.');
  });

  return app;
}

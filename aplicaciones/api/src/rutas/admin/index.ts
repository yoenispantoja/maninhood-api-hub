import { Hono } from 'hono';
import { guardiaAdmin } from '../../admin/autenticacion.js';
import { okAdmin } from '../../admin/respuestas.js';
import type { Entorno } from '../../tipos.js';
import { rutaAdminFuentes } from './fuentes.js';
import { rutaAdminFuentesServicio } from './fuentes-servicio.js';
import { rutaAdminOperacion } from './operacion.js';
import { rutaAdminServicios } from './servicios.js';

/** /admin/v1: API de gestión del motor. Nunca pasa por claves ni cuotas públicas. */
export const rutaAdmin = new Hono<Entorno>();
rutaAdmin.use('*', guardiaAdmin);
rutaAdmin.get('/sesion', (c) => okAdmin(c, { actor: c.var.actor }));
rutaAdmin.route('/servicios', rutaAdminServicios);
rutaAdmin.route('/', rutaAdminFuentes);
rutaAdmin.route('/', rutaAdminFuentesServicio);
rutaAdmin.route('/', rutaAdminOperacion);

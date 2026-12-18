# 01. Producto y alcance

## Identidad y propuesta

- Marca: **ManinHood API Hub** (nombre corto: MH API Hub).
- Eslogan: **Tú desarrollas. Nosotros proporcionamos los datos.**
- Subdominio deseado: `apihub.manin-hood.com` (por confirmar).
- Repositorio y carpeta: `maninhood-api-hub` (no confundir con el CMS existente).
- Idioma: español. La audiencia prioritaria incluye desarrolladores y editores de webs en Cuba, Uruguay, Miami y España. Los datos pueden tener alcance internacional.
- Dos formas de consumo: REST JSON para integración programática y widgets para instalar mediante fragmento HTML.
- Valor: centralizar, normalizar y distribuir información útil en un único contrato, sin que cada consumidor tenga que resolver proveedores, errores, formatos o caché.

## Público

Desarrollador (crea app y consume JSON), editor (personaliza widgets públicos), propietario de una aplicación (gestiona claves y cuotas), administrador ManinHood (proveedores, estado, bloqueos, consumo). Un usuario puede tener ambos tipos de credencial, con ámbitos separados.

## Requisitos funcionales

- RF01 Catálogo público buscable por servicio/categoría; mostrar cobertura, disponibilidad, última actualización, formato y enlace a docs.
- RF02 Documentación por operación, ejemplos ejecutables, códigos de error, esquema y licencia/fuente.
- RF03 Acceso a datos solo con API Key válida. Registro inicialmente por invitación/aprobación manual (sin dependencia SMTP de pago), autoservicio público en fase posterior tras validar identidad, recuperación y abuso. Catálogo/docs/muestras ficticias públicos sin clave.
- RF04 Registrar aplicación, generar/revocar/rotar clave, limitar ámbitos y cuotas, ver consumo agregado.
- RF05 Widgets personalizables, previsualización, generación de código y copia; funcionamiento fuera de Angular.
- RF06 Recolectores independientes, configurable intervalo, última versión válida, caducidad y alertas.
- RF07 Administración aislada: gestionar estado de servicios, permisos, planes, presupuesto e incidencias.
- RF08 Página de estado con frescura y disponibilidad reales, no métricas inventadas; consola autorizada para pruebas.
- RF09 Preparado para monetización por unidades de consumo y planes, pero sin cobranza, Stripe ni contratos de SLA en el MVP.
- RF10 Consumo en español mediante rutas versionadas. Optimización por filtros, campos, límites y selección de datos.

## Alcance y prioridades

MVP técnico: /v1/efemerides, /v1/hora, /v1/divisas (internacionales), /v1/tiempo para ubicaciones admitidas, /v1/noticias y /v1/deportes solo si sus fuentes superan la aprobación de licencias; bolita cubana como candidato diferenciado sujeto a fuente válida y publicación informativa. Los primeros tres permiten probar catálogo, cálculo y fuente programada. Si una fuente no está autorizada, se mantiene como «próximamente» o fixture interno; nunca bloquear el núcleo por esa dependencia.

Beta objetivo 6–10 servicios; crecimiento gradual hacia el catálogo de 03-CATALOGO.md. Noticias es una única edición/listado curado, estilo Chismecitos, no una colección por países. Deportes es un único listado de la jornada con filtros por competición y estado (MLB, liga española, SNB, etc.). No prometer resultados en vivo sin fuente sostenible.

Fuera del MVP: servicios de precio de la luz, gasolineras, indicadores económicos locales, gestión de contenidos, marketplace de APIs de terceros, IA de pago, reenvío automático a proveedores, sistema de pagos, app móvil nativa, SSR, websocket de scores, descarga masiva, cuentas públicas sin control, alta disponibilidad contractual.

## Métricas (objetivos, no garantías)

- 0 € adicionales en infraestructura y 0 peticiones/cron/BD nuevas hacia Hostinger.
- 0 consultas a proveedor externo originadas por peticiones de clientes.
- Tiempo p95 inicial objetivo: hasta 200 ms en respuestas pequeñas con datos precargados, sujeto a medición por región; no prometer latencia fija global.
- 100 % de respuestas protegidas con clave/permiso/cuota, incluso 304.
- Datos con fuente, actualización y vigencia; 0 sobrescrituras por datos inválidos.
- Widgets básicos ligeros (objetivo <30 KB gzip para núcleo pequeño), accesibles y sin dependencias de frameworks en sitio consumidor.
- Métricas de uso, costes y último dato válido para cada servicio.

## Decisiones pendientes del propietario

Logo y verdes exactos; dominio y DNS; cuentas Cloudflare y GitHub/plan y cuotas compartidas; aprobación por fuente; cobertura de ciudades y ligas; selección final de los primeros servicios; límites que deben ofrecerse al público y condiciones comerciales. No implementar un plan de pago hasta su aprobación.

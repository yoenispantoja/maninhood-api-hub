# 06. Seguridad, autenticación, control de uso

## Credenciales y cuenta

API Key obligatoria en todo /v1 de datos. Rutas de documentación, estado sintético, catálogo, login y assets públicos no entregan datos protegidos. Registrar aplicación por usuario y emitir dos tipos de credencial con scopes:

| Tipo | Prefijo | Uso | Política |
|---|---|---|---|
| Privada | mhhub_live_ | Solo backend | Aleatoria criptográficamente fuerte, mostrar completa una vez; nunca en browser ni logs. |
| Pública | mhhub_pub_ | Widgets y frontend | Visible y revocable; solo lectura, origen/lista permitida, cuota menor, scopes explícitos. |

Generar sufijo con crypto.getRandomValues y al menos 128 bits de entropía (preferible 256 para privada). Persistir identificador/prefijo parcial y hash HMAC-SHA-256 con secreto de servidor exclusivo/rotación versionada o mecanismo equivalente revisado; nunca texto plano. Salida única tras creación; estados activa/revocada/caducada y fecha de expiración opcional. Al rotar generar nueva clave y revocar anterior según proceso explicitado; no recuperar la anterior. Comparación tiempos constantes donde proceda; consulta preparada/indexada por hash y aplicación activa.

D1 autoriza desde fuente primaria sin caché KV eventual para claves, permisos o revocaciones. Peticiones ya autorizadas e iniciadas antes de una revocación pueden finalizar; posteriores no. Verificar esta semántica y latencia en pruebas. No exponer D1 públicamente. No guardar API Keys en URLs, query string, analítica, repositorio, archivos de ejemplo o soporte.

Beta: alta privada por invitación/aprobación, acceso de cuenta mediante mecanismo revisado (preferir enlace de invitación de un solo uso, tokens cortos y sesión segura, o proveedor de identidad gratuito autorizado; no inventar auth casera). El alta pública permanece cerrada si el método no está terminado. Turnstile complementario, verificación server-side y rate limit del login. Si se introduce email transaccional, verificar coste y privacidad. Cookies de sesión HTTP-only, Secure, SameSite apropiado, CSRF para operaciones mutantes; nunca mezclar sesión de administrador con API Key de consumidor. Autorización por rol y propiedad para panel.

## Protección de widgets / frontend

Clave pública por aplicación, ámbitos mínimos y allowlist de orígenes exactos (esquema, host y puerto; sin comodines genéricos). Solicitar Origin válido para clave pública en integraciones navegador, comparar con lista, CORS acotado, preflight solo cabeceras permitidas. Origin y Referer pueden falsificarse fuera del navegador; no equivalen a secreto. Controles adicionales de ráfagas, cuota, revocación y detección de abuso. Nunca usar clave privada en Angular/React ni URL de iframe. Consola Swagger/Scalar: clave suministrada localmente por usuario, sin persistir/loguear; preferir clave pública limitada para pruebas.

## Gobernador de cuotas

Beta inicial conservadora (propuesta, ajustar con tests):
- Máximo global 5.000 peticiones autorizadas/día UTC; no anunciar capacidad hasta medida real.
- 20 aplicaciones invitadas, cuota diaria inicial 200 unidades/app compartida entre claves, 10 peticiones/minuto; widgets 100 unidades/día dentro del total de app, o ajuste aprobado. Ajuste aprobado (19/12/2026): plan `propio` para apps de ManinHood con 2.000 unidades/día, 60/min y subcuota pública 2.000, asignado manualmente; la cuota se sigue contando antes de leer la caché.
- Servicios normales 1 unidad; deportes 2; solicitud combinada fuera del MVP, si se incorpora suma unidades; 304 cuesta las mismas unidades del servicio en beta. No subir cuota si la capacidad global no lo permite.
- Conteos de plataforma incluyen tráfico rechazado y preflight; 5.000 autorizadas no garantiza máximo de invocaciones. El endurecimiento perimetral, rate limit de IP disponible sin coste, bloqueo de claves y límites gratuitos son defensas complementarias.

Secuencia: validar tamaño/operación, credencial, scopes, origen, parámetros; determinar unidades antes de leer datos; un Durable Object SQLite central beta recibe contexto de aplicación (no clave bruta) y decide/reserva de forma atómica cuota global + app por día + por minuto y, si aplica, subcuota pública. Elegir esquema compacto: fila global día, fila por app día (incluye contadores por grupo/servicio acotados), fila por app ventana; transacción sin awaits intermedios que permitan superar el límite. Medir filas/índices reales y duración; no crear DO por IP arbitrario ni escrituras ilimitadas de denegados. Evitar almacenar eventos masivos sin retención.

No servir si D1, gobernador o cuota no disponibles. Cuando no haya cupo: 429 y Retry-After apropiado. Interrupción global administrativa: denegar antes de lectura. Revocar por cuenta o app.

Contabilidad beta: reservar antes de caché, operaciones válidas admitidas consumen unidades aun si después falla entrega; registrar de forma agregada resultado/fallos cuando sea viable, sin segunda transacción por defecto. Transparencia: esta política es para acceso gratuito; antes de cobrar definir exactitud de facturación, reembolsos, idempotencia, reconciliación y qué errores cobran; no facturar con reservas aproximadas ni unidades simuladas. El total autoritativo persiste en SQLite; snapshots agregados periódicos a D1 con upsert absoluto monotónico, no suma duplicable. Retención propuesta 90 días agregados, revisar privacidad/ley; no almacenar IP bruta en logs salvo necesidad y política específica.

## Medidas complementarias

- HTTPS, headers CSP para portal, frame-ancestors según portal, evitar iframes no autorizados; widgets JS sin eval.
- Validación Zod, allowlists, límites de bytes/longitud/cantidad, prepared statements; nunca usar inputs para construir consultas SQL o URLs externas.
- Mitigar SSRF y accesos indirectos a proveedor: recolector solo hosts permitidos y sigue redirecciones validadas; no descarga imágenes a demanda. Render datos textContent o binding seguro, sanitizar URLs solo http/https, prevenir XSS y phishing.
- Protección contra acceso de objetos ajenos (IDOR), sanitizar errores/logs, no stack traces a público.
- Secretos Wrangler/Actions con ámbito mínimo; diferentes en dev/staging/prod; rotar, escaneo, dependencia pinneada y actualizaciones.
- Registro de acciones administrativas sin secretos; mínimo privilegio, MFA en cuentas del operador, backups cifrados cuando corresponda.
- Avisos y métricas de abuso sin desvelar datos personales a terceros. Publicar términos de uso, privacidad, fuentes, limitaciones, prohibición de abuso y condiciones beta. Revisar obligaciones legales antes del lanzamiento (sin afirmar cumplimiento automático).

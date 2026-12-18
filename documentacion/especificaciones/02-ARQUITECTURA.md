# 02. Arquitectura y estructura del código

## Topología

```mermaid
flowchart TD
  F[Fuentes autorizadas y catalogos] --> R[Recolectores programados]
  R --> V[Normalizar y validar Zod]
  V --> K[(KV privado: instantaneas y versiones)]
  A[Aplicacion o widget] --> W[Worker REST Hono]
  P[Portal Angular estatico] --> W
  W --> I[D1: autenticacion y permisos]
  W --> Q[Durable Object SQLite: cuota atomica]
  Q --> W
  W --> C[Cache de datos protegida]
  C --> K
  W --> A
  W --> P
  P -. administracion protegida .-> I
```

**Hostinger queda fuera del diagrama intencionadamente.** Ningún componente de ejecución reside allí. Las tareas no consultan ni exportan desde las apps existentes por defecto. Si se propone reutilizar datos de Chismecitos/ZonaDestrike, exigir revisión aparte de su carga, contrato y licencia, y preferir exportación ya existente/autorizada.

## Responsabilidades

| Componente | Tecnología | Responsabilidad |
|---|---|---|
| Portal | Angular standalone, señales cuando aporten valor, Tailwind | Inicio, catálogo, documentación, cuenta y administración; build SPA estático, lazy loading. |
| Documentación | OpenAPI 3.1 + Scalar autohospedado | Referencia interactiva en español, ejemplos y descarga de especificación. |
| API | Hono + TypeScript estricto | Validar filtros, middleware, auth, cuotas, selección de instantáneas y respuestas. |
| Instantáneas | KV con bindings privados | Datos normalizados por recurso/segmento, no expuestos en URLs estáticas. |
| Administración | D1 SQLite | Identidades, aplicaciones, claves, permisos, configuraciones, catálogo y agregados operativos. |
| Contabilización | Durable Object SQLite | Beta: un objeto gobernador central, transacción síncrona contadores por aplicación/global y ventana. Autoridad de cuotas. |
| Recolectores | Worker programado y/o script Node en GitHub Actions | Procesos independientes, adaptadores, publicación, validación, reintentos limitados. |
| Widgets | Elementos personalizados nativos + CSS encapsulado | Vista, parámetros, carga, render seguro, caché controlada. |

Diseñar una interfaz por responsabilidad: RepositorioInstantaneas, CacheDatos, RegistroCredenciales, GobernadorCuotas, AdaptadorProveedor, Reloj. Implementaciones Cloudflare aisladas de lógica de negocio. No crear un contenedor DI complejo; funciones y factories tipadas son suficientes.

## Monorepo propuesto

```text
maninhood-api-hub/
  CLAUDE.md
  AGENTS.md
  README.md
  ESTADO.md
  documentacion/especificaciones/
  aplicaciones/
    portal/                  # Angular
      src/app/
        areas/{inicio,servicios,documentacion,widgets,cuenta,administracion}/
        nucleo/{autenticacion,http,configuracion}/
        compartido/{componentes,estilos}/
    api/                     # Hono Worker
      src/
        rutas/
        middleware/
        servicios/
        almacenamiento/
        seguridad/
        configuracion/
        index.ts
      migraciones/
      wrangler.jsonc
    recolectores/
      src/{adaptadores,normalizadores,planificador,publicadores}/
      wrangler.jsonc
    widgets/
      src/{nucleo,componentes,temas}/
  paquetes/
    contratos/               # Zod y tipos derivados
    utilidades/
    catalogos/               # Datos privados autorizados, versionados
  documentacion/
    openapi.json             # Generado desde contratos/operaciones
  infraestructura/
    .env.ejemplo
  pruebas/
    integracion/
    carga/
    fixtures/
  .github/workflows/
  package.json
  package-lock.json
  tsconfig.base.json
```

Usar npm workspaces (simple), Node LTS compatible con Angular/Wrangler, versión estable compatible verificada al iniciar. Pin de versiones/lockfile, scripts `npm run dev`, `lint`, `test`, `build`, `test:integracion`, `documentacion:generar`, `test:carga`. No forzar versiones exactas sin comprobar compatibilidad vigente.

## Modelo mínimo D1

- usuarios(id, email normalizado único, estado, rol, creado_en)
- aplicaciones(id, usuario_id, nombre, estado, plan_id, creado_en)
- claves_api(id, aplicacion_id, prefijo_visible, hash, tipo, estado, expira_en, creada_en, revocada_en)
- permisos_clave(clave_id, servicio_id), dominios_clave(clave_id, origen)
- planes(id, nombre, limite_diario, limite_minuto, unidades_por_servicio, max_aplicaciones, activo)
- servicios(id, slug, estado, politica_json, licencia_estado)
- proveedores(id, servicio_id, estado, url_documentacion, licencia, aprobada_en, limite, atribucion)
- ejecuciones(id, servicio_id, inicio, fin, resultado, llamadas, escritura, error_sanitizado)
- consumo_diario(aplicacion_id, fecha_utc, servicio_id, unidades, peticiones, agregación por PK)
- incidencias(id, servicio_id, severidad, estado, descripcion, fecha)
- eventos_auditoria(id, actor_id, tipo, objeto_id, fecha, detalles_sanitizados)

Índices para email, hash/prefijo clave, aplicación/estado y agregados. Monitorizar filas leídas y escritas (incluidos índices). No fila individual de petición durante beta. SQLite del Durable Object conserva contadores autoritativos, exporta agregados idempotentes a D1 con claves únicas; no facturar con analytics aproximadas. El acceso a claves se realiza por consulta fresca/primaria; no usar KV eventual para autorizar. Verificar límites reales del DO y D1; si el gobernador único no pasa pruebas, reducir beta o diseñar partición explícita.

## API vs portal y red

URL comercial deseada única: `https://apihub.manin-hood.com` con /v1/* y portal. Fase de pruebas: portal en pages.dev, API en workers.dev, URLs configurables; validar CORS. Para producción, evaluar ruta Worker /v1/* sobre la zona autorizada y SPA estática sin ejecutar Worker en cada archivo. Si no es posible sin cambios peligrosos, utilizar dos hosts (portal apihub y API servicios-apihub) previa aprobación, no tocar otros registros ni migrar nameservers por defecto. No exponer instantáneas privadas ni credenciales mediante Pages.

## Reglas de dependencias y estado

El Worker de consumo no importa adaptadores de proveedores ni contiene secretos de ellos: separación de bundles y bindings. No utiliza fetch externo (excepto bindings internos necesarios); las autorizaciones y cache compartida son independientes. Configuración de cada servicio acotada, Zod, sin URLs arbitrarias del cliente. Metadatos de fuente preservados. La dependencia Cloudflare es deliberada y aceptada provisionalmente: asegurar portabilidad de contratos y adaptadores internos sin diseñar una segunda plataforma.

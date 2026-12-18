# 11. Entornos, despliegue, DNS y rollback

## Separación

- local: Wrangler local, D1/KV/DO emulados, catálogo de fixtures. Sin credenciales de producción, sin tráfico externo de recolección.
- staging: Pages preview y Worker de prueba, bindings y namespaces independientes y presupuestos mínimos. El uso cuenta en cuotas de la cuenta. Proteger acceso si muestra información privada.
- producción: Pages SPA estático, Worker REST, D1/KV/DO productivos, recolector aparte, rutas autorizadas. Separación de secretos y config. Namespaces no públicos. Dominio deseado apihub.manin-hood.com.

Comandos orientativos para Windows PowerShell, una vez el scaffolding defina scripts:

```powershell
Set-Location 'D:\xampp2\maninhood-api-hub'
npm ci
npm run lint
npm run test
npm run build
npm run dev
```

Claude debe escribir los scripts reales y no asumir rutas en el equipo remoto. No ejecutar wrangler deploy, pages deploy, migraciones remotas, git push o alta DNS sin autorización.

## Control de secretos y permisos

- Ejemplo de configuración solo contiene nombres/valores ficticios: API_URL, bindings DATOS_KV, REGISTRO_D1, CUOTAS_DO, MODO; no credenciales.
- .dev.vars/.env locales excluidos de Git; .env.ejemplo público sin valores reales. Secretos con Wrangler/Secrets de GitHub, tokens Cloudflare limitados a recurso/ambiente. Token de recolección solo publicación/visión requerida, separado de API y CI. Nunca token global.
- CI con permisos contents: read por defecto, SHA pinning donde proceda, no secrets para contribuciones no confiables, protección de ramas.
- Automatización: CI en PR (lint/test/build/openapi diff). Deploy manual protegido y aprobado, no automático desde cualquier rama. Workflow de recolección separado, schedule solo tras verificar costes, concurrencia 1 y timeout bajo. Desactivar manualmente o por guardián. Retención corta de logs/artifacts; sin bundles con datos no autorizados.
- Migraciones D1 versionadas, aditivas y compatibles; validar local y staging, backup antes de cambios y estrategia de rollback.

## DNS — requisito de seguridad empresarial

1. Confirmar con Yoenis quién gestiona DNS de manin-hood.com, si ya está en Cloudflare, y si apihub está libre. Identificar registros actuales únicamente para revisión; no modificarlos.
2. Mantener Hostinger con todos los registros existentes; no migrar nameservers ni cambiar A/AAAA/MX/TXT/CNAME ajenos, certificados o orígenes, ni tocar api.manin-hood.com (CMS existente).
3. Probar Pages y API mediante hosts temporales de Cloudflare. Si la zona permite ruta Worker /v1/* sin que estáticos pasen por Worker, diseñar una asociación mínima y validar. DNS externo y tipos de custom domain pueden imponer condiciones; comprobar docs actuales. Alternativa explícita de dos subdominios apihub (portal) y servicios-apihub (REST) o workers.dev temporal, solo tras aprobación. No usar proxy via Hostinger.
4. Capturar únicamente cambios previstos, reversión y TTL; solicitar autorización específica. Añadir solo el subdominio aprobado. Verificar TLS, CORS y rutas estáticas, /v1, /estado, caché y prueba de no impacto sobre sitios existentes.
5. Si solución exige alterar los DNS de clientes o cambiar nameservers sin plan de continuidad y permiso, detenerse: usar host temporal.

## Rollback y emergencia

Revertir versión de Worker/Pages compatible con datos y schema; migraciones compatibles; conservar última instantánea. Si el problema es fuente, desactivar solo recolector/servicio. Si consumo excede presupuesto, cerrar nuevas altas, suspender consumo/cron y desactivar ruta pública o Worker mediante procedimiento probado en Cloudflare; esperar reset. No asociar dominio a Hostinger como alternativa. Verificar que portales de clientes siguen intactos. Documentar quién, cuándo, qué versión y razón; no borrar datos necesarios para auditoría sin política.

## Checklist de producción

- [ ] Cuenta y cuota Free verificadas y alertas/budgets habilitados donde sean gratuitos.
- [ ] Pruebas de rutas/seguridad/cuota y medición staging.
- [ ] Licencias revisadas y atribución publicada.
- [ ] Configuración de secretos, límites, build estático y cache interna segura.
- [ ] Operadores con MFA, backup y rollback comprobados.
- [ ] DNS estrictamente aditivo y aprobado.
- [ ] Docs, términos, estado y contacto listos.
- [ ] Hostinger no recibe ni ejecuta nada para el producto.

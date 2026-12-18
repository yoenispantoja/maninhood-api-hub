# 09. Costes, cuotas y operación

## Presupuesto innegociable

0 € adicionales como objetivo de beta: sin nuevos dominios de pago, VPS, ampliación de hosting, cron en Hostinger, recursos facturables, APIs pagas o IA de pago. Hostinger Premium queda 100 % fuera de tráfico y procesos. No modificar CMS ni sitios existentes. No incluir costes actuales del dominio/hosting en este objetivo; son gastos existentes. La cifra no es garantía de perpetuidad ni capacidad.

## Cuotas verificadas (18/12/2026)

La documentación pública oficial consultada indica los siguientes límites Free; confirmar en cuentas concretas, ya que las cuotas son por cuenta o producto y pueden compartirse con proyectos existentes. No copiar máximos a la oferta comercial. El objetivo anterior de hasta 40.000 peticiones/día no es una capacidad demostrada: se reemplaza por una beta mucho más prudente de 5.000 admitidas/día tras considerar lecturas, filas escritas y cuotas compartidas.

| Recurso | Referencia gratuita vigente | Presupuesto interno inicial |
|---|---|---|
| Workers | 100.000 invocaciones/día; 10 ms CPU en solicitudes normales; 5 Cron Triggers por cuenta | objetivo <=10.000 invocaciones/día incluida reserva; 5.000 admitidas |
| Pages | recursos estáticos sin Functions sin coste por petición; 500 builds/mes Free | <=30 builds/mes o menos |
| KV | 100.000 lecturas/día, 1.000 escrituras/día, 1 GB | <=20.000 lecturas/día y <=250 escrituras/día, <=100 MB |
| D1 | 5 millones de filas leídas/día, 100.000 escritas/día y 5 GB | monitorizar <=10 % de margen asignado; índices, sin logs por request |
| Durable Objects SQLite | 100.000 solicitudes/día, 13.000 GB-s/día; 5 millones lecturas de filas y 100.000 escrituras de filas/día, 5 GB | 1 llamada autorizada por request; medir <=30.000 escrituras/día incluyendo índices, limpieza y agregados |
| GitHub Actions | bolsa de cómputo y almacenamiento dependiente de plan/repositorio; minutos pueden compartirse | 1–4 recopilaciones agrupadas/día; <=300 minutos/mes solo si hay margen real; presupuesto de pago 0 |
| R2, correo, monitor externo | no necesarios | desactivados hasta autorización |

Fuentes oficiales de infraestructura:
- Workers límites: https://developers.cloudflare.com/workers/platform/limits/
- Workers precios: https://developers.cloudflare.com/workers/platform/pricing/
- Pages: https://developers.cloudflare.com/pages/platform/limits/ y https://developers.cloudflare.com/pages/functions/pricing/
- KV: https://developers.cloudflare.com/kv/platform/limits/ y https://developers.cloudflare.com/kv/concepts/how-kv-works/
- D1: https://developers.cloudflare.com/d1/platform/pricing/
- Durable Objects: https://developers.cloudflare.com/durable-objects/platform/pricing/ y https://developers.cloudflare.com/durable-objects/platform/limits/
- Cache API: https://developers.cloudflare.com/workers/runtime-apis/cache/
- GitHub Actions: https://docs.github.com/en/billing/concepts/product-billing/github-actions
- GitHub schedule: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows

No afirmar 0 costes si otra aplicación de la cuenta consume la cuota. Revisar dashboard (plan, límites, saldo, auto-upgrade, alertas y presupuesto); el plan Free puede rechazar tráfico agotado. GitHub privado puede tener gasto si excede su bolsa; deshabilitar cobro excedente donde posible, limitar artefactos, retención y runners. No activar recursos que permitan sobreconsumo facturable sin permiso. Free no significa SLA ni disponibilidad global garantizada.

## Cálculo de capacidad de la beta

Ejemplo teórico: 20 aplicaciones × 200 unidades/día = 4.000 unidades. Cada consulta normal 1 unidad, deportes 2, por lo que 4.000 es una cota para peticiones admitidas con ese cupo. Límite global propuesto 5.000 autorizadas/día. Preflights, fallos, bots, administración, cron y pruebas son invocaciones adicionales. En el caso de 5.000 autorizadas y 1–4 lecturas KV por petición, máximo 20.000 lecturas antes de otras operaciones; por eso limitar segmentos y reservar margen. 1 consulta a DO por petición = 5.000 solicitudes de DO; si 3–4 filas escritas por reserva = 15.000–20.000 filas (más índices, limpiezas, alarmas). Medir, no extrapolar sin medición. La caché reduce procesamiento/lecturas, NO elimina la invocación de Worker ni los controles de seguridad. Todas las dimensiones limitan la capacidad real.

Una página con 1.000 visitas/día y un widget sin duplicación puede generar hasta 1.000 peticiones iniciales, más actualizaciones. No aceptar sitios de tráfico alto sin valorar capacidad. La cuota se comparte por aplicación, no por usuario final.

## Guardián de recursos

- Límite global consistente y por app, control de ejecuciones y presupuestos de KV/recolectores/GitHub. Tareas consultan contadores antes de ejecutar.
- A 50 % del presupuesto interno: alerta; 70 %: espaciar publicaciones no esenciales, reducir llamadas; 85 %: detener nuevas altas y consultas de alto coste; 95 %: suspender servicios secundarios; agotado: cortar API y cron según dimensión.
- Estado y catálogo estáticos pueden seguir disponibles cuando la API está parada. Nunca fallback a Hostinger ni proveedor ni bypass de cuota.
- Mecanismo manual fuera del circuito normal (dashboard Cloudflare / deshabilitar cron, rutas y tokens), probado previamente; un interruptor dentro del Worker no evita invocaciones de ataque. Las métricas pueden llegar retrasadas. Los límites propios no sustituyen topes efectivos de plataforma.
- No pasar a Paid automáticamente. Verificar los presupuestos efectivos y cualquier cargo por almacenamiento antes de cambios.
- No prometer 99,9 % SLA; servicio beta best-effort, cuotas y pausas transparentes.

## Operación rutinaria

Revisar semanalmente salud de servicios, licencias/cambios de origen, CPU/errores, cuota real, invocaciones, filas DB, DO duration, KV, minutos Actions, cobertura y antigüedad. Alertas solo ante condiciones accionables y sin secretos; evitar spam. Crear runbook: origen caído → mantener dato válido y degradar → investigar → suspender si licencia/frescura vencida; abuso → bloquear/revocar → confirmar métricas → reabrir de forma gradual; agotamiento → detener sin gasto, esperar reset UTC/plazo correspondiente. No publicar upstream keys en debugging.

Backups: código Git; datos permitidos versionados; exportación periódica mínima de D1/config y agregados aprobados; guardar de manera privada/cifrada según sensibilidad, verificar restauración local. No exportar claves brutas. Retención y costos de almacenamiento supervisados. Al eliminar app/usuario cumplir política de privacidad y auditoría mínima. Documentar borrado y restauración.

## Presupuesto de tiempo

Estimación para una beta pequeña, no compromiso:
- Desarrollo incremental 80–150 h + investigación de fuentes (variable) y revisión de seguridad.
- Mantenimiento 4–9 h/mes: supervisión 0,5–1, corrección de proveedores 1–3, dependencias 0,5–1, soporte 1–2, seguridad/uso 1–2.
- A 40 €/h de ejemplo, valor de tiempo mensual 160–360 € (no desembolso).
- Soporte comunitario mediante documentación, FAQ, repositorio/forma de reporte pública separada sin secretos, sin WhatsApp ni SLA para usuarios gratis. Métricas y reportes deben ser autoservicio.
- Si crece y hay interés económico, presentar al propietario mediciones y estudio de retorno antes de contratar. Monetización futura por unidades/planes, nunca asumir tarifa decidida.

## Checklist de lanzamiento gratuito

[ ] Confirmar cuota actual y compartida en Cloudflare y GitHub.
[ ] DNS aislado; ningún recurso ni solicitud en Hostinger.
[ ] Proveedores autorizados, sin costos/excedentes.
[ ] Pruebas de carga locales y ensayo remoto pequeño autorizado, dimensiones medidas.
[ ] Protección de altas, límites, repositorio privado y secretos.
[ ] Parada manual y recuperación probadas.
[ ] Términos/licencias/privacidad y soporte publicados.

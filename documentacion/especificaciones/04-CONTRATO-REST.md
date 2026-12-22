# 04. Contrato REST y documentación

## URL y convenciones

Base propuesta: https://apihub.manin-hood.com/v1. Host configurable; validar despliegue. GET /v1/{servicio}. Para recursos específicos usar subrutas solo si existe necesidad real. API Key mediante cabecera X-API-Key; nunca URL, logs o ejemplos con clave real. HTTP/JSON UTF-8. Rutas en ASCII minúsculas, guiones; propiedades y parámetros camelCase en español sin tildes. Fechas ISO 8601 UTC y fecha civil YYYY-MM-DD. IDs estables ASCII; moneda ISO 4217, zonas IANA; no traducir estándar.

## Ejemplos propuestos

```http
GET /v1/noticias?cantidad=5&campos=titulo,enlace
GET /v1/deportes?competiciones=mlb,liga-espanola,snb&fecha=2026-12-18&estado=finalizado
GET /v1/tiempo?ciudadId=montevideo-uy&dias=3
GET /v1/divisas?base=USD&tipo=oficial&mercado=oficial-cuba
GET /v1/bolita?tirada=noche
GET /v1/horoscopo?signo=cancer
GET /v1/efemerides?dia=22&mes=7&tipo=nacimientos
```

La fecha es ilustrativa. GET nunca modifica fuentes ni activa recolecciones.

## Parámetros comunes

| Parámetro | Tipo y restricciones |
|---|---|
| cantidad | entero 1–50, por defecto 10; límite por servicio/plan puede ser menor |
| pagina | entero 1–10 si operación paginable; evitar scans; devolver siguiente página |
| campos | CSV de nombres expresamente admitidos, máx 12; solo campos nivel superior en beta |
| excluir | no implementar junto a campos en MVP; posteriormente mutuamente excluyentes |
| categoria | enum por servicio; no campo de texto libre arbitrario |
| orden | enum de operaciones compatibles, por defecto estable |
| fecha | fecha civil válida, dentro del histórico conservado |
| desde/hasta | futuro, intervalo acotado y documentado |
| resumen | booleano; modo abreviado si la operación lo admite; no combinar con campos en beta |
| unidades | enum de tiempo, por ejemplo metricas/imperiales |
| incluirMetadatos | no eliminarlos en MVP: fuente y frescura siempre obligatorias |

Cada endpoint admite solo los filtros documentados. Parámetro desconocido o combinación inválida: 400. Valores semánticamente no admitidos: 422. No inferir fuente o ubicación. Normalizar espacios, mayúsculas cuando corresponda, CSV sin duplicados y en orden determinista salvo que el orden sea semántico. Rango, longitud, número de parámetros, UTF-8 y URL máximos antes de procesar. Datos máximo 128 KiB no comprimidos en beta (configurable por servicio), y máximo 50 elementos; recortar con paginación prevista, nunca mutilar JSON ni resultados sin informar. TTL de caché no configurable por consumidores.

## Respuesta exitosa

```json
{
  "exito": true,
  "datos": [
    {
      "competicion": "snb",
      "deporte": "beisbol",
      "equipoLocal": {"id": "granma", "nombre": "Granma"},
      "equipoVisitante": {"id": "las-tunas", "nombre": "Las Tunas"},
      "resultadoLocal": 5,
      "resultadoVisitante": 2,
      "estado": "finalizado",
      "inicio": "2026-12-18T18:00:00Z"
    }
  ],
  "metadatos": {
    "servicio": "deportes",
    "version": "1",
    "fuentes": [{"nombre": "Proveedor de ejemplo", "enlace": "https://example.com", "atribucion": "Ejemplo ficticio"}],
    "fechaActualizacion": "2026-12-18T20:00:00Z",
    "fechaCaducidad": "2026-12-18T21:00:00Z",
    "desactualizado": false,
    "versionDatos": "ejemplo-001",
    "paginacion": {"pagina": 1, "cantidad": 1, "hayMas": false}
  }
}
```

Ejemplo simulado sin validez deportiva. El objeto datos puede ser objeto o lista según schema explícito. No guardar datos personales de consumidores en cuerpo común. metadatos.fuentes siempre presente; para cálculo local, indicar ManinHood/cálculo y referencia. FechaActualizacion = publicación/observación real, no fecha de petición; distinguir fechaRecopilacion si hace falta. FechaCaducidad = fin de frescura; tras ella puede servirse último válido con desactualizado y advertencia hasta el máximo autorizado. desdeCache no forma parte del cuerpo común: usar cabecera diagnóstica puntual, no cambiar ETag/cuerpo entre HIT/MISS. Conservar contrato en cambios compatibles; breaking changes en /v2.

### Parcialidad

Si el servicio abarca múltiples fuentes, señalar en metadatos las coberturas disponibles y ausentes. Estado de servicio parcial y advertencias explícitas; no interpretar liga faltante como «no hubo juegos». Si ningún segmento requerido válido: 503. Paginación estable, datos sin marcador null. campos aplica solo a datos, no metadatos y respeta campos mínimos contractuales.

## Errores

```json
{
  "exito": false,
  "error": {
    "codigo": "CUOTA_AGOTADA",
    "mensaje": "Has alcanzado el límite de consumo. Inténtalo más tarde."
  },
  "metadatos": {"servicio": "noticias", "version": "1", "idPeticion": "ejemplo"}
}
```

| HTTP | Código típico |
|---:|---|
| 400 | PARAMETRO_NO_VALIDO, CONSULTA_EXCESIVA |
| 401 | CLAVE_NO_VALIDA (ausente, inválida, revocada, caducada; mensaje genérico) |
| 403 | SERVICIO_NO_AUTORIZADO, ORIGEN_NO_AUTORIZADO |
| 404 | SERVICIO_NO_ENCONTRADO, RECURSO_NO_ENCONTRADO |
| 422 | MONEDA_NO_ADMITIDA, CIUDAD_NO_ADMITIDA, FECHA_NO_ADMITIDA |
| 429 | LIMITE_TEMPORAL, CUOTA_AGOTADA, LIMITE_GLOBAL |
| 503 | DATOS_NO_DISPONIBLES, SERVICIO_SUSPENDIDO, CONTROL_NO_DISPONIBLE |
| 500 | ERROR_INTERNO (sin stacktrace) |

Para 429/503 temporal incluir Retry-After cuando sea determinable. Si la infraestructura devuelve error propio tras cuota, documentar que el formato JSON no está garantizado en esa situación.

## Cabeceras y optimización

- Content-Type: application/json; charset=utf-8, compresión gestionada por plataforma/negociación, sin duplicar.
- ETag estable derivado de versión de datos, contenido normalizado y vigencia; validar If-None-Match luego de autorización y cuota. 304 sin cuerpo, con cabeceras pertinentes. No eximir consumo del control por 304.
- Cache-Control: private, no-cache o no-store (por sensibilidad) en respuesta exterior, sin CDN pública que evada Worker. Payload limpio almacenado internamente; ver 05.
- X-Id-Peticion y cabeceras de cuota documentadas (X-Cuota-Limite, X-Cuota-Restante, X-Cuota-Reinicio) calculadas por aplicación, nunca guardadas en caché común. CORS por tipo de clave y orígenes permitidos; Vary: Origin si aplica; no reflejar origen arbitrario.
- Tamaño medido con UTF-8 y gzip, uso de campos/proyección antes de serializar. Para 304 cobrar las mismas unidades del servicio en beta (reserva previa), aclarar en docs; requests fallidas 4xx/5xx siguen consumiendo capacidad de plataforma aunque política contable sea diferente.

## Ejemplo futuro de integración desde backend

```bash
curl 'https://apihub.manin-hood.com/v1/noticias?cantidad=5&campos=titulo,enlace' \
  -H "X-API-Key: ${MH_CLAVE_API}"
```

Nunca insertar la clave privada en environment.ts de Angular. Ejemplo navegador con clave pública:

```ts
// La clave pública es visible; restringir servicio, cuota y origen en el portal.
const consulta = new URLSearchParams({ cantidad: '5', campos: 'titulo,enlace' });
const respuesta = await fetch(urlApi + '/v1/noticias?' + consulta, {
  headers: { 'X-API-Key': clavePublica }
});
if (!respuesta.ok) throw new Error('No se pudieron consultar las noticias');
const resultado = await respuesta.json();
```

## Documentación OpenAPI

Contrato de operación generado con Zod + mapeo compatible OpenAPI 3.1; fuente de verdad única, snapshot versionado. Incluir securitySchemes tipo apiKey en header X-API-Key; tags en español, operación única estable, schema de query/response/errors, ejemplos reales revisados y ficticios etiquetados, restricciones, copyright/licencia, cobertura, frecuencia y límites. No incrustar credenciales reales. Docs estática sin llamadas automáticas. Descarga /openapi.json, importación Postman, snippets curl, JS/fetch, Angular (clave pública), Python y PHP/Laravel (privada del servidor).

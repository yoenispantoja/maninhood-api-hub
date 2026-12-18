# 05. Recopilación, almacenamiento y caché

## Principio

Recopilar una vez, distribuir muchas. Separar totalmente el proceso de lectura y escritura. Ninguna petición a /v1 provoca consulta al origen externo, cron, recálculo costoso ni actualización bajo demanda.

## Adaptadores

Cada módulo declara una configuración validada + adaptador de lectura externo + normalizador puro + schema + publicación. Interfaz orientativa:

```ts
interface AdaptadorProveedor<T> {
  identificador: string;
  obtener(contexto: ContextoRecopilacion): Promise<unknown>;
  normalizar(origen: unknown): T;
}
```

El contexto contiene endpoint fijo aprobado, timeout, reloj, credencial de proveedor si aplica y presupuesto restante. Nunca parámetros URL de consumidor. Recolectores pueden importar contratos y catálogos; API pública solo importa normalizadores de consulta y almacenamiento, no código de origen externo.

## Flujo de actualización

1. Planificador obtiene tareas debidas; bloquea solapamientos por servicio y usa presupuesto de operaciones.
2. Lee fuente permitida con timeout de 8–15 s según proveedor, tamaño máximo, content-type; usa ETag/If-Modified-Since cuando la fuente permita ahorrar.
3. Verifica esquema, fecha, cobertura, rangos, duplicados, atribución, licencia, enlaces seguros. Tratar textos como no confiables.
4. Si el resultado es inválido, vacío inesperado o expirado, conserva último válido; incidencia y reintento con espera exponencial y jitter (máximo 2, respetar Retry-After).
5. Si es válido, genera versión, hash, fecha observación/recopilación, caducidad y antigüedad máxima. Publica como escritura única de instantánea JSON por recurso; mantener respaldo anterior. Para múltiples segmentos, escribir versiones completas y manifest solo al terminar; validar en lecturas eventual consistency y no mezclar versiones.
6. No escribir si ETag/hash no cambia salvo necesidad documentada de actualizar observación. Registrar duración, llamadas, escrituras, resultado y campos de cobertura.

En KV no existe transacción general multi-key. Para beta preferir snapshot autocontenido por clave y tamaño acotado que permita 1 lectura. Copia anterior en clave separada cuando cambie; manifest versionado, si necesario, debe tener protocolo robusto y tolerar propagación eventual. Nunca guardar secretos en snapshot.

## Claves de almacenamiento

```text
datos:1:efemerides:07-22
datos:1:divisas:internacional
datos:1:tiempo:montevideo-uy
datos:1:deportes:2026-12-18
datos:1:noticias:edicion
respaldo:1:noticias:edicion
```

Catalogar los segmentos y guardar solo históricos permitidos/configurados. Noticias/deportes beta: hasta 7 días si licencia permite; clima solo último pronóstico, tasas últimos 7 días si autorizadas; datos de calendario pueden ser duraderos. Limpiar historiales caducados y verificar cuota de borrado. Preservar versiones de catálogos en repositorio privado si sus condiciones lo permiten. No exponer instantáneas mediante CDN público, endpoints de debug o archivos estáticos.

## Caché de lectura

- L0: catálogos estáticos privados empaquetados en Worker (solo pequeños y con permisos), y cálculo local ligero. No usar JS global mutable como fuente de verdad.
- L1: caché Cache API del Worker con contenido de datos compartido, si se valida en entorno real; local al centro de datos, no confiar en replicación/hit ratio. No publicar directamente en regla CDN pública.
- L2: KV de snapshot normalizado, una lectura en caso ideal. D1 no es almacén de datos informativos. Para respuestas complejas leer pocos segmentos (máx 4 en beta, con peso diferenciado).
- L3 opcional: R2 para objetos grandes únicamente tras aprobación de productos/condiciones de gasto; no activar en MVP.
- Aplicación y navegador: ETag, petición condicional; widgets guardan resultados de vista en memoria durante su sesión. Ninguna caché del navegador se considera verificación de autorización.

Orden de solicitud: validar formato/servicio y coste máximo → autenticar/autorizar → reservar cuota atómica → consultar caché interna de datos → KV/cálculo local → validar frescura/permisos → filtrar/proyectar → construir respuesta y cabeceras por peticionario. Si control no disponible, devolver error y no servir datos. Revisar política para resultados fallidos (06). Separar caché de contenido de autenticación/consumo; nunca almacenar header de API key, sesión, cuota, Origin, cookie o identidad en entrada compartida.

Clave caché = versión API + servicio + segmento + filtros canonicalizados + perfil de contenido/permiso cuando cambia resultados. Evitar miles de variantes: cachear snapshot común, no cada proyección arbitraria; en L1 usar solo variantes populares permitidas y TTL limitado. Si se usa versión de snapshot, resolverla sin multiplicar lecturas innecesarias. Claves sintéticas internas no accesibles por red. El TTL debe cortar al caducar frescura/antigüedad y evitar respuestas incorrectas. El hash/ETag debe cambiar si cambian datos o estado de vigencia. Cache API no garantiza stale-while-revalidate; implementar último válido explícitamente. Si una versión nueva tarda en propagarse por KV, la API muestra la versión que realmente sirvió.

## Programación

Un cron general ligero (ej. cada 30 min, UTC) evalúa intervalos por servicio, sin ejecutar todo a cada disparo. Ajustar según máximo de CPU y hasta 5 triggers gratuitos de cuenta; verificar límites de cron específicos y medir. Trabajos complejos/batches irregulares en Actions: 1–4/día inicialmente, concurrency, timeout-minutes, sin loops en runners. Las fechas civiles/horarios de publicación usan zona IANA, UTC para planificación y contabilidad. Evitar minuto 00 para tareas de Actions, que pueden sufrir retrasos.

- 1 pasada simultánea; tope por ejecución y por día (llamadas + escrituras + tiempo).
- Configuración por servicio y segmento; noticias cada 1–3 h, clima cada 1–3 h, deportes 30–60 min durante ventana, divisas según fuente, bolsa de datos diarios madrugada local aplicable. Presupuestos reales deben considerar número de ciudades/ligas.
- Si se requiere intervalo menor, evaluar cuota y proveedor; no prometer live.
- Modo manual admin autentica operador y programa trabajo asíncrono acotado, no ejecuta proveedor directamente dentro de una petición pública.
- Siempre mantener un interruptor global y por recolector; registrar última ejecución e incidencia.

## Frescura y recuperación

Config de ejemplo (orientativa):

```json
{
  "servicio": "noticias",
  "habilitado": false,
  "actualizacionMinutos": 120,
  "timeoutSegundos": 10,
  "maximoReintentos": 2,
  "vigenciaSegundos": 7200,
  "antiguedadMaximaSegundos": 21600,
  "cantidadMaxima": 50,
  "maximoBytes": 131072
}
```

Si caducó pero se permite servir último válido, exito true + desactualizado true + advertencia y fecha reales. Si no hay datos o excede antigüedad máxima, 503. En alertas, tiradas y deportes, el dato anterior no debe presentarse como evento actual. Fecha histórica válida puede consultarse etiquetada como histórica. No mostrar 200 con datos inventados. Proveedor caído no implica fallo total de ManinHood; informar degradación.

## Presupuesto orientativo de recolección

Noticias 12/día + tecnología 4/día + divisas 8/día + tiempo 12×4=48/día + deportes 24/día + bolita 6/día + horóscopo 1/día + otros 10/día = 113 actualizaciones/día de ejemplo, no llamadas garantizadas. Varias fuentes, intentos y respaldos multiplican llamadas/escrituras. Comenzar mucho menor: límite interno 150 llamadas externas/día y 250 escrituras KV/día incluyendo backups y limpiezas, condicionado a cuota/operaciones compartidas. Si un servicio no cabe, espaciarlo o deshabilitarlo.

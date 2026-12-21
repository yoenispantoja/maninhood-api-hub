# Ficha de fuente: deportes (`/v1/deportes`)

| Aspecto | Decisión |
|---|---|
| Servicio | Uno solo y parametrizable: `competicion` (`snb`, `copa-mundial-2026`; se amplía en el catálogo del contrato) y deporte (`beisbol` primero, `futbol` después). Sin APIs por país o liga |
| Coste | 2 unidades por petición (`/v1/deportes` y `/v1/deportes/posiciones`) |
| Fuente 1 | **ZonaDeStrike**, que EMPUJA sus datos (aprobado por Yoenis el 19/12/2026). La plataforma no consulta a ZonaDeStrike ni a Hostinger |
| Estado | `en_pruebas` (404 en público) hasta que lleguen datos reales; publicarlo es un paso aparte desde /admin |
| Datos publicados | Solo hechos: equipos (código y nombre), marcador, estado, hora UTC, fase, estadio y posiciones. Nunca crónicas, fotos ni logos |
| Descartados | openfootball (sus últimos marcadores son del 20 de septiembre) y la statsapi de MLB (sin permiso de uso) |

## Contrato

`GET /v1/deportes?competicion=&fecha=&estado=&equipo=&cantidad=&pagina=&campos=` (encuentros, orden cronológico; sin hora al final) y `GET /v1/deportes/posiciones?competicion=&grupo=`.

- `marcador {local, visitante}`: **null cuando no hay marcador, nunca 0-0**. La ingesta rechaza un marcador en `programado`/`aplazado`, un medio marcador y un `en_juego`/`final` sin marcador.
- `estado`: `programado`, `en_juego`, `final`, `suspendido`, `aplazado`. `fechaHoraUtc` en UTC (null si el calendario no la fija). `fecha` filtra por día de Cuba.
- Cobertura: `metadatos.advertencias` avisa de `coberturaParcial` (declarada por la fuente), de competiciones sin datos y de datos desactualizados con su fecha. `desactualizado` es verdadero si alguna competición servida lo está.
- Frescura: vigencia 3 h, límite 26 h (pasado el límite no se sirve: 503, nunca se rellena). Una lectura de KV por competición pedida (máximo 2).
- Posiciones: `puesto` por grupo según el `orden` de la fuente; `puntos` solo en fútbol (3 por victoria, 1 por empate).

## Ingesta autenticada: `POST /ingesta/deportes`

- Secreto propio `SECRETO_INGESTA_DEPORTES` (Cloudflare secret; distinto de `SECRETO_ADMIN`, ≥ 40 caracteres), cabecera `Authorization: Bearer …`. Se revoca cambiando el secreto o rechazando/pausando la fuente `zonadestrike-deportes` en /admin: pausarla además **borra las instantáneas de deportes** y el servicio deja de servir al instante. Ningún valor secreto vive en el repositorio.
- Cuerpo ≤ 256 KB (413 si lo supera, también sin `Content-Length`), JSON estricto con Zod (campos desconocidos, ids repetidos, marcadores incoherentes → 422 sin repetir el valor recibido).
- Una competición por envío. `generadoEn` no puede ser futuro (+5 min) ni de hace más de 26 h (422) ni anterior o igual a lo ya publicado con contenido distinto (409).
- **Idempotente**: se calcula una versión por contenido (`deportes-<huella>`); si no cambió, 200 `sin_cambios` sin escribir. Solo se renueva la marca de tiempo al consumir 3/4 de la vigencia (2,25 h) para que el servicio no caduque.
- Presupuesto: como mucho **60 escrituras de KV al día** para deportes (de las 250 del proyecto); agotado → 429 `PRESUPUESTO_AGOTADO` con `Retry-After` y se conserva lo último.
- Cada envío aceptado deja un evento de auditoría `ingesta.deportes` (actor `zonadestrike`, competición, resultado y recuentos; nunca el secreto).
- Respuestas: 200 `publicada`/`sin_cambios`; 400 JSON roto; 401 secreto; 409 fuente no aprobada o envío anterior; 413; 422; 429; 503 ingesta sin configurar.

## Presupuesto

Ingesta: 0 llamadas externas. Escrituras de KV: en temporada ≈ 1 por cambio de marcador y competición (envíos cada 30–60 min en ventana de juego) y ≈ 1 cada 2,25 h sin cambios: ≤ 60/día por tope. Lecturas públicas: 1–2 de KV por petición.

## Qué falta (nada se ha inventado)

No hay todavía datos reales: el servicio queda `en_pruebas` hasta el primer envío de ZonaDeStrike y revisar su contenido. Pendiente: confirmar el origen de los datos de ZonaDeStrike (Federación Cubana de Béisbol: revisar sus términos) y el enlace público de crédito que enviará en `fuente.enlace`. Estadísticas de jugadores (bateo/pitcheo) quedan para una fase posterior. Cambio necesario en ZonaDeStrike: `documentacion/fuentes/zonadestrike-envio-deportes.md`.

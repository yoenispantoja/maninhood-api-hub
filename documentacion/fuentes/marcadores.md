# Marcadores (`/v1/marcadores`)

Resultados y partidos de varios deportes en el mundo, incluidos los que se juegan ahora. Sustituye al antiguo `/v1/deportes` (nunca se publicó; sin compatibilidad que mantener): el deporte se reparte en servicios independientes con fuentes y ritmos distintos (**marcadores** mundiales, estadísticas del **béisbol cubano** y **noticias deportivas**). Estado: `en_pruebas`; las dos fuentes están `pendiente`: solo Yoenis las aprueba.

## Contrato

- Parámetros: `deporte` (futbol, baloncesto, beisbol, futbol-americano), `competicion`, `estado` (programado, en_juego, final, aplazado, **sin_resultado**), `fecha` o la ventana `desde`/`hasta` (máx. 7 días, **día de Cuba**), `equipo` (texto sin acentos, ≥ 3 letras, o abreviatura), `cantidad`, `pagina`, `campos`. Cuesta 1 unidad.
- Sin parámetros: primero lo que se juega ahora, luego lo de hoy y luego los últimos resultados (no se lista el calendario futuro: se pide con `fecha` o `estado=programado`).
- Elemento: `id`, `deporte`, `competicion`, `fase`, `fechaHoraUtc`, `local`/`visitante` (`nombre`, `abreviatura`), `marcador` (**null cuando se desconoce, nunca 0-0**), `estado`, `actualizadoEn` (la última modificación que declara la fuente; puede ser antigua y no se disimula).
- `sin_resultado` es una ampliación del enunciado original (4 estados): el partido pasó su duración máxima y la fuente no lo da por terminado ni publica resultado. Existe en OpenLigaDB (Premier League y Eredivisie tienen partidos pasados sin resultado). Mostrarlo como `final` o `aplazado` sería falso.
- Metadatos: `fuentes` con su atribución, `cobertura` por competición (`al_dia`, `desactualizada`, `sin_datos`, con su última verificación) y `advertencias` (no es tiempo real ni oficial; ODbL; competiciones sin datos o desactualizadas).
- El estado se calcula al servir con el reloj (`estadoEfectivoMarcador`): empieza «en_juego» a la hora de inicio y deja de serlo tras la duración máxima del deporte (fútbol 180 min, baloncesto 210, béisbol 300, fútbol americano 270). OpenLigaDB solo dice `matchIsFinished`; **nada de esto es «tiempo real»**.
- Una competición con partidos en juego se declara `desactualizada` si no se verificó hace más de 60 min; en reposo, 14 h.

Competiciones del catálogo (el código y la temporada son los de la fuente y viven en `paquetes/contratos/src/servicios/marcadores.ts`; ligas como `uel2026` cambian de código cada año): `premier-league` (pl), `champions-league` (ucl; **no** `ucl2026`, vacía), `europa-league` (uel2026), `conference-league` (uecl2026), `bundesliga` (bl1), `eredivisie` (ERE), `nba`, `mlb`, `nfl`. NHL no se usa: su Games exige plan de pago.

## Fuente A: OpenLigaDB (fútbol europeo)

- API pública sin clave: `https://api.openligadb.de`. Licencia **ODbL 1.0** (https://www.openligadb.de/lizenz): uso comercial y redistribución con atribución; «compartir igual» si se redistribuye una base modificada. Atribución exacta: «Datos de OpenLigaDB (www.openligadb.de), licenciados bajo ODbL 1.0». Cada respuesta la lleva en `metadatos.fuentes` y `advertencias`, junto con la declaración de que **los datos derivados de OpenLigaDB que ofrece este servicio se ofrecen bajo ODbL 1.0**. Términos de uso: https://www.openligadb.de/nutzungsbedingungen (revisados el 21/12/2026).
- Condiciones de la API (las que indicó el propietario, cumplidas por el colector): consultar `getlastchangedate/{liga}/{temporada}/{jornada}` antes de descargar y bajar la jornada solo si cambió; como mucho 1 petición por liga cada 30–60 s (el colector no baja de 15 min por liga); backoff ante 429/5xx (reintentos acotados con `Retry-After`); caché central (KV); User-Agent descriptivo; cron en minutos 7, 22, 37 y 52 para no coincidir con otros.
- Se descarga **una jornada** (`getmatchdata/{liga}`, la vigente), no la temporada (250 KB–1 MB). Medido: la jornada más pesada (Champions, 18 partidos, 81 KB) se convierte en ≈ 0,5 ms (workerd, en caliente).
- Son datos de voluntarios: pueden retrasarse o faltar. El colector no inventa: un marcador desconocido es null; el final es el último resultado que no sea de descanso ni de penales; en juego, el del último gol; sin goles, desconocido.
- Se descartan escudos (`teamIconUrl`) y todo lo que no sean hechos.
- Prueba real (21/12/2026, local, una sola pasada manual, 7 llamadas: robots.txt + 6 ligas): 46 partidos guardados (16,8 KB en KV): bundesliga 9, premier-league 10, champions-league 0 (los 18 partidos de la jornada 6 son de hace > 7 días y la poda los retiró), europa-league 0 (ídem), conference-league 18, eredivisie 9. 16 quedaron `sin_resultado` (Premier League y Eredivisie, ya pasados y sin resultado en la fuente).

## Fuente B: balldontlie (NBA, MLB, NFL)

- Términos (https://www.balldontlie.io/terms), sección 6: permiten conservar, redistribuir, vender y construir API derivadas, también comerciales; no exigen atribución (se da igual: «Datos de balldontlie (www.balldontlie.io)»). Los derechos de terceros (ligas, equipos) no están cubiertos (sección 11): no se publican escudos ni logos.
- Plan gratuito: clave obligatoria y **5 peticiones/min**; `Games` es gratis en NBA (`/v1/games`), MLB (`/mlb/v1/games`) y NFL (`/nfl/v1/games`); en NHL exige ALL-STAR (9,99 USD/mes): no se usa.
- Adaptador escrito con **las formas documentadas** y probado solo con fixtures sintéticos. **No se ha contrastado con una respuesta real**: no hay clave y no se crea ninguna cuenta. Hasta entonces el adaptador es una hipótesis razonada. Campo de ciclo de vida: `status_state`.
- La clave sale del secreto del Worker de recolectores `CLAVE_BALLDONTLIE` (`wrangler secret put CLAVE_BALLDONTLIE --env staging`); jamás se guarda en el repositorio ni se muestra. **Sin ella la fuente se omite** (aviso en el resumen del colector: «balldontlie omitida: falta el secreto CLAVE_BALLDONTLIE…»), sin ninguna petición.
- Una petición por deporte con `dates[]` = ayer, hoy y mañana (UTC) y `per_page=100`. `scheduled` trae puntuación 0 en la fuente: es «sin jugar», no un 0-0 (se publica null).

## Ritmo y presupuesto

Un cron propio cada 15 min (`7,22,37,52 * * * *`; con el de noticias y el de colectores son 3 de los 5 que admite la cuenta Free por entorno desplegado: **producción necesitaría otros 3 y no cabrían**; revisar antes de desplegar producción). El colector decide qué toca:

- Liga con partidos en juego o a punto de empezar (10 min antes): cada ≥ 15 min; OpenLigaDB primero con `getlastchangedate` (1 llamada) y solo baja la jornada si cambió (+1).
- El resto: una descarga cada 8 h por liga (también descubre el cambio de jornada).
- Tope de 3 ligas por pasada (CPU de 10 ms en Free); 9 en la pasada manual del operador. Primero las ligas en juego y, dentro de cada grupo, la verificada hace más tiempo.
- Una sola instantánea `datos:1:marcadores:partidos` (≈ 17 KB): una escritura por pasada que cambie algo, no una por liga. La verificación se guarda redondeada a 30 min para no reescribir sin necesidad.

### Presupuesto

El tope de 150 llamadas/día del proyecto es **propio** (09-COSTES), no un límite de la plataforma. Hoy se usan ≈ 126 (hasta ≈ 139; ver `tiempo.md`). Por defecto, marcadores recibe **24 llamadas y 40 escrituras de KV al día** (variables `MAXIMO_LLAMADAS_MARCADORES_DIA` y `MAXIMO_ESCRITURAS_MARCADORES_DIA` en `wrangler.jsonc`; el 150/250 global sigue mandando).

| Escenario | Llamadas/día | Escrituras KV/día | Qué consigue |
|---|---|---|---|
| A. **Por defecto (hoy)** | 24 (≈ 126 + 24 = 150; con el peor día de divisas, el tope global de 150 recorta) | 40 | Solo barridos: 9 competiciones × 3 lecturas (27) + 2 de robots.txt ya superan 24, así que cada una se refresca cada ≈ 10–11 h. **Sin cobertura en vivo.** Honesto: la cobertura sale `desactualizada` en cuanto hay un partido en juego |
| B. **Propuesta** (necesita aprobación) | 96 | 60 | Barrido cada 12 h (≈ 20 con robots) + ≈ 76 para vivo: 38 verificaciones de 2 llamadas (getlastchangedate + jornada) ≈ 3 horas de una liga a 15 min en tres ligas a la vez. Para que quepa: tope global a 200 y recortes de −25 (noticias a 180 min −17, tiempo de la diáspora a una lectura al día −8): 101 + 96 = 197 |
| C. Solo fútbol europeo + NBA | 60 | 50 | Sin MLB/NFL (fuera de temporada MLB en diciembre); vivo ≈ 36 llamadas |

Las cifras de B y C son estimaciones por cálculo, no medidas en producción. Cambiar de escenario es cambiar dos variables y, para B, el tope global. Por defecto no se supera el presupuesto actual.

## Estado de verificación

- Verificado: OpenLigaDB real (local, una pasada), conversión, estados, presupuesto, retirada al instante (fuente pausada/rechazada: cero peticiones; además borra la instantánea) con pruebas.
- **No** verificado: balldontlie real (sin clave); CPU en workerd de producción; comportamiento durante una jornada con partidos en juego reales.

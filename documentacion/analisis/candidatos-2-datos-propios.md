# Análisis de candidatos — apartado 2: datos propios y consumo interno

Análisis del 19/12/2026 según el método del apartado 1 de
`documentacion/especificaciones/12-CANDIDATOS.md`. **No es implementación**: nada de esto
se codifica ni se despliega sin aprobación de Yoenis. Los ejemplos son ficticios y están
etiquetados como tales.

Estado de partida verificado en el repositorio (19/12/2026):

- Servicios con código: `hora` (cálculo local, todas las zonas IANA), `efemerides` y `divisas`
  (internacional, solo fixtures; BCU/BCC pendientes), `tiempo` (MET Norway, fuente
  `pendiente`), `noticias` (motor completo, fuentes `pendiente` salvo ejemplos).
- Widget `<mh-hub-widget>` con tipos `hora`, `divisas`, `efemerides`; distribuciones
  tarjeta/compacto/cintillo; 4,2 KiB gzip; reglas de 08-WIDGETS cumplidas (visibilidad,
  `document.hidden`, ETag, parada ante 401/403, Retry-After, deduplicación).
- Cuotas beta (06): 200 unidades/día por app, 10/min, subcuota pública de widgets 100/día;
  servicios normales 1 unidad, deportes 2; 304 cuesta lo mismo.
- Presupuestos internos (09): ≤150 llamadas externas/día, ≤250 escrituras KV/día,
  5.000 peticiones admitidas/día.

---

## 2.1 Serie Nacional y estadísticas desde ZonaDeStrike — `/v1/deportes`

1. **Problema y consumidor.** Consumidores iniciales: ZonaDeStrike (marcadores en
   cintillo), Chismecitos (marquesina) y sitios ManinHood. Hoy cada app lee su propia BD o
   no muestra resultados; ningún dev externo tiene la SNB normalizada en español. Es el dato
   diferenciador más fuerte para la diáspora (La Habana, Miami, Madrid siguen la pelota).
2. **Contrato.**
   - `GET /v1/deportes?competiciones=snb&fecha=AAAA-MM-DD&estado=programado|en_juego|final|suspendido&equipo={codigo}&cantidad=1..50`.
     `competiciones` y `estado` enum cerrados; `equipo` enum de códigos de la temporada
     (p. ej. `GRA`, `IND`), validado contra el catálogo de equipos de la exportación.
   - Ítem: `id`, `competicion` (`snb`), `temporada`, `fase` (`clasificatoria|repechaje|semifinal|final`),
     `fechaHoraUtc`, `local {codigo,nombre}`, `visitante {codigo,nombre}`,
     `marcador {local:number|null, visitante:number|null}` (**null si no hay marcador,
     nunca 0-0**), `estado`, `estadio|null`, `actualizadoEn`.
   - Metadatos: fuente(s), `coberturaParcial: boolean` y `jornadasFaltantes[]` cuando falte
     una jornada; `actualizadoEn`, `caducaEn`, `estado` (`fresco|desactualizado`).
   - Subruta `/v1/deportes/estadisticas?tipo=bateo|pitcheo&equipo&jugador&cantidad` **solo
     en fase B**, si una app propia la consume realmente. `jugador` sería id estable de la
     exportación, no texto libre.
   - Errores: 400 filtro mal formado; 422 `COMPETICION_NO_ADMITIDA`/`EQUIPO_NO_ADMITIDO`;
     503 `DATOS_NO_DISPONIBLES` si no hay instantánea válida; fuera de temporada,
     200 con lista vacía y `estado: "sin_encuentros"` (no error).
   - Ejemplo ficticio etiquetado: `{"local":{"codigo":"EJ1","nombre":"Equipo ejemplo"},"marcador":{"local":null,"visitante":null},"estado":"programado"}`.
3. **Fuente y derechos.** Dato propio de ZonaDeStrike **derivado de scraping de la
   Federación Cubana de Béisbol** (y, en el pasado, de beisbolencuba.com).
   - Resultados, calendario y posiciones son **hechos**; en general los hechos no tienen
     derechos de autor, pero la base de datos y los textos/fotos de la FCB sí pueden
     tenerlos. **Pendiente**: revisar términos de la web de la FCB y de cualquier fuente
     secundaria que use ZonaDeStrike (URL, fecha, si prohíben extracción automatizada).
   - Solo se publicarían campos factuales (equipos, marcador, estado, fecha); nunca
     crónicas, fotos ni logos de equipos/FCB.
   - Curaduría: los jobs de ZonaDeStrike; Yoenis es responsable editorial.
   - Estado de la ficha: **pendiente**.
4. **Recolección.** La exportación es un **artefacto JSON versionado** (esquema propio, con
   `generadoEn` y `temporada`) producido por los jobs que ZonaDeStrike ya ejecuta. El
   recolector lo lee; nunca consulta la BD ni la API en vivo de ZonaDeStrike.
   - **Dónde vive el artefacto** (decisión abierta, ver final): que el job existente lo
     *empuje* al Hub o lo publique en un sitio fuera de Hostinger. Leerlo desde el hosting
     de ZonaDeStrike sería una petición nueva a Hostinger y lo prohíbe la decisión 4.
   - Frecuencia: agenda diaria + cada 30–60 min solo en ventana de juego y solo si el job
     de origen ya actualiza con esa cadencia. Fuera de temporada, 1 vez/día.
   - Validación: Zod; equipos del catálogo; marcador 0–99 o null; fecha dentro de la
     temporada; sin duplicados por `id`; `generadoEn` no futuro y no más viejo que 26 h.
   - Si el artefacto falla: se conserva el último válido como `desactualizado`, se registra
     incidencia y nunca se rellena un marcador.
5. **Almacenamiento y caché.** `datos:1:deportes:{fecha}` (≈ 2–6 KB por jornada) y
   `datos:1:deportes:estadisticas:{tipo}` en fase B (≈ 20–60 KB). Histórico 7 días en beta
   si los derechos lo permiten. 1 lectura KV por petición (2 si se piden 2 fechas; máx. 4).
   Antigüedad máxima: 90 min en ventana de juego, 26 h fuera.
6. **Coste.** Si el artefacto se empuja: 0 llamadas externas. Si se lee de un sitio fuera
   de Hostinger: ≈ 25–40 lecturas/día en temporada, ≈ 1 fuera. Escrituras KV solo si
   cambia: ≈ 10–30/día en temporada. Cabe en 09-COSTES.
7. **Cuota.** 2 unidades por petición (06); 304 cuesta igual en beta.
8. **Widget.** Tipo `deportes`, distribución cintillo y tarjeta; filtros allowlist
   `competiciones=snb`, `equipo`; refresco mínimo 30 min en ventana de juego, 60 min fuera;
   atribución visible «Datos: ZonaDeStrike / FCB · ManinHood API Hub».
9. **Riesgos.** Scraping de la FCB que se rompe al cambiar su web (mitigado con último
   válido + `desactualizado`); riesgo legal si la FCB prohíbe extracción automatizada;
   carga sobre ZonaDeStrike (mitigada: artefacto, no consulta); datos de jugadores son
   públicos y deportivos, no sensibles, pero no se publican datos personales fuera de lo
   deportivo. Si la fuente desaparece: el servicio queda en 503 tras caducar, sin inventar.
10. **Veredicto: B (tras validar).** Es el candidato más valioso, pero no hay ficha de fuente
    aprobada ni artefacto definido. **Condición de desbloqueo:** (a) Yoenis elige cómo sale
    el artefacto de ZonaDeStrike sin tocar Hostinger; (b) se revisan y registran los
    términos de la FCB; (c) existe un artefacto real de muestra con su esquema. Cumplidas
    las tres, pasa a **A** solo resultados/calendario; estadísticas siguen en B.
    Pruebas: T01–T06, T08, T12, T13 + casos «jornada sin marcador → null», «artefacto
    caducado → desactualizado/503», «equipo desconocido → 422».

## 2.2 Marquesina de noticias y datos — componente, no endpoint

1. **Problema y consumidor.** Chismecitos y sitios ManinHood primero; después cualquier blog
   cubano que pegue una línea. Hoy cada sitio arma su propio ticker o no tiene. Es el
   widget que distribuye la marca.
2. **Contrato.** **Sin endpoint agregado en el MVP**: `distribucion="cintillo"` con
   `servicios="noticias,divisas,tiempo,deportes"` (allowlist) y el widget compone en
   cliente pidiendo a cada servicio con la clave pública. Un `/v1/marquesina` solo se
   reevalúa si el coste en unidades lo justifica (sumaría las unidades de cada servicio).
   Sin HTML libre; cada ítem lleva fuente y enlace https validado.
3. **Fuente y derechos.** Hereda la de cada servicio. Hoy **ninguna fuente de noticias está
   aprobada** salvo Asere como recomendada; divisas y tiempo, pendientes. La marquesina no
   puede publicar nada que el servicio de origen no publique.
4. **Recolección.** Ninguna propia: consume instantáneas ya publicadas.
5. **Almacenamiento y caché.** Ninguno nuevo. En el navegador, memoria por clave+consulta con
   ETag (ya implementado).
6. **Coste.** 0 llamadas externas y 0 escrituras KV nuevas. Peticiones: una por servicio
   incluido y refresco. Con 4 servicios y refresco de 60 min (deportes 30 min): ≈ 4–6
   unidades/hora por visitante activo deduplicado por pestaña → **riesgo real de quemar la
   subcuota pública (100/día) en un sitio con tráfico**. Mitigación: la memoria del widget
   se comparte por página, pero no entre visitantes; con tráfico alto hace falta caché
   compartida (ver riesgo).
7. **Cuota.** Suma de unidades de cada servicio (deportes 2). 304 cuesta igual en beta.
8. **Widget.** Cintillo con pausa/control, `prefers-reduced-motion`, IntersectionObserver,
   suspensión con `document.hidden`, deduplicación, parada ante 401/403, Retry-After
   (todo ya existe en el núcleo). Refresco mínimo 60 min noticias/tasas/tiempo, 30–60 min
   deportes. Atribución visible por ítem.
9. **Riesgos.** Consumo de cuota por visitante (cada navegador pide por su cuenta): en un
   sitio como Chismecitos con miles de visitas, 100 unidades/día se agotan en minutos.
   Opciones a decidir: subcuota pública específica mayor para apps propias, o caché de
   borde por (servicio, consulta) antes de contar unidad (exige revisar 06 porque hoy se
   cuenta antes de la caché). Contenido de terceros en sitios ajenos multiplica el riesgo
   legal si la fuente no está aprobada.
10. **Veredicto: A (beta) como componente**, limitado a servicios con fuente aprobada en
    cada momento (hoy solo `hora`; `tiempo` en cuanto apruebes MET Norway). **Condición
    para incluir noticias/divisas/deportes:** fuente aprobada en cada servicio. **Condición
    para usarlo en sitios de tráfico alto:** decidir la política de cuota pública (ver
    decisiones). Pruebas: T18, T19 + «cintillo sin servicios válidos no se renderiza»,
    «429 → respeta Retry-After y no reintenta en bucle».

## 2.3 Widgets de servicios existentes

1. **Problema y consumidor.** Blog y sitios ManinHood, Chismecitos (hora y tiempo),
   ZonaDeStrike (marcadores). Devs externos después.
2. **Contrato.** Sin endpoints nuevos: reutilizan `/v1/hora`, `/v1/divisas`, `/v1/tiempo`,
   `/v1/deportes`.
3. **Fuente y derechos / 4. Recolección / 5. Almacenamiento.** Heredados del servicio.
   Lo único nuevo es el **histórico para el mini gráfico de tasas**: exige una fuente cuya
   licencia permita conservar y redistribuir serie histórica.
6. **Coste.** 0 externo; unidades según servicio. Hora triple: **1 petición** y luego
   cálculo local en el navegador (el widget avanza el reloj sin volver a pedir).
7. **Cuota.** 1 unidad (hora, divisas, tiempo), 2 (marcadores).
8. **Widget.** Configurador + snippet escapado + atribución «Datos de ManinHood API Hub» +
   prueba en HTML, Angular, React y WordPress (la galería ya lo hace para los 3 tipos
   actuales).
9. **Riesgos.** Los mismos de cada fuente; el histórico de tasas es el único riesgo nuevo.
10. **Veredictos por widget:**
    - **Hora triple Habana/Miami/Madrid — A.** Ya posible con el widget actual
      (`zonas=America/Havana,America/New_York,Europe/Madrid`); falta solo un preajuste en
      el configurador. Sin bloqueo.
    - **Tiempo por ciudad — A en cuanto apruebes la fuente MET Norway** (CC BY 4.0,
      compatible con uso comercial con atribución). Falta tipo `tiempo` en el widget.
    - **Tasas con mini gráfico — B.** Tasas actuales: bloqueadas por fuente (BCU/BCC sin
      condiciones verificadas; informal sin permiso). Mini gráfico: además necesita
      histórico con licencia. **Desbloqueo:** fuente de tasas aprobada que permita
      histórico.
    - **Marcadores — depende de 2.1 (B).**

---

## Presupuesto recalculado (si se aprueba lo propuesto)

| Servicio | Llamadas externas/día | Escrituras KV/día |
|---|---|---|
| Tiempo (MET Norway, 4 ciudades) | ≈ 33 | ≤ 8 |
| Noticias (fuentes aprobadas, hoy 1) | ≈ 24–48 | ≈ 12–24 |
| Deportes SNB (artefacto empujado / leído) | 0 / ≈ 40 | ≈ 10–30 |
| Marquesina y widgets | 0 | 0 |
| **Total** | **≈ 57–121** (≤ 150) | **≈ 30–62** (≤ 250) |

Cabe en 09-COSTES con margen. El cuello de botella no es la recolección, es la **cuota de
widgets por visitante** (2.2).

## Decisiones que necesito de Yoenis

1. **Cómo sale el artefacto de ZonaDeStrike sin tocar Hostinger** (bloquea 2.1):
   - (a) *Recomendado:* el job existente de ZonaDeStrike, al terminar, envía el JSON al Hub
     (`POST` autenticado a un endpoint de importación). Es una petición saliente más dentro
     de un job que ya existe, no un cron ni una BD nueva; necesito tu OK porque añade una
     llamada desde ese proyecto.
   - (b) El job publica el JSON en un sitio fuera de Hostinger (p. ej. un repositorio
     GitHub o un bucket gratuito) y el recolector lo lee.
2. **Cuota pública de widgets en apps propias** (bloquea 2.2 en sitios con tráfico): subir la
   subcuota de tus apps propias, o permitir caché compartida por consulta antes de contar
   la unidad (cambia una regla de 06-SEGURIDAD).
3. **Aprobar MET Norway** como fuente de tiempo (desbloquea el widget de tiempo y lo mete en
   la marquesina).

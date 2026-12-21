# Fichas de fuente: divisas

**Decisión de Yoenis (18/12/2026):** usar el Banco Central del Uruguay (BCU) y el Banco
Central de Cuba (BCC) en lugar del BCE. **Ninguna de las dos está aprobada todavía**:
falta verificar condiciones de uso y redistribución. Hasta entonces el recolector usa el
adaptador simulado (`divisas-simulado`) con tasas sintéticas marcadas como fixture, que
solo se publican en `MODO=local`.

La API presenta los tipos como informativos, nunca como cotización operativa. Los oficiales son
los de cada banco; el mercado informal-cuba es una referencia publicada por un medio, no oficial.

## BCU — Banco Central del Uruguay (cubre UYU)

| Campo | Valor (verificado el 18/12/2026 salvo indicación) |
|---|---|
| Página de condiciones | https://www.bcu.gub.uy/Paginas/Condiciones-de-uso.aspx — **no se pudo leer** desde el entorno de trabajo (error del servidor); hay que leerla antes de aprobar |
| Acceso técnico | Servicio web SOAP público: `https://cotizaciones.bcu.gub.uy/wscotizaciones/servlet/awsbcucotizaciones?wsdl`, operación `Execute` con `FechaDesde`, `FechaHasta` (AAAA-MM-DD), `Grupo` y `Moneda` (códigos numéricos del BCU). Fuente: ejemplo comunitario https://gist.github.com/rodrigocabraln/f45cb07ec2597810d57b13b621714fb3; confirmar con documentación oficial del BCU |
| Autenticación | No aparece en los ejemplos públicos; confirmar |
| Frecuencia | Diaria en días hábiles (por confirmar en la fuente oficial) |
| Cobertura prevista | Cotizaciones del peso uruguayo frente a USD, EUR, ARS, BRL y otras que publique el BCU |
| Formato | XML/SOAP: el adaptador debe convertirlo a JSON en el recolector, nunca en la ruta pública |
| Configuración prevista | cada 240 min, vigencia 36 h, antigüedad máxima 5 días, timeout 10 s, 2 reintentos, 64 KiB |

## BCC — Banco Central de Cuba (cubre CUP)

| Campo | Valor (18/12/2026) |
|---|---|
| Publicación | El BCC publica a diario las tasas oficiales vigentes. Desde el 18/12/2025 conviven tres tasas: 24 CUP/USD (personas jurídicas), 120 CUP/USD (personas físicas) y una tasa flotante diaria (≈410 CUP/USD al estrenarse) para exportadores y otros oferentes. Fuente: https://www.swissinfo.ch/spa/el-banco-central-de-cuba-estrena-su-nueva-tasa-oficial-en-los-410-pesos-por-d%C3%B3lar/90662286 |
| Monedas publicadas | USD, EUR, CAD, MXN, GBP, JPY y otras (ejemplo de 19/12/2025: https://www.directoriocubano.info/?p=128845) |
| Canal oficial | Sitio del BCC (bc.gob.cu). **No se encontró una API ni un fichero de datos documentado**; las búsquedas solo devolvieron prensa |
| Condiciones de uso | **Sin localizar.** Hay que encontrar el aviso legal del sitio o pedir permiso por escrito al BCC |
| Riesgo técnico | Si solo existe la página HTML, el adaptador dependería de su maquetación (frágil) y habría que confirmar que el raspado está permitido. No se usarán endpoints privados ni se eludirán controles |
| Decisión de contrato | Publicar las tres tasas por separado con su segmento (`juridicas`, `fisicas`, `flotante`); nunca mezclarlas en una sola cifra |

Las tasas del mercado informal (p. ej. elTOQUE) no son del BCC y quedan fuera.

## BCC y tasa informal CUP (19/12/2026)

Revisión de las páginas oficiales y **decisión del propietario**: se usa la API pública del BCC aunque sus términos piden autorización (ver «Decisión de Yoenis»). La tasa informal se añadió el 21/12/2026 (ver «Mercado informal-cuba»).

### BCC (tasas oficiales)

| Aspecto | Hallazgo |
|---|---|
| Canal | https://www.bc.gob.cu/tasas-de-cambio: 13 monedas (USD, EUR, CAD, RUB, MXN, CNY, GBP, JPY, CHF, AUD, SEK, NOK, DKK) en CUP, por «Segmento I, II y III» (no figuran con las etiquetas 24/120/flotante), descarga XLSX del histórico |
| API | La propia página anuncia `https://api.bc.gob.cu/v1/tasas-de-cambio/` (tasas vigentes, por fecha, histórico, SDMX-JSON, feed.json) con documentación en `https://api.bc.gob.cu/docs`. **La documentación respondió 403 al consultarla** y no se ha esquivado, así que no se han podido leer ni su forma de autenticación ni sus condiciones |
| Términos (https://www.bc.gob.cu/terminos) | Contenido protegido por la ley cubana de propiedad intelectual; entre los usos prohibidos figura «copiar, reproducir o distribuir contenido sin autorización». No mencionan automatización ni atribución; contacto legal@bc.gob.cu |
| robots.txt de www | Permite el sitio salvo `/api`, `/widget`, `/admin`… (la API vive en otro host, sin robots.txt: 404) |

**Veredicto de la revisión: no aprobable sin permiso** (superado por la decisión del propietario, más abajo). Existe un canal oficial estructurado, lo que es la mejor noticia posible, pero los términos prohíben redistribuir sin autorización y la documentación de la API no se pudo leer. Gratis no equivale a redistribuible. Para desbloquearlo: Yoenis (o el proyecto) pide autorización escrita a legal@bc.gob.cu para leer `api.bc.gob.cu` y servir las tasas por segmento con atribución al BCC, y se lee `/docs` desde un navegador normal (autenticación, límites, caché). Además el contrato `/v1/divisas` debe ampliarse (hoy solo admite el fixture internacional): mercado `oficial-cuba`, monedas del BCC y segmentos I–III sin mezclarlos.

### Decisión de Yoenis (19/12/2026): BCC aprobada con riesgo asumido

- Fuente `bcc-api-tasas` registrada `aprobado` en la migración `0023` (auditoría con actor `migracion`), con la nota: «Aprobada por Yoenis el 19/12/2026 sobre la API pública del BCC; sus términos piden autorización para reproducir: riesgo asumido por el propietario, solicitar permiso formal». Atribución: «Banco Central de Cuba».
- Endpoint (el mismo que usa el cliente PHP del propietario): `GET https://api.bc.gob.cu/v1/tasas-de-cambio/historico?fechaInicio=AAAA-MM-DD&fechaFin=AAAA-MM-DD&codigoMoneda=USD`, `Accept: application/json`. Respuesta real capturada el 19/12/2026 (una única lectura, guardada en `pruebas/fixtures/divisas/bcc-historico-usd-2026-12-19.json`): `[{"fecha":"2026-12-19","tasaOficial":24,"tasaPublica":120,"tasaEspecial":932}]`. Cabeceras vistas: límite de 300 peticiones por ventana, `Cache-Control: public, max-age=60`, ETag y Last-Modified. `api.bc.gob.cu/robots.txt` devuelve 404 (permitido).
- No se comprobó si omitir `codigoMoneda` devuelve las 13 monedas en una sola llamada (solo se autorizó una lectura real): el colector hace **13 llamadas al día** (una por moneda) más 1 de robots.txt, y solo vuelve a leer si el BCC aún no publicó hoy (una llamada por intento). Si se confirma que una sola llamada basta, el colector se simplifica.
- Contrato: `/v1/divisas?mercado=oficial-cuba` devuelve filas `{base: <moneda extranjera>, moneda: 'CUP', tasa: CUP por unidad, tipo, fecha, mercado}`; `tipo` = `oficial` (24 CUP/USD), `publica` (120) o `especial` (flotante diaria; 932 el 19/12). La correspondencia con las tasas del BCC (jurídicas, físicas, flotante) se infiere de los valores y debe confirmarse con la documentación del BCC. Filtros: `base` (una de las 13), `tipo`, `monedas=CUP` (la única moneda destino).
- Colector `divisas-cuba.ts` (segundo cron, cada 6 h hasta que el BCC publique la tasa del día de Cuba; vigencia 36 h, límite 5 días; 1 escritura KV al día). Servicio `en_pruebas`: Yoenis lo publica desde /admin. Pendiente: solicitar permiso formal a legal@bc.gob.cu. Nota: en MODO local el ciclo antiguo de divisas (fixture internacional) comparte el nombre de servicio en el registro de ejecuciones y puede retrasar al colector; no ocurre en staging ni producción, donde esa tarea no se ejecuta.

### Tasa informal (mercado CUP)

| Fuente | Hallazgo | Veredicto |
|---|---|---|
| elTOQUE | Tiene una «API oficial de tasas informales» (`tasas.eltoque.com/docs`) pero el texto accesible no incluye términos, token ni límites; sus condiciones editoriales prohíben el uso automatizado (ya `no_recomendada`); Chismecitos retiró las tasas por esas condiciones. Obtener token es crear una cuenta | No usar hasta leer términos y con permiso escrito (decisión de Yoenis) |
| Periódico Cubano (la fuente de Chismecitos) | HTML de un medio privado; devolvió 403 a la consulta y no hay términos legibles ni API. Raspar su tabla repite el caso de CiberCuba | Descartada |
| CiberCuba (respaldo de Chismecitos) | Su aviso legal prohíbe extraer o reutilizar contenido (ver apagones.md) | Descartada el 19/12; **aprobada el 21/12/2026 por decisión de Yoenis** (ver más abajo) |

Una tasa informal no tiene emisor oficial; cualquier fuente es un medio o un proyecto con sus propios derechos. Alternativa: tasa informal solo como enlace/titular, o con permiso escrito de elTOQUE.

## Mercado por defecto y BCU (21/12/2026)

- `/v1/divisas` sin `mercado` usa ahora `oficial-cuba` (contrato OpenAPI 0.7.0). `internacional` se conserva en el contrato y responde 503 `DATOS_NO_DISPONIBLES` («aún no tiene una fuente aprobada») mientras no haya fuente. En `oficial-cuba` `monedas` solo admite `CUP`; los widgets de divisas dejan de enviarlo y usan `base` (USD por defecto).
- **Veredicto BCU: no se construye el colector `oficial-uruguay`.** Las condiciones de uso (https://www.bcu.gub.uy/Paginas/Condiciones-de-uso.aspx, leídas el 21/12/2026) permiten reproducir el material solo para uso personal, académico u organizacional, sin modificarlo, sin fines de lucro y citando la fuente, y dicen que «queda estrictamente prohibida la redistribución, recirculación, retrasmisión o comercialización» sin autorización expresa; cualquier otro uso requiere autorización escrita del Departamento de Comunicación Institucional. No mencionan las cotizaciones ni el acceso automatizado, y no se localizó una página oficial del servicio web con otros términos (la URL de Cotizaciones consultada devolvió 404). Una API pública que sirve las tasas, con previsión de servicio de pago, es redistribución y comercialización. Para desbloquearlo: solicitar autorización escrita al BCU. Sin migración ni código.

## Mercado informal-cuba (21/12/2026)

**Decisión de Yoenis (21/12/2026):** incluir las tasas informales en `/v1/divisas`, tomadas como en Chismecitos, **mientras CiberCuba responde a la solicitud de permiso**. Mismas condiciones que apagones: solo gratuito, crédito y enlace a CiberCuba en cada respuesta, y retirable al momento si lo piden.

- Fuente `cibercuba-cambio-informal` (migración `0046`, `aprobado`, con evento de auditoría): https://www.cibercuba.com/tags/cambio-moneda, bloque `div.tasa` (encabezado con día y hora de Cuba, más tres filas USD, EUR y MLC en CUP). Comprobado el 21/12/2026: 200, unos 186 KB, `robots.txt` no bloquea. Ese día: «Lunes, 21 Diciembre, 2026 - 04:00», USD 968, EUR 1011, MLC 567.
- **No se usa Periódico Cubano** (responde 403 con un reto de Cloudflare: no se elude) ni elTOQUE (sus condiciones prohíben el uso automatizado).
- Es una **referencia informal publicada por un medio de comunicación, no una tasa oficial**: cada respuesta lo advierte en `metadatos.advertencias` y las filas llevan `mercado: informal-cuba` y `tipo: informal`. MLC no es un código ISO 4217: solo se admite en este mercado.
- **Sin `mercado`, `/v1/divisas` devuelve juntas todas las tasas del día** de oficial-cuba e informal-cuba (no internacional, que solo responde, con 503, si se pide). `mercado`, `base` y `tipo` filtran en ambos. Si un mercado no tiene instantánea (fuente pausada o sin lectura válida) se devuelven los demás con un aviso. La frescura es por mercado: `desactualizado` solo es verdadero si lo están todos, y un aviso nombra el mercado desactualizado y su fecha. Cada mercado cuesta una lectura de KV; la cuota sigue siendo 1 unidad y el ETag cambia si cambia cualquiera.
- Colector (mismo `divisas-cuba.ts`, segmento `informal-cuba`, módulo `divisas-informal.ts`): una lectura condicional como mucho cada 6 h (**2 a 4 lecturas al día**, más 1 de `robots.txt` cada 24 h), recorte con `indexOf` del bloque `div.tasa` y lectura lineal (sin analizar los 186 KB). Comprobaciones: EUR/USD entre 0,7 y 1,6; MLC/USD entre 0,25 y 1,5; 0 < tasa ≤ 1e6; fecha no futura. Si fallan o la página cambia se conserva el último valor válido y se registra una incidencia. Vigencia 24 h, límite 5 días (pasado el límite deja de servirse).
- **Retirada independiente:** rechazar o pausar la fuente desde /admin borra `datos:1:divisas:informal-cuba` (la API pública solo lee KV) y el mercado deja de servirse al instante (503 si se pide, aviso si se pide todo); el mercado oficial no se toca. Lo comprueba una prueba.
- Pendiente: solicitar permiso formal a CiberCuba.

## Antes de aprobar (lo decide Yoenis)

1. BCU: leer las condiciones de uso y confirmar que permiten redistribuir las
   cotizaciones en una API propia, con atribución, y en el futuro en un servicio de pago.
2. BCC: localizar el canal oficial y sus condiciones, o pedir autorización escrita.
3. Fijar el texto de atribución exacto de cada fuente.
4. Ampliar el contrato `/v1/divisas` con el parámetro `fuente` (`bcu` | `bcc`) y el
   segmento para Cuba; hoy el contrato solo admite las 30 monedas del fixture.
5. Añadir el adaptador real con `hostsPermitidos` explícitos (`cotizaciones.bcu.gub.uy`,
   `www.bc.gob.cu`), cambiar `licencia` a `aprobada` en
   `aplicaciones/recolectores/src/tareas.ts` y la fila de `servicios` a `activo`.

## Descartada

- BCE (tipos de referencia del euro): sustituida por decisión de Yoenis. No cubre UYU ni CUP.

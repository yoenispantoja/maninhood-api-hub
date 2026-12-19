# 12. Candidatos a analizar — análisis profundo para módulos, services y features

Documento de entrada para Claude Code. No es una orden de implementación: es la
materia prima para que cada candidato se analice contra 01-PRODUCTO,
02-ARQUITECTURA, 03-CATALOGO, 04-CONTRATO-REST, 05-DATOS-Y-CACHE,
06-SEGURIDAD-Y-CUOTAS, 08-WIDGETS, 09-COSTES-Y-OPERACION y
10-PRUEBAS-Y-ROADMAP, y solo pase a módulo/service/feature con aprobación de
Yoenis. Sustituye a la versión superficial anterior de este mismo número.

## 0. Decisiones de Yoenis que gobiernan todo el análisis (2026-12-19)

1. **Público final**: todos los cubanos por el mundo. La diáspora emigrada,
   miles de personas que consumen apps a diario, es la audiencia; Cuba, Miami
   y España son núcleos, no el límite. Todo candidato debe responder: ¿le
   sirve a un cubano en La Habana, en Miami, en Madrid, en Montevideo, en
   Toronto o en Ciudad de México? Si solo sirve a uno, debe justificarse.
2. **Visión**: ser la matriz de recursos —datos y componentes— que todo
   desarrollador de productos para cubanos pueda necesitar. No competir en
   APIs genéricas contra las listas públicas; el foso es el dato cubano
   curado, normalizado y con enlaces comprobados.
3. **Primeros consumidores**: las apps propias de Yoenis (Chismecitos,
   ZonaDeStrike, blog, sitios ManinHood) mediante widgets, marquesinas de
   noticias, tiempo y tasas. Un candidato que ninguna app propia consuma en
   la beta baja de prioridad, salvo que su valor externo sea excepcional.
4. **Datos propios**: zonadestrike.net corre jobs internos que scrapean
   fuentes de la FCB y registran estadísticas en su BD. Compartir esos datos
   vía API Hub es deseado, pero 02-ARQUITECTURA exige revisión aparte de
   carga, contrato y licencia, y preferir exportación ya existente/autorizada.
   Ningún candidato puede añadir peticiones, cron ni BD nuevas a Hostinger:
   la exportación debe ser un artefacto que el recolector lea, no una
   consulta en vivo contra los proyectos existentes.
5. **Excluido**: décimas y décima del día. Es algo muy propio de Yoenis. No
   crear módulo, endpoint, widget ni fixture de décimas, aunque 03-CATALOGO
   lo liste como prioridad C; esa fila queda anulada por esta decisión.
6. **Restricciones heredadas, no negociables en el análisis**: GET /v1/...
   con X-API-Key; sin endpoint por país, liga o proveedor; la actualización
   la decide la plataforma, nunca el cliente; 0 € adicionales y Hostinger
   100 % fuera del circuito; cada fuente es candidata hasta verificar
   licencia, cuota y redistribución; toda respuesta con fuente, fecha de
   actualización y caducidad; nunca datos inventados; último válido con
   `desactualizado` antes que error, y 503 antes que dato falso.

## 1. Método de análisis obligatorio por candidato

Para cada candidato, Claude debe producir una ficha con estos apartados y
dejarla registrada antes de proponer código. Sin ficha completa no hay módulo.

1. **Problema y consumidor**: quién lo consume (app propia primero, dev
   externo después), qué hace hoy sin este servicio y qué deja de resolver.
2. **Contrato**: ruta, filtros (enum cerrados, nunca texto libre arbitrario),
   schema Zod de respuesta, campos mínimos contractuales, ejemplos ficticios
   etiquetados, errores 400/422/503 específicos.
3. **Fuente y derechos**: ficha de proveedor según 03-CATALOGO (URL de
   términos, fecha de revisión, licencia, redistribución comercial y no
   comercial, atribución, derechos de texto/imagen/logo, límite de caché,
   cuotas, costes, cobertura, expiración, fallback, estado). Si la fuente es
   curaduría propia, declarar quién cura, con qué criterio y cada cuánto se
   revisa.
4. **Recolección**: adaptador, normalizador puro, frecuencia real de cambio,
   timeout, reintentos acotados, validación (schema, rangos, duplicados,
   enlaces seguros), qué invalida una instantánea y qué conserva el último
   válido.
5. **Almacenamiento y caché**: clave KV `datos:1:{servicio}:{segmento}`,
   tamaño estimado de instantánea, histórico conservado y su licencia,
   vigencia y antigüedad máxima, lecturas KV por petición (máx. 4 segmentos
   en beta), si cabe en L0 empaquetado o exige KV.
6. **Coste**: llamadas externas/día, escrituras KV/día incluyendo respaldo y
   limpieza, invocaciones Worker estimadas con el consumo propio, y encaje
   en los presupuestos internos de 09-COSTES (≤150 llamadas externas/día y
   ≤250 escrituras KV/día al inicio, 5.000 peticiones admitidas/día).
7. **Cuota y unidades**: unidades por petición (1 normal, 2 si es pesado
   como deportes), comportamiento 304, límites por plan.
8. **Widget**: si procede, tipo, filtros allowlist, distribución
   (tarjeta/compacto/cintillo), refresco mínimo, atribución visible.
9. **Riesgos**: fiabilidad de la fuente, enlaces que se caen, datos
   sensibles o personales, riesgo legal, riesgo de abuso, qué pasa si la
   fuente desaparece.
10. **Veredicto**: A (beta), B (tras validar), C (futuro) o rechazado, con
    motivo y con la condición que lo desbloquearía si está bloqueado.

## 2. Candidatos de datos propios y consumo interno (prioridad de análisis 1)

### 2.1 Serie Nacional y estadísticas desde ZonaDeStrike — /v1/deportes

- **Valor**: es el dato diferenciador más fuerte y ya existe: jobs que
  scrapean la FCB y estadísticas en BD propia. Ninguna lista pública de APIs
  sirve la SNB normalizada en español.
- **Contrato**: extender el /v1/deportes de 03-CATALOGO con
  `competiciones=snb`, `fecha`, `estado`, `equipo`; subruta solo si hay
  necesidad real para `/v1/deportes/estadisticas` con `tipo=bateo|pitcheo`,
  `equipo`, `jugador`, `cantidad`. Marcador ausente = null, nunca 0-0.
  Cobertura parcial declarada en metadatos si falta una jornada.
- **Fuente y derechos**: dato propio, pero procede de scraping de la FCB;
  analizar términos de la fuente original y qué parte es hecho factual
  (resultados, posiciones) frente a contenido protegido. La exportación
  desde ZonaDeStrike debe ser artefacto programado (JSON) que el recolector
  lee; prohibido consultar la BD o el hosting en vivo desde el Worker.
- **Recolección**: agenda diaria + cada 30–60 min en ventana de juego, solo
  si la exportación lo sostiene sin cargar el origen. Fuera de temporada,
  frecuencia mínima y estado «sin encuentros» válido, no error.
- **Almacenamiento**: `datos:1:deportes:{fecha}`, histórico 7 días en beta
  si la licencia lo permite; estadísticas como instantánea por tipo.
- **Coste**: 1 lectura de exportación por actualización; escrituras KV según
  jornadas. Unidades: 2 por petición, como ya define 06-SEGURIDAD.
- **Widget**: marcadores SNB en cintillo y tarjeta; consumidor inicial
  ZonaDeStrike y marquesina.
- **Riesgos**: dependencia de un scraping que puede romperse si la FCB cambia
  su sitio; mitigación: último válido con `desactualizado`, incidencia
  registrada, nunca marcador inventado.

### 2.2 Marquesina de noticias y datos — componente, no endpoint

- **Valor**: es el widget que distribuye la marca: titulares, tasas, tiempo
  y resultados en una cinta que cualquier blog cubano pega con una línea.
  Consumidor inicial: Chismecitos y sitios propios.
- **Contrato**: no crear endpoint agregado en el MVP (06-SEGURIDAD lo deja
  fuera); el widget compone en cliente con clave pública y scopes mínimos,
  o se analiza un `/v1/marquesina` solo si el coste en unidades y la caché
  lo justifican, sumando unidades de cada servicio incluido.
- **Reglas 08-WIDGETS**: pausa y control del cintillo, reduced-motion,
  IntersectionObserver, suspensión si `document.hidden`, deduplicación de
  peticiones idénticas, ETag, parada ante 401/403, respeto a Retry-After.
- **Riesgo**: una marquesina en un sitio de tráfico alto puede quemar la
  cuota de la app; refresco mínimo conservador (60 min noticias/tasas/tiempo,
  30–60 deportes) y cuota pública menor dentro del total de la app.

### 2.3 Widgets de servicios existentes

Hora triple Habana/Miami/Madrid (cálculo local tras una consulta con clave),
tasas con mini gráfico (histórico solo si la licencia lo permite), tiempo por
ciudad del catálogo admitido, marcadores. Cada uno con configurador, snippet
escapado, atribución «Datos de ManinHood API Hub» y prueba en HTML plano,
Angular, React y WordPress según 08-WIDGETS.

## 3. Directorios curados: el foso de la diáspora (prioridad de análisis 2)

Estos candidatos comparten patrón: catálogo propio versionado en
`paquetes/catalogos`, chequeo programado de enlaces, respuesta cacheable,
coste casi cero. El valor no es el dato suelto, es que esté curado, normalizado
y vivo. El análisis debe definir el modelo de curaduría: quién añade, quién
revisa, cada cuánto, y cómo se marca un enlace caído sin borrar la ficha.

### 3.1 Directorio de medios cubanos — /v1/medios

- Filtros: `tipo=radio|tv|prensa|blog`, `provincia`, `pais`, `estado`,
  `cantidad`, `pagina`. Campos: id estable, nombre, tipo, provincia/país,
  url, urlStream, urlRss, idioma, estadoEnlace, fechaVerificacion.
- Chequeo diario de enlaces y streams con timeout corto y presupuesto
  acotado; un stream caído se marca, no se oculta ni se sustituye por otro.
- Derechos: enlazar y describir es factual; no redistribuir audio/video ni
  logos sin permiso; el widget de radio reproduce el stream del origen en el
  cliente, nunca lo proxifica el Worker.
- Widget: «escucha tu emisora» con selector por provincia.

### 3.2 Gestiones y trámites — /v1/gestiones

- Filtros: `pais` (residencia), `tema` (consular, extranjeria, nacionalidad,
  pasaporte, legalizacion, educacion, salud), `institucion`.
- Campos: id, titulo, pais, tema, institucion, urlOficial,
  requisitosResumen (texto propio breve), estadoEnlace, fechaRevision.
- Cobertura inicial sugerida: Cuba, España, EE. UU. y consulados cubanos en
  el mundo; ampliar por demanda de la diáspora, no por enumeración infinita.
- Riesgo: requisitos que cambian; el resumen nunca sustituye la fuente
  oficial y la respuesta lo declara; fecha de revisión siempre visible.

### 3.3 Páginas amarillas y teléfonos útiles — /v1/directorio

- Filtros: `categoria` (salud, banco, telecomunicaciones, transporte,
  emergencia, institucion), `provincia`, `pais`.
- Solo datos públicos de instituciones; ningún dato personal de particulares.
  Teléfonos en formato internacional validado.

### 3.4 Apps frecuentes de cubanos — /v1/apps

- Filtros: `categoria` (recargas, remesas, paqueteria, clasificados,
  transporte, comunicacion), `plataforma`.
- Campos: nombre, paraQueSirve (texto propio), urlOficial, plataformas.
  Sin logos ni capturas sin permiso; sin enlaces de afiliado encubiertos: si
  algún día hay afiliación, se declara en metadatos.

### 3.5 Geografía de Cuba — /v1/geografia

- Dataset estático versionado: provincias, municipios, códigos postales,
  prefijos telefónicos, coordenadas de cabeceras. Filtros: `provincia`,
  `municipio`. Cabe en L0 empaquetado si el tamaño lo permite.
- Componente asociado: selector de provincia/municipio y buscador para
  formularios, reutilizable por cualquier dev.

### 3.6 Glosario y refranes cubanos — /v1/glosario, /v1/refranes

- Catálogo propio curado; refranes tradicionales y cubanismos con definición
  propia. Útil para apps de contenido y para asistentes que hablen cubano.
  Sin copiar diccionarios protegidos.

## 4. Datos vivos de Cuba (prioridad de análisis 3, dependen de fuente)

### 4.1 Apagones — /v1/apagones

- Ya está en 03-CATALOGO como B. Filtros: `provincia`, `fecha`, `bloque`.
- Condición de desbloqueo: parte público con licencia o exportación
  autorizada; nunca inferir horarios ni prometer predicción. Histórico
  propio solo si la fuente lo permite. Widget de tarjeta por provincia.
- Riesgo principal: fiabilidad y vigencia; un apagón de ayer presentado como
  hoy destruye la confianza. Antigüedad máxima estricta y 503 si caduca.

### 4.2 Tasa informal CUP — /v1/divisas?mercado=informal

- Ya previsto en 03-CATALOGO y bloqueado hasta permiso. El análisis debe
  resolver la ficha de proveedor antes que el contrato: quién publica, con
  qué licencia, si permite histórico y redistribución comercial futura.
- Informativo, nunca cotización operativa garantizada; dirección base →
  destino y fecha siempre explícitas; no mezclar mercados en una respuesta.

### 4.3 Normativas y leyes — /v1/normativas

- Filtros: `tema`, `tipo`, `fecha`, `cantidad`, `pagina`. Campos: titulo,
  tipo, fechaPublicacion, resumenPropio, urlFuente (Gaceta Oficial).
- Nunca texto completo si no hay permiso; el resumen es propio y breve.
  Recolección según publicación oficial, con deduplicación por identificador.

### 4.4 Remesas, recargas y paquetería — /v1/remesas, /v1/paqueteria

- Solo precios públicos con fecha de actualización y enlace al proveedor;
  verificar términos de cada proveedor antes de comparar. Riesgo: precios
  que cambian y comparaciones que parezcan recomendación comercial; declarar
  carácter informativo y orden neutro documentado.

### 4.5 Precios de referencia — /v1/precios

- Rangos agregados (vivienda, autos, electrodomésticos, mercados
  agropecuarios), nunca anuncios completos ajenos ni datos de particulares.
  Metodología de agregación documentada o no se publica.

### 4.6 Salud, educación, emprendimiento, transporte, agro

- Salud: hospitales y farmacias por provincia como directorio; turnos solo
  con fuente oficial vigente.
- Educación: calendario escolar y universidades como catálogo anual.
- Emprendimiento: actividades permitidas e impuestos resumidos desde la
  normativa, enlazando a /v1/normativas; sin asesoría fiscal personalizada.
- Transporte y agro: solo con fuente pública sostenible; si la fuente es
  frágil, veredicto C con condición de desbloqueo explícita.

### 4.7 Cubanos en MLB y lotería de Florida

- MLB: actuación de peloteros cubanos; depende de licencia de datos
  deportivos, analizar antes que el contrato. Sin odds ni apuestas.
- Lotería de Florida: resultados oficiales públicos, informativo, mismas
  reglas que bolita: sin mecanismos de juego ni incentivos, números como
  cadenas, nunca fabricar tirada.

### 4.8 Alertas: clima severo, huracanes, terremotos, estafas

- Extiende /v1/alertas de 03-CATALOGO (USGS, NOAA/NHC) con vigencia estricta
  y aviso de que no sustituye alertas oficiales. Estafas frecuentes solo
  desde avisos oficiales públicos, sin señalar a particulares.

## 5. Componentes reutilizables (matriz de recursos)

Además de widgets de datos, analizar componentes que todo producto para
cubanos repite: selector de provincia/municipio (/v1/geografia), conversor a
CUP (/v1/divisas), reproductor de radio (/v1/medios), tarjeta de apagones,
marquesina, hora triple. Cada componente: elemento personalizado nativo,
Shadow DOM, tokens de tema, accesibilidad, núcleo <30 KiB gzip, clave pública
con orígenes allowlist, sin HTML libre ni URLs arbitrarias.

## 6. Orden de análisis recomendado

1. Serie Nacional y estadísticas desde ZonaDeStrike (dato propio).
2. Marquesina y widgets sobre servicios existentes (consumo propio).
3. Directorios curados: medios, gestiones, geografía (curaduría propia).
4. Apagones y tasa informal (bloqueados por fuente; resolver ficha primero).
5. Normativas, directorio, apps, glosario y refranes.
6. Remesas, paquetería, precios, salud, educación, emprendimiento,
   transporte, agro, MLB, lotería y alertas ampliadas, por veredicto.

## 7. Criterios de aceptación del análisis

- Cada candidato con ficha completa del apartado 1 y veredicto razonado.
- Ningún candidato aprobado sin fuente con estado «aprobado» en su ficha.
- Presupuesto total de recolección recalculado con los aprobados y dentro de
  los límites internos de 09-COSTES; si no cabe, se espacian o se degradan
  prioridades, nunca se sube el gasto.
- Contratos coherentes con 04-CONTRATO-REST: filtros enum, errores,
  metadatos con fuente y vigencia, paginación y campos.
- Pruebas nuevas mapeadas a la matriz de 10-PRUEBAS (T01–T30) y casos
  específicos por servicio: enlace caído en directorios, parte de apagones
  caducado, tasa sin permiso, jornada SNB sin marcador, stream de radio caído.
- ESTADO.md actualizado con veredictos y condiciones de desbloqueo; nada se
  implementa ni se despliega sin aprobación de Yoenis.

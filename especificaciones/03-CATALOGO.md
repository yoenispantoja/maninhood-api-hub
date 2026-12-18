# 03. Catálogo funcional, filtros y fuentes candidatas

No crear endpoints por cada país, liga o proveedor. Todos los endpoints de datos son GET /v1/..., con API Key. La actualización la decide la plataforma; nunca el cliente. Prioridad A = candidato beta; B = después de validar; C = futuro. Cada fuente es solo candidata hasta verificar condiciones y autorización.

| Servicio y ruta | Prioridad | Filtros específicos iniciales | Frecuencia objetivo / ubicación | Fuente candidata |
|---|---|---|---|---|
| Efemérides /efemerides | A | dia, mes, categoria, cantidad | Catálogo 366 días local, revisión anual | Wikimedia con atribución/licencia verificadas; catálogo propio factual |
| Hora mundial /hora | A | zonas (IANA, máx 4) | Cálculo local | Intl/IANA (zona horaria estándar) |
| Divisas /divisas | A | base, monedas, mercado, fecha | Internacional diario; informal por publicación autorizada | Frankfurter/BCE; elTOQUE o fuente autorizada para CUP |
| Meteorología /tiempo | A | ciudadId, dias (1–7), unidades | Cada 1–3 h por conjunto de ciudades; 4 iniciales | Servicio abierto candidato Open-Meteo (ver condiciones de infraestructura) |
| Noticias /noticias | A | categoria, cantidad, fecha, campos | Edición única, cada 1–3 h | Exportación existente autorizada o RSS oficiales; nunca asumir permiso de republicación |
| Deportes /deportes | A | competiciones, fecha, estado, cantidad | Agenda diaria + cada 30–60 min si hay encuentros | Datos propios autorizados ZonaDestrike, resultados oficiales SNB, MLB/ligas según licencia |
| Bolita cubana /bolita | A | fecha, tirada | Después de publicación verificada, reintentos acotados | Fuente candidata labolitacubana.com, confirmar permisos y disponibilidad |
| Horóscopo /horoscopo | A | signo, fecha | Diario | Texto propio autorizado; etiquetar contenido de entretenimiento |
| Festivos /festivos | A | pais, anio, tipo | Precarga anual | Nager.Date u organismos oficiales según licencia |
| Frases /frases | A | categoria, cantidad | Catálogo propio/dominio público | Colección revisada y atribuida, sin frases protegidas no autorizadas |
| Curiosidades /curiosidades | B | categoria, cantidad | Catálogo precargado | Datos factuales verificados |
| Tecnología /tecnologia | B | categoria, cantidad, fecha | Cada 2–6 h | RSS/feeds y fuentes oficiales; títulos/enlaces según derechos; puede ser vista filtrada de noticias |
| Música /musica | B | genero, cantidad, fecha | Cada 12 h | Fuentes autorizadas de estrenos; enlaces, no redistribución audiovisual |
| Entretenimiento /entretenimiento | B | tipo, plataforma, fecha | Diario | Catálogos de películas/series con permiso de redistribución |
| Tendencias /tendencias | C | categoria, plataforma, cantidad | Cada 6–12 h | Fuentes con datos disponibles y derechos claros |
| Astronomía /astronomia | B | ciudadId, fecha | Cálculo local para sol/luna | Algoritmo/biblioteca con licencia verificada |
| Alertas naturales /alertas | C | tipo, region | Según fuente; vigencia estricta | USGS, NOAA/NHC/NWS, organismos oficiales; no sustituto de alertas oficiales |
| Apagones /apagones | B | provincia, fecha | Según partes públicos y licencia; no inferir horarios | UNE/partes oficiales o exportación ya autorizada |
| Trivia /trivia | B | categoria, dificultad, cantidad | Catálogo propio | Preguntas propias verificadas |
| Chistes /chistes | B | categoria, cantidad | Catálogo propio/autorizado | Contenido revisado |
| Cumpleaños /cumpleanos | B | dia, mes, profesion | 366 días, revisión periódica | Fuentes verificadas y autorizadas |
| Palabras /palabras | B | idioma, fecha | Catálogo precargado | Contenido propio y fuentes autorizadas |
| Recetas /recetas | C | cocina, ingredientes, cantidad | Catálogo propio | Recetas propias/autorizadas |
| Cuenta regresiva /cuenta-regresiva | B | eventoId, fecha | Cálculo local | Catálogo de fechas verificadas |
| Refranes /refranes | B | categoria, cantidad | Catálogo precargado | Refranes tradicionales |
| Décimas /decimas | C | autor, categoria, cantidad | Catálogo propio/autorizado | Autores que autoricen publicación; Yoenis si acepta |
| Santoral /santoral | B | dia, mes | Catálogo 366 días | Fuentes autorizadas; señalar tradición/calendario |
| Foto del día /foto-del-dia | C | fecha, categoria | Diario | Fotos abiertas o propias, atribución y licencia explícitas |
| Agenda cultural /agenda | C | ciudadId, fecha, categoria | Diario | Listados de eventos con redistribución permitida |

## Decisiones específicas

- Una edición de noticias (lista estilo Chismecitos); sin endpoint por país. Categoría permite filtrar; etiquetar contexto geográfico si relevante. No copiar artículos completos ni imágenes sin licencia. Guardar título, enlace original, fuente, publicación, categoría y resumen breve original si permitido.
- Deportes: formato homogéneo para béisbol/fútbol/baloncesto. Identificar deporte, competición, local/visitante, horario UTC, marcador opcional, estado y fecha de actualización. No mostrar 0-0 para partidos sin marcador; usar null. Sin odds/apuestas. No prometer tiempo real: indicar actualización periódica.
- Bolita: informativa, sin mecanismos de juego, apuestas, predicciones, links de apuestas ni incentivos. Números en cadenas de dos posiciones; nunca fabricar tirada, horario o publicación. Verificar origen y vigencia.
- Divisas: mercado oficial/informal/internacional distinguido; dirección base → destino y fecha; evitar mezcla ilícita de tasas. Informativo, no cotización operativa garantizada. CUP informal bloqueado hasta permiso.
- Tiempo: catálogo inicial de IDs (`la-habana-cu`, `montevideo-uy`, `miami-us`, `madrid-es`), coordenadas fijas revisadas. Ampliar por lotes conforme a cuotas, nunca geocodificación externa a demanda.
- No devolver una lista vacía por error del proveedor; distinguir vacío válido de error/falta de datos.

## Registro obligatorio de cada proveedor

Crear ficha en código/config y documentación con fuente; URL exacta de términos y docs; fecha de revisión y evidencia; licencia, redistribución comercial y no comercial, atribución, derechos de imágenes/texto/logos, límite de caché, cuotas, claves, costes, cobertura; política de expiración; fallback permitido; responsable y estado (pendiente/aprobado/rechazado).

Candidatas para investigar: https://frankfurter.dev/ ; https://open-meteo.com/ ; https://date.nager.at/ ; https://api.wikimedia.org/ ; https://eltoque.com/ ; https://labolitacubana.com/ ; https://www.weather.gov/documentation/services-web-api ; https://earthquake.usgs.gov/fdsnws/event/1/ ; https://www.nhc.noaa.gov/ . No considerar verificadas ni asumir que endpoints, scraping o marcas sean libres. Confirmar especialmente cobertura Cuba, licencias de deporte, noticias y redistribución comercial futura. Rechazar cualquier integración cuyo coste/condición no pueda sostenerse.

## Primera vertical de implementación

1. Efemérides precargadas con fixtures identificados y después catálogo revisado.
2. Hora mundial local.
3. Divisas internacionales con adaptador mock y proveedor real solo después de aprobación.
4. Tiempo 4 ciudades tras verificación.
5. Noticias y deportes, bolita si resultan viables.
6. Horóscopo, festivos, frases como nuevos módulos.

Cada módulo debe incluir contrato Zod, filtros, ficha fuente, política de actualización, ejemplos, tests y widget cuando proceda, sin alterar arquitectura central.

# Referencia: recolectores de Chismecitos

Estudio de solo lectura (19-12-2026) del proyecto hermano Chismecitos (PHP 8.2, ficheros JSON, cron de Hostinger cada 5 min). **No se modifica Chismecitos ni se reutiliza su infraestructura**: el Hub replica los *mecanismos* sobre Cloudflare y vuelve a evaluar cada fuente con sus propias reglas (permiso de uso, redistribución, caché, atribución). Que Chismecitos lea una fuente no la convierte en aprobada aquí: todas entran como `pendiente`.

El Hub no usa claves de IA ni servicios de pago: la clasificación es por reglas transparentes.

## Patrones comunes que se replican

- Cliente HTTPS anti-SSRF: solo dominios públicos, puerto 443, tiempo límite, tamaño máximo, reintentos acotados con espera, respeto de `Retry-After`. En el Hub: `aplicaciones/recolectores/src/red.ts` (además sin redirecciones automáticas: se registra la URL final).
- Agente de usuario que identifica el producto.
- «Último valor bueno»: si una lectura falla se conserva el anterior con estado fresco/caducado/no disponible. En el Hub: instantáneas KV con `fechaCaducidad` y `fechaLimite`.
- Hora de Cuba: UTC−4 fija hasta el 07-11-2027 05:00 UTC (workerd ya devuelve −04:00).
- Estado por fuente (correcta, vacía, error) y crédito + enlace a la fuente siempre.

## 1. Noticias (RSS/Atom) — implementado en esta fase

Fuentes candidatas registradas como `pendiente` en `aplicaciones/api/migraciones/0004_fuentes_candidatas.sql`:

| Grupo | Fuentes |
| --- | --- |
| Cuba | CiberCuba, Periódico Cubano, 14ymedio, Diario de Cuba (+ Cubadebate y Granma, URL por verificar) |
| Miami / farándula | Cubanos por el Mundo, Asere |
| España | El País, El Mundo, 20 Minutos |
| Uruguay | Montevideo Portal, El País Uruguay |
| Tecnología | Genbeta (Chismecitos lee además Xataka, Hipertextual y otros; no registrados todavía) |
| Deportes | Mundo Deportivo, Marca, AS, MLB en español |
| No recomendada | elTOQUE: sus términos prohíben el uso por IA/automatizado; registrada solo para dejar constancia |

Desactivadas en Chismecitos (no registradas): OnCuba, RTVE, Europa Press (TLS), El Observador, Swing Completo, Martí Noticias, EFE, NTN24, Subrayado, JIT, ZonaDestrike (sin RSS).

Reglas de análisis adoptadas (`aplicaciones/recolectores/src/noticias/`):

- Se descartan entradas sin titular, sin enlace https o sin fecha; ventana de 48 h (Chismecitos: hoy y ayer) y nada del futuro (tolerancia 10 min).
- Texto sin etiquetas, entidades decodificadas y espacios colapsados; titular ≤ 240 y resumen ≤ 280 (Chismecitos guarda 600; el Hub solo un extracto breve y solo si la fuente lo permite).
- `id` = primeros 16 hex de SHA-256 del enlace canónico (sin parámetros de seguimiento).
- Imagen solo si el feed la trae (media:content, media:thumbnail, enclosure) **y** la fuente lo permite. No se extraen imágenes del HTML.
- Máximo 16 entradas por fuente y lectura.
- Duplicados: mismo id o titular parecido ≥ 84 % (Sørensen–Dice sobre bigramas, equivalente práctico a `similar_text`).
- Exclusión de titulares: horóscopo, chollo(s), cupón/cupones, permanencia, contenido patrocinado.
- Clasificación inicial (editable en la administración, tabla `reglas_clasificacion`): migración (ICE, TPS, I-220A, asilo, visado, deportaci*, inmigra*), deportes con etiquetas de disciplina `beisbol` (MLB, béisbol, pelotero, Grandes Ligas, Yankees, Dodgers, jonrón, Alazanes, Serie Nacional), `futbol` (fútbol, Champions, LaLiga, Barça, Real Madrid, Libertadores) y `mas-deportes` (NBA, baloncesto, tenis, F1, MotoGP); internacional (Alemania, Gaza, Israel, Ucrania); además Cuba, apagones, economía, tecnología, farándula, cultura, salud y ciencia.

Pendiente de valorar: agrupación de eventos por solapamiento de palabras ≥ 65 % y cupos por fuente/variedad de categorías en portada (el Hub limita a 25 por fuente en portada).

## 2. Próximos recolectores (diseño: ficha + adaptador pequeño)

Cada uno entra como ficha de servicio (`fichas_servicio`) y un adaptador en `aplicaciones/recolectores/src/` de uno de tres tipos: feed (RSS/Atom/JSON Feed, ya existe), API JSON o HTML con selectores (solo donde los términos lo permitan). Ninguno está implementado todavía.

### Tasa de cambio (mercado informal CUP)
- Principal (HTML): Periódico Cubano, página de tasas de cambio (`table.pcc-tasa-table`, fecha «Última actualización» debe ser hoy en Cuba, filas 1 USD/EUR/MLC con valor «1.234,50 CUP» en formato es-ES).
- Respaldo (HTML): CiberCuba, etiqueta cambio-moneda (`div.tasa`, encabezado con fecha y hora, filas USD/EUR/MLC).
- Coherencia: EUR/USD entre 0,7 y 1,6; MLC/USD entre 0,25 y 1,5; 0 < tasa ≤ 1e6. Variaciones solo frente a la misma fuente. Reintento con «cache-bust» por tramos de 15 min si está caducada.
- elTOQUE no se usa (términos).

### Bolita
- API JSON pública de bolitacuba (últimas tiradas: fecha, sorteo, fijo de 3 cifras → últimas 2, corridos) y significados desde su charada.
- Solo se acepta la tirada de la noche anterior (hora de Cuba); si algo no se puede verificar, se mantiene la última como caducada. Nunca desde Asere ni Periódico Cubano.
- Requiere revisar términos antes de aprobar.

### Tiempo
- MET Norway Locationforecast 2.0 compact (sin clave, CC BY 4.0, exige agente identificable, respetar `Expires` ≥ 1 h y lectura condicional). Preferible a Open-Meteo por permitir uso comercial con atribución.
- Ciudades de Chismecitos: La Habana, Madrid, Miami, Montevideo. Validaciones: unidades celsius/mm, actualizado ≤ 24 h, coordenadas ±0,02°, 24 puntos horarios completos, temperatura −80..65.

### Apagones (= «horarios»)
El dueño confirmó que «horarios» se refiere a la sección de apagones que ya funciona en Chismecitos (`https://chismecitos.manin-hood.com/#apagones`); no hay un recolector de horarios aparte.
- Parte diario (HTML) de CiberCuba sobre el SEN: fecha de publicación, pronóstico, disponibilidad y demanda previstas para el pico, afectación prevista y máxima registrada (MW). Límites: disponibilidad ≥ 1, demanda ≥ 300, todo ≤ 10 000. Si el parte de hoy da 404, se prueba el de ayer.
- Portada de apagones de CiberCuba: estado de la red, unidades averiadas/en mantenimiento, incidencias de las últimas/próximas 24 h (máx. 6, deduplicadas). Ocultar datos de red 3 h después de la última comprobación.
- Nunca eludir un 403. Origen de los datos: la UNE (dejó de publicar el 03-10-2026); crédito a CiberCuba. Requiere permiso de CiberCuba antes de publicar.

### Recetas (futuro `/v1/recetas`)
- Fuente candidata: sección «Cocina cubana» de CiberCuba, `https://www.cibercuba.com/s/cocinacubana/` — estado **pendiente**.
- Antes de valorar HTML hay que comprobar si la sección tiene variante RSS/feed (no comprobado todavía; se hará al crear el contrato del servicio).
- Solo se guardaría titular, resumen breve, enlace y crédito. Nunca el texto completo de la receta ni sus imágenes sin licencia.
- No se registra aún en `fuentes_noticias` porque pertenece a otro servicio; se dará de alta en el registro de fuentes cuando exista el contrato de recetas.

### Efemérides reales
- Wikipedia REST «onthisday» en español, contrastado con inglés (CC BY-SA 4.0: atribución y misma licencia). Puntuación extra para Cuba/La Habana, música, béisbol y fútbol.

### Horóscopo
- Chismecitos lee el horóscopo diario de La Vanguardia. Republicar su texto requiere permiso: el Hub solo expondría texto y temas propios (Trabajo, Relaciones, Familia, Bienestar, Dinero, Aprendizaje) con perfiles estáticos de signo y, como mucho, un enlace a la fuente.

### Otros vistos en Chismecitos
- Béisbol cubano: el calendario HTML de beisbolencuba.com se retiró; las API de ZonaDestrike (proyecto del propio dueño) son la candidata natural para datos deportivos autorizados.
- Foto del día de Wikimedia Commons (solo CC BY/BY-SA/CC0/dominio público), vídeos por RSS de canales de YouTube, ofertas de recarga (HTML).

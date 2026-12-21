# Noticias de deportes (`/v1/noticias-deportes`)

Titulares deportivos en español con filtro por deporte. Estado: `en_pruebas` (404 en público). **No recopila por su cuenta**: es la categoría `deportes` de la edición de `/v1/noticias` (`datos:1:noticias:deportes`), con el mismo elemento (`id`, `titulo`, `resumen`, `enlace`, `fuente {id, nombre, enlace}`, `fechaPublicacion`, `categorias`, `etiquetas`, `idioma`, `imagen`, `frescura`) más `deporte`. Coste: 0 llamadas externas y 0 escrituras de KV adicionales; una lectura de KV por petición (≤ 150 titulares).

## Contrato

Parámetros: `deporte` (`beisbol`, `futbol`, `baloncesto`, `boxeo`, `tenis`, `atletismo`, `otros`), `fuente`, `etiqueta`, `fecha`, `q`, `cantidad`, `pagina`, `campos`. Misma política de frescura que Noticias (vigencia 6 h, límite 24 h; después deja de servirse).

El deporte lo calcula `clasificarDeporte` (`paquetes/contratos/src/servicios/noticias-deportes.ts`) al servir, con reglas de **palabras completas** sin tildes ni mayúsculas, sin IA ni llamadas: gana el deporte con más palabras acertadas en titular, resumen y etiquetas; una etiqueta de deporte explícita (`beisbol`, `futbol`…) pesa 3; sin pistas, `otros`; empate: béisbol primero. Probado con titulares reales de feeds del 21/12/2026 y con casos de palabra completa (`golfo` no es `gol`). El filtro `deporte=otros` es el cubo de lo que las reglas no reconocen (por ejemplo balonmano).

Las reglas de la categoría `deportes` de Noticias (tabla `reglas_clasificacion`: béisbol, fútbol y «más deportes») deciden qué titulares entran; este servicio solo los reparte por deporte. Los titulares deportivos de los medios generales ya aprobados (CiberCuba, 14ymedio, Periódico Cubano, Asere) entran por esa vía en cuanto las reglas los clasifiquen como `deportes`.

## Revisión de fuentes deportivas (21/12/2026)

Se leyeron `robots.txt`, el feed y los términos de cada candidata el 21/12/2026. Ninguna está aprobada: registradas como `pendiente` en `fuentes_noticias` (migración `0052`); además alimentarían `/v1/noticias`.

| Fuente | robots.txt | Feed | Términos | Veredicto |
|---|---|---|---|---|
| **JIT** (`https://www.jit.cu/feed/`; `/feed` redirige 301) | Permite todo (`Disallow:` vacío) | RSS de WordPress, 10 titulares, categorías (p. ej. Béisbol), actualización horaria | **No se encontró página de términos ni aviso legal** (`/aviso-legal` 404; la portada no la enlaza) | `con_reservas`: solo titular, enlace y crédito. Decide Yoenis |
| **Play-Off Magazine** (`https://playoffmagazine.com/feed/`; `www` redirige al dominio sin `www`) | Solo cierra `/wp-admin/` | RSS de WordPress, 10 titulares | Política de privacidad: reproducción y publicación «exclusivamente para uso personal y sin ánimo de lucro» (`/politica-de-privacidad/`) | `no_recomendada` para un producto comercial: pedir permiso escrito |
| **ESPN Colombia** (`https://www.espn.com.co/espn/rss/news`) | `*` no cierra `/espn/rss/`; sí cierra a GPTBot, CCBot, anthropic-ai y otros | RSS, ttl 30 min, 41 titulares | Términos de Disney (`https://disneytermsofuse.com/spanish/`): prohíben recopilar contenido o construir bases de datos por medios automatizados (solo admiten el índice de buscadores) | `no_recomendada`: no aprobar sin permiso escrito |

Las candidatas ya registradas desde diciembre (`mlb-es`, `marca`, `mundo-deportivo`: `no_recomendada`; `as`: `con_reservas`, términos sin poder leer) siguen igual. No se ha inventado ningún permiso.

## Qué falta

- Aprobar fuentes (solo Yoenis). Con las cuatro aprobadas hoy, la edición `deportes` puede tener pocos titulares; la prueba local del 21/12/2026 devolvió 0 (la edición local publicada estaba vacía). Prueba real con datos: pendiente de una edición con titulares deportivos.
- Las reglas de palabras son una primera versión: revisar con titulares reales cuando haya volumen y ajustar `reglasDeporte` (hay pruebas que cubren cada regla).

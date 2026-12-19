# Términos de las fuentes de noticias candidatas

Revisión del **19/12/2026**. Resume lo que dicen las páginas legales de cada medio sobre reutilizar sus contenidos y propone una recomendación prudente. **No es asesoría jurídica ni un permiso**: la decisión de aprobar cada fuente es del operador. Los mismos datos están sembrados en `aplicaciones/api/migraciones/0020_terminos_fuentes.sql`.

Uso previsto en el Hub: solo titular, extracto breve (si la fuente lo permite) y enlace con crédito al medio. Nunca el artículo completo ni imágenes.

- **Recomendada**: feed público y los términos no prohíben ese uso.
- **Con reservas**: términos restrictivos, ambiguos o no verificados; enlazar el titular es lo más defendible.
- **No recomendada**: los términos prohíben expresamente la reutilización, el uso automatizado o la IA.

| Fuente | Términos | Resumen | Feed (comprobado 19/12/2026) | Recomendación |
| --- | --- | --- | --- | --- |
| CiberCuba | [política de privacidad / condiciones](https://www.cibercuba.com/politica-de-privacidad) | Prohíbe reproducir, extraer o reutilizar contenidos sin autorización; no habla de titulares ni RSS. | 200 RSS | Con reservas |
| Periódico Cubano | [términos](https://www.periodicocubano.com/terminos-y-condiciones/) (*no verificado en directo: 403*) | Según el buscador, exige permiso escrito para reproducir. | 200 RSS | Con reservas |
| 14ymedio | [aviso legal](https://www.14ymedio.com/aviso-legal/) | Uso personal y privado; prohíbe distribuir y el uso con lucro; reconoce el derecho de cita con fuente. | 200 RSS | Con reservas |
| Diario de Cuba | [términos](https://diariodecuba.com/terminos-y-condiciones.html) (*no verificado en directo: 403*) | Según el buscador, prohíbe reproducir con fines comerciales sin permiso. | 200 RSS | Con reservas |
| Cubadebate | no encontrados | Sin verificar: la web no respondió. | **Sin verificar** (sin conexión) | Con reservas |
| Granma | no publica | Su portada no enlaza términos; ausencia de términos no es permiso. | 200 RSS | Con reservas |
| Cubanos por el Mundo | no encontrados | Sin términos de reutilización visibles. | 200 RSS | Con reservas |
| Asere | [términos](https://www.asere.com/terminos-y-condiciones/) | Permite copiar citando la fuente; sin derechos de marca. | 200 RSS | **Recomendada** |
| El País | [aviso legal](https://elpais.com/estaticos/aviso-legal/) | Prohíbe reproducir sin permiso; reserva derechos frente a revistas de prensa, lectura mecánica e IA. | 200 MRSS | No recomendada |
| El Mundo | [aviso legal](https://www.elmundo.es/privacidad/avisolegal.html) | Prohíbe copiar o comunicar sin permiso escrito y rechaza que sea «cita». | 200 RSS | No recomendada |
| 20 Minutos | [aviso legal](https://www.20minutos.es/documento/legal/) | Prohíbe reproducir salvo uso personal o redes; reserva derechos. | 200 RSS (corregida a `/rss`) | No recomendada |
| Montevideo Portal | no encontrados | Sin términos visibles. | 200 RSS | Con reservas |
| El País Uruguay | no encontrados | Sin términos visibles. | 200 RSS (corregida a `/rss/latest`) | Con reservas |
| Genbeta | [condiciones de Webedia](https://weblogs.webedia.es/condiciones-uso.html) | Reutilización permitida solo sin fines comerciales, con atribución y enlace directo. | 200 RSS (corregida a `feedburner.xml`) | Con reservas |
| Mundo Deportivo | [aviso legal](https://www.mundodeportivo.com/aviso-legal.html) | Prohíbe minería de datos, IA y acceso automatizado. | 200 RSS | No recomendada |
| Marca | [términos](https://www.marca.com/corporativo/terminos-condiciones-uso.html) | Prohíbe copiar, scraping y recopilación automatizada; sindicación de pago. | 200 RSS (corregida a la variante `googlenews`) | No recomendada |
| AS | no verificados (403) | Sin verificar; el grupo Prisa es restrictivo. | 200 MRSS | Con reservas |
| MLB en español | [términos](https://www.mlb.com/es/official-information/terms-of-use) | Prohíbe scripts automatizados; sin licencia de redistribución. | 200 RSS | No recomendada |
| elTOQUE | no verificados (403, Cloudflare) | Sin verificar; la revisión previa indica que prohíbe el uso por IA o automatizado. | **Sin verificar** (403) | No recomendada |

## Notas

- Las URL de Cubadebate y elTOQUE **no se pudieron comprobar** (sin conexión y bloqueo Cloudflare, respectivamente). No se eludió ningún control. Hay que verificarlas desde otra red o con permiso del medio.
- Las fuentes sin página de términos quedan con la constancia «no se encontró»; aprobarlas es una decisión del operador y no equivale a tener permiso.
- Una fuente «no recomendada» exige una confirmación expresa para aprobarse y nunca entra en la aprobación en bloque.
- La aprobación en bloque incluye las «recomendadas» y, si el operador lo pide, las «con reservas» que tienen una página de términos vista.
- Cualquier cambio de política invalida esta revisión: repetirla antes de ampliar usos (extracto, imagen) o de monetizar el Hub.

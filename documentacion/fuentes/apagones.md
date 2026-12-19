# Ficha de fuente: apagones (`/v1/apagones`) — NO IMPLEMENTADO

Estado: **análisis cerrado (19/12/2026); no se crea colector, migración ni ficha.** Ninguna fuente viable cumple las reglas del proyecto.

## Cómo lo obtiene Chismecitos (lectura de solo consulta)

Chismecitos no consulta a la Unión Eléctrica (UNE): lee por HTML las páginas de **CiberCuba** (`/apagones/sen/partes/AAAA/MM/DD/` y la portada `/apagones/`) y las rotula como «origen UNE, crédito CiberCuba». Su propia ficha anota que la web de la UNE dejó de publicar partes el 03-10-2026. Es un recolector de HTML con selectores sobre el sitio de un medio privado.

## Fuentes evaluadas

| Fuente | Qué ofrece | Veredicto |
|---|---|---|
| UNE (origen del parte) | Parte diario del SEN: disponibilidad, demanda, afectación prevista y máxima (MW) | Sin endpoint ni página pública estable accesible: el dominio consultado no resuelve y la referencia de Chismecitos indica que dejó de publicar en la web; hoy el parte circula por redes sociales institucionales. Redes sociales: **no** (términos de las plataformas, sin API libre). |
| CiberCuba (`/apagones/…`) | El parte en HTML y estado de la red | **Descartada.** Su aviso legal prohíbe reproducir, extraer o reutilizar contenidos salvo autorización; su `robots.txt` no bloquea `/apagones`, pero eso no sustituye el permiso (CLAUDE.md: gratis no es redistribuible). Sería scraping de HTML ajeno con términos contrarios. |
| Cubadebate, Escambray, Juventud Rebelde (reproducen el parte como noticia) | Texto de la nota | Su texto está protegido y no hay feed de datos; extraer cifras con selectores sería el mismo problema. Términos sin revisar. |
| Compañías eléctricas provinciales | Avisos por redes sociales | Sin canal público estructurado. |

Las cifras de potencia son hechos y no tienen autor, pero el medio que las publica sí protege su página y su extracción automatizada; y sin la fuente original no hay un origen oficial que citar con garantías.

## Alternativas legales (por orden de preferencia)

1. **Parte introducido por el operador** desde `/admin`: Yoenis (o quien él designe) copia los cuatro números del parte oficial de la UNE, con enlace a la publicación original, y el Hub los guarda en una instantánea KV (1 escritura al día). Son hechos con atribución a la UNE, sin scraping ni redistribución de textos ajenos. Coste: trabajo manual diario; se podría automatizar solo si aparece un canal oficial.
2. **Permiso escrito** de la UNE, del MINEM o de CiberCuba para leer su parte de forma automatizada; con ese permiso el colector se construye como tiempo/efemérides (la base común ya existe).
3. **Titulares con enlace** de medios con feed aprobado (etiqueta `apagones` de `/v1/noticias`, ya existe en las reglas de clasificación): es el mecanismo vigente y no requiere nada nuevo.

## Siguiente paso

Que Yoenis elija 1, 2 o 3. Hasta entonces `/v1/apagones` no existe en el catálogo.

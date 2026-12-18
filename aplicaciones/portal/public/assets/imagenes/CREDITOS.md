# Créditos de imágenes

Fotografías de [Unsplash](https://unsplash.com), publicadas bajo la [Licencia Unsplash](https://unsplash.com/license) (uso comercial permitido, sin atribución obligatoria; se acredita igualmente). Cada página de foto indicaba «Free to use under the Unsplash License» el 18/12/2026, cuando se comprobó. No son fotos Unsplash+.

| Archivos | Autor | Página de origen |
|---|---|---|
| `hero-escritorio-*.{avif,webp}` | Jakub Żerdzicki (@jakubzerdzicki) | https://unsplash.com/photos/programmer-coding-at-a-desk-with-several-monitors-bWVBCDtTRJI |
| `habana-calle-*.{avif,webp}` | Meg von Haartman (@traveleroohlala) | https://unsplash.com/photos/cobblestone-street-in-havana-cuba-with-buildings-rSqq_JQOU4k |
| `centro-de-datos-*.{avif,webp}` | Taylor Vick (@tvick) | https://unsplash.com/photos/server-room-with-network-cabinets-aWslrFhs1w4 |

## Proceso

Cada original se descargó una sola vez desde `images.unsplash.com` (2400 px de ancho) y se recortó con `sharp` a 16:9 (escritorio y centro de datos) o 4:5 (Habana). Se generó una variante AVIF (calidad 50) y otra WebP (calidad 74) en tres anchos para `srcset`. No se conservan los originales ni se hacen peticiones a Unsplash en tiempo de ejecución.

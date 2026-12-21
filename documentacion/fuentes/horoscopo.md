# Fuente: horóscopo (`/v1/horoscopo`)

**Origen:** contenido propio de ManinHood. No hay proveedor externo, licencia que verificar ni recolector.

## Qué es y qué no es

- Texto diario por signo, **etiquetado como entretenimiento**. Cada respuesta lleva en `metadatos.advertencias`: «Contenido de entretenimiento de redacción propia; no es una predicción ni un consejo profesional.»
- **No lo escribe un astrólogo.** Se genera combinando fragmentos escritos para este proyecto; ningún texto se copia ni se parafrasea de otros sitios.
- Sin consejos médicos, legales, financieros ni de juego, y sin predicciones de enfermedad, muerte, embarazo, infidelidad o ganancias. Por eso **no existe el campo `numero`**: en Cuba un «número del día» se leería como pista para la bolita.

## Contrato

`GET /v1/horoscopo?signo=cancer&fecha=2026-12-21`

| Parámetro | Descripción |
| --- | --- |
| `signo` | Opcional. `aries`, `tauro`, `geminis`, `cancer`, `leo`, `virgo`, `libra`, `escorpio`, `sagitario`, `capricornio`, `acuario`, `piscis` (admite mayúsculas y acentos). Sin él se devuelven los doce. |
| `fecha` | Opcional, `AAAA-MM-DD`. Por defecto hoy en `America/Havana`. Ventana admitida: de 7 días atrás a 1 día después de hoy; fuera de ella, `422 FECHA_NO_ADMITIDA`. |
| `campos` | Opcional: `signo, nombre, simbolo, fechas, elemento, fecha, texto, amor, trabajo, animo, consejo, color`. |

Cada elemento trae `signo`, `nombre`, `simbolo`, `fechas` (rango del signo), `elemento`, `fecha`, `texto` (tres frases), `amor`, `trabajo`, `animo`, `consejo` y `color`. Cuesta 1 unidad de cuota; se calcula en local (sin KV, sin llamadas externas, CPU despreciable).

## Cómo se compone

El banco de frases está en **un solo archivo legible**: `aplicaciones/api/src/servicios/datos/horoscopo-fragmentos.ts` (reglas de redacción en su cabecera). Para cada lista, el fragmento del día es `(día · a + signo · b + c) mod n`, con `n` primo mayor que 11 (el tamaño de la lista). Sin azar, eso garantiza:

- los doce signos reciben doce frases distintas en cada lista el mismo día;
- cada frase cambia de un día al siguiente;
- un signo no repite el texto completo hasta pasados 17 · 19 · 23 = 7 429 días.

`aplicaciones/api/pruebas/horoscopo.test.ts` lo demuestra con 366 días y comprueba que el banco mantiene esas propiedades y no contiene temas vetados. **Si editas el banco, conserva la cantidad de frases de cada lista (17, 19, 23, 13, 13, 13, 17, 13) o elige otro primo mayor que 11 y actualiza la prueba.**

## Ciclo de vida

La migración `0049_horoscopo_publicado.sql` publica la ficha (con evento de auditoría) por decisión de Yoenis del 21/12/2026 y concede el servicio a las claves de prueba de staging y local. Se retira al instante pausando el servicio desde `/admin`.

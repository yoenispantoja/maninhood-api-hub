# 08. Widgets embebibles

## Concepto

Segunda modalidad de integración, además de REST. Componentes nativos personalizados, Shadow DOM para aislamiento, estilos/tokens configurables y accesibilidad. No exigen Angular, React o librería al sitio consumidor. Carga estática desde Pages/CDN, datos siempre por API autorizada; no empaquetar instantáneas protegidas en bundle público. Versión estable del cargador, subversiones inmutables de recursos y política de compatibilidad.

```html
<!-- Ejemplo de interfaz propuesta; aún no desplegada. -->
<script src="https://apihub.manin-hood.com/widgets/v1.js" defer></script>
<mh-hub-widget
  tipo="deportes"
  clave-publica="mhhub_pub_EJEMPLO"
  competiciones="mlb,snb,liga-espanola"
  tema="claro"
  color="#287a4f"
  distribucion="cintillo"
  mostrar-titulo="true"
  ancho="100%">
</mh-hub-widget>
```

No clave privada en HTML. La pública se manda X-API-Key; nunca como query string. Si el host definitivo de API cambia, el cargador se configura desde una constante revisada, no desde URLs arbitrarias aportadas por usuarios.

## Configuración

- tipo (enum compatible con catálogo), tema (claro/oscuro/automatico), color (hex validado y contraste), distribucion (tarjeta/compacto/cintillo), ancho (CSS allowlist 100%, tamaños razonables), mostrar-titulo.
- Efemérides: una línea «AÑO — texto» enlazada a su artículo; `tipo-efemeride` (destacadas, acontecimientos, nacimientos, fallecimientos, cuba) viaja como `tipo` a la API, porque `tipo` ya elige el widget. `cantidad` 1–10; por defecto 5 (tarjeta y compacto) y 3 (cintillo).
- Filtros específicos: ciudadId/dias, moneda/base/mercado, competiciones/estado, signo, cantidad, categoria, fecha. Allowlist por tipo, mismas reglas REST.
- actualizacion: segundos solicitados por integrador pero limitados a intervalo mínimo del servicio y cuotas. No prometer actualizaciones más rápidas que el recolector. Defaults conservadores.
- Atribución de fuente obligatoria cuando licencia lo exige; pie discreto con un único enlace «Fuentes» a `/fuentes#{tipo}` del portal, donde se acreditan todas (decisión de Yoenis, 21/12/2026: el listado completo dentro del widget lo estropeaba). No permitir ocultar atribución requerida. Texto personalizado no debe alterar significado/fuente.
- Sin HTML libre, scripts, URLs de imágenes arbitrarias ni style injection. Render seguro y sanitizado, CSS encapsulado. Pausa de animaciones/reduced-motion; cintillo con pausa/control y estados accesibles.

## Tipos publicados

Todos los servicios publicados tienen widget. Cada atributo se valida contra una lista permitida; un valor no válido se ignora y se usa el valor por defecto.

| tipo | Muestra | Atributos (por defecto) | Consulta mínima |
|---|---|---|---|
| hora | Reloj por zona | zonas, ciudad, pais | 1 h |
| divisas | Tipos de cambio en CUP | base, mercado | 1 h |
| efemerides | Una línea por hecho | tipo-efemeride, dia, mes, categoria, cantidad | 24 h |
| tiempo | Icono, máxima, mínima y lluvia | ciudad-id (la-habana-cu), dias (2), unidades | 1 h |
| noticias | Titulares con medio y antigüedad | categoria, fuente, cantidad (5) | 1 h |
| apagones | Afectación, disponibilidad, demanda y red | ninguno | 1 h |
| horoscopo | Signo del día, con aviso de entretenimiento | signo (el de temporada) | 6 h |
| paises | Ficha de un país | codigo (CU) | 24 h |
| ciudades | Ciudades más pobladas de un país | pais (CU), cantidad (5) | 24 h |
| codigos-postales | Lugar y región de un código | pais (ES), codigo (28004) | 24 h |

`ciudad-id` viaja como `ciudadId` a la API. Los servicios ocultos (marcadores, béisbol cubano, noticias de deportes) aún no tienen widget.

## Configurador

En el portal es el panel lateral de la galería (`/widgets?widget=tipo`): vista previa en vivo con la clave pública del portal, opciones propias del servicio, vista, tema, color y ancho de móvil, y código listo para HTML, WordPress, Angular, React y REST. El código siempre lleva un marcador, nunca una clave; los valores no válidos se descartan y lo insertado se escapa. La lista de rutas, parámetros y valores por defecto es la del propio widget (`aplicaciones/widgets/src/nucleo/tipos.ts`).

## Ciclo de vida y ahorro

- Cargador pequeño, carga diferida de módulos via import local versionado. No descargar todos los widgets en cada página; objetivo núcleo <30 KiB gzip, validar por build.
- Iniciar una sola petición cuando visible (IntersectionObserver); suspender intervalos si document.hidden o fuera de viewport. Desconectar listeners/temporizadores y AbortController al desmontar.
- Deduplicar peticiones idénticas en vuelo y usar memoria temporal por clave pública + parámetros canonicalizados; nunca reutilizar datos de otra app por error.
- ETag/If-None-Match: permite 304, pero sigue contando peticiones; minimizar temporizadores. Si varios widgets idénticos en página, compartir petición autorizada. No dependen de storage persistente para funcionar; evitar persistir credenciales.
- Reloj/contador: obtener datos/fecha base una vez con clave, luego cálculo local, corregir deriva ocasional según necesidad; no abrir una puerta a consumir API sin clave.
- Ante 429 respetar Retry-After; no bucle. Ante error, conservar resultado anterior solo dentro de política de vigencia y mostrar actualización/advertencia, o estado no disponible. Si 401/403, parar y no mostrar dato protegido cacheado.
- Actualización recomendada beta: clima/divisas/noticias cada 60 min; deportes cada 30–60 min si hay encuentros; bolita cada 60 min visible; horóscopo/efemérides/frase diaria una consulta. Horas y cuenta regresiva cálculo local. Adaptar cuando servicio/licencia cambie.
- No llamadas a proveedores, no telemetría intrusiva, no iframes/mensajería externa en MVP.

## Integraciones que deben probarse

HTML plano, Angular, React o web estática, WordPress (bloque HTML que permita scripts), 2 widgets misma página con distinta configuración, dominio autorizado/no autorizado, móvil y teclado. Documentar que CMS que bloquean scripts o CSP restrictiva requieren permitir el host de JS y API; no prometer compatibilidad absoluta con todo CMS. Las versiones mayores de API y widgets se coordinan y documentan.

# 07. Portal, identidad visual y documentación

## Identidad ManinHood: verde obligatorio

Nombre exacto **ManinHood API Hub**. Mantener el logotipo corporativo oficial de ManinHood y añadir "API Hub" de forma subordinada o en lockup. No inventar otro símbolo corporativo definitivo. Usar los recursos reales de https://manin-hood.com/ si el propietario facilita el SVG/PNG oficial y los tokens o se pueden verificar en su repositorio/hoja de estilo. No copiar una plataforma de documentación propietaria: diseñar una experiencia original.

Paleta de trabajo provisional, NO colores corporativos confirmados. Sustituir estos valores después de revisar los activos de ManinHood (un solo fichero de tokens, tema claro/oscuro).

```css
:root {
  --mh-verde-900: #173C2B;
  --mh-verde-700: #216442;
  --mh-verde-600: #287A4F;
  --mh-verde-500: #3B9E63;
  --mh-verde-100: #E5F3E9;
  --mh-fondo: #F7F9F7;
  --mh-superficie: #FFFFFF;
  --mh-texto: #192821;
  --mh-secundario: #53635A;
  --mh-borde: #DCE5DE;
  --mh-codigo: #13231B;
  --mh-exito: #207343;
  --mh-alerta: #966014;
  --mh-error: #AC3030;
}
```

Verificar contraste WCAG AA y ajustar tonos para texto pequeño, foco y modo oscuro. No todo verde: fondos neutros, líneas finas, tipografía editorial técnica con jerarquía clara, código monoespaciado, estados semánticos. Sin gradientes excesivos, textos vacíos, iconografía gigante, emojis en títulos o estética repetitiva de cards IA. Usar branding consistente, fotos solo si proporcionan valor, favicon del producto a partir del logo oficial con permiso. No depender de tipografías de pago ni peticiones de fuentes externas si se puede usar sistema o archivos licenciados locales.

## Navegación

| Ruta portal | Vista |
|---|---|
| / | Inicio |
| /servicios | Catálogo con búsqueda y filtros |
| /documentacion | Introducción, autenticación, quickstart, cuotas, errores, referencia |
| /documentacion/:servicio | Detalle de endpoint |
| /widgets | Galería viva de todos los widgets publicados, con filtros en la URL (q, categoria, vista, tema) y casos de uso |
| /widgets?widget=:servicio | Panel del widget: vista previa, opciones y código (sustituye al configurador; la ruta antigua redirige) |
| /consola | API playground autorizado |
| /estado | Estado público y frescura resumida |
| /acceso | Inicio de sesión/solicitar alta beta |
| /mi-cuenta | Panel del desarrollador protegido |
| /mi-cuenta/aplicaciones | Aplicaciones y claves |
| /mi-cuenta/consumo | Cuotas, uso, errores |
| /administracion | Administración exclusivamente autorizada |
| /cambios | Changelog |
| /terminos y /privacidad | Condiciones, fuentes, política |

## Inicio, catálogo y documentación

Inicio sobrio con logo, navegación claro/oscuro, boton Obtener clave API y CTA Explorar servicios; eslogan "Tú desarrollas. Nosotros proporcionamos los datos."; un fragmento real de contrato (ejemplo etiquetado), servicios destacados, enlace a documentación/widgets. No prometer cifras de uptime, usuarios, velocidad o cantidad si no se midieron. Mostrar qué está operativo y qué es futuro.

Catálogo: iconos funcionales, filtros por categoría, buscador por título y slug, tabla/card compacta con nombre, breve descripción, método GET, ruta, frescura/estado, enlaces Docs y Widget (solo si existe). No duplicar países o competiciones. Estados «disponible», «degradado», «próximamente»; sin datos ficticios como reales.

Docs escritorio: navegación lateral jerárquica + contenido central + panel de código cuando espacio permita, colapsable en móvil. Mostrar descripción, cobertura, fuente/licencia, última actualización, parámetros (tipo, requerido, por defecto, enum, máximo y ejemplo), respuesta/schema, errores, rate limit, política de caché, ejemplo curl/JS/Angular/PHP/Python con copia accesible, OpenAPI descargable. Scalar autohospedado, traducción/revisión de strings (limitaciones del renderer no se ocultan); navegación, labels y contenido propios en español, no cargar CDNs de fuentes externas innecesarios. Consola no usa clave demo compartida ni consulta automáticamente. En visitantes anónimos ofrece fixtures claramente rotulados.

## Panel del desarrollador

Tarjetas útiles: unidades hoy/restantes, apps activas, últimas consultas agregadas, uso por servicio/fecha y estado. Gestión de aplicaciones (crear, renombrar, bloquear), claves (generar, mostrar una vez, copiar, regenerar, revocar, caducar), dominios/ámbitos y explicación de límites. Nunca mostrar hashes ni secreto tras emisión. Confirmación clara de revocación y rotación. Plan Comunidad gratuito; no mostrar planes ficticios como disponibles ni cobrar.

## Panel administración

Navegación interna: usuarios, aplicaciones/claves (enmascaradas), servicios/proveedores y aprobación de licencia, tareas/ejecuciones, incidentes, recursos/consumo, planes, auditoría. Gobernador de recursos (por dimension, con fechas de corte y presupuesto), interruptor global, desactivar servicio o recolector, reprogramar, invalidar caché autorizada, revisar errores sin secretos. Mostrar métricas reales; diferenciar muestras y datos de prueba. Evitar consultar Cloudflare APIs por cada render del panel; refresco manual o agregado programado.

## Usabilidad y rendimiento

Mobile-first, rutas lazy, skeleton solo durante carga, estados vacío/error/caducado, foco visible, teclado y etiquetas ARIA, no confiar solo en color, contraste medido. Docs con scroll horizontal solo en código/tablas y anchors navegables. Búsqueda sin requests innecesarias: catálogo estático compactado. Preferir SVG de iconos de librería libre local si el activo corporativo ya existe; no ilustraciones decorativas sin función. Build estático sin SSR/Pages Functions salvo decisión documentada. PR visual revisada escritorio 1440, tablet, móvil 375 px y dark/light.

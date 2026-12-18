# ManinHood API Hub — Brand kit

**Producto:** ManinHood API Hub  
**Subdominio previsto:** apihub.manin-hood.com  
**Identidad:** ManinHood, App & Web Solutions  
**Versión:** propuesta 1.0, verificada con la web corporativa el 18/12/2026.

Este paquete reemplaza la paleta provisional de la sección de identidad visual de `07-PORTAL-Y-DISENO.md`. El resto de aquella especificación sigue vigente.

## 1. Archivos y uso

| Archivo | Uso |
|---|---|
| `logos/logo-apihub-claro.svg` | Logotipo horizontal sobre fondo blanco o claro. |
| `logos/logo-apihub-oscuro.svg` | Logotipo horizontal sobre fondo oscuro. |
| `logos/logo-apihub-{claro,oscuro}.png` | Exportaciones transparentes 926 × 122 px. |
| `logos/icono-apihub.svg` | Símbolo de producto propuesto para espacios reducidos y favicon. |
| `logos/icono-apihub-{32,192,512}.png` | Iconos de aplicación, accesos directos. |
| `logos/favicon.ico` | Favicon multiresolución (16, 32, 48 px). |
| `logos/maninhood-original.png` | PNG original de la identidad corporativa, sin modificación. |
| `logos/maninhood-original-blanco.png` | PNG original blanco, sin modificación. |
| `logos/favicon-maninhood-original.png` | Icono original corporativo, sin modificación. |
| `tema/marca.css` | Variables corporativas y tokens semánticos para ambos temas. |
| `tema/tokens.json` | Paleta en formato estructurado para diseño y desarrollo. |
| `tema/tailwind-theme.css` | Mapeo opcional a Tailwind CSS 4. |
| `Vista-previa.png` | Lámina visual para referencia. |

El lockup es una **propuesta de marca de producto**: incorpora el logo original, sin alterar sus proporciones, un separador y la denominación API Hub. Los dos SVG mantienen el PNG corporativo original incrustado y la nueva denominación trazada como vectores: son autónomos y no requieren una fuente para mostrar el logo. No son versiones totalmente vectoriales de la marca corporativa: el original publicado mide 286 × 41 px. Sustituir solo ese componente por el vector maestro si el propietario dispone de él. Las exportaciones PNG ampliadas no recuperan detalle inexistente.

El icono nuevo representa código y un nodo de conexión; no sustituye al símbolo de ManinHood. Puede usarse el favicon original en su lugar si se prefiere máxima continuidad corporativa.

## 2. Paleta verificada

| Color | HEX | Función |
|---|---|---|
| Turquesa corporativo | `#0E9488` | Identidad, gráficos y acentos de marca. |
| Verde oscuro de la web | `#0C2924` | Cabecera oscura y fondos de marca. |
| Primario profundo | `#0B7A70` | Botones, enlaces y foco en tema claro. |
| Turquesa luminoso | `#5EEAD4` | Acento y primario en tema oscuro. |
| Carbón verdoso | `#12211F` | Superficie oscura y bloque de código. |
| Superficie clara | `#F4F8F7` | Fondos secundarios. |
| Fondo base | `#FDFDFC` | Fondo principal claro. |
| Texto corporativo | `#0A0A0B` | Texto en tema claro. |

El logo gráfico clásico emplea también `#009999` y `#5A6F5E`. **No recolorear el logo original.** Los tokens `--mh-brand-*` conservan la paleta publicada de la web; los tokens semánticos `--mh-*` incluyen ajustes propuestos para el producto (por ejemplo, fondos oscuros y colores de estado legibles). No convertir TODO en verde: priorizar superficies tranquilas y acciones claras.

Contraste aproximado de pares concretos comprobados: botón claro blanco sobre #0B7A70 = 5,21:1; botón oscuro #0C2924 sobre #5EEAD4 = 10,45:1; texto secundario claro #52615E sobre blanco = 6,50:1. El primario corporativo #0E9488 con blanco solo llega a 3,74:1, por lo que no usarlo como fondo de botones de texto normal blanco. Comprobar el resto de combinaciones y estados en la interfaz real; los bordes de separación no sustituyen contornos de foco.

## 3. Tipografía y sistema visual

- La web actual define Sora para títulos, Instrument Sans para cuerpo y Fira Code para código. Reutilizarlas si están instaladas o disponibles localmente con sus licencias. No añadir peticiones de red externas obligatorias: los tokens incluyen fallbacks de sistema.
- La inscripción «API Hub» usa Manrope Bold trazado para esta propuesta (no requiere instalar la fuente). Manrope tiene licencia SIL OFL; se incluye la licencia de referencia en el kit.
- Estética sobria y técnica: jerarquía clara, espacios bien medidos, radios de 6/10/16 px, bordes ligeros, iconos funcionales, código monoespaciado. No recurrir a degradados, emojis en títulos, glassmorphism ni decoraciones repetitivas.
- Logo horizontal con ancho natural máximo sugerido 463 px a gran tamaño; en cabecera, ajustar al espacio y conservar relación de aspecto. En móvil estrecho, usar icono acompañado por el texto accesible «ManinHood API Hub».
- El logotipo claro se usa sobre fondos claros, y el oscuro sobre fondos oscuros. Mantener espacio de protección; no recortar, estirar ni aplicar filtros.

## 4. Integración (Angular o cualquier frontend)

Copiar `logos/` a la carpeta pública de recursos del proyecto (por ejemplo `public/assets/brand/` en Angular moderno) e importar `tema/marca.css` una sola vez en la hoja global. Ajustar rutas según la estructura del repositorio. Si se usa Tailwind 4 y ya está configurado, importar además `tema/tailwind-theme.css` después de `marca.css` y del import de Tailwind. No introducir Tailwind solo para este kit.

```html
<!-- Seleccionar el logo con el tema efectivo de la aplicación.
     data-theme="dark" puede activarse desde el selector claro/oscuro. -->
<img src="/assets/brand/logo-apihub-claro.svg"
     alt="ManinHood API Hub" width="463" height="61">
<link rel="icon" type="image/svg+xml" href="/assets/brand/icono-apihub.svg">
```

```css
body {
  background: var(--mh-background);
  color: var(--mh-text);
  font-family: var(--mh-font-body);
}
.boton-principal {
  background: var(--mh-primary);
  color: var(--mh-primary-foreground);
  border-radius: var(--mh-radius-md);
}
.boton-principal:hover {
  background: var(--mh-primary-hover);
}
:focus-visible {
  outline: 2px solid var(--mh-focus);
  outline-offset: 3px;
}
```

La hoja de tokens define tema claro por defecto y cambia a oscuro con `data-theme="dark"` o la clase `.dark` en la raíz. El selector existente debe cambiar tanto tokens como activo de marca coherentemente.

## 5. Instrucción para Claude Code

> Usa este kit como única referencia visual de ManinHood API Hub. Primero inspecciona el proyecto existente y adapta las rutas de assets. Copia los logotipos SVG proporcionados y sus variantes; no recrees ni recolorees la identidad corporativa. Importa `tema/marca.css` globalmente, elimina la paleta provisional de este producto y consume sus variables semánticas en todos los componentes. Si ya hay Tailwind 4, utiliza el mapeo incluido. Respeta tema claro/oscuro, responsive, contraste, documentación en español y rendimiento. Diseño profesional de portal de APIs, sin colores ajenos a la marca para acciones primarias. Mantén todos los contratos, rutas, autenticación y arquitectura previamente definidos. No alteres otros proyectos ni introduzcas infraestructura o dependencias innecesarias. Antes de finalizar, comprueba los logotipos, favicon, enlaces, foco visible, contrastes y vistas móvil/escritorio en ambos temas.

## 6. Fuentes corporativas

Recursos obtenidos de la web pública de ManinHood (18/12/2026):

- Sitio, incluyendo meta theme-color: https://manin-hood.com/
- Hoja de estilos con variables corporativas: https://manin-hood.com/styles-MEKI46PX.css
- Logotipo claro: https://manin-hood.com/assets/img/logo_mh_horizontal_web.png
- Logotipo blanco: https://manin-hood.com/assets/img/logo_mh_horizontal_web_blanco.png
- Favicon corporativo: https://manin-hood.com/assets/img/favicon-512x512.png

Los colores raíz y las tipografías de interfaz proceden de esa hoja. El nuevo lockup, el símbolo de API Hub y algunos tokens semánticos son decisiones de diseño propuestas, no activos históricos oficiales.

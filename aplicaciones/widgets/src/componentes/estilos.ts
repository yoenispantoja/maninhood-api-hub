/** Valores del brand kit 1.0 (marca.css) en línea: el Shadow DOM no hereda variables de la página.
 * CSS encapsulado en el Shadow DOM: no afecta ni se ve afectado por la página. */
export const estilos = `
:host { display: block; font: 14px/1.45 'Instrument Sans', system-ui, sans-serif; --mh-color: #0B7A70; }
:host([hidden]) { display: none; }
.caja { box-sizing: border-box; border: 1px solid var(--borde); border-radius: 10px; background: var(--fondo); color: var(--texto); padding: 14px 16px; }
.claro { --fondo: #FFFFFF; --texto: #0A0A0B; --secundario: #52615E; --borde: #D1D5DB; }
.oscuro { --fondo: #12211F; --texto: #F4F8F7; --secundario: #B5C9C5; --borde: #344B46; }
@media (prefers-color-scheme: dark) { .automatico { --fondo: #12211F; --texto: #F4F8F7; --secundario: #B5C9C5; --borde: #344B46; } }
@media (prefers-color-scheme: light) { .automatico { --fondo: #FFFFFF; --texto: #0A0A0B; --secundario: #52615E; --borde: #D1D5DB; } }
h2 { margin: 0 0 8px; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--mh-color); }
.oscuro h2, .automatico h2 { filter: brightness(1.6); }
ul { list-style: none; margin: 0; padding: 0; }
li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-top: 1px solid var(--borde); }
li:first-child { border-top: 0; }
.valor { font-variant-numeric: tabular-nums; font-weight: 600; }
.efemerides li { justify-content: flex-start; gap: 14px; padding: 10px 0; }
.efemerides .valor { flex: none; min-width: 34px; color: var(--mh-color); font-weight: 700; }
.oscuro.efemerides .valor, .automatico.efemerides .valor { filter: brightness(1.6); }
.acontecimiento { min-width: 0; }
.acontecimiento strong { font-weight: 600; }
.acontecimiento a { color: inherit; text-decoration: none; }
.acontecimiento a:hover, .acontecimiento a:focus-visible { text-decoration: underline; }
.acontecimiento p { margin: 3px 0 0; }
.acontecimiento .detalle { color: var(--secundario); font-size: 12.5px; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5; overflow: hidden; }
.secundario { color: var(--secundario); font-size: 12px; }
.compacto { padding: 8px 12px; }
.compacto li { padding: 3px 0; }
.compacto .detalle, .cintillo .acontecimiento p { display: none; }
.cintillo ul { display: flex; flex-wrap: wrap; gap: 4px 20px; }
.cintillo li { border: 0; padding: 0; gap: 6px; }
footer { margin-top: 8px; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px 10px; color: var(--secundario); font-size: 11px; }
footer a { color: inherit; text-decoration: none; }
footer a:hover, footer a:focus-visible { text-decoration: underline; }
.aviso { color: #92400E; }
.oscuro .aviso { color: #FCD34D; }
.estado { color: var(--secundario); }
`;

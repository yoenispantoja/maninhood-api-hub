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
.efemerides li { display: block; padding: 8px 0; }
.efemerides .valor { color: var(--mh-color); font-weight: 700; }
.oscuro.efemerides .valor, .automatico.efemerides .valor { filter: brightness(1.6); }
.efemerides a { color: inherit; text-decoration: none; }
.efemerides a:hover, .efemerides a:focus-visible { text-decoration: underline; }
.secundario { color: var(--secundario); font-size: 12px; }
.compacto { padding: 8px 12px; }
.compacto li { padding: 3px 0; }
.compacto.efemerides li { padding: 2px 0; line-height: 1.35; border: 0; }
.cintillo ul { display: flex; flex-wrap: wrap; gap: 4px 20px; }
.cintillo li { border: 0; padding: 0; gap: 6px; }
.cintillo.efemerides ul { display: block; }
.cintillo.efemerides li { padding: 1px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
footer { margin-top: 8px; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px 10px; color: var(--secundario); font-size: 11px; }
footer a { color: inherit; text-decoration: none; }
footer a:hover, footer a:focus-visible { text-decoration: underline; }
.aviso { color: #92400E; }
.oscuro .aviso { color: #FCD34D; }
.estado { color: var(--secundario); }
p { margin: 0; }
ol { list-style: none; margin: 0; padding: 0; }
.encabezado { font-weight: 600; }
.rotulo { display: block; color: var(--secundario); font-size: 11px; text-transform: uppercase; letter-spacing: .05em; }
.detalle { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.cuerpo { display: flex; flex-direction: column; gap: 10px; }
.icono { width: 40px; height: 40px; flex: none; color: var(--mh-color); }
.oscuro .icono, .automatico .icono { filter: brightness(1.6); }
.dias li { align-items: center; justify-content: flex-start; }
.grados { display: flex; align-items: baseline; gap: 8px; margin-left: auto; font-variant-numeric: tabular-nums; }
.grados strong { font-size: 26px; line-height: 1; }
.titulares li { display: flex; flex-direction: column; gap: 2px; }
.titulares a { color: inherit; font-weight: 600; text-decoration: none; }
.titulares a:hover, .titulares a:focus-visible { text-decoration: underline; }
.insignia { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--borde); border-radius: 99px; padding: 2px 10px; font-size: 12px; font-weight: 600; }
.insignia::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: #F59E0B; }
.insignia.bien::before { background: #10B981; }
.insignia.mal::before { background: #EF4444; }
.cifras { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; }
.dato strong { display: block; font-size: 15px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dato.principal { grid-column: 1 / -1; }
.dato.principal strong { font-size: 34px; line-height: 1.1; letter-spacing: -.02em; }
.barra { height: 8px; border-radius: 99px; background: var(--borde); overflow: hidden; }
.barra span { display: block; height: 100%; background: var(--mh-color); }
.signo { display: flex; align-items: center; gap: 12px; }
.signo strong { font-size: 18px; }
.simbolo, .bandera { display: grid; place-items: center; width: 44px; height: 44px; flex: none; border-radius: 10px; border: 1px solid var(--borde); font-size: 26px; }
.simbolo { background: var(--mh-color); border-color: transparent; color: #fff; font-variant-emoji: text; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chips span { border: 1px solid var(--borde); border-radius: 99px; padding: 1px 9px; font-size: 12px; }
.ciudades-lista li { align-items: center; }
.codigos-postales li { justify-content: flex-start; align-items: center; }
.codigo { font-variant-numeric: tabular-nums; font-weight: 700; font-size: 18px; color: var(--mh-color); }
.oscuro .codigo, .automatico .codigo { filter: brightness(1.6); }
.compacto .extra { display: none; }
.compacto .cuerpo { gap: 6px; }
.compacto .icono { width: 28px; height: 28px; }
.compacto .grados strong { font-size: 18px; }
.compacto .dato.principal strong { font-size: 24px; }
.compacto .simbolo, .compacto .bandera { width: 32px; height: 32px; font-size: 19px; }
.cintillo .extra { display: none; }
.cintillo .cuerpo { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 6px 18px; }
.cintillo .icono { width: 22px; height: 22px; }
.cintillo .grados strong, .cintillo .dato.principal strong, .cintillo .dato strong, .cintillo .codigo { font-size: 14px; line-height: inherit; display: inline; }
.cintillo .detalle { flex-direction: row; flex: 0 1 auto; flex-wrap: wrap; align-items: baseline; gap: 6px; }
.cintillo .dias .rotulo { display: none; }
.cintillo .cifras { display: flex; flex-wrap: wrap; gap: 4px 18px; }
.cintillo .rotulo { display: inline; margin-right: 5px; }
.cintillo .simbolo, .cintillo .bandera { width: 26px; height: 26px; font-size: 15px; }
.cintillo .parrafo { flex-basis: 100%; }
.cintillo .titulares { display: flex; flex-direction: column; gap: 2px; }
.cintillo .titulares li { flex-direction: row; gap: 8px; white-space: nowrap; min-width: 0; }
.cintillo .titulares a, .cintillo .titulares li > span:first-child { overflow: hidden; text-overflow: ellipsis; }
`;

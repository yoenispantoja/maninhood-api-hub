/** CSS encapsulado en el Shadow DOM: no afecta ni se ve afectado por la página. */
export const estilos = `
:host { display: block; font: 14px/1.45 ui-sans-serif, system-ui, 'Segoe UI', Roboto, sans-serif; --mh-color: #216442; }
:host([hidden]) { display: none; }
.caja { box-sizing: border-box; border: 1px solid var(--borde); border-radius: 10px; background: var(--fondo); color: var(--texto); padding: 14px 16px; }
.claro { --fondo: #ffffff; --texto: #192821; --secundario: #53635a; --borde: #dce5de; }
.oscuro { --fondo: #15231b; --texto: #e6efe9; --secundario: #a9bbb0; --borde: #2a3d32; }
@media (prefers-color-scheme: dark) { .automatico { --fondo: #15231b; --texto: #e6efe9; --secundario: #a9bbb0; --borde: #2a3d32; } }
@media (prefers-color-scheme: light) { .automatico { --fondo: #ffffff; --texto: #192821; --secundario: #53635a; --borde: #dce5de; } }
h2 { margin: 0 0 8px; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--mh-color); }
.oscuro h2, .automatico h2 { filter: brightness(1.6); }
ul { list-style: none; margin: 0; padding: 0; }
li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-top: 1px solid var(--borde); }
li:first-child { border-top: 0; }
.valor { font-variant-numeric: tabular-nums; font-weight: 600; }
.secundario { color: var(--secundario); font-size: 12px; }
.compacto { padding: 8px 12px; }
.compacto li { padding: 3px 0; }
.cintillo ul { display: flex; flex-wrap: wrap; gap: 4px 20px; }
.cintillo li { border: 0; padding: 0; gap: 6px; }
footer { margin-top: 10px; display: flex; flex-wrap: wrap; gap: 4px 10px; color: var(--secundario); font-size: 11px; }
footer a { color: inherit; }
.aviso { color: #966014; }
.oscuro .aviso { color: #e0b068; }
.estado { color: var(--secundario); }
`;

// Los fixtures .xml se empaquetan como texto (regla «Text» de wrangler.jsonc).
declare module '*.xml' {
  const contenido: string;
  export default contenido;
}

// Los fixtures .html (capturas recortadas de páginas de terceros) también se empaquetan como texto.
declare module '*.html' {
  const contenido: string;
  export default contenido;
}

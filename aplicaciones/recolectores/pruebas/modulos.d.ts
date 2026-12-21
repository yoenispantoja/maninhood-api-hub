// Los fixtures .xml se empaquetan como texto (regla «Text» de wrangler.jsonc).
declare module '*.xml' {
  const contenido: string;
  export default contenido;
}

declare module '*.html' {
  const contenido: string;
  export default contenido;
}

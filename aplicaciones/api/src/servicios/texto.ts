/** Minúsculas, sin acentos ni signos: «Bogotá», «bogota» y «Bogota_» coinciden. */
export const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

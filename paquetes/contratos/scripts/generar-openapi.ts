// Escribe documentacion/openapi.json desde los esquemas Zod (Node >= 22.18 ejecuta TS directamente).
import { writeFileSync } from 'node:fs';
import { generarOpenApi } from '../src/openapi.ts';

const destino = new URL('../../../documentacion/openapi.json', import.meta.url);
writeFileSync(destino, `${JSON.stringify(generarOpenApi(), null, 2)}\n`);
console.warn(`OpenAPI generado en ${destino.pathname}`);

# Mensaje inicial para Claude Code

Copia y pega el siguiente texto después de descomprimir este paquete en la carpeta nueva.

> Lee CLAUDE.md, README.md, ESTADO.md, 01-PRODUCTO.md, 02-ARQUITECTURA.md, 09-COSTES-Y-OPERACION.md y 10-PRUEBAS-Y-ROADMAP.md. Este es mi nuevo producto ManinHood API Hub, independiente de mi CMS maninhood-api. Quiero un monorepo en TypeScript, Angular, Hono y Cloudflare, completamente en español, con identidad verde ManinHood. El coste adicional inicial tiene que ser cero y Hostinger Premium debe quedar completamente fuera de todo el circuito.
>
> Primero verifica que estamos trabajando en la carpeta nueva, identifica riesgos y dame un plan breve con máximo 5 pasos. Implementa solamente la Fase 0 y la base local de Fase 1, con tests, fixtures bien identificados y sin desplegar. No integres proveedores reales hasta verificar licencia, cuota y posibilidad de redistribución. No gastes contexto generando todos los servicios ni repitas la especificación en el chat.
>
> Cuando termines, ejecuta las pruebas, actualiza ESTADO.md y dime qué falta, dónde está el código y qué decisión necesitas de mí. No contrates servicios, no cambies DNS, no toques mis proyectos existentes y no publiques secretos.

## Mensaje para reanudar otra sesión

> Lee CLAUDE.md y ESTADO.md. Continúa únicamente la siguiente tarea pendiente de la fase activa. Carga solo la documentación necesaria para esa tarea. Conserva lo que ya funciona, verifica tests y registra avances. Nada de despliegues, gasto ni cambios en sistemas existentes sin autorización.

## Para economizar contexto

- Una fase o una tarea bien delimitada por sesión; no pedir «implementa todo».
- No adjuntar el ZIP repetidamente: conservar los archivos en el repo.
- Pedir un resumen de cambios, no que imprima todo el código.
- Usar las herramientas locales para revisar diffs, lint, test y build.
- Mantener ESTADO.md breve y actualizado; iniciar una conversación nueva si el contexto crece demasiado.

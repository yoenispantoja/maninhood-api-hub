# Publicidad en el portal

Los huecos existen (`<mh-espacio-anuncio>`), pero **no hay ningún script, cuenta ni rastreo**. Apagados, en desarrollo se ve su contorno y en los builds publicables no ocupan nada.

| Posición | Página | Formato |
|---|---|---|
| `inicio-medio`, `inicio-final` | Inicio, entre secciones | Banner adaptable (728×90) |
| `servicios-lista` | Catálogo, tras la sexta tarjeta | En lista |
| `galeria-filas` | Galería de widgets, entre filas | Banner |
| `docs-lateral` | Índice de la documentación, columna derecha | Rectángulo 300×250 |
| `docs-inferior` | Documentación, al final | Banner |

No se colocan en la consola, el acceso, la cuenta ni la administración.

## Antes de activar AdSense

Requiere la aprobación expresa del propietario: es una integración con un tercero.

1. **Cuenta y dominio.** AdSense aprueba dominios propios; comprobar si admite el dominio final.
2. **Consentimiento (UE, EEE, Reino Unido y Suiza).** Se necesita una plataforma de consentimiento (CMP) certificada por Google con TCF. El script de anuncios no se carga antes de la elección del visitante.
3. **Legal.** Actualizar privacidad y términos (cookies, terceros, finalidades).
4. **`ads.txt`.** Publicar en `aplicaciones/portal/public/ads.txt` la línea que entregue AdSense.
5. **CSP.** El portal no define hoy `Content-Security-Policy` en `public/_headers`. Si se añade, debe permitir los orígenes de anuncios y de la CMP que indique la documentación vigente de Google.
6. **Configuración.** En `src/app/nucleo/configuracion.staging.ts` (y en la de producción):

   ```ts
   export const ANUNCIOS: ConfiguracionAnuncios = {
     anunciosActivos: true,
     idEditor: 'ca-pub-…',
     huecos: { 'inicio-medio': '…', 'docs-lateral': '…' },
   };
   ```

7. **Carga del script.** Falta por escribir: insertar el script tras el consentimiento e inicializar cada contenedor con `data-editor` y `data-hueco`, con su prueba.
8. **Verificar** que no hay saltos de maquetación (la altura ya se reserva) y medir el impacto en rendimiento.

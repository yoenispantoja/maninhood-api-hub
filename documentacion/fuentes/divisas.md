# Fichas de fuente: divisas

**Decisión de Yoenis (18/12/2026):** usar el Banco Central del Uruguay (BCU) y el Banco
Central de Cuba (BCC) en lugar del BCE. **Ninguna de las dos está aprobada todavía**:
falta verificar condiciones de uso y redistribución. Hasta entonces el recolector usa el
adaptador simulado (`divisas-simulado`) con tasas sintéticas marcadas como fixture, que
solo se publican en `MODO=local`.

La API presenta los tipos como informativos y oficiales de cada banco, nunca como
cotización operativa ni como precio de mercado informal.

## BCU — Banco Central del Uruguay (cubre UYU)

| Campo | Valor (verificado el 18/12/2026 salvo indicación) |
|---|---|
| Página de condiciones | https://www.bcu.gub.uy/Paginas/Condiciones-de-uso.aspx — **no se pudo leer** desde el entorno de trabajo (error del servidor); hay que leerla antes de aprobar |
| Acceso técnico | Servicio web SOAP público: `https://cotizaciones.bcu.gub.uy/wscotizaciones/servlet/awsbcucotizaciones?wsdl`, operación `Execute` con `FechaDesde`, `FechaHasta` (AAAA-MM-DD), `Grupo` y `Moneda` (códigos numéricos del BCU). Fuente: ejemplo comunitario https://gist.github.com/rodrigocabraln/f45cb07ec2597810d57b13b621714fb3; confirmar con documentación oficial del BCU |
| Autenticación | No aparece en los ejemplos públicos; confirmar |
| Frecuencia | Diaria en días hábiles (por confirmar en la fuente oficial) |
| Cobertura prevista | Cotizaciones del peso uruguayo frente a USD, EUR, ARS, BRL y otras que publique el BCU |
| Formato | XML/SOAP: el adaptador debe convertirlo a JSON en el recolector, nunca en la ruta pública |
| Configuración prevista | cada 240 min, vigencia 36 h, antigüedad máxima 5 días, timeout 10 s, 2 reintentos, 64 KiB |

## BCC — Banco Central de Cuba (cubre CUP)

| Campo | Valor (18/12/2026) |
|---|---|
| Publicación | El BCC publica a diario las tasas oficiales vigentes. Desde el 18/12/2025 conviven tres tasas: 24 CUP/USD (personas jurídicas), 120 CUP/USD (personas físicas) y una tasa flotante diaria (≈410 CUP/USD al estrenarse) para exportadores y otros oferentes. Fuente: https://www.swissinfo.ch/spa/el-banco-central-de-cuba-estrena-su-nueva-tasa-oficial-en-los-410-pesos-por-d%C3%B3lar/90662286 |
| Monedas publicadas | USD, EUR, CAD, MXN, GBP, JPY y otras (ejemplo de 19/12/2025: https://www.directoriocubano.info/?p=128845) |
| Canal oficial | Sitio del BCC (bc.gob.cu). **No se encontró una API ni un fichero de datos documentado**; las búsquedas solo devolvieron prensa |
| Condiciones de uso | **Sin localizar.** Hay que encontrar el aviso legal del sitio o pedir permiso por escrito al BCC |
| Riesgo técnico | Si solo existe la página HTML, el adaptador dependería de su maquetación (frágil) y habría que confirmar que el raspado está permitido. No se usarán endpoints privados ni se eludirán controles |
| Decisión de contrato | Publicar las tres tasas por separado con su segmento (`juridicas`, `fisicas`, `flotante`); nunca mezclarlas en una sola cifra |

Las tasas del mercado informal (p. ej. elTOQUE) no son del BCC y quedan fuera.

## Antes de aprobar (lo decide Yoenis)

1. BCU: leer las condiciones de uso y confirmar que permiten redistribuir las
   cotizaciones en una API propia, con atribución, y en el futuro en un servicio de pago.
2. BCC: localizar el canal oficial y sus condiciones, o pedir autorización escrita.
3. Fijar el texto de atribución exacto de cada fuente.
4. Ampliar el contrato `/v1/divisas` con el parámetro `fuente` (`bcu` | `bcc`) y el
   segmento para Cuba; hoy el contrato solo admite las 30 monedas del fixture.
5. Añadir el adaptador real con `hostsPermitidos` explícitos (`cotizaciones.bcu.gub.uy`,
   `www.bc.gob.cu`), cambiar `licencia` a `aprobada` en
   `aplicaciones/recolectores/src/tareas.ts` y la fila de `servicios` a `activo`.

## Descartada

- BCE (tipos de referencia del euro): sustituida por decisión de Yoenis. No cubre UYU ni CUP.

# Ficha de fuente: divisas (mercado internacional)

**Estado: candidata, NO aprobada.** Hasta aprobarla, el recolector usa el adaptador
simulado (`divisas-simulado`) con tasas sintéticas marcadas como fixture, que solo se
publican en `MODO=local`.

| Campo | Valor |
|---|---|
| Fuente candidata | Tipos de cambio de referencia del euro del Banco Central Europeo (BCE) |
| Página oficial | https://www.ecb.europa.eu/stats/exchange_rates/html/index.en.html |
| Política de reutilización | https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html |
| Aviso legal | https://www.ecb.europa.eu/services/disclaimer/ |
| Intermediario posible | Frankfurter (API abierta que redistribuye los datos del BCE); revisar sus condiciones por separado si se usa |
| Frecuencia | Una publicación por día hábil (en torno a las 16:00 CET) |
| Cobertura | ~30 monedas frente al EUR. **No incluye UYU ni CUP**: requieren otra fuente autorizada |
| Configuración prevista | cada 240 min, vigencia 36 h, antigüedad máxima 5 días, timeout 10 s, 2 reintentos, 32 KiB |

## Antes de aprobar (lo decide Yoenis)

1. Leer la política de reutilización del BCE vigente y confirmar que permite redistribuir
   los tipos en una API propia y, en el futuro, en un servicio de pago.
2. Fijar el texto de atribución exacto que exige la fuente.
3. Elegir acceso directo al BCE o intermediario y registrar sus límites de uso.
4. Añadir el adaptador real con `hostsPermitidos` explícitos, cambiar `licencia` a
   `aprobada` en `aplicaciones/recolectores/src/tareas.ts` y la fila de `servicios` a `activo`.

La API presenta los tipos como informativos, nunca como cotización operativa.

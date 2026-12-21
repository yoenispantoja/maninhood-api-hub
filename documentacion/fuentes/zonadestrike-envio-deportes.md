# Cambio que necesita ZonaDeStrike para enviar deportes a la plataforma

Documento para quien mantiene ZonaDeStrike (`zonadestrike_api`). **Este repositorio no lo modifica.** Se lee de `Resultado`, `EventoDeportivo`, `EventoEquipo`, `Standing` y `StandingGroup` y de sus migraciones (solo lectura, sin `.env`).

## Qué enviar

Una petición **por competición**, en cuanto cambien resultados o tabla:

`POST {URL_DE_LA_API}/ingesta/deportes` · `Authorization: Bearer <SECRETO_INGESTA_DEPORTES>` · `Content-Type: application/json` · cuerpo ≤ 256 KB. El secreto lo entrega Yoenis por un canal privado y se guarda solo en el `.env` de ZonaDeStrike (nunca en el código).

```json
{
  "version": 1,
  "generadoEn": "2026-12-21T14:30:00Z",
  "competicion": "snb",
  "temporada": "2026",
  "fuente": { "nombre": "ZonaDeStrike", "enlace": "https://<dominio-publico-de-zonadestrike>/" },
  "coberturaParcial": false,
  "encuentros": [
    {
      "id": "zds-1234",
      "fase": "clasificatoria",
      "fechaHoraUtc": "2026-12-21T23:00:00Z",
      "local": { "codigo": "IND", "nombre": "Industriales" },
      "visitante": { "codigo": "GRA", "nombre": "Granma" },
      "marcador": { "local": null, "visitante": null },
      "estado": "programado",
      "detalle": null,
      "estadio": null
    }
  ],
  "posiciones": [
    { "grupo": null, "equipo": { "codigo": "IND", "nombre": "Industriales" }, "jg": 9, "jp": 5, "pe": null, "gf": null, "gc": null, "orden": 1 }
  ]
}
```
(Los valores del ejemplo son ilustrativos del formato.)

## Correspondencia con las tablas

| Campo del envío | Origen en ZonaDeStrike | Regla |
|---|---|---|
| `competicion` | `eventos_deportivos` (por `evento_deportivo_id`) | Código del catálogo de la plataforma: `snb` o `copa-mundial-2026`; otra competición exige añadirla antes allí |
| `temporada` | `eventos_deportivos` / año de `fecha` | Texto ≤ 20 |
| `encuentros[].id` | `resultados.id` | `zds-<id>`, estable; sin repetidos |
| `local`/`visitante` | `team1`,`team1_sigla` / `team2`,`team2_sigla` | `codigo` en mayúsculas (2–10 letras/cifras) o `null` si no hay sigla; nunca inventada. Sin logos |
| `fechaHoraUtc` | `resultados.fecha` | **Convertir a UTC** (comprobar con qué zona horaria se guarda `fecha` en ZonaDeStrike: la plataforma espera UTC); `null` si no hay fecha |
| `marcador` | `score1`, `score2` | **Las columnas valen 0 por defecto: 0 no significa «sin marcador».** Enviar `{local:null,visitante:null}` salvo que el encuentro esté en juego o terminado |
| `estado` | `resultados.estado` (texto libre: «Fin 7ma», «1er Ing.», «En vivo»…) | Mapear a `programado`, `en_juego`, `final`, `suspendido`, `aplazado`; el texto original puede ir en `detalle` (≤ 60) |
| `fase` | — (no existe hoy) | `null` o texto ≤ 40 |
| `estadio` | — (no existe hoy) | `null` |
| `posiciones[]` | `standings` + `standing_groups` | `grupo` (`standings.grupo`, `null` en béisbol), `jg`, `jp`, `pe`, `gf`, `gc` (en béisbol `pe/gf/gc` = `null`), `orden`. Solo grupos con `visible = true` |

Solo se envían filas `visible = true`. Si le faltan jornadas conocidas: `coberturaParcial: true`.

## Cuándo

En ventana de juego, cada 30–60 min y al cambiar un marcador; fuera de ella, 1 vez al día. Reenviar el mismo contenido es inocuo (la plataforma responde `sin_cambios`). **No reintentar** un 409 `ENVIO_ANTERIOR` (el envío era más viejo que lo publicado) ni un 422 sin corregir el cuerpo; ante 429 esperar `Retry-After`. `generadoEn` debe ser la hora real de generación (no futura, no de hace más de 26 h).

## Esquema Laravel orientativo

Un job programado (o un observer de `Resultado`/`Standing`) que arme el cuerpo anterior y llame con `Http::withToken(config('servicios.maninhood.secreto_deportes'))->timeout(10)->post(...)`; registrar el código de respuesta, sin volcar el secreto.

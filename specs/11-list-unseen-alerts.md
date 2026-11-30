# SPEC 11 — Listado de alertas no vistas

> **Status:** Implemented
> **Depends on:** SPEC 05 (OpenAPI/Swagger), SPEC 10 (`getAlerts`, tipo `AlertResponse`, schema `Alert`)
> **Date:** 2026-11-29
> **Objective:** `GET /alerts/unseen` devuelve todas las alertas no vistas (`is_read = false`), de la más reciente a la más antigua, sin modificarlas.

## Scope

**In:**

- Implementar `GET /alerts/unseen` (hoy es un stub que no responde).
- Devolver todas las filas de `alert` con `is_read = false`: de cualquier `type`, abiertas (`end_time: null`) y cerradas.
- Solo lectura: no modifica `is_read` ni ninguna otra columna.
- Ordenar por `start_time` descendente y, en empate, por `id` descendente.
- Responder 200 con un array plano de `{ id, type, is_read, message, start_time, end_time }`, con el mismo formato que `GET /alerts`.
- Devolver `is_read` como booleano (siempre `false`).
- Devolver las fechas en ISO 8601 UTC en el JSON.
- Responder 200 con `[]` si no hay alertas no vistas.
- Responder 500 con `{ error }` si falla la query.
- Documentar `GET /alerts/unseen` en OpenAPI, reutilizando los schemas `Alert` y `Error`.

**Out of scope (for future specs):**

- `PATCH /alerts/:id` (marcar como leída). Sigue como stub.
- Marcar alertas como leídas al consultarlas.
- Conteo de alertas no vistas.
- Paginación y límite de resultados.
- Filtros por query params y orden configurable.
- Cambios en el comportamiento de `GET /alerts`.
- Cambios en la detección de alertas (specs 08 y 09).
- Autenticación.
- Notificaciones push o por MQTT.
- Cambios al esquema de BD.
- Tests automatizados (el repo no tiene framework de tests).

## Data model

Sin cambios de esquema ni tipos nuevos. Reutiliza la tabla `alert` y los tipos `AlertRow` y `AlertResponse`.

Query:

```sql
SELECT id, type, is_read, message, start_time, end_time
FROM alert
WHERE is_read = 0
ORDER BY start_time DESC, id DESC
```

Documentación OpenAPI:

- Anotación `@openapi` de `GET /alerts/unseen` en `src/routes/alerts.ts`: 200 (array de `Alert`) y 500 (`Error`), tag `Alerts`.
- Sin cambios en `src/docs/swagger.ts`.

Convenciones:

- Respuesta: `AlertResponse[]`.
- El handler se llama `getUnseenAlerts` y vive en `src/controllers/alert.ts`.
- La conversión de `is_read` (`0 | 1` a booleano) se extrae a una función local `toBool` en el mismo archivo. Recibe `0 | 1` y devuelve `boolean`. La usan `getAlerts` y `getUnseenAlerts`.
- Mensaje del 500: `'Error al obtener las alertas no vistas'`.

## Implementation plan

1. En `src/controllers/alert.ts`, extraer `toBool` y usarla en `getAlerts`. Sin cambios de comportamiento. Verificación: `npm run type-check` y `npm run lint` pasan; `GET /alerts` responde igual que antes.
2. Añadir `getUnseenAlerts` a `src/controllers/alert.ts`. Ejecuta la query, convierte `is_read` con `toBool` y responde el array. Si la query falla, registra el error y responde 500 con `{ error }`. Todavía no se usa. Verificación: `type-check` y `lint` pasan.
3. Conectar `getUnseenAlerts` a `router.get('/unseen')` en `src/routes/alerts.ts`. `/:id` queda sin cambios. Verificación manual: con filas con `is_read` 0 y 1 en la BD (cambiadas a mano), `GET /alerts/unseen` devuelve solo las de 0.
4. Añadir la anotación `@openapi` de `GET /alerts/unseen` en `src/routes/alerts.ts` (200 y 500). Verificación: `/docs.json` incluye `/alerts/unseen` y `/docs` lo muestra.

## Acceptance criteria

- [x] `GET /alerts/unseen` responde 200 con un array JSON.
- [x] El array tiene un elemento por cada fila de `alert` con `is_read = 0`.
- [x] Ninguna fila con `is_read = 1` aparece en la respuesta.
- [x] Sin filas en `alert`, responde 200 con `[]`.
- [x] Si todas las filas tienen `is_read = 1`, responde 200 con `[]`.
- [x] La respuesta incluye alertas no vistas `LLAVE_ABIERTA` y `FUGA`.
- [x] La respuesta incluye alertas no vistas abiertas (`end_time: null`) y cerradas (`end_time` como string ISO 8601 UTC).
- [x] Cada elemento tiene exactamente seis claves: `id`, `type`, `is_read`, `message`, `start_time` y `end_time`.
- [x] `is_read` es el booleano `false` en todos los elementos.
- [x] `start_time` es un string ISO 8601 UTC que representa el mismo instante guardado por el backend.
- [x] El array viene ordenado por `start_time` descendente.
- [x] Dos alertas con el mismo `start_time` aparecen con el `id` mayor primero.
- [x] Con más de 100 filas no vistas, devuelve todas.
- [x] Tras llamar al endpoint, ninguna columna de `alert` cambia. Una segunda llamada sin datos nuevos devuelve lo mismo.
- [x] Los query params se ignoran: `GET /alerts/unseen?type=FUGA` devuelve lo mismo que sin params.
- [x] Si MySQL no responde, devuelve 500 con `{ "error": "Error al obtener las alertas no vistas" }` y el proceso sigue en ejecución.
- [x] `GET /alerts` sigue devolviendo todas las alertas, con `is_read` booleano (`false` para 0, `true` para 1).
- [x] `/docs.json` incluye `GET /alerts/unseen` con respuestas 200 (array de `Alert`) y 500 (`Error`).
- [x] `/docs` muestra `GET /alerts/unseen`.
- [x] `npm run type-check`, `npm run lint` y `npm run format:check` pasan sin errores ni warnings nuevos.

## Decisions

- **Sí:** "no vista" = `is_read = 0`. Usa una columna existente.
- **No:** columna nueva (`seen`). Exigiría cambiar el esquema.
- **Sí:** GET sin efectos. No se pierden alertas si falla la respuesta o el cliente reintenta.
- **No:** marcar como leídas al consultar.
- **No:** incluir `PATCH /alerts/:id`. Va en otro spec y así el alcance cabe en una frase.
- **Sí:** todas las no vistas, de cualquier `type`, abiertas y cerradas. Es lo pedido.
- **No:** paginación, límite ni query params. Se espera poco volumen y es coherente con spec 10.
- **Sí:** respuesta idéntica a `GET /alerts`. El cliente usa un solo tipo.
- **No:** omitir `is_read`, aunque sea siempre `false`.
- **Sí:** orden `start_time DESC, id DESC`, como en spec 10.
- **Sí:** filtrar en SQL (`WHERE is_read = 0`).
- **No:** traer todo y filtrar en JavaScript.
- **Sí:** handler propio `getUnseenAlerts`. Cada ruta queda explícita.
- **No:** parametrizar `getAlerts` con un filtro.
- **Sí:** función `toBool` para `is_read`, compartida por ambos handlers. Evita duplicar la conversión.
- **Sí:** documentar en OpenAPI dentro de este spec, reutilizando `Alert` y `Error`.

## Risks

| Riesgo                                                                                                                                        | Mitigación                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Sin `PATCH /alerts/:id`, el backend nunca marca alertas como leídas: `/unseen` devuelve lo mismo que `/alerts`, salvo cambios manuales en BD. | Aceptado. Se resuelve con el spec de `PATCH /alerts/:id`.         |
| Las no vistas se acumulan sin límite y la respuesta se vuelve lenta y pesada.                                                                 | Se espera poco volumen. Si crece, añadir paginación en otro spec. |
| Las filas con `is_read = NULL` (si el esquema lo permite) no aparecen en `/unseen`.                                                           | El backend siempre inserta `is_read = 0`.                         |
| Extraer `toBool` altera `GET /alerts`.                                                                                                        | Paso 1 aislado y criterio de aceptación sobre `GET /alerts`.      |

## What is **not** in this spec

- `PATCH /alerts/:id`.
- Marcar alertas como leídas al consultarlas.
- Conteo de alertas no vistas.
- Paginación y límite de resultados.
- Filtros por query params y orden configurable.
- Cambios en `GET /alerts` o en la detección de alertas.
- Autenticación.
- Notificaciones push o por MQTT.
- Cambios al esquema de BD.
- Tests automatizados.

Cada uno, si se implementa, va en su propio spec.

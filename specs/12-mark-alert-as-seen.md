# SPEC 12 — Marcar alerta como vista

> **Status:** Implemented
> **Depends on:** SPEC 05 (OpenAPI/Swagger), SPEC 08 (tabla `alert`), SPEC 10 (schema `Error`, `src/controllers/alert.ts`), SPEC 11 (`GET /alerts/unseen`)
> **Date:** 2026-11-29
> **Objective:** `PATCH /alerts/:id` marca como vista (`is_read = 1`) la alerta indicada y responde 204.

## Scope

**In:**

- Implementar `PATCH /alerts/:id` (hoy es un stub que no responde).
- Poner `is_read = 1` en la alerta con ese `id`, sin cambiar ninguna otra columna ni fila.
- Permitirlo en alertas de cualquier `type`, abiertas (`end_time: null`) y cerradas.
- No requerir body; si llega, se ignora.
- Responder 204 sin body.
- Idempotente: si la alerta ya estaba vista, responder 204 igual.
- Responder 404 con `{ error }` si el `id` no existe o no es un entero positivo (`abc`, `0`, `-1`, `1.5`, `5abc`). Un `id` inválido no modifica ninguna fila.
- Responder 500 con `{ error }` si falla la query.
- Documentar `PATCH /alerts/:id` en OpenAPI.

**Out of scope (for future specs):**

- Desmarcar una alerta (volver a `is_read = 0`).
- Marcar varias o todas las alertas de una vez.
- `GET /alerts/:id`.
- Borrar alertas.
- Guardar fecha/hora en que se vio.
- Cambios en `GET /alerts` y `GET /alerts/unseen`.
- Cambios en la detección de alertas (specs 08 y 09).
- Autenticación.
- Notificaciones push o por MQTT.
- Cambios al esquema de BD.
- Tests automatizados (el repo no tiene framework de tests).

## Data model

Sin cambios de esquema ni tipos nuevos. Usa la columna `alert.is_read`.

Query única:

```sql
UPDATE alert SET is_read = 1 WHERE id = ?
```

- Tipo del resultado: `ResultSetHeader` de `mysql2`.
- `affectedRows = 0` → 404. `affectedRows = 1` → 204.
- `mysql2` activa `FOUND_ROWS` por defecto (el pool no lo cambia): `affectedRows` cuenta filas encontradas, no modificadas. Una alerta ya vista da 1, así que no hace falta `SELECT` previo.

Validación del `id`:

- Válido solo si cumple `/^[1-9]\d*$/`.
- Si no cumple, responder 404 sin ejecutar la query. Necesario porque MySQL convertiría `'5abc'` en `5`.
- Formas como `05`, `+5` o `1e2` también dan 404.

Convenciones:

- Handler `markAlertAsSeen` en `src/controllers/alert.ts`.
- 404: `{ "error": "Alerta no encontrada" }` (id inválido o inexistente).
- 500: `{ "error": "Error al marcar la alerta como vista" }`.

Documentación OpenAPI:

- Anotación `@openapi` de `PATCH /alerts/{id}` en `src/routes/alerts.ts`, tag `Alerts`.
- Parámetro de path `id`: requerido, `integer`, `minimum: 1`.
- Respuestas: 204 (sin contenido), 404 y 500 (`Error`).
- Sin cambios en `src/docs/swagger.ts`.

## Implementation plan

1. Añadir `markAlertAsSeen` a `src/controllers/alert.ts`. Valida el `id` con la regex; si no cumple, responde 404. Si cumple, ejecuta el `UPDATE`: `affectedRows = 0` → 404; si no, 204 sin body. Si la query falla, registra el error y responde 500. Todavía no se usa. Verificación: `npm run type-check` y `npm run lint` pasan.
2. Conectar `markAlertAsSeen` a `router.patch('/:id')` en `src/routes/alerts.ts`. Verificación manual: `PATCH /alerts/:id` sobre una alerta no vista responde 204 y la alerta desaparece de `GET /alerts/unseen`; `PATCH /alerts/abc` y un `id` inexistente responden 404.
3. Añadir la anotación `@openapi` de `PATCH /alerts/{id}` en `src/routes/alerts.ts` (204, 404 y 500). Verificación: `/docs.json` incluye `/alerts/{id}` y `/docs` lo muestra.

## Acceptance criteria

- [x] `PATCH /alerts/:id` sobre una alerta con `is_read = 0` responde 204 sin body.
- [x] Tras el 204, esa fila tiene `is_read = 1`.
- [x] Las columnas `id`, `type`, `message`, `start_time` y `end_time` de esa fila no cambian.
- [x] Ninguna otra fila de `alert` cambia.
- [x] La alerta deja de aparecer en `GET /alerts/unseen`.
- [x] La alerta sigue en `GET /alerts`, con `is_read: true`.
- [x] Sobre una alerta ya vista responde 204 y la fila sigue con `is_read = 1`.
- [x] Funciona con alertas `LLAVE_ABIERTA` y `FUGA`.
- [x] Una alerta abierta se puede marcar: responde 204 y `end_time` sigue en `null`.
- [x] Al cerrar la detección esa alerta, recibe `end_time` y conserva `is_read = 1`.
- [x] Sin body responde 204. Con body `{ "is_read": false }` también responde 204 y deja `is_read = 1`.
- [x] Un `id` válido inexistente (`999999`) responde 404 con `{ "error": "Alerta no encontrada" }`.
- [x] `abc`, `0`, `-1`, `1.5`, `05` y `1e2` responden 404 con ese mismo body.
- [x] Con una fila `id = 5`, `PATCH /alerts/5abc` responde 404 y la fila no cambia.
- [x] Si MySQL no responde, un `id` válido devuelve 500 con `{ "error": "Error al marcar la alerta como vista" }` y el proceso sigue en ejecución.
- [x] `GET /alerts` y `GET /alerts/unseen` conservan su formato de respuesta.
- [x] `/docs.json` incluye `PATCH /alerts/{id}` con el parámetro `id` (requerido, `integer`, `minimum: 1`) y respuestas 204, 404 (`Error`) y 500 (`Error`).
- [x] `/docs` muestra `PATCH /alerts/{id}`.
- [x] `npm run type-check`, `npm run lint` y `npm run format:check` pasan sin errores ni warnings nuevos.

## Decisions

- **Sí:** "vista" = `is_read = 1`. Columna existente, coherente con spec 11.
- **No:** columnas nuevas (`seen`, `seen_at`). Exigirían cambiar el esquema.
- **Sí:** `PATCH` sin body; el body se ignora. La ruta solo hace una cosa y no hay que validar entrada.
- **No:** body `{ "is_read": boolean }`. Desmarcar no se necesita.
- **Sí:** 204 sin body. Elegido por simplicidad; el cliente ya sabe qué cambió.
- **No:** 200 con la alerta actualizada. Exigiría un `SELECT` extra.
- **Sí:** idempotente. Los reintentos son seguros.
- **No:** 409 si ya estaba vista.
- **Sí:** 404 para `id` inexistente e inválido. Un solo caso de error de cliente.
- **No:** 400 para `id` inválido.
- **Sí:** validar con `/^[1-9]\d*$/` antes de la query. Evita que MySQL convierta `'5abc'` en `5`.
- **No:** `Number()` o `parseInt()`. `Number` acepta `1e2` y `05`; `parseInt` acepta `5abc`.
- **Sí:** permitir marcar alertas abiertas. "Vista" es independiente de que siga en curso.
- **No:** restringir a cerradas.
- **Sí:** un solo `UPDATE` y `affectedRows` para detectar el 404.
- **No:** `SELECT` previo. Sobra una query.
- **Sí:** handler `markAlertAsSeen` en `src/controllers/alert.ts`.
- **Sí:** documentar en OpenAPI dentro de este spec, como en specs 10 y 11.

## Risks

| Riesgo                                                                                                                  | Mitigación                                                                       |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Sin autenticación y con CORS abierto, cualquiera que alcance la API puede marcar alertas, recorriendo ids secuenciales. | El proyecto solo correrá en local.                                               |
| No se puede desmarcar: una alerta marcada por error deja de salir en `/unseen`.                                         | Sigue en `GET /alerts`. Corrección manual en BD.                                 |
| 404 igual para `id` inválido e inexistente dificulta depurar el cliente.                                                | Aceptado. OpenAPI indica que `id` es entero positivo.                            |
| Si una config futura desactiva `FOUND_ROWS`, una alerta ya vista daría 404.                                             | El pool usa los flags por defecto. Criterio de aceptación cubre la idempotencia. |
| Una alerta abierta marcada como vista sigue en curso y ya no sale en `/unseen`.                                         | Aceptado. `GET /alerts` la muestra con `end_time: null`.                         |

## What is **not** in this spec

- Desmarcar alertas.
- Marcar varias o todas las alertas de una vez.
- `GET /alerts/:id`.
- Borrar alertas.
- Fecha/hora en que se vio.
- Cambios en `GET /alerts`, `GET /alerts/unseen` o la detección de alertas.
- Autenticación.
- Notificaciones push o por MQTT.
- Cambios al esquema de BD.
- Tests automatizados.

Cada uno, si se implementa, va en su propio spec.

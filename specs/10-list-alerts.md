# SPEC 10 — Listado de alertas

> **Status:** Implemented
> **Depends on:** SPEC 05 (OpenAPI/Swagger), SPEC 08 (tabla `alert`, alerta `LLAVE_ABIERTA`), SPEC 09 (alerta `FUGA`)
> **Date:** 2026-11-29
> **Objective:** `GET /alerts` devuelve todas las alertas guardadas, de la más reciente a la más antigua.

## Scope

**In:**

- Implementar `GET /alerts` (hoy es un stub que no responde).
- Devolver todas las filas de `alert`: de cualquier `type`, leídas y no leídas, abiertas (`end_time: null`) y cerradas.
- Ordenar por `start_time` descendente y, en empate, por `id` descendente.
- Responder 200 con un array plano de `{ id, type, is_read, message, start_time, end_time }`.
- Devolver `is_read` como booleano.
- Devolver las fechas en ISO 8601 UTC en el JSON.
- Responder 200 con `[]` si no hay alertas.
- Responder 500 con `{ error }` si falla la query.
- Documentar `GET /alerts` en OpenAPI (Swagger), como en spec 05.

**Out of scope (for future specs):**

- `GET /alerts/unseen`. Sigue como stub.
- `PATCH /alerts/:id` (marcar como leída). Sigue como stub.
- Paginación y límite de resultados.
- Filtros por query params (`type`, `is_read`, rango de fechas).
- Orden configurable.
- Borrar alertas.
- Cambiar la detección de alertas (specs 08 y 09).
- Autenticación.
- Notificaciones push o por MQTT.
- Cambios al esquema de BD.
- Tests automatizados (el repo no tiene framework de tests).

## Data model

Sin cambios de esquema. Reutiliza la tabla `alert` y el tipo `AlertRow`.

Tipo nuevo en `src/models/alert.ts`:

```ts
// Forma de una alerta en la respuesta de la API
export type AlertResponse = Omit<Alert, 'is_read'> & { is_read: boolean };
```

Query:

```sql
SELECT id, type, is_read, message, start_time, end_time
FROM alert
ORDER BY start_time DESC, id DESC
```

Documentación OpenAPI:

- Schema nuevo `Alert` en `components.schemas` de `src/docs/swagger.ts`, con las seis claves como requeridas.
- `id` es `integer`; `message` es `string`; `is_read` es `boolean`.
- `type` es `string` con `enum: [LLAVE_ABIERTA, FUGA]`.
- `start_time` es `string` con `format: date-time`. `end_time` es igual, con `nullable: true`.
- Anotación `@openapi` de `GET /alerts` en `src/routes/alerts.ts`: 200 (array de `Alert`) y 500 (`Error`).

Convenciones:

- Respuesta: `AlertResponse[]`.
- La conversión de `is_read` de `0 | 1` a booleano se hace en el controlador. El tipo `Alert` no cambia.
- El handler se llama `getAlerts` y vive en `src/controllers/alert.ts`.

## Implementation plan

1. Añadir el tipo `AlertResponse` a `src/models/alert.ts`. Sin cambios de comportamiento. Verificación: `npm run type-check` pasa.
2. Añadir `getAlerts` a `src/controllers/alert.ts`. Ejecuta la query, convierte `is_read` a booleano y responde el array. Si la query falla, registra el error y responde 500 con `{ error }`. Todavía no se usa. Verificación: `type-check` y `lint` pasan.
3. Conectar `getAlerts` a `router.get('/')` en `src/routes/alerts.ts`. `/unseen` y `/:id` quedan sin cambios. Verificación manual: `GET /alerts` devuelve las alertas de la BD, de la más reciente a la más antigua.
4. Documentar en OpenAPI: añadir el schema `Alert` en `src/docs/swagger.ts` y la anotación `@openapi` de `GET /alerts` en `src/routes/alerts.ts` (200 y 500). Verificación: `/docs.json` incluye `/alerts` y `/docs` lo muestra.

## Acceptance criteria

- [x] `GET /alerts` responde 200 con un array JSON.
- [x] Sin filas en `alert`, responde 200 con `[]`.
- [x] El array tiene un elemento por cada fila de `alert`.
- [x] La respuesta incluye alertas `LLAVE_ABIERTA` y `FUGA`.
- [x] La respuesta incluye alertas leídas y no leídas.
- [x] Cada elemento tiene exactamente seis claves: `id`, `type`, `is_read`, `message`, `start_time` y `end_time`.
- [x] `is_read` es `false` si la columna vale 0, y `true` si vale 1.
- [x] `start_time` es un string ISO 8601 UTC que representa el mismo instante guardado por el backend.
- [x] Una alerta cerrada tiene `end_time` como string ISO 8601 UTC.
- [x] Una alerta abierta tiene `end_time: null`.
- [x] El array viene ordenado por `start_time` descendente.
- [x] Dos alertas con el mismo `start_time` aparecen con el `id` mayor primero.
- [x] Con más de 100 filas en `alert`, devuelve todas.
- [x] Los query params se ignoran: `GET /alerts?type=FUGA` devuelve lo mismo que `GET /alerts`.
- [x] Si MySQL no responde, devuelve 500 con `{ "error": "..." }` y el proceso sigue en ejecución.
- [x] `/docs.json` incluye `GET /alerts` con respuestas 200 (array de `Alert`) y 500 (`Error`).
- [x] En el schema `Alert`, las seis claves son requeridas.
- [x] En el schema `Alert`, `type` tiene `enum: [LLAVE_ABIERTA, FUGA]`.
- [x] En el schema `Alert`, `end_time` tiene `nullable: true`.
- [x] `/docs` muestra `GET /alerts`.
- [x] `npm run type-check`, `npm run lint` y `npm run format:check` pasan sin errores ni warnings nuevos.

## Decisions

- **Sí:** solo `GET /alerts`. Mantiene el spec pequeño.
- **No:** incluir `GET /alerts/unseen` y `PATCH /alerts/:id`. Van en otro spec.
- **Sí:** devolver todas las alertas, sin paginación ni límite. Es lo pedido y se espera poco volumen.
- **No:** `limit`/`offset` ni tope fijo.
- **Sí:** sin query params. Los desconocidos se ignoran.
- **No:** filtros por `type`, `is_read` o rango de fechas.
- **Sí:** incluir las alertas abiertas, con `end_time: null`. El cliente puede mostrar una alerta en curso.
- **Sí:** orden `start_time DESC`, para ver primero lo más reciente. `id DESC` hace el orden determinista.
- **Sí:** array plano.
- **No:** objeto envoltorio con metadatos. Sin paginación no hay metadatos que devolver.
- **Sí:** `is_read` booleano. El contrato de la API es más claro.
- **No:** exponer el `0 | 1` de MySQL.
- **Sí:** tipo `AlertResponse` aparte. `Alert` sigue representando la fila de la BD.
- **Sí:** `enum` en `type` solo en OpenAPI. Informa al cliente de los valores posibles.
- **No:** restringir `type` en TypeScript. Obligaría a tocar los tipos de la detección (specs 08 y 09).
- **Sí:** `getAlerts` en `src/controllers/alert.ts`, junto al resto de la lógica de alertas.
- **Sí:** documentar el endpoint en OpenAPI dentro de este spec, como en specs 06 y 07.

## Risks

| Riesgo                                                                                                         | Mitigación                                                                                       |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `alert` crece sin límite y la respuesta se vuelve lenta y pesada.                                              | Se espera poco volumen. Si crece, añadir paginación en otro spec.                                |
| Se añade un tipo de alerta nuevo y el `enum` de OpenAPI queda desactualizado.                                  | El spec que añada el tipo debe actualizar el schema `Alert`.                                     |
| Una fila con un `type` fuera del `enum` se devuelve igual y contradice la documentación.                       | Hoy el backend solo escribe `LLAVE_ABIERTA` y `FUGA`. No se filtra ni se valida.                 |
| Si cambia la zona horaria del servidor, las fechas ya guardadas se interpretan desplazadas.                    | Mantener la misma zona horaria en el servidor. Se hereda de la configuración actual de `mysql2`. |
| Una alerta aparece abierta aunque la llave ya se cerró, porque el sensor dejó de publicar o falló el `UPDATE`. | Heredado de specs 08 y 09. Se cierra por hueco o al reiniciar.                                   |

## What is **not** in this spec

- `GET /alerts/unseen` y `PATCH /alerts/:id`.
- Paginación y límite de resultados.
- Filtros por query params y orden configurable.
- Borrar alertas.
- Cambios en la detección de alertas.
- Autenticación.
- Notificaciones push o por MQTT.
- Cambios al esquema de BD.
- Tests automatizados.

Cada uno, si se implementa, va en su propio spec.

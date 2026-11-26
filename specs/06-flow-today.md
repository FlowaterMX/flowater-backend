# SPEC 06 — Flujo promedio de hoy y variación vs. ayer

> **Status:** Implemented
> **Depends on:** SPEC 01 (`calculateLiters`, flujo efectivo, tabla `reading`), SPEC 05 (OpenAPI/Swagger)
> **Date:** 2026-11-24
> **Objective:** `GET /flow/today` devuelve `{ l_min, percentage }` con el flujo promedio de hoy (L/min, ponderado por tiempo) y su variación porcentual respecto al promedio de ayer completo.

## Scope

**In:**

- Implementar `getToday` en `src/controllers/flow.ts` (hoy es un stub vacío) para responder `{ l_min, percentage }`.
- Calcular `l_min` como promedio ponderado por tiempo de los intervalos con flujo > 0: litros / minutos de esos intervalos.
- Un intervalo cuenta solo si Δt ≤ 7 s (regla de spec 01) y su flujo efectivo es > 0. El resto no suma ni a litros ni a minutos.
- Usar el flujo efectivo de la lectura posterior del intervalo (`medium_flow >= 1 ? medium_flow : light_flow`, spec 01).
- Medir el Δt de la primera lectura de la ventana contra la última lectura anterior a la ventana. Sin lectura previa, esa lectura no cuenta.
- Comparar "hoy" (00:00 hasta ahora) contra "ayer completo" (00:00–24:00), en hora local del servidor.
- Calcular `percentage = (hoy − ayer) / ayer × 100`, con signo, y `0` si ayer = 0.
- Redondear `l_min` a 2 decimales y `percentage` al entero más cercano. El porcentaje se calcula con valores sin redondear.
- Responder `{ l_min: 0, percentage: 0 }` si hoy no tiene intervalos con flujo > 0.
- Responder 500 con `{ error }` si falla la query.
- Documentar `GET /flow/today` en OpenAPI (Swagger), como en spec 05.

**Out of scope (for future specs):**

- `GET /flow/last-hour` (sigue como stub vacío).
- Cambiar `/consumption/*`.
- Comparar con "ayer hasta la misma hora".
- Promediar incluyendo los momentos con flujo 0.
- Flujo máximo, mínimo o desglose por hora.
- Detección de fugas, filtros de ruido, calibración, `water_distance`.
- Zona horaria configurable.
- Caché y optimización de queries.
- Tests automatizados (el repo no tiene framework de tests).

## Data model

No se crean tablas ni columnas. Se reutiliza `reading` (`src/models/reading.ts`) tal cual.

Tipo nuevo en `src/models/flow.ts`:

```ts
export interface TodayFlow {
  l_min: number; // flujo promedio de hoy en L/min, 2 decimales; 0 si no hay intervalos con flujo > 0
  percentage: number; // variación vs. ayer completo, con signo, entero; 0 si ayer = 0
}
```

Constantes movidas a `src/constants.ts` (hoy viven en `src/helpers/calculate-liters.ts`):

```ts
export const MEDIUM_FLOW_MIN_L_MIN = 1; // mínimo fiable del YF-S201
export const MAX_DELTA_S = 7; // sobre este Δt el intervalo se descarta
```

Helpers nuevos:

```ts
// src/helpers/get-effective-flow.ts
export const getEffectiveFlow = (row: Reading): number => { ... };
// medium_flow >= MEDIUM_FLOW_MIN_L_MIN ? medium_flow : light_flow

// src/helpers/calculate-flow-time.ts
export const calculateFlowTime = (
  rows: Reading[],
  previous: Reading | null,
): { liters: number; minutes: number } => { ... };

// src/helpers/get-average-flow-between.ts
export const getAverageFlowBetween = async (start: Date, end: Date): Promise<number> => { ... };
// L/min sin redondear; 0 si minutes = 0
```

Cambio en código existente (sin alterar comportamiento): `src/helpers/calculate-liters.ts` deja de definir las constantes y la fórmula inline. Importa `MAX_DELTA_S` desde `src/constants.ts` y usa `getEffectiveFlow`.

Documentación OpenAPI:

- Schema nuevo `TodayFlow` en `components.schemas` de `src/docs/swagger.ts`.
- Anotación `@openapi` de `GET /flow/today` en `src/routes/flow.ts`, con respuestas 200 (`TodayFlow`) y 500 (`Error`).

Convenciones:

- `light_flow` y `medium_flow` están en L/min.
- Por intervalo (lectura posterior `row`, anterior `prev`): `Δt_s = row.timestamp − prev.timestamp`. Cuenta solo si `Δt_s <= MAX_DELTA_S` y `getEffectiveFlow(row) > 0`.
- Un intervalo que cuenta suma `flujo × Δt_s / 60` a `liters` y `Δt_s / 60` a `minutes`.
- `promedio = liters / minutes` (L/min), `0` si `minutes = 0`.
- Ventana "hoy": `[00:00 hoy, ahora]`. Ventana "ayer": `[00:00 ayer, 00:00 hoy)`. Hora local del servidor. "Ayer" se calcula con `new Date(y, m, d - 1)` (respeta DST).
- Respuesta: `l_min = round(promedioHoy, 2)`, `percentage = Math.round((promedioHoy − promedioAyer) / promedioAyer × 100)`, o `0` si `promedioAyer = 0`.

## Implementation plan

1. Crear `src/constants.ts` con `MEDIUM_FLOW_MIN_L_MIN` y `MAX_DELTA_S`. En `src/helpers/calculate-liters.ts`, borrar las constantes locales e importarlas desde `src/constants.ts`. Verificación: `npm run type-check` y `npm run lint` pasan.
2. Crear `src/helpers/get-effective-flow.ts` con `getEffectiveFlow`. En `calculate-liters.ts`, reemplazar la fórmula inline por `getEffectiveFlow(row)`. Verificación: `type-check` y `lint` pasan, y `GET /consumption/today` devuelve lo mismo que antes del cambio.
3. Crear `src/models/flow.ts` con la interfaz `TodayFlow`. Verificación: `type-check` pasa.
4. Crear `src/helpers/calculate-flow-time.ts` con `calculateFlowTime(rows, previous)`. Aplica Δt real, descarte de Δt > `MAX_DELTA_S`, descarte de flujo efectivo ≤ 0 y Δt de la primera fila contra `previous`. Todavía no se usa. Verificación: `type-check` y `lint` pasan.
5. Crear `src/helpers/get-average-flow-between.ts` con `getAverageFlowBetween(start, end)`. Hace las dos queries de `getLitersBetween` (última lectura previa y filas de `[start, end)`), llama a `calculateFlowTime` y devuelve `liters / minutes` (0 si `minutes = 0`). Todavía no se usa. Verificación: `type-check` y `lint` pasan.
6. Implementar `getToday` en `src/controllers/flow.ts`:
   - Calcula `startOfToday`, `startOfYesterday` y `now`.
   - Obtiene el promedio de hoy y de ayer con `getAverageFlowBetween`.
   - Calcula `percentage` (0 si ayer = 0), redondea `l_min` a 2 decimales y `percentage` a entero.
   - Responde `{ l_min, percentage }`, o 500 con `{ error }` si falla.
   - `getLastHour` queda sin cambios.
     Verificación manual: `GET /flow/today` contra la BD con datos de ejemplo.
7. Documentar en OpenAPI: añadir el schema `TodayFlow` en `src/docs/swagger.ts` y la anotación `@openapi` de `GET /flow/today` en `src/routes/flow.ts` (200 y 500). Verificación: `/docs.json` incluye `/flow/today` y `/docs` lo muestra con su ejemplo.

## Acceptance criteria

- [x] `npm run type-check`, `npm run lint` y `npm run format:check` pasan sin errores ni warnings nuevos.
- [x] `GET /flow/today` responde 200 con un JSON de exactamente dos claves, `l_min` y `percentage`, ambas de tipo `number`.
- [x] `percentage` es siempre entero (`Number.isInteger` es true).
- [x] `l_min` tiene como máximo 2 decimales.
- [x] Con 12 intervalos de 5 s a `medium_flow = 3` L/min, `l_min` = 3.
- [x] Con 6 intervalos de 5 s a `medium_flow = 3` y 6 intervalos de 5 s a flujo 0, `l_min` = 3 (los ceros no cuentan).
- [x] Con 5 s a 2 L/min y 5 s a 4 L/min, `l_min` = 3 (promedio ponderado por tiempo).
- [x] Con 5 s a 2 L/min y 2 s a 4 L/min, `l_min` = 2.57 (ponderado, no media aritmética de 3).
- [x] Con `medium_flow = 0.5` y `light_flow = 0.2`, el flujo usado es 0.2 L/min (medium bajo el umbral 1).
- [x] Con `medium_flow = 1`, el flujo usado es `medium_flow` (el umbral es inclusivo).
- [x] Un intervalo de Δt = 7 s se cuenta. Un intervalo de Δt = 8 s no suma ni a litros ni a minutos.
- [x] La primera lectura de hoy usa como Δt la diferencia contra la última lectura anterior a las 00:00. Si esa diferencia es mayor a 7 s, no cuenta.
- [x] Sin ninguna lectura previa en la BD, la primera lectura no cuenta y no lanza error.
- [x] Con promedio hoy 3.6 y ayer 3.0, `percentage` = 20.
- [x] Con promedio hoy 2.4 y ayer 3.0, `percentage` = -20.
- [x] Con promedio ayer = 0, `percentage` = 0 y no es `Infinity` ni `NaN`.
- [x] Sin intervalos con flujo > 0 hoy ni ayer, responde `{ "l_min": 0, "percentage": 0 }`.
- [x] Sin intervalos con flujo > 0 hoy y con ayer > 0, responde `l_min` = 0 y `percentage` = -100.
- [x] Una lectura a las 23:59:58 de ayer cuenta como ayer. Una a las 00:00:00 de hoy cuenta como hoy.
- [x] Si MySQL no responde, devuelve 500 con `{ "error": "..." }` y no cuelga el proceso.
- [x] `GET /consumption/today` devuelve el mismo resultado que antes del refactor de `calculate-liters.ts` con los mismos datos.
- [x] `getLastHour` sigue sin cambios.
- [x] `/docs.json` incluye `GET /flow/today` con respuestas 200 (`TodayFlow`) y 500 (`Error`), y `/docs` lo muestra.

## Decisions

- **Sí:** `l_min` es el promedio ponderado por tiempo (litros / minutos). Un intervalo largo pesa más que uno corto, y las lecturas con jitter no sesgan el resultado.
- **No:** media aritmética de los flujos por lectura. Se descartó porque lecturas atrasadas o adelantadas distorsionarían el promedio.
- **Sí:** promediar solo los intervalos con flujo efectivo > 0. Mide la intensidad del uso cuando hay agua corriendo (ej. 4.2 L/min). Con ceros, `l_min` sería casi `litros / minutos del día` y `percentage` duplicaría la variación de `/consumption/today`.
- **No:** incluir los momentos con flujo 0. Aporta menos información y repite lo que ya dice `/consumption/today`.
- **Sí:** los intervalos con Δt > 7 s no cuentan ni en litros ni en minutos. No sabemos si hubo flujo, y contarlos inventaría consumo o tiempo (misma regla de spec 01).
- **Sí:** reutilizar el flujo efectivo de spec 01 (`medium_flow >= 1 ? medium_flow : light_flow`). Los sensores están en serie y miden el mismo caudal, así que no se suman.
- **Sí:** el flujo de un intervalo es el de la lectura posterior, igual que en spec 01. Mantiene los dos endpoints consistentes.
- **Sí:** comparar contra "ayer completo". A diferencia de los litros, un promedio no se desploma en las primeras horas del día, así que la comparación es justa.
- **No:** comparar contra "ayer hasta la misma hora". Se descartó porque no hace falta con un promedio.
- **Sí:** `percentage = (hoy − ayer) / ayer × 100`, con signo, calculado con valores sin redondear, y `0` si ayer = 0. Evita `Infinity` y `NaN`.
- **No:** devolver `null` cuando ayer = 0. El campo debe ser siempre `number`.
- **Sí:** `l_min` con 2 decimales y `percentage` entero. Un promedio de L/min suele ser pequeño, y como entero perdería casi toda la información.
- **No:** `l_min` entero, como `liters` en spec 01. Un flujo de 0.4 L/min se mostraría como 0.
- **Sí:** sin intervalos con flujo > 0 hoy, `l_min` = 0 (y `percentage` = -100 si ayer > 0). Mantiene el tipo `number` sin casos especiales.
- **Sí:** mover `MEDIUM_FLOW_MIN_L_MIN` y `MAX_DELTA_S` a `src/constants.ts`, y la regla del flujo efectivo a `src/helpers/get-effective-flow.ts`. Ambos cálculos (litros y flujo promedio) comparten la misma regla sin duplicarla.
- **No:** copiar las constantes y la fórmula en los nuevos helpers. Si el umbral cambia, los dos endpoints se desincronizarían.
- **Sí:** `calculateFlowTime` es un helper nuevo, separado de `calculateLiters`. No se toca el comportamiento de spec 01.
- **No:** extender `calculateLiters` para devolver también los minutos. Cambiaría su firma y la de sus consumidores (`getLitersBetween`, `calculateLitersPerBucket`).
- **Sí:** el cálculo se hace en Node con las filas traídas de MySQL, como en spec 01.
- **No:** agregación en SQL. La lógica de Δt, umbral y tope es más legible en TypeScript.
- **Sí:** hora local del servidor para "hoy" y "ayer", como en spec 01.
- **Sí:** documentar el endpoint en OpenAPI dentro de este mismo spec. Evita dejar `/flow/today` fuera de `/docs`.
- **Sí:** `GET /flow/last-hour` queda como stub vacío. Va en otro spec.
- **Sí:** interpretar `{l_min: number, percentage, number}` del pedido original como `{ l_min: number, percentage: number }`.
- **Sí:** definición completa con aclaración por preguntas, sin saltar la fase 2.

## Risks

| Risk                                                                                                       | Mitigation                                                                                                        |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| El refactor de `calculate-liters.ts` rompe `/consumption/*`, que depende de esa función.                   | Paso 2 verifica que `GET /consumption/today` devuelve lo mismo antes y después. El cambio es solo extraer código. |
| Lecturas con jitter mayor a 7 s se descartan y sesgan el promedio.                                         | `MAX_DELTA_S` es una constante fácil de ajustar. Revisar con datos reales tras desplegar.                         |
| Un solo intervalo con flujo alto (ej. una gota o un ruido del sensor) mueve mucho el promedio de poco uso. | Fuera de alcance (filtros de ruido). Si se observa, atenderlo en otro spec.                                       |
| Pocos minutos con flujo hoy (primeras horas) hacen que `percentage` fluctúe mucho.                         | Decisión explícita. El cliente decide cómo mostrarlo.                                                             |
| Traer todas las filas de ayer y hoy a Node puede ser lento (~17 280 filas por día).                        | Aceptable para este volumen. Si crece, mover la agregación a SQL o añadir un índice en `reading.timestamp`.       |
| Cambio de hora (DST) hace que un día tenga 23 o 25 horas.                                                  | "Ayer" se calcula con `new Date(y, m, d - 1)`, no restando 24 h. El promedio no depende de la duración del día.   |

## What is **not** in this spec

- `GET /flow/last-hour` (sigue como stub vacío).
- Cambios en `/consumption/*`, salvo el refactor interno de `calculate-liters.ts`.
- Comparación contra "ayer hasta la misma hora".
- Promedio que incluya los momentos con flujo 0.
- Flujo máximo, mínimo o desglose por hora.
- Detección de fugas, filtros de ruido, calibración de sensores, `water_distance`.
- Zona horaria configurable.
- Caché, índices y optimización de queries.
- Tests automatizados.

Cada uno de esos puntos, si se hace, va en su propio spec.

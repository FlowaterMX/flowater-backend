# SPEC 07 — Flujo de la última hora en buckets de 5 minutos

> **Status:** Implemented
> **Depends on:** SPEC 01 (tabla `reading`, regla de Δt), SPEC 02 (bucketing y atribución), SPEC 05 (OpenAPI/Swagger), SPEC 06 (`getEffectiveFlow`, `calculateFlowTime`)
> **Date:** 2026-11-25
> **Objective:** `GET /flow/last-hour` devuelve un array de 12 `{ time, l_min }` con el flujo promedio (L/min) de los últimos 12 buckets de 5 minutos, incluido el actual, alineados a múltiplos de 5 min.

## Scope

**In:**

- Implementar `getLastHour` en `src/controllers/flow.ts` (hoy es un stub vacío) para responder `LastHourFlowBucket[]`.
- Calcular `floor5` = `ahora` con minutos truncados al múltiplo de 5 (segundos y ms en 0). Ventana `[floor5 − 55 min, floor5 + 5 min)`, en hora local del servidor.
- Dividir la ventana en 12 buckets de 5 min alineados al reloj, ordenados ascendente (el más antiguo primero).
- Incluir el bucket en curso como último elemento. Es parcial: su `l_min` es el promedio de lo transcurrido hasta ahora.
- `l_min` de cada bucket: promedio ponderado por tiempo de los intervalos con flujo efectivo > 0 (litros / minutos de esos intervalos), igual que spec 06.
- Un bucket sin intervalos con flujo > 0 devuelve `l_min: 0`. El array siempre tiene 12 elementos.
- Reglas heredadas: Δt ≤ 7 s, flujo efectivo (`medium_flow >= 1 ? medium_flow : light_flow`), y el Δt de la primera lectura de la ventana se mide contra la última lectura anterior a la ventana.
- Atribuir cada intervalo al bucket del `timestamp` de la lectura posterior (spec 02). El `previous` de cada bucket es la última lectura vista antes de él.
- Una query de filas para toda la ventana más una de lectura previa. El bucketing se hace en Node.
- `time`: inicio del bucket de 5 min, `Date` en TS e ISO 8601 UTC en el JSON.
- Redondear `l_min` a 2 decimales.
- Responder 500 con `{ error }` si falla la query.
- Documentar `GET /flow/last-hour` en OpenAPI (Swagger), como en spec 05.

**Out of scope (for future specs):**

- Query params (ventana, tamaño de bucket, `from`/`to`).
- Promediar incluyendo los momentos con flujo 0.
- Cambiar `/flow/today` o `/consumption/*`.
- Flujo máximo o mínimo por bucket.
- Detección de fugas, filtros de ruido, calibración, `water_distance`.
- Zona horaria configurable.
- Caché y optimización de queries.
- Tests automatizados (el repo no tiene framework de tests).

## Data model

No se crean tablas ni columnas. Se reutiliza `reading` (`src/models/reading.ts`) tal cual.

Tipo nuevo en `src/models/flow.ts`:

```ts
export interface LastHourFlowBucket {
  time: Date; // inicio del bucket de 5 min. En el JSON se serializa como ISO 8601 UTC
  l_min: number; // flujo promedio del bucket en L/min, 2 decimales; 0 si no hay intervalos con flujo > 0
}
```

Constantes nuevas en `src/constants.ts`:

```ts
export const FLOW_BUCKET_MINUTES = 5;
export const FLOW_BUCKET_COUNT = 12;
```

Helpers nuevos:

```ts
// src/helpers/consumption/bucket-starts.ts (se agrega una fábrica)
export const minuteBucketStart = (from: Date, minutes: number) => (i: number): Date => ...;
// new Date(y, m, d, h, min + i * minutes), constructor local, respeta DST

// src/helpers/flow/calculate-flow-per-bucket.ts
export const calculateFlowPerBucket = (
  rows: Reading[],
  previous: Reading | null,
  to: Date,
  bucketStart: (i: number) => Date,
): LastHourFlowBucket[] => { ... };
// Por bucket llama a calculateFlowTime(filasDelBucket, ultimaLecturaVista).
// l_min = minutes === 0 ? 0 : round(liters / minutes, 2). time = inicio del bucket (Date).

// src/helpers/flow/get-flow-per-bucket-between.ts
export const getFlowPerBucketBetween = async (
  from: Date,
  to: Date,
  bucketStart: (i: number) => Date,
): Promise<LastHourFlowBucket[]> => { ... };
// Mismas dos queries que getAverageFlowBetween (lectura previa a `from` y filas en [from, to) ASC).
```

Documentación OpenAPI:

- Schema nuevo `LastHourFlowBucket` en `components.schemas` de `src/docs/swagger.ts`, con `time` como `string` de `format: date-time`.
- Anotación `@openapi` de `GET /flow/last-hour` en `src/routes/flow.ts`: 200 (array de `LastHourFlowBucket`) y 500 (`Error`).

Convenciones:

- Respuesta: `LastHourFlowBucket[]` de exactamente 12 elementos, ordenada por `time` ascendente.
- Ventana: `floor5` = `ahora` con minutos truncados al múltiplo de 5, segundos y ms en 0. `from = floor5 − 55 min`, `end = floor5 + 5 min`, calculados con el constructor local de `Date`. Intervalo `[from, end)`.
- Bucket `i` (0..11): `[from + 5·i min, from + 5·(i+1) min)`, con `time = from + 5·i min`. El último `time` es `floor5`.
- Bucket de una lectura: el que contiene su `timestamp`. Cada intervalo va al bucket de la lectura posterior (spec 02).
- `previous` del bucket: la última fila vista antes de él (la lectura previa a `from` para el primero).
- Regla de intervalo (heredada de spec 06): cuenta si `Δt_s <= MAX_DELTA_S` y `getEffectiveFlow(row) > 0`.

## Implementation plan

1. Añadir `FLOW_BUCKET_MINUTES` y `FLOW_BUCKET_COUNT` a `src/constants.ts` y la interfaz `LastHourFlowBucket` a `src/models/flow.ts`. Verificación: `npm run type-check` pasa.
2. Añadir `minuteBucketStart(from, minutes)` a `src/helpers/consumption/bucket-starts.ts`. Todavía no se usa. Verificación: `type-check` y `lint` pasan.
3. Crear `src/helpers/flow/calculate-flow-per-bucket.ts` con `calculateFlowPerBucket(rows, previous, to, bucketStart)`. Agrupa filas por bucket, llama a `calculateFlowTime` por bucket con la última lectura vista como `previous`, y devuelve `{ time, l_min }` con `l_min` a 2 decimales (0 si `minutes = 0`). Todavía no se usa. Verificación: `type-check` y `lint` pasan.
4. Crear `src/helpers/flow/get-flow-per-bucket-between.ts` con `getFlowPerBucketBetween(from, to, bucketStart)`. Hace las dos queries (lectura previa a `from`, filas en `[from, to)` ASC) y llama a `calculateFlowPerBucket`. Todavía no se usa. Verificación: `type-check` y `lint` pasan.
5. Implementar `getLastHour` en `src/controllers/flow.ts`:
   - Calcula `floor5` (ahora con minutos truncados al múltiplo de 5, segundos y ms en 0), `from = floor5 − 55 min` y `end = floor5 + 5 min` con el constructor local de `Date`.
   - Llama a `getFlowPerBucketBetween(from, end, minuteBucketStart(from, FLOW_BUCKET_MINUTES))`.
   - Responde el array, o 500 con `{ error }` si falla.
   - `getToday` queda sin cambios.
     Verificación manual: `GET /flow/last-hour` contra la BD con datos de ejemplo (12 elementos, `time` alineados a 5 min, buckets vacíos en 0).
6. Documentar en OpenAPI: añadir el schema `LastHourFlowBucket` en `src/docs/swagger.ts` y la anotación `@openapi` de `GET /flow/last-hour` en `src/routes/flow.ts` (200 y 500). Verificación: `/docs.json` incluye `/flow/last-hour` y `/docs` lo muestra con su ejemplo.

## Acceptance criteria

- [x] `npm run type-check`, `npm run lint` y `npm run format:check` pasan sin errores ni warnings nuevos.
- [x] `GET /flow/last-hour` responde 200 con un array de exactamente 12 elementos.
- [x] Cada elemento tiene exactamente dos claves: `time` (string ISO 8601 UTC en el JSON, `Date` en el tipo TS) y `l_min` (number).
- [x] El array viene ordenado por `time` ascendente, y cada `time` está 5 min después del anterior.
- [x] Con el servidor a las 8:25:00 (hora local), la ventana es `[7:30, 8:30)` y los `time` van de 7:30 a 8:25.
- [x] A las 8:26, 8:27 y 8:29:59 el resultado usa los mismos `time` (7:30 a 8:25). A las 8:30:00 pasan a ser 7:35 a 8:30.
- [x] Todos los `time` tienen minutos múltiplos de 5, y segundos y milisegundos en 0. El último `time` es `ahora` truncado al múltiplo de 5.
- [x] `l_min` tiene como máximo 2 decimales.
- [x] Un bucket sin lecturas, o sin intervalos con flujo > 0, tiene `l_min: 0`. El array sigue teniendo 12 elementos.
- [x] El último bucket (en curso) calcula su `l_min` solo con las lecturas transcurridas hasta ahora.
- [x] Con 12 intervalos de 5 s a `medium_flow = 3` L/min dentro de un bucket, su `l_min` = 3.
- [x] Con 6 intervalos de 5 s a `medium_flow = 3` y 6 de 5 s a flujo 0 en un bucket, su `l_min` = 3 (los ceros no cuentan).
- [x] Con 5 s a 2 L/min y 2 s a 4 L/min en un bucket, su `l_min` = 2.57 (promedio ponderado).
- [x] Con `medium_flow = 0.5` y `light_flow = 0.2`, el flujo usado es 0.2 L/min. Con `medium_flow = 1`, se usa `medium_flow`.
- [x] Un intervalo de Δt = 7 s se cuenta. Uno de Δt = 8 s no suma ni a litros ni a minutos.
- [x] La primera lectura de la ventana usa como Δt la diferencia contra la última lectura anterior a `from`. Si es mayor a 7 s, no cuenta. Sin lectura previa, no cuenta y no lanza error.
- [x] Un intervalo cuya lectura posterior está a las 8:25:00, a las 8:26 o a las 8:29:59 cuenta en el bucket `8:25`.
- [x] Un intervalo que cruza el límite entre buckets (lectura a 7:34:58 y siguiente a 7:35:03) se atribuye al bucket `7:35`.
- [x] Una lectura a las 7:29:59 no afecta ningún bucket (es anterior a `from`). Una a las 7:30:00 cuenta en el bucket `7:30`.
- [x] Un bucket vacío en medio de la ventana no rompe el Δt del bucket siguiente: la `previous` es la última lectura real vista.
- [x] Si MySQL no responde, devuelve 500 con `{ "error": "..." }` y no cuelga el proceso.
- [x] `GET /flow/today` y `/consumption/*` producen la misma salida que antes.
- [x] `/docs.json` incluye `GET /flow/last-hour` con respuestas 200 (array de `LastHourFlowBucket`, con `time` como `string` `date-time`) y 500 (`Error`), y `/docs` lo muestra.

## Decisions

- **Sí:** respuesta como array de `{ time, l_min }`. El cliente no reconstruye la hora de cada posición.
- **No:** `number[]` plano. Se evaluó por el pedido original ("array de 12 valores") y se descartó para no depender de la alineación.
- **Sí:** `time` es el inicio del bucket, tipo `Date` en TS e ISO 8601 UTC en el JSON (`res.json` serializa con `toISOString()`). Igual que `Consumption.timestamp` y `hour` de spec 02.
- **No:** `time` como fin del bucket. Se evaluó y se descartó: un intervalo que acaba a las 8:26 debe contar en el bucket `8:25`.
- **Sí:** 12 buckets de 5 min alineados al reloj (múltiplos de 5), con el último bucket en curso y parcial. A las 8:25 devuelve de 7:30 a 8:25. El cliente ve siempre el dato más reciente.
- **No:** ventana que termina en el último múltiplo de 5 ya cumplido (sin bucket en curso). Se evaluó primero y se descartó por la regla anterior.
- **No:** ventana rodante `[ahora−60min, ahora)` con buckets desalineados. No son comparables entre consultas.
- **Sí:** `l_min` por bucket es el promedio ponderado por tiempo de los intervalos con flujo efectivo > 0 (litros / minutos), igual que `/flow/today` (spec 06). Mismos números, misma lectura.
- **No:** litros del bucket / 5 min (contando ceros). Un grifo abierto 30 s se vería como 0.2 L/min y se perdería la intensidad real.
- **Sí:** bucket sin intervalos con flujo > 0 devuelve `l_min: 0`. El array siempre tiene 12 elementos y el tipo es siempre `number`.
- **No:** `null` en buckets vacíos.
- **Sí:** reglas heredadas sin cambios: flujo efectivo (`medium_flow >= 1 ? medium_flow : light_flow`), Δt ≤ 7 s, y Δt de la primera lectura contra la última lectura anterior a `from`.
- **Sí:** atribuir cada intervalo al bucket de la lectura posterior (spec 02). Evita partir intervalos entre buckets para un error de a lo sumo 7 s.
- **No:** partir un intervalo que cruza el límite entre dos buckets.
- **Sí:** reutilizar `calculateFlowTime` por bucket, con la última lectura vista como `previous`. Cero lógica duplicada de umbral, Δt y flujo efectivo.
- **No:** reescribir el cálculo ni extender `calculateFlowTime`.
- **Sí:** una query de filas para toda la ventana más una de lectura previa, con bucketing en Node (como spec 02).
- **No:** llamar a `getAverageFlowBetween` 12 veces. Serían 24 queries.
- **Sí:** `l_min` con 2 decimales, igual que spec 06.
- **Sí:** hora local del servidor para alinear buckets y calcular la ventana, igual que specs 01, 02 y 06. Los buckets se generan con el constructor local de `Date` (respeta DST).
- **No:** zona horaria configurable.
- **Sí:** sin query params. La ventana y el tamaño de bucket son fijos.
- **No:** `from`/`to` o tamaño de bucket configurables.
- **Sí:** `FLOW_BUCKET_MINUTES` y `FLOW_BUCKET_COUNT` en `src/constants.ts`, junto a las otras constantes de flujo.
- **Sí:** `minuteBucketStart` en `src/helpers/consumption/bucket-starts.ts`, junto a las otras fábricas de buckets.
- **Sí:** documentar el endpoint en OpenAPI dentro de este mismo spec, como en spec 06.
- **Sí:** definición completa con aclaración por preguntas, sin saltar la fase 2.

## Risks

| Risk                                                                                                                                         | Mitigation                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El último bucket es parcial. Justo después de un múltiplo de 5 tiene pocos segundos de datos y su `l_min` puede ser 0 o poco representativo. | Decisión explícita. El cliente decide cómo mostrarlo.                                                                                                                         |
| Un solo intervalo con flujo alto (una gota o ruido del sensor) mueve mucho el `l_min` de un bucket de poco uso.                              | Fuera de alcance (filtros de ruido). Si se observa, atenderlo en otro spec.                                                                                                   |
| Lecturas con jitter mayor a 7 s se descartan y sesgan el promedio del bucket.                                                                | `MAX_DELTA_S` es una constante fácil de ajustar. Revisar con datos reales tras desplegar.                                                                                     |
| Cambio de hora (DST) puede alterar la alineación de los buckets o la duración de la ventana.                                                 | Buckets generados con `new Date(y, m, d, h, min + i·5)` en hora local, no sumando ms. Las zonas con offset de 30 min caen en múltiplos de 5, así que no rompen la alineación. |
| Falta de índice en `reading.timestamp` vuelve lenta la query de la ventana y la de la lectura previa.                                        | Volumen bajo (~720 filas por hora). Si crece, añadir el índice en otro spec.                                                                                                  |
| Dos buckets distintos pueden tener el mismo `time` local durante la hora repetida por DST, con distinto ISO UTC.                             | Aceptable: `time` va en ISO UTC y cada bucket es único. Heredado de spec 02.                                                                                                  |

## What is **not** in this spec

- Query params (ventana, tamaño de bucket, `from`/`to`).
- Promedio que incluya los momentos con flujo 0.
- Cambios en `/flow/today` o `/consumption/*`.
- Flujo máximo o mínimo por bucket.
- Detección de fugas, filtros de ruido, calibración de sensores, `water_distance`.
- Zona horaria configurable.
- Caché y optimización de queries.
- Tests automatizados.

Cada uno de esos puntos, si se hace, va en su propio spec.

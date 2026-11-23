# SPEC 03 — Consumo por día en un intervalo

> **Status:** Implemented
> **Depends on:** Spec 01 (`calculateLiters`, `getLitersBetween`, tabla `reading`), Spec 02 (`calculateLitersPerHour`, `getLitersPerHourBetween`, `HourlyConsumption`)
> **Date:** 2026-11-19
> **Objective:** `GET /consumption/per/day?from=<YYYY-MM-DD>&to=<YYYY-MM-DD>` devuelve un array con los litros consumidos en cada día calendario dentro del intervalo `[from, to]` (ambos inclusivos).

## Scope

**In:**

- Implementar `getPerDay` en `src/controllers/consumption.ts` (hoy es un stub vacío) para responder `Consumption[]`.
- Leer `from` y `to` de `req.query`, en formato `YYYY-MM-DD` (día calendario local del servidor). Ambos inclusivos: el rango efectivo es `[from 00:00, to + 1 día 00:00)`. `from == to` devuelve 1 día.
- Responder 400 con `{ error }` si falta `from` o `to`, si alguno no cumple `YYYY-MM-DD` o no es una fecha real (p. ej. `2026-02-30`), si trae hora u offset, o si `from > to`.
- Sin tope de rango.
- Dividir el rango en buckets de día calendario completos (00:00 a 00:00), en hora local del servidor. No hay buckets parciales.
- Incluir también los días sin lecturas, con `liters: 0`, para que el array sea contiguo.
- Atribuir los litros de cada intervalo al bucket del `timestamp` de la lectura más reciente (la posterior) del intervalo.
- Reutilizar las reglas de spec 01 y 02 (flujo efectivo, Δt real, descarte si Δt > 7 s, Δt de la primera lectura contra la última lectura anterior a `from 00:00`, `calculateLiters` una llamada por bucket).
- Reemplazar `HourlyConsumption` por un tipo genérico `Consumption { timestamp, liters }`, usado por `/per/hour` y `/per/day`. Cambio breaking en `/per/hour`: la clave `hour` pasa a `timestamp`. Es aceptable porque aún no tiene consumidores.
- Extraer el bucketing de spec 02 a un helper genérico `calculateLitersPerBucket(rows, previous, to, bucketStart): Consumption[]`, donde `bucketStart(i): Date` define el inicio del bucket `i` (el fin es `bucketStart(i + 1)`). El helper no conoce la unidad ni tiene condicionales por unidad. Se elimina `calculateLitersPerHour`. Cada endpoint pasa su propio `bucketStart`.
- Migrar `/per/hour` al helper genérico sin cambiar sus valores de `liters`.
- Hacer una sola query de filas para todo el rango, más una query para la lectura previa. El bucketing se hace en Node.
- Redondear `liters` de cada bucket al entero más cercano.
- Responder 500 con `{ error }` si falla la query.

**Out of scope (for future specs):**

- `/consumption/per/month` (sigue como stub).
- Aceptar `from`/`to` con hora, offset o ISO 8601 completo en `/per/day`, y buckets parciales.
- Tope máximo de rango, paginación o caché.
- Zona horaria configurable o por usuario.
- Detección de fugas, filtros de ruido, calibración, `water_distance`.
- Desglose por sensor.
- Dividir un intervalo entre dos buckets cuando cruza el límite del día.
- Decimales en `liters`.
- Cambiar de GET a POST.
- Cambiar el comportamiento de `/consumption/today`. De `/consumption/per/hour` solo cambia el nombre de la clave `hour` a `timestamp`.
- Tests automatizados (el repo no tiene framework de tests).

## Data model

No se crean tablas ni columnas. Se reutiliza `reading` (`src/models/reading.ts`) tal cual.

Tipo nuevo en `src/models/consumption.ts` (reemplaza a `HourlyConsumption`, que se elimina):

```ts
export interface Consumption {
  timestamp: Date; // inicio del bucket; en JSON se serializa como ISO 8601 en UTC
  liters: number; // litros del bucket, entero
}
```

Convenciones:

- Respuesta de `/per/day` y `/per/hour`: `Consumption[]`, ordenada por `timestamp` ascendente, sin huecos.
- Query params de `/per/day`: `from` y `to`, strings `YYYY-MM-DD` (regex `^\d{4}-\d{2}-\d{2}$`). Se parsean como día calendario local con `new Date(y, m - 1, d)`. Es inválido si al reconstruir la fecha el componente no coincide (p. ej. `2026-02-30`).
- Rango efectivo de `/per/day`: `[from 00:00 local, (to + 1 día) 00:00 local)`. El controller calcula `new Date(y, m - 1, d + 1)` para `to`.
- Query params de `/per/hour`: sin cambios respecto a spec 02 (ISO 8601).
- `bucketStart(i)`:
  - día: `new Date(y, m, d + i)`.
  - hora: `new Date(y, m, d, h + i)`.
- Bucket de una lectura: el bucket cuyo `[bucketStart(i), bucketStart(i + 1))` contiene su `timestamp`.
- `timestamp` de cada bucket: `bucketStart(i)`.
- Litros de un bucket: `Math.round(calculateLiters(filasDelBucket, previaDelBucket))`.
- `previaDelBucket`: la última fila anterior al bucket (para el primero, la lectura previa a `from`).

## Implementation plan

1. Añadir `Consumption { timestamp: Date; liters: number }` a `src/models/consumption.ts` (por ahora conviviendo con `HourlyConsumption`). Verificación: `npm run type-check` pasa.
2. Crear `src/helpers/calculate-liters-per-bucket.ts` con la función pura `calculateLitersPerBucket(rows: Reading[], previous: Reading | null, to: Date, bucketStart: (i: number) => Date): Consumption[]`:
   - Genera buckets con `bucketStart(i)` mientras `bucketStart(i) < to`. El fin del bucket `i` es `bucketStart(i + 1)`.
   - Agrupa `rows` (ya ordenadas ASC) por bucket, con `cursor` y `lastSeen` como en spec 02.
   - Llama a `calculateLiters` por bucket, redondea a entero y devuelve `{ timestamp: bucketStart(i), liters }`.
   - Sin condicionales por unidad. Todavía no se usa. Verificación: `type-check` y `npm run lint` pasan.
3. Crear `src/helpers/get-liters-per-bucket-between.ts` con `getLitersPerBucketBetween(from: Date, to: Date, bucketStart: (i: number) => Date): Promise<Consumption[]>`. Hace las mismas dos queries que `getLitersPerHourBetween` (lectura previa a `from`, filas en `[from, to)` ASC) y llama a `calculateLitersPerBucket`. Todavía no se usa.
4. Crear `src/helpers/bucket-starts.ts` con las fábricas de `bucketStart`:
   - `hourBucketStart(from: Date)` → `i => new Date(y, m, d, h + i)`.
   - `dayBucketStart(from: Date)` → `i => new Date(y, m, d + i)`.
   - Una unidad nueva es una función nueva aquí. Todavía no se usa.
5. Migrar `/per/hour` al helper genérico:
   - `getPerHour` llama a `getLitersPerBucketBetween(fromDate, toDate, hourBucketStart(fromDate))` y tipa la respuesta como `Consumption[]`.
   - Eliminar `calculate-liters-per-hour.ts`, `get-liters-per-hour-between.ts` y `HourlyConsumption`.
   - Verificación: `type-check` y `lint` pasan. `/per/hour` devuelve los mismos valores que antes, con `timestamp` en lugar de `hour`.
6. Crear `src/helpers/parse-local-date.ts` con `parseLocalDate(value: string): Date | null`. Valida `^\d{4}-\d{2}-\d{2}$`, construye `new Date(y, m - 1, d)` y devuelve `null` si al reconstruir los componentes no coinciden. Todavía no se usa.
7. Implementar `getPerDay` en `src/controllers/consumption.ts`:
   - Lee `from` y `to` de `req.query`.
   - Valida: presentes, strings, `parseLocalDate` no devuelve `null`, y `from <= to`. Si no, 400 con `{ error }`.
   - Calcula `end = new Date(y, m, d + 1)` a partir de `to`.
   - Llama a `getLitersPerBucketBetween(fromDate, end, dayBucketStart(fromDate))` y responde el array. Si falla, 500 con `{ error }`.
8. Probar a mano `GET /consumption/per/day?from=...&to=...` contra la BD con datos de ejemplo (un solo día, varios días, días vacíos, params inválidos) y `/per/hour` y `/today` para verificar que siguen igual. Revisar que no queden imports ni variables sin usar.

## Acceptance criteria

- [x] `npm run type-check` y `npm run lint` pasan sin errores ni warnings nuevos.
- [x] `GET /consumption/per/day?from=2026-11-10&to=2026-11-12` responde 200 con un array de exactamente 3 elementos.
- [x] `from == to` (p. ej. `from=2026-11-10&to=2026-11-10`) responde un array de exactamente 1 elemento.
- [x] Cada elemento tiene exactamente dos claves: `timestamp` (string ISO UTC en el JSON) y `liters` (number entero, `Number.isInteger` es true).
- [x] El `timestamp` de cada elemento es la medianoche local del día correspondiente (con el servidor en UTC-6, `2026-11-10` → `2026-11-10T06:00:00.000Z`).
- [x] El array viene ordenado por `timestamp` ascendente, y los días son consecutivos (con DST, un día puede durar 23 o 25 h).
- [x] Un día sin lecturas aparece con `liters: 0`.
- [x] Con 12 intervalos de 5 s a `medium_flow = 50` ml/s (3 L) dentro de un mismo día, ese día tiene `liters` = 3.
- [x] Una lectura a las 23:59:58 cuenta en el bucket de ese día. Una a las 00:00:00 del siguiente cuenta en el bucket del siguiente.
- [x] Un intervalo que cruza la medianoche (lectura a 23:59:58 y siguiente a 00:00:03) se atribuye al bucket del día siguiente.
- [x] La primera lectura del rango usa como Δt la diferencia contra la última lectura anterior a `from 00:00`. Si es mayor a 7 s, aporta 0 L. Sin lectura previa, aporta 0 L y no lanza error.
- [ ] Un día vacío en medio del rango no rompe el Δt del bucket siguiente: la `previous` es la última lectura real vista.
- [x] La suma de `liters` sin redondear de todos los buckets coincide con `getLitersBetween(from 00:00, (to + 1 día) 00:00)` (la suma de los enteros puede diferir por redondeo).
- [x] Falta `from` o `to`: 400 con `{ "error": "..." }`.
- [x] `from` o `to` con formato inválido (`hola`, `2026-11-10T00:00:00`, `2026-11-10T00:00:00Z`, `10-11-2026`): 400 con `{ "error": "..." }`.
- [x] `from` o `to` con fecha inexistente (`2026-02-30`): 400 con `{ "error": "..." }`.
- [x] `from > to`: 400 con `{ "error": "..." }`.
- [x] Si MySQL no responde, devuelve 500 con `{ "error": "..." }` y no cuelga el proceso.
- [x] `GET /consumption/per/hour?from=...&to=...` devuelve los mismos valores de `liters` que antes del cambio, con la clave `timestamp` en lugar de `hour`.
- [x] `GET /consumption/today` produce la misma salida que antes. `getPerMonth` sigue sin cambios.
- [x] No quedan referencias a `HourlyConsumption`, `calculateLitersPerHour` ni `getLitersPerHourBetween` en `src/`.

## Decisions

- **Sí:** `from` y `to` como `YYYY-MM-DD` en `/per/day`. Es lo natural para consultas por día, evita buckets parciales y ambigüedad de zona horaria en el cliente.
- **No:** ISO 8601 completo en `/per/day`. Se evaluó (como en spec 02) y se descartó porque permitiría buckets parciales y complica la interpretación de "día".
- **Sí:** `to` inclusivo. `from=2026-11-10&to=2026-11-12` devuelve 3 días y `from == to` devuelve 1. Es lo que espera un usuario con fechas sin hora.
- **No:** `to` exclusivo. Con `from == to` daría un rango vacío.
- **Sí:** validación estricta del formato y de que la fecha exista (`2026-02-30` es inválida). Evita que `new Date` normalice fechas silenciosamente.
- **Sí:** 400 con `{ error }` si los params faltan, son inválidos o `from > to`. Evita respuestas ambiguas.
- **No:** valores por defecto (p. ej. últimos 7 días). Se pidió error explícito.
- **Sí:** sin tope de rango. Se mantiene la decisión de spec 02. Consecuencia: un rango enorme trae muchas filas a Node (ver Risks).
- **Sí:** buckets de día calendario completos (00:00 a 00:00) en hora local del servidor, igual que spec 01 y 02. Son comparables entre consultas.
- **No:** buckets de 24 h a partir de `from`. No son comparables y rompen con DST.
- **No:** zona horaria configurable. Va en otro spec si hace falta.
- **Sí:** incluir días sin lecturas con `liters: 0`. El array es contiguo y el cliente no calcula huecos.
- **Sí:** respuesta como array de `{ timestamp, liters }`. El cliente no necesita reconstruir fechas.
- **No:** `number[]` plano. Obliga al cliente a calcular la fecha de cada posición.
- **Sí:** tipo genérico `Consumption { timestamp: Date; liters: number }` para todos los endpoints por bucket. Escala a minuto, mes o año sin nuevos tipos.
- **No:** un tipo por unidad (`HourlyConsumption`, `DailyConsumption`...). Duplica estructura idéntica.
- **Sí:** nombre `timestamp`. `date` es engañoso en `/per/hour` (incluye hora). `start` y `period` se descartaron por preferencia.
- **Sí:** `timestamp` como `Date` en el tipo. `res.json` lo serializa a ISO UTC, el cliente recibe un string y Node evita conversiones.
- **Sí:** renombrar `hour` a `timestamp` en `/per/hour`. Cambio breaking aceptado porque ningún cliente lo consume todavía.
- **No:** conservar `hour` en `/per/hour`. Dejaría claves distintas por endpoint.
- **Sí:** helper genérico `calculateLitersPerBucket(rows, previous, to, bucketStart)` con la regla de bucket inyectada como función. Una unidad nueva es una función `bucketStart` nueva, sin tocar el helper ni añadir condicionales.
- **No:** parámetro `unit: 'hour' | 'day'` con condicionales dentro. Cada unidad nueva obligaría a modificar el helper.
- **Sí:** eliminar `calculateLitersPerHour` y `getLitersPerHourBetween`, y migrar `/per/hour` al helper genérico. Evita código duplicado.
- **No:** copiar los helpers de hora para día. Duplicaría el bucketing y la lógica de DST.
- **Sí:** `bucketStart` con el constructor local de `Date` (`new Date(y, m, d + i)`), no sumando milisegundos. Respeta DST.
- **Sí:** atribuir cada intervalo al bucket de la lectura posterior, como en spec 02. Evita partir intervalos.
- **No:** partir un intervalo que cruza la medianoche entre dos buckets. Añade complejidad para un error de a lo sumo 7 s de flujo.
- **Sí:** reutilizar `calculateLiters` tal cual, una llamada por bucket.
- **Sí:** una sola query de filas para todo el rango, más una de lectura previa, y bucketing en Node.
- **No:** una llamada a `getLitersBetween` por día. Serían 2 queries por día.
- **Sí:** `liters` entero (`Math.round`), igual que spec 01 y 02. Consecuencia: la suma de los enteros puede no coincidir con el total real.
- **Sí:** definición completa con aclaración por preguntas, sin saltar la fase 2.

## Risks

| Risk                                                                                                                            | Mitigation                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Sin tope de rango, un `from`/`to` muy amplio trae muchísimas filas a Node (~17 280 por día) y puede ser lento o agotar memoria. | Decisión explícita. Si pasa, añadir tope o mover la agregación a SQL en otro spec.                                      |
| Rango enorme genera un array de buckets igual de enorme (p. ej. 10 años = ~3 650 elementos, pero sobre millones de filas).      | Mismo follow-up: tope de rango en otro spec.                                                                            |
| Cambio breaking en `/per/hour` (`hour` pasa a `timestamp`): un cliente no conocido que ya lo consuma dejaría de funcionar.      | Se confirmó que nadie lo consume todavía. Avisar si aparece un consumidor antes del despliegue.                         |
| Refactor de `/per/hour` al helper genérico puede alterar sus valores por error.                                                 | El plan migra `/per/hour` en un paso aparte (5) y los criterios verifican que los `liters` no cambian respecto a antes. |
| El día de DST dura 23 o 25 h. Sumar 86 400 000 ms desalinea los buckets.                                                        | `bucketStart` usa `new Date(y, m, d + i)` en hora local, no suma milisegundos.                                          |
| Falta de índice en `reading.timestamp` vuelve lentas las queries por rango.                                                     | Verificar si existe al implementar. Crearlo queda fuera de este spec y se anota como follow-up.                         |
| Intervalos con jitter > 7 s se descartan y subestiman el consumo (heredado de spec 01).                                         | `MAX_DELTA_S` es constante y está en `calculate-liters.ts`. Revisar con datos reales.                                   |
| El servidor corre en una zona distinta a la del usuario: "día" se calcula en hora local del servidor, no del cliente.           | Decisión heredada de spec 01 y 02. Zona configurable va en otro spec.                                                   |
| La suma de los `liters` enteros por día puede diferir del total real por redondeo.                                              | Decisión explícita. Documentada en Decisions.                                                                           |

## What is **not** in this spec

- Endpoint `/consumption/per/month`.
- `from`/`to` con hora u offset en `/per/day`, y buckets parciales.
- Tope de rango, paginación y caché.
- Zona horaria configurable.
- Detección de fugas, filtros de ruido, calibración y `water_distance`.
- Desglose por sensor.
- Partir intervalos entre buckets.
- Decimales en `liters`.
- Tests automatizados.

Cada uno de esos puntos, si se hace, va en su propio spec.

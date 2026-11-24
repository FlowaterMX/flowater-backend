# SPEC 04 — Consumo por mes en un intervalo

> **Status:** Implemented
> **Depends on:** Spec 01 (`calculateLiters`, tabla `reading`), Spec 03 (`Consumption`, `calculateLitersPerBucket`, `getLitersPerBucketBetween`, `bucket-starts.ts`)
> **Date:** 2026-11-23
> **Objective:** `GET /consumption/per/month?from=<YYYY-MM>&to=<YYYY-MM>` devuelve un `Consumption[]` con los litros consumidos en cada mes calendario dentro del intervalo `[from, to]` (ambos inclusivos).

## Scope

**In:**

- Implementar `getPerMonth` en `src/controllers/consumption.ts` (hoy es un stub vacío) para responder `Consumption[]`.
- Leer `from` y `to` de `req.query`, en formato `YYYY-MM` (mes calendario local del servidor). Ambos inclusivos: el rango efectivo es `[from día 1 00:00, (to + 1 mes) día 1 00:00)`. `from == to` devuelve 1 mes.
- Responder 400 con `{ error }` si falta `from` o `to`, si alguno no cumple `YYYY-MM` o no es un mes real (p. ej. `2026-13`, `2026-00`), si trae día, hora u offset, o si `from > to`.
- Sin tope de rango.
- Buckets de mes calendario completos (día 1 00:00 a día 1 00:00 del mes siguiente), en hora local del servidor. No hay buckets parciales.
- Incluir también los meses sin lecturas, con `liters: 0`, para que el array sea contiguo.
- Atribuir los litros de cada intervalo al bucket del `timestamp` de la lectura más reciente (la posterior) del intervalo.
- Reutilizar sin cambios `getLitersPerBucketBetween` y `calculateLitersPerBucket` (spec 03), con una nueva fábrica `monthBucketStart` en `bucket-starts.ts`.
- Reutilizar las reglas de spec 01 (flujo efectivo, Δt real, descarte si Δt > 7 s, Δt de la primera lectura contra la última lectura anterior a `from`).
- Crear `src/helpers/parse-local-period.ts` con `parseLocalMonth` y mover ahí `parseLocalDate` (sin cambiar su lógica), eliminando `parse-local-date.ts` y actualizando su import en `getPerDay`.
- Una sola query de filas para todo el rango, más una query para la lectura previa. El bucketing se hace en Node.
- Redondear `liters` de cada bucket al entero más cercano.
- Responder 500 con `{ error }` si falla la query.

**Out of scope (for future specs):**

- Cambiar el comportamiento de `/consumption/today`, `/per/hour` y `/per/day`. Del código de `/per/day` solo cambia el import de `parseLocalDate`.
- Aceptar `from`/`to` con día, hora, offset o ISO 8601 completo en `/per/month`, y buckets parciales.
- Tope máximo de rango, paginación o caché.
- Zona horaria configurable o por usuario.
- Agregación en SQL.
- Detección de fugas, filtros de ruido, calibración, `water_distance`.
- Desglose por sensor.
- Dividir un intervalo entre dos buckets cuando cruza el límite del mes.
- Decimales en `liters`.
- Cambiar de GET a POST.
- Tests automatizados (el repo no tiene framework de tests).

## Data model

No se crean tablas, columnas ni tipos. Se reutilizan `reading` (`src/models/reading.ts`) y `Consumption { timestamp: Date; liters: number }` (`src/models/consumption.ts`) tal cual.

Convenciones:

- Respuesta de `/per/month`: `Consumption[]`, ordenada por `timestamp` ascendente, sin huecos.
- Query params: `from` y `to`, strings `YYYY-MM` (regex `^\d{4}-\d{2}$`). Se parsean como mes calendario local con `new Date(y, m - 1, 1)`. Es inválido si al reconstruir la fecha el año o el mes no coinciden (p. ej. `2026-13`, `2026-00`).
- Rango efectivo: `[from día 1 00:00 local, (to + 1 mes) día 1 00:00 local)`. El controller calcula `new Date(y, m, 1)` para `to` (con `m` en base 0, es el mes siguiente).
- `bucketStart(i)` de mes: `new Date(y, m + i, 1)`, con `y`/`m` tomados de `from`. JS normaliza el desborde de mes (`m + i > 11`) al año siguiente.
- Bucket de una lectura: el bucket cuyo `[bucketStart(i), bucketStart(i + 1))` contiene su `timestamp`.
- `timestamp` de cada bucket: `bucketStart(i)` (medianoche local del día 1; con servidor en UTC-6, `2026-11` → `2026-11-01T06:00:00.000Z`).
- Litros de un bucket: `Math.round(calculateLiters(filasDelBucket, previaDelBucket))`.
- `previaDelBucket`: la última fila anterior al bucket (para el primero, la lectura previa a `from`).
- Duración del bucket: 28 a 31 días, y 23 o 25 h extra por DST. Por eso `bucketStart` usa el constructor local de `Date`, no suma milisegundos.

## Implementation plan

1. Añadir `monthBucketStart(from: Date)` en `src/helpers/bucket-starts.ts` → `i => new Date(y, m + i, 1)`. Todavía no se usa. Verificación: `npm run type-check` y `npm run lint` pasan.
2. Crear `src/helpers/parse-local-period.ts` con las dos funciones de parseo:
   - Mover `parseLocalDate(value: string): Date | null` desde `src/helpers/parse-local-date.ts`, sin cambiar su lógica.
   - Añadir `parseLocalMonth(value: string): Date | null`. Valida `^\d{4}-\d{2}$`, construye `new Date(y, m - 1, 1)` y devuelve `null` si al reconstruir año y mes no coinciden.
   - Eliminar `parse-local-date.ts` y actualizar su import en `src/controllers/consumption.ts` (`getPerDay`). El comportamiento de `/per/day` no cambia.
   - Verificación: `type-check` y `lint` pasan, sin referencias a `parse-local-date`.
3. Implementar `getPerMonth` en `src/controllers/consumption.ts`:
   - Lee `from` y `to` de `req.query`.
   - Valida: presentes, strings, `parseLocalMonth` no devuelve `null`, y `from <= to`. Si no, 400 con `{ error }`.
   - Calcula `end = new Date(toY, toM + 1, 1)` a partir de `to`.
   - Llama a `getLitersPerBucketBetween(fromDate, end, monthBucketStart(fromDate))` y responde el array. Si falla, 500 con `{ error }`.
   - Verificar que `src/routes/consumption.ts` ya enruta `/per/month` a `getPerMonth`.
4. Probar a mano `GET /consumption/per/month?from=...&to=...` contra la BD con datos de ejemplo (un solo mes, varios meses, cruce de año, meses vacíos, params inválidos) y comprobar que `/today`, `/per/hour` y `/per/day` siguen igual. Revisar que no queden imports ni variables sin usar.

## Acceptance criteria

- [x] `npm run type-check` y `npm run lint` pasan sin errores ni warnings nuevos.
- [x] `GET /consumption/per/month?from=2026-09&to=2026-11` responde 200 con un array de exactamente 3 elementos.
- [x] `from == to` (p. ej. `from=2026-11&to=2026-11`) responde un array de exactamente 1 elemento.
- [x] Un rango que cruza de año (`from=2026-11&to=2027-02`) responde 4 elementos consecutivos: nov, dic, ene, feb.
- [x] Cada elemento tiene exactamente dos claves: `timestamp` (string ISO UTC en el JSON) y `liters` (number entero, `Number.isInteger` es true).
- [x] El `timestamp` de cada elemento es la medianoche local del día 1 del mes (con el servidor en UTC-6, `2026-11` → `2026-11-01T06:00:00.000Z`).
- [x] El array viene ordenado por `timestamp` ascendente y los meses son consecutivos, sin huecos ni repetidos.
- [x] Un mes sin lecturas aparece con `liters: 0`.
- [x] Con 12 intervalos de 5 s a `medium_flow = 3` L/min (3 L) dentro de un mismo mes, ese mes tiene `liters` = 3.
- [x] Una lectura a las 23:59:58 del último día del mes cuenta en el bucket de ese mes. Una a las 00:00:00 del día 1 siguiente cuenta en el bucket del siguiente.
- [x] Un intervalo que cruza el límite del mes (lectura a 23:59:58 y siguiente a 00:00:03) se atribuye al bucket del mes siguiente.
- [x] Un mes vacío en medio del rango no rompe el Δt del bucket siguiente: la `previous` es la última lectura real vista.
- [x] La suma de `liters` sin redondear de todos los buckets coincide con `getLitersBetween(from día 1 00:00, (to + 1 mes) día 1 00:00)` (la suma de los enteros puede diferir por redondeo).
- [x] Falta `from` o `to`: 400 con `{ "error": "..." }`.
- [x] `from` o `to` con formato inválido (`hola`, `2026-11-10`, `2026-11-10T00:00:00Z`, `11-2026`, `2026-1`): 400 con `{ "error": "..." }`.
- [x] `from` o `to` con mes inexistente (`2026-13`, `2026-00`): 400 con `{ "error": "..." }`.
- [x] `from > to` (p. ej. `from=2026-11&to=2026-10`): 400 con `{ "error": "..." }`.
- [x] Si MySQL no responde, devuelve 500 con `{ "error": "..." }` y no cuelga el proceso.
- [x] `GET /consumption/per/day`, `/per/hour` y `/today` producen la misma salida que antes.
- [x] No quedan referencias a `parse-local-date` en `src/`, y `parseLocalDate` y `parseLocalMonth` se exportan desde `parse-local-period.ts`.

## Decisions

- **Sí:** `from` y `to` como `YYYY-MM` en `/per/month`. Es lo natural para consultas por mes y evita buckets parciales y ambigüedad de zona horaria en el cliente.
- **No:** `YYYY-MM-DD` redondeado al mes. Permite fechas que no significan nada para un bucket mensual y esconde el redondeo.
- **No:** ISO 8601 completo. Permitiría buckets parciales y complica la interpretación de "mes".
- **Sí:** `to` inclusivo. `from=2026-09&to=2026-11` devuelve 3 meses y `from == to` devuelve 1. Consistente con `/per/day`.
- **No:** `to` exclusivo. Con `from == to` daría un rango vacío.
- **Sí:** validación estricta de formato y de que el mes exista (`2026-13` es inválido). Evita que `new Date` normalice silenciosamente.
- **Sí:** 400 con `{ error }` si los params faltan, son inválidos o `from > to`. Mismo criterio que spec 03.
- **No:** valores por defecto (p. ej. últimos 12 meses). Se pide error explícito.
- **Sí:** sin tope de rango, como en spec 02 y 03. Consecuencia: un rango enorme trae muchas filas a Node (ver Risks).
- **Sí:** buckets de mes calendario completos (día 1 00:00 a día 1 00:00 del mes siguiente) en hora local del servidor. Comparables entre consultas.
- **No:** buckets de 30 días desde `from`. No son comparables, no coinciden con el mes y rompen con meses de 28, 29 y 31 días.
- **No:** zona horaria configurable. Va en otro spec si hace falta.
- **Sí:** incluir meses sin lecturas con `liters: 0`. El array es contiguo y el cliente no calcula huecos.
- **Sí:** reutilizar `getLitersPerBucketBetween` y `calculateLitersPerBucket` sin cambios, con una nueva `monthBucketStart`. Es lo que el diseño genérico de spec 03 prometía: una unidad nueva es una función nueva, sin condicionales.
- **No:** parámetro `unit` ni copiar helpers para mes. Duplicaría el bucketing.
- **Sí:** `monthBucketStart` con `new Date(y, m + i, 1)`, no sumando milisegundos ni días fijos. Respeta meses de largo variable, años bisiestos y DST. JS normaliza `m + i > 11` al año siguiente.
- **Sí:** atribuir cada intervalo al bucket de la lectura posterior, como en spec 02 y 03. Evita partir intervalos.
- **No:** partir un intervalo que cruza el límite del mes entre dos buckets. Complejidad para un error de a lo sumo 7 s de flujo.
- **Sí:** una sola query de filas para todo el rango, más una de lectura previa, y bucketing en Node.
- **No:** agregar en SQL (`GROUP BY` mes). Rompe la regla de Δt entre lecturas y la reutilización de `calculateLiters`. Si el volumen lo exige, va en otro spec.
- **Sí:** `liters` entero (`Math.round`), igual que specs anteriores. Consecuencia: la suma de los enteros puede no coincidir con el total real.
- **Sí:** crear `parse-local-period.ts` con `parseLocalDate` y `parseLocalMonth` juntas, y eliminar `parse-local-date.ts`. Agrupa los parsers de periodos locales en un solo lugar. Costo: un cambio mínimo de import en `getPerDay`.
- **No:** dejar `parseLocalMonth` en un archivo separado ni añadirla a `parse-local-date.ts`. Se prefirió un archivo único para ambos parsers.
- **Sí:** definición completa con aclaración por preguntas, sin saltar la fase 2.

## Risks

| Risk                                                                                                                                             | Mitigation                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Sin tope de rango, un `from`/`to` muy amplio trae muchísimas filas a Node (~518 400 por mes a 1 lectura/5 s) y puede ser lento o agotar memoria. | Decisión explícita. Si pasa, añadir tope o mover la agregación a SQL en otro spec.                           |
| Meses de 28 a 31 días, bisiestos y DST (el mes de cambio de hora dura 1 h menos o más). Sumar milisegundos o 30 días desalinea los buckets.      | `monthBucketStart` usa `new Date(y, m + i, 1)` en hora local, no suma milisegundos ni días fijos.            |
| Desborde de mes en `new Date(y, m + i, 1)` al cruzar de año (p. ej. `m + i = 13`) produce un bucket erróneo si se implementa mal.                | JS normaliza el desborde al año siguiente. El criterio de aceptación de cruce de año (nov→feb) lo verifica.  |
| Mover `parseLocalDate` puede romper `/per/day` por un import olvidado o un cambio accidental de lógica.                                          | El paso 2 solo mueve el código sin modificarlo. El criterio verifica que `/per/day` produce la misma salida. |
| Falta de índice en `reading.timestamp` vuelve lentas las queries por rango.                                                                      | Verificar si existe al implementar. Crearlo queda fuera de este spec y se anota como follow-up.              |
| Intervalos con jitter > 7 s se descartan y subestiman el consumo (heredado de spec 01).                                                          | `MAX_DELTA_S` es constante y está en `calculate-liters.ts`. Revisar con datos reales.                        |
| El servidor corre en una zona distinta a la del usuario: "mes" se calcula en hora local del servidor, no del cliente.                            | Decisión heredada de spec 01, 02 y 03. Zona configurable va en otro spec.                                    |
| La suma de los `liters` enteros por mes puede diferir del total real por redondeo.                                                               | Decisión explícita. Documentada en Decisions.                                                                |

## What is **not** in this spec

- Cambiar `/consumption/today`, `/per/hour` y `/per/day` (salvo el import de `parseLocalDate`).
- `from`/`to` con día, hora u offset en `/per/month`, y buckets parciales.
- Tope de rango, paginación y caché.
- Zona horaria configurable.
- Agregación en SQL.
- Detección de fugas, filtros de ruido, calibración y `water_distance`.
- Desglose por sensor.
- Partir intervalos entre buckets.
- Decimales en `liters`.
- Tests automatizados.

Cada uno de esos puntos, si se hace, va en su propio spec.

# SPEC 02 — Consumo por hora en un intervalo

> **Status:** Implemented
> **Depends on:** Spec 01 (`calculateLiters`, `getLitersBetween`, tabla `reading`)
> **Date:** 2026-11-18
> **Objective:** `GET /consumption/per/hour?from=<ISO>&to=<ISO>` devuelve un array con los litros consumidos en cada hora de reloj dentro del intervalo `[from, to)`.

## Scope

**In:**

- Implementar `getPerHour` en `src/controllers/consumption.ts` (hoy es un stub vacío) para responder `HourlyConsumption[]`.
- Leer `from` y `to` de `req.query`, en formato ISO 8601.
- Responder 400 con `{ error }` si falta `from` o `to`, si alguno no es una fecha válida, o si `from >= to`.
- Sin tope de rango.
- Dividir `[from, to)` en buckets alineados a hora de reloj, en hora local del servidor. El primer y el último bucket pueden ser parciales.
- Incluir también las horas sin lecturas, con `liters: 0`, para que el array sea contiguo.
- Atribuir los litros de cada intervalo al bucket del `timestamp` de la lectura más reciente (la posterior) del intervalo.
- Reutilizar las reglas de spec 01: flujo efectivo (`medium_flow >= 16.7`, si no `light_flow`), Δt real, descarte si Δt > 7 s, y Δt de la primera lectura contra la última lectura anterior a `from`.
- Reutilizar `calculateLiters` tal cual, una llamada por bucket, pasando como `previous` la última lectura anterior al bucket.
- Hacer una sola query de filas para todo el rango, más una query para la lectura previa. El bucketing se hace en Node.
- Redondear `liters` de cada bucket al entero más cercano.
- Responder 500 con `{ error }` si falla la query.

**Out of scope (for future specs):**

- `/consumption/per/week` y `/consumption/per/month` (siguen como stubs).
- Tope máximo de rango, paginación o caché.
- Zona horaria configurable o por usuario.
- Detección de fugas, filtros de ruido, calibración, `water_distance`.
- Desglose por sensor.
- Dividir un intervalo entre dos buckets cuando cruza el límite de la hora.
- Decimales en `liters`.
- Cambiar de GET a POST.
- Tests automatizados (el repo no tiene framework de tests).

## Data model

No se crean tablas ni columnas. Se reutiliza `reading` (`src/models/reading.ts`) tal cual.

Tipo nuevo en `src/models/consumption.ts`:

```ts
export interface HourlyConsumption {
  hour: string; // inicio de la hora de reloj, ISO 8601 en UTC (toISOString())
  liters: number; // litros de esa hora, entero
}
```

Convenciones:

- Respuesta: `HourlyConsumption[]`, ordenada por `hour` ascendente, sin huecos.
- Query params: `from` y `to`, strings ISO 8601, parseados con `new Date(...)`. Inválido si `isNaN(date.getTime())`.
- Bucket: hora de reloj en hora local del servidor. Primer bucket = `from` truncado a la hora. Último bucket = hora que contiene `to - 1 ms`. Intervalo efectivo de datos: `[from, to)`.
- Bucket de una lectura: la hora de reloj de su `timestamp`.
- `hour` de cada bucket: `new Date(inicioDeHoraLocal).toISOString()`.
- Litros de un bucket: `Math.round(calculateLiters(filasDelBucket, previaDelBucket))`.
- `previaDelBucket`: la última fila anterior al bucket (la lectura previa a `from` para el primero).

## Implementation plan

1. Añadir `HourlyConsumption` a `src/models/consumption.ts`. Verificación: `npm run type-check` pasa.
2. Crear `src/helpers/calculate-liters-per-hour.ts` con la función pura `calculateLitersPerHour(rows: Reading[], previous: Reading | null, from: Date, to: Date): HourlyConsumption[]`:
   - Genera los buckets de hora de reloj local que cubren `[from, to)`.
   - Agrupa `rows` (ya ordenadas ASC) por bucket.
   - Llama a `calculateLiters` por bucket, con `previous` = última fila vista antes del bucket (o `previous` para el primero).
   - Redondea a entero y devuelve `{ hour: ISO UTC, liters }`.
   - Todavía no se usa. Verificación: `type-check` y `npm run lint` pasan.
3. Crear `src/helpers/get-liters-per-hour-between.ts` con `getLitersPerHourBetween(from: Date, to: Date): Promise<HourlyConsumption[]>`. Hace las mismas dos queries que `getLitersBetween` (lectura previa a `from`, filas en `[from, to)` ASC) y llama a `calculateLitersPerHour`. Todavía no se usa.
4. Implementar `getPerHour` en `src/controllers/consumption.ts`:
   - Lee `from` y `to` de `req.query`.
   - Valida: presentes, strings, fechas válidas y `from < to`. Si no, 400 con `{ error }`.
   - Llama a `getLitersPerHourBetween` y responde el array. Si falla, 500 con `{ error }`.
5. Probar a mano `GET /consumption/per/hour?from=...&to=...` contra la BD con datos de ejemplo (rango alineado, rango parcial, horas vacías, params inválidos). Revisar que no queden imports ni variables sin usar, y que `/today` siga igual.

## Acceptance criteria

- [x] `npm run type-check` y `npm run lint` pasan sin errores ni warnings nuevos.
- [x] `GET /consumption/per/hour?from=2026-11-18T00:00:00-06:00&to=2026-11-18T03:00:00-06:00` (servidor en esa zona) responde 200 con un array de exactamente 3 elementos.
- [x] Cada elemento tiene exactamente dos claves: `hour` (string ISO UTC) y `liters` (number entero, `Number.isInteger` es true).
- [x] El array viene ordenado por `hour` ascendente, y las horas son consecutivas (cada una 1 h después de la anterior).
- [x] Una hora sin lecturas aparece con `liters: 0`.
- [x] Con 12 intervalos de 5 s a `medium_flow = 50` ml/s (3 L) dentro de una misma hora, esa hora tiene `liters` = 3.
- [x] Con `from` a las 13:30 y `to` a las 15:15, el array tiene 3 elementos (13:00, 14:00, 15:00). El de las 13:00 solo cuenta lecturas desde las 13:30 y el de las 15:00 solo hasta las 15:15.
- [x] Una lectura a las 13:59:58 cuenta en el bucket de las 13:00. Una a las 14:00:00 cuenta en el de las 14:00.
- [x] Un intervalo que cruza la hora (lectura a 13:59:58 y siguiente a 14:00:03) se atribuye al bucket de las 14:00.
- [x] La primera lectura del rango usa como Δt la diferencia contra la última lectura anterior a `from`. Si es mayor a 7 s, aporta 0 L. Sin lectura previa, aporta 0 L y no lanza error.
- [x] Una hora vacía en medio del rango no rompe el Δt del bucket siguiente: la `previous` es la última lectura real vista.
- [x] La suma de `liters` sin redondear de todos los buckets coincide con `getLitersBetween(from, to)` (la suma de los enteros puede diferir por redondeo).
- [x] Falta `from` o `to`: 400 con `{ "error": "..." }`.
- [x] `from` o `to` no son fechas ISO válidas (p. ej. `from=hola`): 400 con `{ "error": "..." }`.
- [x] `from >= to`: 400 con `{ "error": "..." }`.
- [x] Si MySQL no responde, devuelve 500 con `{ "error": "..." }` y no cuelga el proceso.
- [x] `GET /consumption/today` produce la misma salida que antes. `getPerWeek` y `getPerMonth` siguen sin cambios.

## Decisions

- **Sí:** `from` y `to` como query params ISO 8601 en un GET. Es lo estándar para lecturas, se puede probar desde el navegador y se cachea bien. Se evaluó leerlos del body y se cambió a query.
- **No:** body en GET. Algunos clientes y proxies lo descartan o lo rechazan.
- **No:** POST. Se descartó para mantener la semántica de lectura y el stub de ruta existente.
- **Sí:** devolver 400 con `{ error }` si los params faltan, son inválidos o `from >= to`. Evita respuestas ambiguas.
- **No:** valores por defecto (p. ej. hoy 00:00 a ahora). Se pidió error explícito.
- **Sí:** sin tope de rango. Decisión explícita. Consecuencia: un rango enorme trae muchas filas a Node (ver Risks).
- **No:** tope de 7 días con 400. Se descartó por decisión explícita.
- **Sí:** buckets alineados a hora de reloj en hora local del servidor. Los buckets tienen sentido para el usuario ("de 13:00 a 14:00") y coinciden entre consultas distintas.
- **No:** buckets de 60 min a partir de `from`. No son comparables entre consultas.
- **Sí:** incluir horas sin lecturas con `liters: 0`. El array es contiguo y el cliente no calcula huecos.
- **Sí:** respuesta como array de `{ hour, liters }`. El cliente no necesita reconstruir timestamps.
- **No:** `number[]` plano. Obliga al cliente a calcular la hora de cada posición y a conocer la alineación.
- **Sí:** `hour` en ISO UTC (`toISOString()`). Sin ambigüedad de zona. El cliente lo convierte a su hora local.
- **No:** ISO local con offset. Se descartó por simplicidad.
- **Sí:** `liters` entero (`Math.round`), igual que spec 01. Consecuencia: horas con menos de 0.5 L se muestran como 0, y la suma de los enteros puede no coincidir con el total de `/today`.
- **No:** decimales. Decisión explícita.
- **Sí:** hora local del servidor para alinear buckets, igual que spec 01.
- **No:** zona horaria configurable. Va en otro spec si hace falta.
- **Sí:** atribuir cada intervalo al bucket de la lectura posterior. Es coherente con el Δt de spec 01 (cada lectura aporta el intervalo contra la anterior) y evita partir intervalos.
- **No:** partir un intervalo que cruza la hora entre dos buckets. Añade complejidad para un error de a lo sumo 7 s de flujo.
- **Sí:** reutilizar `calculateLiters` tal cual, una llamada por bucket, con la última lectura anterior como `previous`. Cero lógica duplicada de umbral, Δt y descarte.
- **No:** extraer un cálculo por intervalo de `calculateLiters`. Es innecesario y arriesga cambiar `/today`.
- **Sí:** una sola query de filas para todo el rango, más una de lectura previa, y bucketing en Node.
- **No:** llamar a `getLitersBetween` una vez por hora. Serían 2 queries por hora.
- **Sí:** definición completa con aclaración por preguntas, sin saltar la fase 2.

## Risks

| Risk                                                                                                                | Mitigation                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sin tope de rango, un `from`/`to` muy amplio trae muchísimas filas a Node (~17 280 por día) y puede ser lento o agotar memoria. | Decisión explícita. Si pasa, añadir tope o mover la agregación a SQL en otro spec.                                                                                                           |
| Rango enorme genera un array de buckets igual de enorme (p. ej. años = decenas de miles de elementos).               | Mismo follow-up: tope de rango en otro spec.                                                                                                                                                 |
| Fechas sin zona (p. ej. `2026-11-18T00:00:00`) se interpretan en hora local del servidor, no del cliente.            | Documentar que el cliente debe enviar ISO con offset o `Z`.                                                                                                                                  |
| Falta de índice en `reading.timestamp` vuelve lentas las queries por rango.                                          | Verificar si existe al implementar. Crearlo queda fuera de este spec y se anota como follow-up.                                                                                              |
| Cambio de hora (DST): un día tiene 23 o 25 horas, y la hora repetida o saltada rompe buckets de 60 min fijos.        | Generar buckets con `new Date(y, m, d, h + i)` en hora local, no sumando 3 600 000 ms. Con DST, dos buckets pueden tener el mismo `hour` local pero distinto ISO UTC.                         |
| Intervalos con jitter > 7 s se descartan y subestiman el consumo (heredado de spec 01).                              | `MAX_DELTA_S` es constante y está en `calculate-liters.ts`. Revisar con datos reales.                                                                                                        |
| La suma de los `liters` enteros por hora puede diferir del total de `/today` por redondeo.                           | Decisión explícita. Documentada en Decisions.                                                                                                                                                |

## What is **not** in this spec

- Endpoints `/consumption/per/week` y `/consumption/per/month`.
- Tope de rango, paginación y caché.
- Zona horaria configurable.
- Detección de fugas, filtros de ruido, calibración y `water_distance`.
- Desglose por sensor.
- Partir intervalos entre buckets.
- Decimales en `liters`.
- Tests automatizados.

Cada uno de esos puntos, si se hace, va en su propio spec.

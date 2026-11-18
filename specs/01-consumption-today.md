# SPEC 01 — Consumo total de hoy y variación vs. ayer

> **Status:** Implemented
> **Depends on:** Ninguna
> **Date:** 2026-11-18
> **Objective:** `GET /consumption/today` devuelve los litros consumidos hoy y el porcentaje de variación respecto a ayer completo.

## Scope

**In:**

- Reescribir `getToday` en `src/controllers/consumption.ts` para devolver `{ liters, percentage }`.
- Calcular el flujo por lectura con `medium_flow` si es ≥ 16.7 ml/s, y con `light_flow` si no.
- Calcular litros integrando flujo × Δt real entre lecturas consecutivas.
- Descartar un intervalo (aporta 0 L) cuando Δt > 7 s.
- Medir el Δt de la primera lectura de la ventana contra la última lectura anterior a la ventana. Sin lectura previa, aporta 0 L.
- Comparar "hoy" (00:00 hasta ahora) contra "ayer completo" (00:00–24:00), en hora local del servidor.
- Calcular `percentage = (hoy − ayer) / ayer × 100`, con signo, y `0` si ayer = 0.
- Redondear `liters` y `percentage` al entero más cercano.
- Hacer la integración en Node, con las filas traídas desde MySQL.
- Responder 500 con `{ error }` si falla la query, como el código actual.

**Out of scope (for future specs):**

- `/consumption/per/hour`, `/per/week` y `/per/month` (siguen como stubs vacíos).
- Detección de fugas con `light_flow`.
- Filtros de ruido o calibración de sensores.
- Uso de `water_distance` (nivel del tanque).
- Desglose del consumo por sensor, por hora o por intervalo.
- Zona horaria configurable o por usuario.
- Comparar con "ayer hasta la misma hora" (se decidió ayer completo).
- Caché y optimización de queries para volúmenes grandes.
- Tests automatizados (el repo no tiene framework de tests).

## Data model

No se crean tablas ni columnas. Se reutiliza `reading` (`src/models/reading.ts`) tal cual.

Tipo nuevo en `src/models/consumption.ts`:

```ts
export interface TodayConsumption {
  liters: number; // litros acumulados desde 00:00 de hoy, entero
  percentage: number; // variación vs. ayer completo, con signo, entero; 0 si ayer = 0
}
```

Constantes en `src/controllers/consumption.ts`:

```ts
const MEDIUM_FLOW_MIN_ML_S = 16.7; // 1 L/min, mínimo fiable del YF-S201
const MAX_DELTA_S = 7; // sobre este Δt el intervalo se descarta (aporta 0 L)
```

Convenciones:

- `light_flow` y `medium_flow` están en ml/s.
- Flujo efectivo de una lectura: `medium_flow >= 16.7 ? medium_flow : light_flow`.
- Litros de una lectura: `flujoEfectivo × Δt_s / 1000`, donde Δt es el tiempo entre `timestamp` de la lectura y el de la anterior. Si Δt > 7 s, aporta 0.
- Ventana "hoy": `[00:00 hoy, ahora]`. Ventana "ayer": `[00:00 ayer, 00:00 hoy)`. Ambas en hora local del servidor.

## Implementation plan

1. Crear `src/models/consumption.ts` con la interfaz `TodayConsumption`. Verificación: `npx tsc --noEmit` pasa.
2. En `src/controllers/consumption.ts`, añadir las constantes `MEDIUM_FLOW_MIN_ML_S = 16.7` y `MAX_DELTA_S = 7`. Añadir la función pura `calculateLiters(rows: Reading[], previous: Reading | null): number`. Aplica el flujo efectivo, el Δt real, el descarte de Δt > 7 s y el Δt de la primera fila contra `previous`. `getToday` no cambia en este paso. Verificación: `tsc` pasa y `npm run lint` pasa.
3. Añadir `getLitersBetween(start: Date, end: Date): Promise<number>`. Hace dos queries: la última lectura con `timestamp < start` (`ORDER BY timestamp DESC LIMIT 1`) y las lecturas en `[start, end)` ordenadas ASC. Luego llama a `calculateLiters`. Todavía no se usa.
4. Reescribir `getToday` para usar `getLitersBetween`:
   - Calcula `startOfToday`, `startOfYesterday` y `now`.
   - Obtiene los litros de hoy y de ayer.
   - Calcula `percentage` (0 si ayer = 0) y redondea ambos valores al entero más cercano.
   - Responde `{ liters, percentage }`, o 500 con `{ error }` si falla.
5. Probar a mano con `GET /consumption/today` contra la BD con datos de ejemplo, y revisar que no queden imports ni variables sin usar.

## Acceptance criteria

- [x] `npx tsc --noEmit` y `npm run lint` pasan sin errores ni warnings nuevos.
- [x] `GET /consumption/today` responde 200 con un JSON de exactamente dos claves, `liters` y `percentage`, ambas de tipo `number`.
- [x] `liters` y `percentage` son siempre enteros (`Number.isInteger` es true).
- [x] Con 12 intervalos de 5 s a `medium_flow = 50` ml/s (3 L exactos), `liters` = 3.
- [x] Con 12 intervalos de 5 s a `medium_flow = 55` ml/s (3.3 L), `liters` = 3.
- [x] Con `medium_flow = 10` y `light_flow = 20` (medium bajo el umbral 16.7), el flujo usado es 20 ml/s.
- [x] Con `medium_flow = 16.7`, el flujo usado es `medium_flow` (el umbral es inclusivo).
- [x] Un intervalo de Δt = 7 s se cuenta. Un intervalo de Δt = 8 s aporta 0 L.
- [x] La primera lectura de hoy usa como Δt la diferencia contra la última lectura anterior a las 00:00. Si esa diferencia es mayor a 7 s, aporta 0 L.
- [x] Sin ninguna lectura previa en la BD, la primera lectura aporta 0 L y no lanza error.
- [x] Con 120 L hoy y 100 L ayer, `percentage` = 20.
- [x] Con 80 L hoy y 100 L ayer, `percentage` = -20.
- [x] Con 0.4 L hoy y 0.2 L ayer, `liters` = 0 y `percentage` = 100 (el porcentaje usa los valores sin redondear).
- [x] Con 0 L ayer, `percentage` = 0 y no es `Infinity` ni `NaN`.
- [x] Sin lecturas hoy ni ayer, responde `{ "liters": 0, "percentage": 0 }`.
- [x] Una lectura a las 23:59:58 de ayer cuenta como ayer. Una a las 00:00:00 de hoy cuenta como hoy.
- [x] Si MySQL no responde, devuelve 500 con `{ "error": "..." }` y no cuelga el proceso.
- [x] `getPerHour`, `getPerWeek` y `getPerMonth` siguen sin cambios.

## Decisions

- **Sí:** flujo efectivo = `medium_flow` si es ≥ 16.7 ml/s, y `light_flow` si no. Los sensores están en serie y miden el mismo flujo, así que no se suman. El YF-S201 es fiable desde 1 L/min y el YF-S401 cubre el rango bajo.
- **No:** sumar `light_flow + medium_flow`. Los sensores están conectados en serie, así que el mismo caudal de agua pasa por ambos y los dos miden el mismo flujo en rangos distintos. Sumarlos contaría el mismo agua dos veces.
- **No:** umbral en 100 ml/s (máximo del YF-S401). El sensor sensible se acerca a la saturación y pierde precisión cerca de su límite.
- **Sí:** umbral constante `16.7`, no `1000 / 60`. Es la decisión tomada y la diferencia (0.033 ml/s) es despreciable.
- **Sí:** litros = flujo × Δt real entre lecturas consecutivas. Tolera lecturas que llegan tarde. Un Δt fijo de 5 s subestimaría el consumo si faltan lecturas.
- **No:** Δt fijo de 5 s. Se descartó porque las lecturas pueden faltar.
- **Sí:** Δt > 7 s descarta el intervalo (aporta 0 L). Las lecturas deben llegar cada 5 s, y 7 s da margen de jitter. Un hueco mayor indica que el equipo estuvo apagado o sin red, y no sabemos si hubo flujo.
- **No:** limitar el Δt a 7 s en vez de descartarlo. Inventaría consumo para un intervalo que no se midió.
- **No:** sin tope de Δt. Un apagón seguido de una lectura con flujo sumaría cientos de litros falsos.
- **Sí:** la primera lectura de la ventana se mide contra la última lectura anterior a la ventana. Evita perder el primer intervalo del día. Cuesta una query extra por ventana.
- **No:** ignorar la primera lectura de cada ventana. Perdería un intervalo por día, pero sobre todo rompería la consistencia entre hoy y ayer.
- **Sí:** el cálculo se hace en Node con las filas traídas de MySQL, no con una agregación SQL. La lógica de Δt, umbral y tope es más fácil de leer y probar en TypeScript que en SQL.
- **Sí:** comparar contra "ayer completo" (00:00–24:00). Es la definición pedida. Consecuencia: en las primeras horas del día el porcentaje será casi siempre muy negativo, porque hoy todavía no acumula un día entero.
- **No:** comparar contra "ayer hasta la misma hora". Sería más justo, pero se descartó por decisión explícita.
- **Sí:** `percentage = (hoy − ayer) / ayer × 100`, con signo, y `0` si ayer = 0. Evita `Infinity` y `NaN`. Se calcula con valores sin redondear y solo el resultado final se redondea.
- **No:** devolver `null` cuando ayer = 0. Se decidió devolver `0` para que el campo sea siempre `number`.
- **Sí:** `liters` y `percentage` enteros (`Math.round`). Es lo que consume el cliente. Consecuencia: un consumo menor a 0.5 L se muestra como 0.
- **No:** 2 decimales. Se descartó para simplificar la respuesta.
- **Sí:** la respuesta tiene solo `liters` y `percentage`, ambos `number`. Sin `previousLiters` ni otros campos.
- **Sí:** hora local del servidor para definir "hoy" y "ayer". Es el comportamiento actual del código.
- **No:** zona horaria configurable. Va en otro spec si hace falta.
- **Sí:** reemplazar la salida actual de `getToday` (filas crudas). Nadie la consume.
- **No:** mantener las filas crudas en otra ruta. No hay consumidores.
- **Sí:** definición completa con aclaración por preguntas, sin saltar la fase 2.

## Risks

| Risk                                                                                                         | Mitigation                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| Lecturas con jitter mayor a 7 s se descartan y subestiman el consumo.                                        | El tope es una constante (`MAX_DELTA_S`) fácil de ajustar. Revisar con datos reales tras desplegar.                         |
| Zona de transición entre sensores (alrededor de 16.7 ml/s) puede dar saltos si ambos difieren.              | Fuera de alcance. Si se observa, calibrar en otro spec.                                                                     |
| Traer todas las filas de ayer y hoy a Node puede ser lento. A 5 s por lectura son unas 17 280 filas por día. | Aceptable para este volumen. Si crece, mover la agregación a SQL o añadir un índice en `reading.timestamp`.                 |
| Falta de índice en `reading.timestamp` vuelve lentas las queries por rango.                                  | Verificar si existe el índice al implementar. Crearlo, si falta, queda fuera de este spec y se anota como follow-up.        |
| El porcentaje es muy negativo en las primeras horas del día (comparación contra ayer completo).              | Decisión explícita. Documentada en Decisions. El cliente decide si lo muestra así.                                          |
| Cambio de hora (DST) hace que un día tenga 23 o 25 horas.                                                    | Se calcula "ayer" con `new Date(y, m, d - 1)` y no restando 24 h, así respeta el cambio de hora del servidor.               |

## What is **not** in this spec

- Endpoints `/consumption/per/hour`, `/per/week` y `/per/month`.
- Detección de fugas con `light_flow`.
- Filtros de ruido o calibración de sensores.
- Uso de `water_distance` (nivel del tanque).
- Desglose del consumo por sensor, por hora o por intervalo.
- Zona horaria configurable.
- Comparación contra "ayer hasta la misma hora".
- Caché, índices y optimización de queries.
- Tests automatizados.

Cada uno de esos puntos, si se hace, va en su propio spec.

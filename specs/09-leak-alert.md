# SPEC 09 — Alerta de fuga de agua

> **Status:** Implemented
> **Depends on:** SPEC 01 (flujo efectivo, `MAX_DELTA_S`, tabla `reading`), SPEC 08 (detección por episodios, tabla `alert`, cola serial, cierre de huérfanas)
> **Date:** 2026-11-29
> **Objective:** Al llegar cada lectura, el backend crea una alerta `FUGA` cuando el flujo efectivo se mantiene entre 0.3 (incluido) y 1.5 L/min (excluido) durante 30 segundos o más, y registra su `end_time` cuando el episodio se cierra.

## Scope

**In:**

- Evaluar cada lectura guardada por `saveReading` para detectar fugas, usando el flujo efectivo (`getEffectiveFlow`).
- Una lectura está **en rango** si `0.3 ≤ flujo < 1.5` L/min.
- Iniciar un episodio con una lectura en rango. Su `start_time` es el timestamp de esa lectura.
- Mantener el episodio con 1 o 2 lecturas seguidas fuera de rango (< 0.3 o ≥ 1.5). Una lectura en rango reinicia ese conteo.
- Cerrar el episodio con 3 lecturas seguidas fuera de rango, en cualquier combinación. El fin es el timestamp de la primera de las tres.
- Cerrar el episodio ante un hueco > `MAX_DELTA_S` (7 s). El fin es la última lectura antes del hueco, o la primera lectura fuera de rango si había pendientes. La lectura posterior al hueco se evalúa desde cero.
- Crear una sola alerta por episodio, con la primera lectura en rango donde `timestamp − start_time ≥ 30 s`.
- Guardar la alerta con `type = 'FUGA'`, `message = 'Posible fuga de agua detectada'`, `is_read = false` y `end_time = NULL`.
- Rellenar `end_time` al cerrar un episodio que generó alerta. Un episodio sin alerta no escribe nada.
- Generalizar el detector de spec 08 en uno parametrizado (condición de rango, duración, lecturas de cierre), usado por `LLAVE_ABIERTA` y `FUGA`, sin cambiar el comportamiento de `LLAVE_ABIERTA`.
- Mantener en memoria un estado de episodio independiente por tipo de alerta.
- Tras un reinicio, cerrar también las alertas `FUGA` con `end_time = NULL`, usando el timestamp de la última lectura guardada.
- Definir los parámetros de fuga como constantes en `src/constants.ts`.

**Out of scope (for future specs):**

- Detección por nivel del tinaco (`water_distance`), diferencia entre sensores u horario sin uso.
- Fugas con flujo ≥ 1.5 L/min (las cubre `LLAVE_ABIERTA`) o < 0.3 L/min.
- Endpoints de `/alerts`.
- Notificaciones push o por MQTT.
- Umbrales configurables por usuario o `.env`.
- Timer para cerrar alertas si el sensor deja de publicar.
- Recuperar o continuar un episodio tras un reinicio.
- Evitar el solape breve entre alertas `FUGA` y `LLAVE_ABIERTA`.
- Cambios al esquema de BD.

## Data model

Sin cambios de esquema. Reutiliza la tabla `alert` y los tipos `Alert` y `NewAlert`.

Constantes nuevas en `src/constants.ts` (el hueco reutiliza `MAX_DELTA_S`; las `TAP_*` no cambian):

```ts
// Constantes de alertas de fuga
export const LEAK_MIN_L_MIN = 0.3; // incluido
export const LEAK_MAX_L_MIN = TAP_OPEN_MIN_L_MIN; // excluido
export const LEAK_ALERT_AFTER_S = 30;
export const LEAK_CLOSE_OUT_READINGS = 3;
export const LEAK_ALERT_TYPE = 'FUGA';
export const LEAK_ALERT_MESSAGE = 'Posible fuga de agua detectada';
```

En `src/models/alert.ts`, `AlertEpisode` reemplaza a `TapEpisode`:

```ts
export interface AlertEpisode {
  start_time: Date; // primera lectura en rango del episodio
  last_reading_at: Date; // última lectura procesada, para medir el hueco
  out_count: number; // lecturas seguidas fuera de rango
  first_out_at: Date | null; // timestamp de la primera de esas lecturas
  alerted: boolean; // true si el episodio ya generó alerta
}

export interface AlertRule {
  type: string;
  message: string;
  isInRange: (flow: number) => boolean; // recibe el flujo efectivo
  alertAfterS: number;
  closeOutReadings: number;
}
```

`src/helpers/alert/detect-episode.ts` reemplaza a `detect-open-tap.ts`:

```ts
export type AlertAction = { type: 'create'; start_time: Date } | { type: 'close'; end_time: Date };

export type FlowReading = Pick<Reading, 'timestamp' | 'light_flow' | 'medium_flow'>;

export const detectEpisode = (
  rule: AlertRule,
  episode: AlertEpisode | null,
  reading: FlowReading,
): { episode: AlertEpisode | null; action: AlertAction | null } => { ... };
```

Las dos reglas viven en `src/helpers/alert/alert-rules.ts`:

| Regla         | `isInRange`                                       |
| ------------- | ------------------------------------------------- |
| `openTapRule` | `flow >= TAP_OPEN_MIN_L_MIN`                      |
| `leakRule`    | `flow >= LEAK_MIN_L_MIN && flow < LEAK_MAX_L_MIN` |

Convenciones:

- `src/controllers/alert.ts` guarda un `AlertEpisode | null` por regla. `null` significa que no hay episodio.
- `evaluateAlerts` reemplaza a `evaluateTapAlert` y evalúa cada lectura contra ambas reglas. Un error en una no impide evaluar la otra.
- `closeOrphanAlerts` reemplaza a `closeOrphanTapAlerts` y cierra las huérfanas de ambos tipos.
- La alerta abierta se identifica en BD por `type = ? AND end_time IS NULL`. No se guarda su `id` en memoria.

## Implementation plan

1. Agregar `AlertEpisode` y `AlertRule` a `src/models/alert.ts`. Todavía sin usar. Verificación: `type-check` y `lint` pasan.
2. Crear `src/helpers/alert/alert-rules.ts` (solo `openTapRule`) y `src/helpers/alert/detect-episode.ts` con la lógica actual de `detectOpenTap` parametrizada por `AlertRule`. Todavía sin conectar. Verificación manual: un script temporal pasa las mismas secuencias por `detectOpenTap` y `detectEpisode` y obtiene las mismas acciones y estados (con los campos renombrados).
3. Cambiar `src/controllers/alert.ts` para usar `detectEpisode` con una lista de reglas (solo `openTapRule`), con un episodio por regla. Renombrar a `evaluateAlerts` y `closeOrphanAlerts` y actualizar `src/controllers/reading.ts` y `src/index.ts`. El `INSERT`, el `UPDATE`, el reintento y los errores se manejan por regla. Eliminar `detect-open-tap.ts` y `TapEpisode`. Verificación: `LLAVE_ABIERTA` se comporta igual que antes.
4. Agregar las constantes `LEAK_*` a `src/constants.ts` y `leakRule` a `alert-rules.ts`. Todavía sin conectar. Verificación manual: script temporal con secuencias en los límites (0.29, 0.3, 1.49, 1.5).
5. Agregar `leakRule` a la lista de reglas de `src/controllers/alert.ts`. Con esto se activan la detección de fugas y el cierre de huérfanas `FUGA`. Verificación manual: publicar lecturas en rango por MQTT y revisar la tabla `alert`.

## Acceptance criteria

Salvo que se indique otra cosa, los huecos entre lecturas son ≤ 7 s.

**Fuga**

- [x] Con lecturas en rango que abarcan menos de 30 s, seguidas de cierre, no se crea ninguna alerta.
- [x] La primera lectura en rango con `timestamp − start_time ≥ 30 s` crea una fila en `alert`.
- [x] La fila tiene `type = 'FUGA'`, `message = 'Posible fuga de agua detectada'`, `is_read = false` y `end_time = NULL`.
- [x] Su `start_time` es igual al `timestamp` en `reading` de la primera lectura del episodio.
- [x] Un flujo efectivo de 0.3 cuenta como en rango. Uno de 0.29 no.
- [x] Un flujo efectivo de 1.49 cuenta como en rango. Uno de 1.5 no.
- [x] Con `medium_flow < 1`, el rango se evalúa con `light_flow`. Con `medium_flow` entre 1 y 1.49, con `medium_flow`.
- [x] Si el flujo sigue en rango varios minutos, no se crea una segunda alerta.
- [x] 1 o 2 lecturas seguidas fuera de rango seguidas de una en rango no cierran el episodio ni reinician su `start_time`.
- [x] La tercera lectura consecutiva fuera de rango rellena `end_time` con el timestamp de la primera de las tres, también si mezclan flujo < 0.3 y ≥ 1.5.
- [x] Una lectura fuera de rango que cumple los 30 s no crea alerta.
- [x] Tras un hueco > 7 s sin lecturas fuera de rango pendientes, `end_time` es el timestamp de la última lectura antes del hueco. Con pendientes, el de la primera de ellas.
- [x] La lectura posterior a un hueco, si está en rango, inicia un episodio nuevo con ese `start_time`.
- [x] Al reiniciar con una alerta `FUGA` abierta, su `end_time` queda igual al timestamp de la última lectura previa en `reading`.
- [x] Si falla el `INSERT` de la alerta, la siguiente lectura en rango del mismo episodio lo reintenta.

**Convivencia con `LLAVE_ABIERTA`**

- [x] Los criterios de spec 08 se siguen cumpliendo.
- [x] Cerrar una alerta de un tipo no modifica el `end_time` de las alertas abiertas del otro.
- [x] Un flujo que baja de ≥ 1.5 a rango de fuga y se mantiene cierra `LLAVE_ABIERTA` en la tercera lectura. Crea una `FUGA` cuando ese tramo en rango cumple 30 s.
- [x] Un flujo que sube de rango de fuga a ≥ 1.5 y se mantiene cierra `FUGA` en la tercera lectura y evalúa `LLAVE_ABIERTA` desde la primera lectura ≥ 1.5.
- [x] Un error al escribir la alerta de una regla no impide evaluar la otra ni guardar las lecturas siguientes.

**General**

- [x] No quedan referencias a `detectOpenTap`, `TapEpisode`, `evaluateTapAlert` ni `closeOrphanTapAlerts` en `src/`.
- [x] `npm run type-check` y `npm run lint` terminan sin errores.

## Decisions

- **Sí:** fuga = flujo bajo continuo. Usa datos que ya existen y no requiere calibrar nada.
- **No:** caída del nivel del tinaco sin flujo, diferencia entre sensores ni consumo en horario sin uso. Si se hacen, van en otro spec.
- **Sí:** flujo efectivo (`getEffectiveFlow`), igual que consumo, flujo y spec 08. La posición física de los sensores es indiferente para este spec.
- **Sí:** rango `0.3 ≤ flujo < 1.5` L/min. El tope coincide con el umbral de `LLAVE_ABIERTA`, así cada lectura cuenta como en rango para una sola alerta como máximo.
- **No:** incluir flujo ≥ 1.5. Duplicaría la alerta de llave abierta.
- **Sí:** 30 s con `≥`, igual que spec 08.
- **No:** `> 30 s` estricto.
- **Sí:** mismas reglas de cierre que spec 08 (3 lecturas seguidas fuera de rango, o hueco > `MAX_DELTA_S`).
- **Sí:** un flujo ≥ 1.5 cuenta como fuera de rango igual que uno < 0.3. Una sola regla, y 1–2 picos no cortan el episodio.
- **No:** cerrar la fuga con la primera lectura ≥ 1.5, ni pausarla y retomarla.
- **Sí:** aceptar que `FUGA` y `LLAVE_ABIERTA` se solapen unos segundos en las transiciones, por la tolerancia de 1–2 lecturas.
- **Sí:** `type = 'FUGA'` y `message = 'Posible fuga de agua detectada'`. El mensaje dice "posible" porque el flujo bajo es un indicio, no una confirmación.
- **Sí:** generalizar el detector de spec 08 con `AlertRule`. Una sola lógica de episodios para las dos alertas.
- **No:** copiarlo en un `detect-leak.ts`. No tocaría código probado, pero duplicaría la lógica.
- **Sí:** constantes `LEAK_*` propias en `src/constants.ts`, aunque hoy coincidan valores con las `TAP_*`. Cada alerta se ajusta por separado.
- **Sí:** solo crear la alerta y rellenar `end_time`. Endpoints y notificaciones van en otros specs.

## Risks

| Riesgo                                                                                                                                                        | Mitigación                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| La refactorización cambia el comportamiento de `LLAVE_ABIERTA` y no hay tests automatizados.                                                                  | Comparar `detectOpenTap` y `detectEpisode` con las mismas secuencias antes de eliminar el original (paso 2). |
| El sensor no detecta de forma fiable flujos cercanos a 0.3 L/min y las fugas pequeñas no generan alerta.                                                      | Los umbrales no están validados con datos reales. Revisar lecturas del sensor y ajustar `LEAK_MIN_L_MIN`.    |
| Ruido del sensor en reposo ≥ 0.3 L/min genera falsas fugas.                                                                                                   | Mismo ajuste en `src/constants.ts`.                                                                          |
| Un uso normal con poco flujo durante 30 s genera alerta.                                                                                                      | Valor decidido. Se ajusta con `LEAK_ALERT_AFTER_S`.                                                          |
| Un flujo que oscila alrededor de 1.5 o 0.3 va alternando fuera y dentro de rango: puede crear varias alertas o alargar un episodio con tramos fuera de rango. | Se toleran 1–2 lecturas. Aceptado en este spec.                                                              |
| Con `medium_flow` entre 1 y 1.5 se usa un sensor y por debajo de 1 el otro. Si difieren, el flujo salta dentro o fuera de rango.                              | Se hereda `getEffectiveFlow`. Revisar con datos reales.                                                      |
| El sensor deja de publicar, o falla el `UPDATE`, y la alerta queda con `end_time = NULL`.                                                                     | Igual que en spec 08: se cierra por hueco o al reiniciar. El fallo del `UPDATE` se registra, sin reintentos. |

## What is **not** in this spec

- Detección por nivel del tinaco, diferencia entre sensores u horario sin uso.
- Fugas con flujo ≥ 1.5 o < 0.3 L/min.
- Endpoints de `/alerts`.
- Notificaciones push o por MQTT.
- Umbrales configurables.
- Timer de cierre sin lecturas.
- Recuperación de episodios tras un reinicio.
- Evitar el solape breve entre alertas.
- Cambios al esquema de BD.

Cada uno, si se implementa, va en su propio spec.

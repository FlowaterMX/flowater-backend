# SPEC 08 — Alerta de llave abierta

> **Status:** Approved
> **Depends on:** SPEC 01 (flujo efectivo, `MAX_DELTA_S`, tabla `reading`)
> **Date:** 2026-11-27
> **Objective:** Al llegar cada lectura, el backend crea una alerta `LLAVE_ABIERTA` cuando el flujo se mantiene abierto 30 segundos o más, y registra su `end_time` cuando se cierra la llave.

## Scope

**In:**

- Evaluar cada lectura guardada por `saveReading` para detectar la llave abierta, usando el flujo efectivo (`getEffectiveFlow`).
- Iniciar un episodio con una lectura de flujo efectivo ≥ 1.5 L/min. Su `start_time` es el timestamp de esa lectura.
- Mantener el episodio con 1 o 2 lecturas seguidas < 1.5. Una lectura ≥ 1.5 reinicia ese conteo.
- Cerrar el episodio con 3 lecturas seguidas < 1.5. El fin es el timestamp de la primera de las tres.
- Cerrar el episodio ante un hueco > `MAX_DELTA_S` (7 s). El fin es la última lectura antes del hueco, o la primera lectura baja si había bajas pendientes. La lectura posterior al hueco se evalúa desde cero.
- Crear una sola alerta por episodio, con la primera lectura ≥ 1.5 donde `timestamp − start_time ≥ 30 s`.
- Guardar la alerta con `type = 'LLAVE_ABIERTA'`, `message = 'Llave abierta detectada'`, `is_read = false` y `end_time = NULL`.
- Rellenar `end_time` al cerrar un episodio que generó alerta. Un episodio sin alerta no escribe nada.
- Mantener el estado del episodio en memoria.
- Tras un reinicio, cerrar toda alerta `LLAVE_ABIERTA` con `end_time = NULL`, usando el timestamp de la última lectura guardada antes del reinicio.
- Definir el umbral (1.5), la duración (30 s) y el número de lecturas bajas (3) como constantes en `src/constants.ts`.

**Out of scope (for future specs):**

- Endpoints de `/alerts` (listar, marcar como leída).
- Notificaciones push o por MQTT.
- Otros tipos de alerta o detección de fugas.
- Umbrales configurables por usuario o `.env`.
- Timer para cerrar alertas si el sensor deja de publicar.
- Recuperar o continuar un episodio tras un reinicio.
- Cambios al esquema de BD.

## Data model

Sin cambios de esquema. Reutiliza la tabla `alert` y los tipos `Alert` y `NewAlert`.

Constantes nuevas en `src/constants.ts` (el hueco reutiliza `MAX_DELTA_S`):

```ts
// Constantes de alertas de llave abierta
export const TAP_OPEN_MIN_L_MIN = 1.5;
export const TAP_OPEN_ALERT_AFTER_S = 30;
export const TAP_CLOSE_LOW_READINGS = 3;
export const TAP_OPEN_ALERT_TYPE = 'LLAVE_ABIERTA';
export const TAP_OPEN_ALERT_MESSAGE = 'Llave abierta detectada';
```

Tipo nuevo en `src/models/alert.ts`:

```ts
export interface TapEpisode {
  start_time: Date; // primera lectura >= 1.5 del episodio
  last_reading_at: Date; // última lectura procesada, para medir el hueco
  low_count: number; // lecturas seguidas < 1.5
  first_low_at: Date | null; // timestamp de la primera de esas lecturas bajas
  alerted: boolean; // true si el episodio ya generó alerta
}
```

Convenciones:

- El estado en memoria es `TapEpisode | null`. `null` significa que no hay episodio.
- La detección es una función sin acceso a BD, en `src/helpers/alert/detect-open-tap.ts`. Recibe el episodio y la lectura. Devuelve el episodio nuevo y, si aplica, una sola acción: crear alerta (con `start_time`) o cerrarla (con `end_time`).
- La escritura en BD y el estado en memoria viven en `src/controllers/alert.ts`.
- La alerta abierta se identifica en BD por `type = 'LLAVE_ABIERTA' AND end_time IS NULL`. No se guarda su `id` en memoria.
- La lectura se evalúa con el mismo timestamp con el que se guarda en `reading`.

## Implementation plan

1. Agregar las constantes a `src/constants.ts` y `TapEpisode` a `src/models/alert.ts`. Sin cambios de comportamiento.
2. Crear `src/helpers/alert/detect-open-tap.ts` con la detección: apertura, lecturas bajas, hueco y umbral de 30 s. Todavía sin conectar. Prueba manual: script temporal con secuencias de lecturas.
3. Crear `src/controllers/alert.ts` con `evaluateTapAlert`. Guarda el episodio en memoria, llama a la detección y ejecuta el `INSERT` o el `UPDATE` de `end_time`. Si el `INSERT` falla, deja `alerted = false` para reintentar con la siguiente lectura. Los errores se registran y no se propagan.
4. Conectar en `src/controllers/reading.ts`: asignar el timestamp al recibir el mensaje (antes de encolar), usarlo para guardar y evaluar, y evaluar solo si el `INSERT` de la lectura tuvo éxito.
5. Procesar las lecturas en serie: cada guardado y evaluación empieza cuando termina el anterior, mediante una cadena de promesas en `src/controllers/reading.ts`.
6. Agregar `closeOrphanTapAlerts` en `src/controllers/alert.ts`. Cierra las alertas `LLAVE_ABIERTA` abiertas con el timestamp de la última lectura en `reading`.
7. Llamarla en `src/index.ts` y esperar a que termine antes de `startMqtt()`. Si falla, registrar el error y arrancar igual.

## Acceptance criteria

Salvo que se indique otra cosa, los huecos entre lecturas son ≤ 7 s.

- [ ] Con lecturas de flujo efectivo ≥ 1.5 que abarcan menos de 30 s, seguidas de cierre, no se crea ninguna alerta.
- [ ] La primera lectura ≥ 1.5 con `timestamp − start_time ≥ 30 s` crea una fila en `alert`.
- [ ] La fila tiene `type = 'LLAVE_ABIERTA'`, `message = 'Llave abierta detectada'`, `is_read = false` y `end_time = NULL`.
- [ ] Su `start_time` es igual al `timestamp` en `reading` de la primera lectura del episodio.
- [ ] Si el flujo sigue ≥ 1.5 varios minutos, no se crea una segunda alerta.
- [ ] 1 o 2 lecturas seguidas < 1.5 seguidas de una ≥ 1.5 no cierran el episodio ni reinician su `start_time`.
- [ ] Con 2 lecturas bajas, una ≥ 1.5 y otras 2 bajas, el episodio sigue abierto.
- [ ] La tercera lectura baja consecutiva rellena `end_time` con el timestamp de la primera de las tres.
- [ ] Una lectura con 1 o 2 bajas pendientes que cumple los 30 s no crea alerta, porque es < 1.5.
- [ ] Tras un hueco > 7 s sin bajas pendientes, `end_time` es el timestamp de la última lectura antes del hueco.
- [ ] Tras un hueco > 7 s con bajas pendientes, `end_time` es el timestamp de la primera lectura baja.
- [ ] La lectura posterior a un hueco, si es ≥ 1.5, inicia un episodio nuevo con ese `start_time`.
- [ ] Con `medium_flow < 1` y `light_flow ≥ 1.5`, la lectura cuenta como abierta.
- [ ] Al reiniciar con una alerta abierta, su `end_time` queda igual al timestamp de la última lectura previa en `reading`.
- [ ] Si falla el `INSERT` de la alerta, la siguiente lectura ≥ 1.5 del mismo episodio lo reintenta.
- [ ] Un error al escribir alertas no detiene el backend ni impide guardar las lecturas siguientes.
- [ ] `npm run type-check` y `npm run lint` terminan sin errores.

## Decisions

- **Sí:** flujo efectivo (`getEffectiveFlow`). Es coherente con consumo y flujo.
- **Sí:** umbral de 1.5 L/min tanto para abrir como para contar lecturas bajas. Con un solo umbral la regla es simple.
- **No:** histéresis de cierre con 0.3 L/min. Se descartó a favor del umbral único.
- **Sí:** cierre con 3 lecturas bajas seguidas. Tolera parpadeos del sensor.
- **No:** cerrar con la primera lectura baja. Un parpadeo reiniciaría el conteo.
- **Sí:** un hueco > `MAX_DELTA_S` cierra el episodio. Sin datos no se puede afirmar que la llave siguió abierta.
- **Sí:** 30 s como valor real, en `src/constants.ts`.
- **No:** `.env` o configuración por usuario. No hace falta todavía.
- **Sí:** una alerta por episodio, con `end_time` al cerrar.
- **No:** repetir la alerta periódicamente. Duplicaría avisos del mismo evento.
- **Sí:** `start_time` es el inicio del flujo, no el momento de detección. Refleja la duración real.
- **Sí:** estado en memoria. Evita queries de detección en cada lectura.
- **No:** recalcular el episodio desde `reading`. Es más costoso.
- **Sí:** cerrar alertas huérfanas al arrancar, antes de conectar MQTT. Así la última lectura en BD es anterior al reinicio.
- **Sí:** procesar las lecturas en serie. Evita que dos evaluaciones se crucen y dupliquen alertas.
- **No:** timer de cierre sin lecturas. Solo se evalúa al recibir datos.

## Risks

| Riesgo                                                                                                           | Mitigación                                                                               |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| El sensor deja de publicar y la alerta queda con `end_time = NULL`.                                              | Se cierra con la siguiente lectura (por hueco) o al reiniciar. Aceptado en este spec.    |
| Falla el `UPDATE` de cierre y queda una alerta abierta. Un cierre posterior le pondría un `end_time` tardío.     | Se registra el error. Aceptado en este spec, sin reintentos.                             |
| La cadena de promesas se rompe tras un error y deja de procesar lecturas.                                        | Capturar los errores en cada eslabón.                                                    |
| La BD está lenta o colgada y las lecturas se acumulan en la cadena. Un timestamp tardío crearía huecos falsos.   | Asignar el timestamp al recibir el mensaje, antes de encolar.                            |
| Varias instancias del backend suscritas al mismo broker duplican alertas.                                        | Se asume una sola instancia.                                                             |
| Un uso normal y largo (ducha, llenar una cubeta) genera alerta con 30 s.                                         | Valor decidido. Se ajusta en `src/constants.ts`.                                         |

## What is **not** in this spec

- Endpoints de `/alerts`.
- Notificaciones push o por MQTT.
- Otros tipos de alerta o detección de fugas.
- Umbrales configurables.
- Timer de cierre sin lecturas.
- Recuperación de episodios tras un reinicio.
- Cambios al esquema de BD.

Cada uno, si se implementa, va en su propio spec.

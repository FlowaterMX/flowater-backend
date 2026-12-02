# SPEC 13 — Flujo en vivo por WebSocket

> **Status:** Implemented
> **Depends on:** SPEC 06 (`getEffectiveFlow`)
> **Date:** 2026-11-29
> **Objective:** El backend envía por WebSocket el flujo efectivo de cada lectura recibida por MQTT, y avisa si pasan 10 segundos sin lecturas.

## Scope

**In:**

- Servidor WebSocket con `ws`, en el mismo puerto 3000 que Express, en la ruta `/flow/live`.
- Por cada lectura MQTT válida, enviar `{ flow, timestamp }` a todos los clientes conectados.
- `flow` sale de `getEffectiveFlow`, en L/min.
- `timestamp` es la hora de recepción en el backend, en ISO 8601 UTC.
- Enviar antes de guardar en BD y sin depender de MySQL.
- Enviar todas las lecturas válidas, incluidos ceros y valores repetidos.
- Tras 10 s sin lecturas válidas, enviar una sola vez `{ "flow": null, "timestamp": "<última lectura>" }`.
- Al llegar una nueva lectura, reanudar el envío y rearmar el plazo de 10 s.
- Al conectarse, cada cliente recibe de inmediato el estado actual:
  - La última lectura, si tiene menos de 10 s.
  - "Sin datos" con su `timestamp`, si ya pasaron 10 s.
  - `{ "flow": null, "timestamp": null }`, si no hubo lecturas desde el arranque.
- Sección breve en el README con la URL y los mensajes.

**Out of scope (for future specs):**

- Publicar el flujo en el broker MQTT.
- Autenticación y validación de `Origin`.
- Heartbeat (ping/pong) y cierre de conexiones muertas.
- Mensajes del cliente al backend (se ignoran).
- Historial o reenvío de lecturas perdidas.
- Enviar `light_flow`, `medium_flow` o `water_distance`.
- Enviar alertas o consumo en vivo.
- Código del cliente.
- TLS (`wss://`).
- Documentación en OpenAPI.
- Cambios en endpoints REST, detección de alertas o esquema de BD.
- Tests automatizados.
- Scripts de prueba en el repositorio.

## Data model

Sin cambios de BD ni persistencia.

Tipo nuevo en `src/models/flow.ts`:

```ts
export interface LiveFlowMessage {
  flow: number | null; // L/min, sin redondeo extra; null = sin datos
  timestamp: Date | null; // última lectura válida; ISO 8601 UTC en el JSON; null = ninguna desde el arranque
}
```

Mensajes (JSON en frames de texto):

| Caso                           | `flow`                | `timestamp`             |
| ------------------------------ | --------------------- | ----------------------- |
| Lectura                        | número, puede ser `0` | recepción de la lectura |
| Sin datos tras lecturas        | `null`                | recepción de la última  |
| Sin lecturas desde el arranque | `null`                | `null`                  |

Estado en memoria: un solo `LiveFlowMessage` con el estado actual (inicial: ambos `null`) y un temporizador. Se pierde al reiniciar.

Constante nueva en `src/constants.ts`:

```ts
export const LIVE_FLOW_STALE_AFTER_MS = 10_000;
```

Convenciones:

- Módulo nuevo `src/helpers/config/websocket-server.ts`, que contiene:
  - `startWebSocketServer(server)`: monta el WebSocket en el servidor HTTP devuelto por `app.listen`, con ruta `/flow/live`.
  - `publishLiveFlow(reading, timestamp)`: calcula el flujo, actualiza el estado, rearma el temporizador y envía a los clientes abiertos.
- `saveReading` (`src/controllers/reading.ts`) llama a `publishLiveFlow` antes de encolar, con el mismo `timestamp` que se guarda en BD.
- Un fallo al publicar se registra y no impide guardar la lectura.
- El error de un socket cliente se registra y no tumba el proceso.
- Dependencias nuevas: `ws` y, en desarrollo, `@types/ws`.

## Implementation plan

Cliente de prueba, sin crear archivos (Node trae `WebSocket`):

```bash
node -e "new WebSocket('ws://localhost:3000/flow/live').onmessage = (e) => console.log(e.data)"
```

1. Instalar `ws` y `@types/ws`. Añadir `LiveFlowMessage` en `src/models/flow.ts` y `LIVE_FLOW_STALE_AFTER_MS` en `src/constants.ts`. Verificación: `npm run type-check` y `npm run lint` pasan.
2. Crear `src/helpers/config/websocket-server.ts` con `startWebSocketServer`. Monta `/flow/live`, envía el estado inicial (ambos `null`) al conectar y registra errores de cada socket. En `src/index.ts`, pasarle el servidor devuelto por `app.listen`. Verificación: el cliente recibe `{"flow":null,"timestamp":null}` y los endpoints REST responden.
3. Añadir `publishLiveFlow` en ese módulo: calcula el flujo con `getEffectiveFlow`, guarda el estado y lo envía a los clientes abiertos. Llamarla desde `saveReading` antes de encolar, aislando sus errores. Verificación: con el simulador, el cliente recibe un mensaje por lectura, y uno nuevo recibe la última al conectar.
4. Añadir en `publishLiveFlow` el temporizador de 10 s: al vencer, pone `flow: null`, conserva `timestamp` y lo envía una vez. Cada lectura lo rearma. Verificación: al detener el simulador llega un solo "sin datos"; al reanudarlo vuelven las lecturas.
5. Añadir al README una sección breve con la URL y los mensajes. Verificación: `npm run format:check` no reporta `README.md`.

## Acceptance criteria

**Conexión**

- [x] `ws://localhost:3000/flow/live` acepta la conexión.
- [x] Una conexión WebSocket a otra ruta no se establece.
- [x] Conectado antes de cualquier lectura, el cliente recibe `{"flow":null,"timestamp":null}`.
- [x] Arrancado el backend, sin lecturas durante más de 10 s, un cliente conectado no recibe mensajes repetidos.

**Lecturas**

- [x] Cada lectura válida produce un mensaje en cada cliente conectado.
- [x] Con dos clientes conectados, ambos reciben el mismo mensaje.
- [x] Cada mensaje tiene exactamente las claves `flow` y `timestamp`.
- [x] Con `MEDIUM_FLOW >= 1`, `flow` es `MEDIUM_FLOW`.
- [x] Con `MEDIUM_FLOW < 1`, `flow` es `LIGHT_FLOW`.
- [x] Una lectura con flujo efectivo 0 envía `flow: 0`, no `null`.
- [x] Dos lecturas con el mismo flujo producen dos mensajes.
- [x] `timestamp` es un string ISO 8601 UTC del mismo instante usado al guardar la lectura.
- [x] Un JSON inválido o una lectura incompleta en `telemetria` no produce mensajes.

**Sin datos**

- [x] Tras 10 s sin lecturas válidas, el cliente recibe `flow: null` con el `timestamp` de la última.
- [x] Ese mensaje llega una sola vez por silencio, aunque dure más de 30 s.
- [x] Con lecturas cada 5 s no llega ningún "sin datos".
- [x] Las lecturas inválidas no rearman el plazo de 10 s.
- [x] Al volver las lecturas, se reanudan los mensajes y un nuevo silencio vuelve a avisar.

**Estado al conectar**

- [x] Con una lectura de menos de 10 s, un cliente nuevo la recibe de inmediato.
- [x] Durante un silencio de más de 10 s, un cliente nuevo recibe `flow: null` con el `timestamp` de la última.

**Robustez**

- [x] Si MySQL no responde, los clientes siguen recibiendo el flujo.
- [x] Sin clientes conectados, las lecturas se guardan igual que antes.
- [x] Cerrar un cliente, incluso matando su proceso, no detiene el backend ni afecta a los demás.
- [x] Un mensaje enviado por un cliente no produce respuesta ni errores.

**Regresión y entrega**

- [x] Los endpoints REST, `/docs` y las alertas funcionan como antes.
- [x] El backend no publica nada en el broker MQTT.
- [x] El README indica la URL y los dos tipos de mensaje.
- [x] `npm run type-check` y `npm run lint` pasan sin errores ni warnings nuevos; `npm run format:check` no reporta archivos del cambio.
- [x] Ningún commit incluye archivos de `scripts/`.

## Decisions

- **Sí:** WebSocket en el backend. El cliente solo habla con el backend y no necesita credenciales del broker.
- **No:** MQTT sobre WebSocket directo al broker. Era la idea inicial; exige listener WS, usuarios y ACL.
- **Sí:** `ws`. Ligera y compatible con el `WebSocket` nativo del cliente.
- **No:** `socket.io`. Obliga a usar `socket.io-client`.
- **Sí:** mismo puerto 3000, ruta `/flow/live`. Un solo origen para REST y datos en vivo.
- **No:** puerto separado.
- **Sí:** flujo calculado con `getEffectiveFlow`. Misma regla que consumo, flujo y alertas.
- **No:** enviar los sensores crudos. El cliente no debe duplicar la regla.
- **Sí:** payload `{ flow, timestamp }`. El cliente conoce la antigüedad del dato.
- **Sí:** enviar antes de la BD. Menos latencia y funciona si MySQL cae.
- **No:** enviar solo tras guardar. A cambio, el cliente puede ver una lectura que luego no quede en el historial.
- **Sí:** enviar cada lectura, con ceros y repetidos.
- **No:** enviar solo cambios. No distinguiría flujo estable de falta de datos.
- **Sí:** "sin datos" tras 10 s. Equivale a 2 envíos esperados de 5 s.
- **No:** dejar que el cliente lo deduzca solo con el `timestamp`.
- **Sí:** `flow: null` con la misma forma de mensaje. Un solo tipo, distinto de flujo 0.
- **No:** mensaje `{ "status": "sin_datos" }`.
- **Sí:** un solo aviso por silencio. Quien conecta después recibe el estado actual.
- **No:** repetirlo cada 10 s.
- **Sí:** estado inmediato al conectar, incluso sin lecturas desde el arranque.
- **No:** heartbeat. Descartado para simplificar.
- **No:** autenticación ni validación de `Origin`. Uso local, como la API actual.
- **Sí:** documentar en el README. Excepción a mantenerlo mínimo, porque OpenAPI no cubre este WebSocket.
- **Sí:** probar con `scripts/simulate-esp32.ts` y un cliente de una línea con `node -e`.
- **No:** commitear scripts de prueba.

## Risks

| Riesgo                                                                                                                                      | Mitigación                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Si se pierde una sola lectura, el hueco es de ~10 s y puede disparar un "sin datos" falso.                                                  | Aceptado. La siguiente lectura lo corrige. Si molesta, subir `LIVE_FLOW_STALE_AFTER_MS`. |
| "Sin datos" no distingue entre ESP32 caído, broker caído o backend sin conexión MQTT.                                                       | Aceptado. Revisar logs del backend.                                                      |
| Sin heartbeat, las conexiones medio abiertas (corte de red) pueden quedar acumuladas.                                                       | Pocos clientes en local; reiniciar las libera. Si crece, heartbeat en otro spec.         |
| Sin heartbeat, el cliente puede no detectar una conexión muerta y mostrar el último flujo como actual.                                      | El cliente puede comparar `timestamp` con la hora actual.                                |
| Si cae el backend, el cliente pierde la conexión y no recibe "sin datos".                                                                   | El cliente maneja `onclose` y reconecta.                                                 |
| Sin autenticación ni validación de `Origin`, cualquiera que alcance el puerto 3000 puede leer el flujo, incluida una web abierta en la red. | Uso local.                                                                               |
| Un mensaje retenido por el broker en `telemetria` se mostraría como lectura nueva al reconectar.                                            | El ESP32 y el simulador no deben publicar con `retain`. El simulador no lo usa.          |

## What is **not** in this spec

- Publicar el flujo en el broker MQTT.
- Autenticación y validación de `Origin`.
- Heartbeat y cierre de conexiones muertas.
- Mensajes del cliente al backend.
- Historial o reenvío de lecturas.
- Sensores crudos, alertas o consumo en vivo.
- Código del cliente.
- TLS (`wss://`).
- Documentación en OpenAPI.
- Cambios en REST, alertas o esquema de BD.
- Tests automatizados.
- Scripts de prueba en el repositorio.

Cada uno, si se implementa, va en su propio spec.

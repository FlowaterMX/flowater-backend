# SPEC 14 — Aviso de alertas por WebSocket

> **Status:** Approved
> **Depends on:** SPEC 08 (tabla `alert`, detección de llave abierta), SPEC 09 (alertas de fuga), SPEC 10 (`AlertResponse`), SPEC 13 (servidor WebSocket)
> **Date:** 2026-11-30
> **Objective:** El backend envía por el WebSocket `/alerts/live` cada alerta nueva en cuanto la guarda en BD.

## Scope

**In:**

- WebSocket en la ruta `/alerts/live`, en el mismo puerto 3000.
- Por cada alerta nueva (`LLAVE_ABIERTA` o `FUGA`), enviar un mensaje a todos los clientes conectados a `/alerts/live`.
- El mensaje es la alerta completa, con la misma forma que en `GET /alerts`: `{ id, type, is_read, message, start_time, end_time }`, con `is_read: false` y `end_time: null`.
- Enviar solo después de que el `INSERT` termine bien. Si falla, no se envía nada; si un reintento posterior guarda la alerta, se envía entonces.
- Un mensaje por alerta guardada.
- No enviar nada al conectar.
- Un fallo al enviar se registra y no afecta a la alerta guardada, al estado del episodio ni a las lecturas siguientes.
- Separar el código WebSocket en un módulo genérico y un módulo por canal, sin cambiar el comportamiento de `/flow/live`.
- `/flow/live` sigue con el mismo contrato. Cada cliente recibe solo los mensajes de su ruta.
- Una conexión WebSocket a cualquier otra ruta no se establece.
- El error de un socket cliente se registra y no tumba el proceso.
- Sección breve en el README con la URL y el mensaje.

**Out of scope (for future specs):**

- Avisar del cierre de alertas (`end_time`), incluido el de `closeOrphanAlerts`.
- Avisar cuando una alerta se marca como vista.
- Enviar alertas existentes o no vistas al conectar (usar `GET /alerts/unseen`).
- Reenvío de avisos perdidos.
- Autenticación y validación de `Origin`.
- Heartbeat (ping/pong) y cierre de conexiones muertas.
- Mensajes del cliente al backend (se ignoran).
- Notificaciones push o publicación en MQTT.
- Código del cliente.
- TLS (`wss://`).
- Documentación en OpenAPI.
- Cambios en endpoints REST, reglas de detección o esquema de BD.
- Tests automatizados.
- Scripts de prueba en el repositorio.

## Data model

Sin cambios de BD, persistencia ni estado nuevo de alertas. El mensaje es un `AlertResponse` (`src/models/alert.ts`).

Mensaje (JSON en un frame de texto):

```json
{
  "id": 42,
  "type": "LLAVE_ABIERTA",
  "is_read": false,
  "message": "Llave abierta detectada",
  "start_time": "2026-12-01T12:00:00.000Z",
  "end_time": null
}
```

| Campo        | Origen                                        |
| ------------ | --------------------------------------------- |
| `id`         | `insertId` del `ResultSetHeader` del `INSERT` |
| `type`       | `rule.type`                                   |
| `is_read`    | `false`                                       |
| `message`    | `rule.message`                                |
| `start_time` | `action.start_time`, en ISO 8601 UTC          |
| `end_time`   | `null`                                        |

El mensaje se arma en memoria, sin `SELECT` posterior al `INSERT`.

`start_time` es el inicio del episodio, no la hora del aviso: llega al menos 30 s después.

Tipo nuevo, en `src/helpers/config/websocket-server.ts`:

```ts
export interface WebSocketChannel<T> {
  path: string;
  wss: WebSocketServer; // creado con noServer: true
  broadcast: (message: T) => void; // solo a clientes abiertos de este canal
}
```

Módulos:

| Archivo                                  | Contenido                                                                                                                                                      |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/helpers/config/websocket-server.ts` | Genérico, sin lógica de flujo ni alertas. `createWebSocketChannel<T>(path, onConnect?)` y `startWebSocketServer(server, channels)`.                            |
| `src/helpers/flow/live-flow.ts`          | `liveFlowChannel` (`/flow/live`) y `publishLiveFlow`, con el estado y temporizador de SPEC 13. Envía el estado actual en `onConnect`.                          |
| `src/helpers/alert/live-alerts.ts`       | `liveAlertsChannel` (`/alerts/live`) y `publishAlert(alert: AlertResponse)`. Sin `onConnect`.                                                                  |

Convenciones:

- `createWebSocketChannel` registra los errores del `WebSocketServer` y de cada socket.
- `startWebSocketServer` monta un solo listener `upgrade`, que reparte según el pathname (sin query string) y destruye el socket si la ruta no existe. También registra los errores del servidor HTTP.
- `src/index.ts` llama a `startWebSocketServer(server, [liveFlowChannel, liveAlertsChannel])`.
- `src/controllers/reading.ts` importa `publishLiveFlow` desde `live-flow.ts`.
- `evaluateRule` (`src/controllers/alert.ts`) llama a `publishAlert` tras el `INSERT`, aislando sus errores: un fallo al publicar no debe poner `alerted = false`, porque crearía una alerta duplicada.
- Sin dependencias nuevas.

## Implementation plan

Clientes de prueba, sin crear archivos:

```bash
node -e "new WebSocket('ws://localhost:3000/alerts/live').onmessage = (e) => console.log(e.data)"
node -e "new WebSocket('ws://localhost:3000/flow/live').onmessage = (e) => console.log(e.data)"
```

**Refactor de `/flow/live` (sin cambiar comportamiento)**

1. **Canal genérico.** En `src/helpers/config/websocket-server.ts`, añadir `WebSocketChannel<T>` y `createWebSocketChannel(path, onConnect?)`, con `noServer: true`, `broadcast` a clientes abiertos y registro de errores del `WebSocketServer` y de cada socket. Todavía nada lo usa. Verificación: `npm run type-check` y `npm run lint` pasan.
2. **Mover el flujo en vivo.** Crear `src/helpers/flow/live-flow.ts` con el estado, el temporizador y `publishLiveFlow`, usando `createWebSocketChannel('/flow/live', ...)` y exportando `liveFlowChannel`. Quitar esa lógica de `websocket-server.ts` y actualizar el import en `src/controllers/reading.ts`. Verificación: type-check y lint pasan.
3. **Repartir el `upgrade`.** Cambiar `startWebSocketServer(server, channels)` para montar un solo listener `upgrade` que reparte por pathname (sin query string) y destruye el socket si la ruta no existe, y registrar los errores del servidor HTTP. En `src/index.ts`, pasarle `[liveFlowChannel]`. Verificación: con el simulador, `/flow/live` se comporta como en SPEC 13 (estado inicial, un mensaje por lectura, un solo "sin datos" tras 10 s, estado actual al conectar); una conexión a otra ruta no se establece; REST y `/docs` responden.

**Canal de alertas**

4. **Crear el canal.** Crear `src/helpers/alert/live-alerts.ts` con `liveAlertsChannel` (`/alerts/live`, sin `onConnect`) y `publishAlert(alert: AlertResponse)`. Todavía no se registra ni se llama. Verificación: type-check y lint pasan.
5. **Registrarlo.** En `src/index.ts`, pasar `[liveFlowChannel, liveAlertsChannel]`. Verificación: un cliente conecta a `/alerts/live` y no recibe nada; `/flow/live` no cambia; otra ruta sigue sin conectar.

**Aviso al crear alertas**

6. **Obtener el `id`.** En `evaluateRule` (`src/controllers/alert.ts`), tipar el `INSERT` como `ResultSetHeader` y guardar `insertId`. Todavía no se publica. Verificación: type-check pasa; las alertas se siguen creando y cerrando igual (`GET /alerts`).
7. **Publicar.** Armar el `AlertResponse` con `insertId` y llamar a `publishAlert` tras el `INSERT`, con su propio `try/catch` fuera del manejo del reintento, para que un fallo al publicar no ponga `alerted = false`. Verificación: con el simulador, flujo ≥ 1.5 L/min durante 30 s produce un mensaje `LLAVE_ABIERTA`. Flujo de 0.3 a 1.5 L/min produce uno `FUGA`. El `id` coincide con `GET /alerts`. Con dos clientes, ambos reciben el mismo mensaje.

**Documentación**

8. **README.** Añadir a la sección de WebSocket la URL `/alerts/live` y el mensaje. Verificación: `npm run format:check` no reporta `README.md`.

## Acceptance criteria

**Conexión**

- [ ] `ws://localhost:3000/alerts/live` acepta la conexión.
- [ ] Una conexión WebSocket a otra ruta (distinta de `/flow/live` y `/alerts/live`) no se establece.
- [ ] Al conectarse a `/alerts/live`, el cliente no recibe ningún mensaje, aunque existan alertas guardadas o sin ver.
- [ ] Un cliente de `/alerts/live` no recibe mensajes de flujo, y uno de `/flow/live` no recibe alertas.

**Avisos**

- [ ] Al guardarse una alerta `LLAVE_ABIERTA`, cada cliente conectado recibe un mensaje.
- [ ] Al guardarse una alerta `FUGA`, cada cliente conectado recibe un mensaje.
- [ ] Cada mensaje tiene exactamente las claves `id`, `type`, `is_read`, `message`, `start_time` y `end_time`.
- [ ] `is_read` es `false` y `end_time` es `null`.
- [ ] `id`, `type`, `message` y `start_time` coinciden con la alerta que devuelve `GET /alerts` (`start_time` puede diferir en milisegundos).
- [ ] `start_time` es un string ISO 8601 UTC.
- [ ] Con dos clientes conectados, ambos reciben el mismo mensaje.
- [ ] Un episodio produce un solo mensaje, aunque dure más de 30 s.
- [ ] Un episodio que no llega a 30 s no produce mensaje.
- [ ] Cerrar una alerta (`end_time`), incluido el cierre de huérfanas al arrancar, no produce mensaje.
- [ ] Marcar una alerta como vista no produce mensaje.

**Robustez**

- [ ] Si el `INSERT` falla (MySQL caído), no se envía mensaje.
- [ ] Si el `INSERT` falla y un reintento posterior lo guarda, se envía un solo mensaje, tras guardar.
- [ ] Si falla el envío a un cliente, la alerta queda guardada, no se crea una alerta duplicada y las lecturas siguientes se procesan igual.
- [ ] Sin clientes conectados, las alertas se guardan igual que antes.
- [ ] Cerrar un cliente, incluso matando su proceso, no detiene el backend ni afecta a los demás.
- [ ] Un mensaje enviado por un cliente no produce respuesta ni errores.

**Regresión y entrega**

- [ ] `/flow/live` mantiene el comportamiento de SPEC 13: estado al conectar, un mensaje por lectura, un solo "sin datos" tras 10 s.
- [ ] Los endpoints REST, `/docs` y la detección de alertas (creación y cierre) funcionan como antes.
- [ ] El backend no publica nada en el broker MQTT.
- [ ] El README indica la URL `/alerts/live` y el mensaje.
- [ ] `npm run type-check` y `npm run lint` pasan sin errores ni warnings nuevos; `npm run format:check` no reporta archivos del cambio.

## Decisions

- **Sí:** ruta nueva `/alerts/live`. No cambia el contrato de `/flow/live` y cada cliente recibe solo lo que le interesa.
- **No:** reusar `/flow/live` con un campo que distinga el tipo de mensaje. Obligaría a cambiar a los clientes actuales.
- **Sí:** mismo puerto 3000. Un solo origen para REST y datos en vivo.
- **No:** puerto separado.
- **Sí:** avisar solo de la creación. Es lo que se pidió.
- **No:** avisar del cierre (`end_time`) ni de marcar como vista. Cada uno va en su propio spec.
- **Sí:** enviar la alerta completa con la forma de `GET /alerts`. El cliente reusa el tipo y puede llamar a `PATCH /alerts/:id`.
- **No:** sobre `{ event, alert }`. Sin más eventos, solo añade una capa; si luego se avisa del cierre, se revisa.
- **No:** enviar solo `{ id }`. No existe `GET /alerts/:id`.
- **Sí:** enviar tras el `INSERT`, con `insertId`. El `id` es real y el cliente nunca ve una alerta que no existe.
- **No:** enviar antes de guardar, como en `/flow/live`. Aquí no hay latencia que ganar y un aviso sin `id` no sirve.
- **No:** `SELECT` tras el `INSERT` para armar el mensaje. El mensaje se arma en memoria y se evita una consulta extra.
- **Sí:** aislar el fallo de `publishAlert`, para que no active el reintento de `evaluateRule`. Si lo activara, crearía una alerta duplicada.
- **Sí:** no enviar nada al conectar. El cliente recupera lo pendiente con `GET /alerts/unseen`.
- **No:** enviar las alertas no vistas al conectar. Duplica REST y ata la conexión a MySQL.
- **Sí:** `noServer: true`, un `WebSocketServer` por ruta y un solo listener `upgrade`. Con `ws`, dos servidores con `{ server, path }` rechazan las rutas del otro.
- **No:** dos `WebSocketServer` con `{ server, path }`.
- **Sí:** separar el código en un módulo genérico (`config/websocket-server.ts`) y un módulo por canal en su carpeta de dominio (`flow/`, `alert/`). Un canal nuevo solo requiere su archivo y añadirlo en `index.ts`.
- **No:** carpeta `helpers/websocket/`. Agrupa por tecnología, y la estructura actual agrupa por dominio.
- **Sí:** pasar los canales a `startWebSocketServer(server, channels)` desde `index.ts`. La dependencia va del dominio a la infraestructura y no al revés.
- **No:** registrar canales por efecto secundario al importar. Es frágil y depende del orden de imports.
- **Sí:** mismas exclusiones que SPEC 13 (autenticación, `Origin`, heartbeat, TLS, mensajes del cliente, OpenAPI, tests, scripts de prueba).
- **Sí:** documentar en el README. Misma excepción que SPEC 13, porque OpenAPI no cubre este WebSocket.
- **Sí:** probar con `scripts/simulate-esp32.ts` y clientes de una línea con `node -e`.
- **No:** commitear scripts de prueba.

## Risks

| Riesgo                                                                                                                                              | Mitigación                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| El refactor mueve código de `/flow/live` (SPEC 13) y puede romperlo.                                                                                | Los pasos 1 a 3 no cambian comportamiento y se verifican contra los criterios de SPEC 13 antes de añadir el canal de alertas. |
| Si el cliente no está conectado cuando se crea la alerta, nunca recibe el aviso.                                                                    | Aceptado. Al conectar, el cliente consulta `GET /alerts/unseen`.                                                            |
| Una alerta ya guardada pero cuyo envío falla no se reenvía.                                                                                         | Aceptado. Queda en `GET /alerts/unseen`. Reenviar activaría el reintento y crearía duplicados.                              |
| `start_time` puede traer milisegundos que `GET /alerts` no devuelve, si la columna no guarda fracciones de segundo.                                 | El cliente no debe comparar `start_time` entre ambos. Se identifica por `id`.                                               |
| `start_time` es el inicio del episodio, al menos 30 s anterior al aviso.                                                                            | El cliente no debe usarlo como hora del aviso.                                                                              |
| Sin heartbeat, las conexiones medio abiertas (corte de red) pueden quedar acumuladas, y el cliente puede no detectar una conexión muerta.          | Pocos clientes en local; reiniciar las libera. Si crece, heartbeat en otro spec.                                            |
| Si cae el backend, el cliente pierde la conexión y no se entera de alertas nuevas.                                                                  | El cliente maneja `onclose`, reconecta y consulta `GET /alerts/unseen`.                                                     |
| Sin autenticación ni validación de `Origin`, cualquiera que alcance el puerto 3000 puede leer las alertas, incluida una web abierta en la red.     | Uso local.                                                                                                                  |
| Si falla el `INSERT` y el reintento tarda, el aviso llega más tarde que el inicio del episodio.                                                     | Aceptado. El aviso se envía cuando la alerta existe.                                                                        |

## What is **not** in this spec

- Avisar del cierre de alertas o de marcarlas como vistas.
- Enviar alertas existentes o no vistas al conectar.
- Reenvío de avisos perdidos.
- Autenticación y validación de `Origin`.
- Heartbeat y cierre de conexiones muertas.
- Mensajes del cliente al backend.
- Notificaciones push o publicación en MQTT.
- Código del cliente.
- TLS (`wss://`).
- Documentación en OpenAPI.
- Cambios en REST, reglas de detección o esquema de BD.
- Tests automatizados.
- Scripts de prueba en el repositorio.

Cada uno, si se implementa, va en su propio spec.

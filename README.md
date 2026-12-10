# Flowater Backend

- Recibe telemetría de sensores ESP32 por MQTT y la guarda en MySQL.
- Calcula consumo (hoy, por hora, día y mes) y flujo de agua.
- Detecta llaves abiertas y posibles fugas, y genera alertas.
- Transmite flujo y alertas en tiempo real por WebSocket.

## Stack

- Node.js
- TypeScript
- Express
- MySQL
- MQTT
- WebSocket

## Requisitos

Node.js 26+, MySQL y un broker MQTT.

## Variables de entorno

Las variables de entorno se explican en el archivo `.env.template`.

## Instalación

```bash
npm install
cp .env.template .env # completar valores
```

Para crear las tablas, crear una base de datos en MySQL Workbench, seleccionarla y ejecutar `db/schema.sql`.

## Scripts

| Script                 | Descripción                                     |
| ---------------------- | ----------------------------------------------- |
| `npm run dev`          | Inicia el servidor en modo desarrollo (watch).  |
| `npm run build`        | Compila el proyecto a `dist/`.                  |
| `npm start`            | Inicia el servidor compilado.                   |
| `npm run simulate`     | Simula un ESP32 publicando telemetría por MQTT. |
| `npm run type-check`   | Verifica tipos sin generar archivos.            |
| `npm run lint`         | Ejecuta ESLint.                                 |
| `npm run lint:fix`     | Ejecuta ESLint y corrige problemas automáticos. |
| `npm run format`       | Formatea el código con Prettier.                |
| `npm run format:check` | Verifica el formato con Prettier.               |

Opciones del simulador (`npm run simulate -- <opción>`):

- `--open-tap`: fuerza llave abierta (alerta `LLAVE_ABIERTA`).
- `--leak`: fuerza flujo de fuga (alerta `FUGA`).
- `--spam-alerts`: alterna llave abierta y fuga para generar alertas continuamente.

## Documentación de la API

Fuera de producción (`NODE_ENV !== 'production'`) la documentación está disponible en:

- Swagger UI: `/docs`
- OpenAPI JSON: `/docs.json`

## WebSocket

### Flujo en vivo

URL: `ws://localhost:3000/flow/live`

Mensajes del servidor (JSON). Al conectar se recibe el estado actual.

- Lectura (`flow` en L/min, puede ser `0`): `{ "flow": 5.2, "timestamp": "2026-01-01T12:00:00.000Z" }`
- Sin datos tras 10 s sin lecturas: `{ "flow": null, "timestamp": "2026-01-01T12:00:00.000Z" }`. `timestamp` es el de la última lectura, o `null` si no hubo ninguna desde el arranque.

### Alertas en vivo

URL: `ws://localhost:3000/alerts/live`

Al guardarse una alerta nueva se envía un mensaje con la misma forma que `GET /alerts`. No se envía nada al conectar ni al cerrar o marcar como vista: usar `GET /alerts/unseen`.

`{ "id": 42, "type": "LLAVE_ABIERTA", "is_read": false, "message": "Llave abierta detectada", "start_time": "2026-12-01T12:00:00.000Z", "end_time": null }`

`start_time` es el inicio del episodio, no la hora del aviso.

## Specs

La carpeta `specs/` contiene las especificaciones de las funcionalidades del proyecto.

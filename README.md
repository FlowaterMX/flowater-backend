# Flowater Backend

## Stack

- Node.js
- TypeScript
- Express
- MySQL
- MQTT

## Variables de entorno

Las variables de entorno se explican en el archivo `.env.template`.

## Instalación

```bash
npm install
```

## Scripts

| Script                 | Descripción                                     |
| ---------------------- | ----------------------------------------------- |
| `npm run dev`          | Inicia el servidor en modo desarrollo (watch).  |
| `npm run build`        | Compila el proyecto a `dist/`.                  |
| `npm start`            | Inicia el servidor compilado.                   |
| `npm run type-check`   | Verifica tipos sin generar archivos.            |
| `npm run lint`         | Ejecuta ESLint.                                 |
| `npm run lint:fix`     | Ejecuta ESLint y corrige problemas automáticos. |
| `npm run format`       | Formatea el código con Prettier.                |
| `npm run format:check` | Verifica el formato con Prettier.               |

## Documentación de la API

Fuera de producción (`NODE_ENV !== 'production'`) la documentación está disponible en:

- Swagger UI: `/docs`
- OpenAPI JSON: `/docs.json`

## Flujo en vivo (WebSocket)

URL: `ws://localhost:3000/flow/live`

Mensajes del servidor (JSON). Al conectar se recibe el estado actual.

- Lectura (`flow` en L/min, puede ser `0`): `{ "flow": 5.2, "timestamp": "2026-01-01T12:00:00.000Z" }`
- Sin datos tras 10 s sin lecturas: `{ "flow": null, "timestamp": "2026-01-01T12:00:00.000Z" }`. `timestamp` es el de la última lectura, o `null` si no hubo ninguna desde el arranque.

## Specs

La carpeta `specs/` contiene las especificaciones de las funcionalidades del proyecto.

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

## Specs

La carpeta `specs/` contiene las especificaciones de las funcionalidades del proyecto.

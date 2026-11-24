# SPEC 05 — Documentación de la API con Swagger

> **Status:** Approved
> **Depends on:** Spec 01–04 (endpoints `/consumption/today`, `/per/hour`, `/per/day`, `/per/month`)
> **Date:** 2026-11-24
> **Objective:** El backend sirve en `GET /docs` una UI de Swagger generada con `swagger-jsdoc` + `swagger-ui-express` que documenta los endpoints de `/consumption`, y el OpenAPI crudo en `GET /docs.json`, solo cuando `NODE_ENV !== 'production'`.

## Scope

**In:**

- Añadir dependencias: `swagger-jsdoc` y `swagger-ui-express` (dependencies), `@types/swagger-jsdoc` y `@types/swagger-ui-express` (devDependencies).
- Crear `src/docs/swagger.ts` con la definición base OpenAPI 3.0.3: `info` (título, versión, descripción en español), `servers` (`http://localhost:3000`) y `components.schemas` (`TodayConsumption`, `Consumption`, `Error`). Exporta el spec generado por `swagger-jsdoc`.
- Anotar con bloques `@openapi` en `src/routes/consumption.ts` los 4 endpoints: `/consumption/today` (responde `TodayConsumption`), `/per/hour`, `/per/day` y `/per/month` (responden `Consumption[]`). Cada uno con summary, query params (formato, ejemplo, obligatoriedad), respuestas 200, 400 (excepto `/today`, que no recibe params) y 500 con su schema.
- Montar en `src/index.ts`, antes de las rutas de negocio: `GET /docs` (swagger-ui) y `GET /docs.json` (spec crudo).
- Montar ambas rutas solo si `process.env.NODE_ENV !== 'production'`. En producción responden 404 como cualquier ruta inexistente.
- Resolver el glob de `apis` relativo a `import.meta.dirname` y aceptando `.ts` y `.js`, para que funcione con `tsx` (src) y con `dist` compilado.
- Descripciones, summaries y ejemplos en español.

**Out of scope (for future specs):**

- Documentar `/flow` y `/alerts` (son stubs sin contrato).
- Autenticación o seguridad en la doc (el proyecto no tiene auth).
- Variable `ENABLE_DOCS` u otra config por entorno.
- Protección de `/docs` con contraseña o IP.
- Generar clientes o SDKs a partir del OpenAPI.
- Validar requests/responses contra el OpenAPI en runtime.
- Cambiar el comportamiento de cualquier endpoint existente.
- Múltiples servidores (staging, producción) en `servers`.
- Versionado de la API (`/v1`).
- Tests automatizados (el repo no tiene framework de tests).

## Data model

No se crean tablas, columnas ni tipos TypeScript. Se documentan los existentes de `src/models/consumption.ts` como schemas OpenAPI en `components.schemas`:

```ts
// src/docs/swagger.ts (forma, no código final)
const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: { title: 'Flowater API', version: '1.0.0', description: '...' },
    servers: [{ url: 'http://localhost:3000' }],
    components: {
      schemas: {
        TodayConsumption: { /* liters: integer, percentage: integer */ },
        Consumption: { /* timestamp: string date-time, liters: integer */ },
        Error: { /* error: string */ },
      },
    },
  },
  apis: [/* rutas a src/routes/*.{ts,js} resueltas con import.meta.dirname */],
};
```

Convenciones:

- Los schemas se referencian desde las anotaciones con `$ref: '#/components/schemas/<Nombre>'`.
- `TodayConsumption`: `liters` (integer), `percentage` (integer, puede ser negativo). Ambos requeridos.
- `Consumption`: `timestamp` (string, `format: date-time`, ISO 8601 UTC) y `liters` (integer). Ambos requeridos.
- `Error`: `error` (string), requerido. Es el cuerpo de todas las respuestas 400 y 500.
- Los schemas se mantienen a mano; no se generan desde las interfaces TS. Si cambia `src/models/consumption.ts`, hay que actualizar `swagger.ts`.
- Anotaciones `@openapi` en `src/routes/consumption.ts`, en YAML, un bloque por `router.get`.
- Rutas montadas: `GET /docs` (UI) y `GET /docs.json` (`application/json`).

## Implementation plan

1. Instalar dependencias: `npm i swagger-jsdoc swagger-ui-express` y `npm i -D @types/swagger-jsdoc @types/swagger-ui-express`. Verificación: `npm run type-check` y `npm run lint` pasan.
2. Crear `src/docs/swagger.ts` con la definición base (`info`, `servers`, `components.schemas` con `TodayConsumption`, `Consumption`, `Error`) y `apis` resuelto con `import.meta.dirname` para `src/routes/*.{ts,js}`. Exporta `swaggerSpec`. Todavía no se usa. Verificación: `type-check` y `lint` pasan.
3. Montar en `src/index.ts`, antes de `app.use('/alerts', ...)`, un bloque condicionado a `process.env.NODE_ENV !== 'production'` con `GET /docs.json` (devuelve `swaggerSpec`) y `app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec))`. Verificación: con `npm run dev`, `/docs` abre la UI y `/docs.json` devuelve el spec con los 3 schemas y sin paths. Con `NODE_ENV=production`, ambas responden 404.
4. Anotar `GET /consumption/today` en `src/routes/consumption.ts`: summary, sin params, 200 con `TodayConsumption`, 500 con `Error`. Verificación: aparece en `/docs` y "Try it out" responde igual que la API.
5. Anotar `GET /consumption/per/hour`: params `from` y `to` en formato ISO 8601 (ejemplo `2026-11-18T00:00:00-06:00`), descripción de que el rango es `[from, to)` y `from < to`; 200 con `Consumption[]`, 400 y 500 con `Error`. Verificación: aparece en `/docs` y "Try it out" funciona.
6. Anotar `GET /consumption/per/day` y `GET /consumption/per/month`, cada uno con el formato de sus params y ejemplo, y descripción de que el rango es inclusivo en ambos extremos y `from <= to`:
   - `/per/day`: `from` y `to` en `YYYY-MM-DD` (ejemplo `2026-11-18`).
   - `/per/month`: `from` y `to` en `YYYY-MM` (ejemplo `2026-11`).
   - Ambos: 200 con `Consumption[]`, 400 y 500 con `Error`.
   - Verificación: ambos aparecen en `/docs` y "Try it out" funciona.
7. Verificar el build: `npm run build` y `npm start` (sin `NODE_ENV`) sirven `/docs` con los 4 endpoints desde `dist`. Revisar `npm run format:check`, `lint` y `type-check`.

## Acceptance criteria

- [ ] `npm run type-check`, `npm run lint` y `npm run format:check` pasan sin errores ni warnings nuevos.
- [ ] Con `npm run dev` (sin `NODE_ENV`), `GET /docs` responde 200 y muestra la UI de Swagger.
- [ ] `GET /docs.json` responde 200 con `Content-Type: application/json` y `openapi` igual a `3.0.3`.
- [ ] `/docs.json` contiene exactamente 4 paths: `/consumption/today`, `/consumption/per/hour`, `/consumption/per/day`, `/consumption/per/month`, cada uno con operación `get`.
- [ ] `/docs.json` contiene en `components.schemas` exactamente `TodayConsumption`, `Consumption` y `Error`.
- [ ] `/consumption/today` documenta respuestas 200 (`TodayConsumption`) y 500 (`Error`), y ningún query param.
- [ ] `/per/hour`, `/per/day` y `/per/month` documentan `from` y `to` como query params obligatorios, con formato y ejemplo (`ISO 8601`, `YYYY-MM-DD`, `YYYY-MM` respectivamente).
- [ ] `/per/hour`, `/per/day` y `/per/month` documentan respuestas 200 (`Consumption[]`), 400 (`Error`) y 500 (`Error`).
- [ ] "Try it out" de cada uno de los 4 endpoints desde `/docs` devuelve la misma respuesta que la llamada directa por curl.
- [ ] Con `NODE_ENV=production`, `GET /docs` y `GET /docs.json` responden 404.
- [ ] `npm run build` termina sin errores y `npm start` (sin `NODE_ENV`) sirve `/docs` con los 4 endpoints desde `dist`.
- [ ] Las descripciones, summaries y ejemplos de la doc están en español.
- [ ] `GET /consumption/today`, `/per/hour`, `/per/day` y `/per/month` producen la misma salida que antes de esta spec.
- [ ] `src/controllers/consumption.ts` no tiene cambios en el diff.

## Decisions

- **Sí:** `swagger-jsdoc` + `swagger-ui-express`. Decisión cerrada del usuario antes de la spec.
- **Sí:** UI en `/docs`. Corta y suficiente. **No:** `/api-docs`, solo es convención de tutoriales.
- **Sí:** exponer también `GET /docs.json`. Sirve para importar en Postman o generar clientes, costo mínimo.
- **Sí:** documentar solo `/consumption/*`. **No:** `/flow` y `/alerts`, son stubs sin contrato; documentarlos congelaría algo no diseñado.
- **Sí:** anotaciones `@openapi` en `src/routes/*.ts`, junto a cada `router.get`. Ruta y contrato quedan juntos y los controllers no se llenan de YAML. **No:** en controllers (mezcla lógica y doc). **No:** archivos `.yml` aparte (se desincronizan de las rutas).
- **Sí:** definición base y schemas en `src/docs/swagger.ts`. Un solo lugar para `info`, `servers` y `components`.
- **Sí:** schemas escritos a mano. **No:** generarlos desde las interfaces TS; requiere tooling extra (p. ej. `typescript-json-schema`) y no vale la pena con 3 schemas.
- **Sí:** montar `/docs` y `/docs.json` solo si `NODE_ENV !== 'production'`. Evita exponer la doc en producción sin añadir variables nuevas. **No:** siempre activa. **No:** `ENABLE_DOCS`, es más config de la necesaria. Consecuencia: `npm start` no define `NODE_ENV`, así que la doc queda activa hasta que producción lo defina.
- **Sí:** OpenAPI 3.0.3. Mejor soporte en `swagger-ui-express` y `swagger-jsdoc`. **No:** 3.1, soporte menos maduro.
- **Sí:** glob de `apis` con `import.meta.dirname` y `*.{ts,js}`. Funciona igual con `tsx` (src) y con `dist`. **No:** ruta relativa al cwd, se rompe según desde dónde se lance el proceso.
- **Sí:** `servers` con solo `http://localhost:3000`. No hay otros entornos definidos.
- **Sí:** descripciones en español, como specs y mensajes `{ error }`.
- **Sí:** sin cambios en `src/controllers/consumption.ts`. La doc no debe alterar la lógica.
- **Sí:** definición completa con aclaración por preguntas, sin saltar la fase 2.

## Risks

| Risk                                                                                                                                       | Mitigation                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| La doc se desincroniza del código: cambia un endpoint o `src/models/consumption.ts` y nadie actualiza las anotaciones o `swagger.ts`.     | Schemas y anotaciones a mano son decisión explícita. Specs futuras que cambien un endpoint deben tocar su `@openapi`. |
| `npm start` no define `NODE_ENV`, así que en producción la doc queda expuesta si no se define `NODE_ENV=production`.                       | Documentar en el paso 7 que se requiere `NODE_ENV=production` en el despliegue. Cambiar el script queda fuera.        |
| El glob de `apis` no encuentra archivos en `dist` (`.js`) o en `src` (`.ts`) y `/docs.json` sale sin paths, sin error visible.             | Glob con `import.meta.dirname` y `*.{ts,js}`. Criterios de aceptación verifican los 4 paths en dev y en `dist`.       |
| `tsc` elimina los comentarios `/** @openapi */` del build y `dist` no tiene anotaciones.                                                   | `removeComments` no está activo en el tsconfig actual. El paso 7 y su criterio lo verifican con `npm run build`.      |
| YAML mal indentado en un bloque `@openapi` hace que `swagger-jsdoc` falle o ignore la operación.                                           | Verificar `/docs.json` y la UI tras cada paso de anotación (4 a 6).                                                   |
| Los ejemplos de la doc caducan o no coinciden con el comportamiento real (p. ej. `to` exclusivo en `/per/hour`, inclusivo en day/month).  | Cada anotación describe explícitamente la semántica del rango. "Try it out" contrasta doc y respuesta real.           |

## What is **not** in this spec

- Documentar `/flow` y `/alerts`.
- Autenticación o seguridad en la doc.
- Variable `ENABLE_DOCS` u otra config por entorno.
- Protección de `/docs` con contraseña o IP.
- Generar clientes o SDKs a partir del OpenAPI.
- Validar requests/responses contra el OpenAPI en runtime.
- Cambiar el comportamiento de cualquier endpoint existente.
- Múltiples servidores en `servers`.
- Versionado de la API.
- Tests automatizados.

Cada uno de esos puntos, si se hace, va en su propio spec.

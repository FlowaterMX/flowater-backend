import path from 'node:path';
import swaggerJsdoc from 'swagger-jsdoc';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Flowater API',
      version: '1.0.0',
      description: 'API para consultar el consumo de agua medido por Flowater.',
    },
    servers: [{ url: 'http://localhost:3000' }],
    components: {
      schemas: {
        TodayConsumption: {
          type: 'object',
          required: ['liters', 'percentage'],
          properties: {
            liters: {
              type: 'integer',
              description: 'Litros consumidos hoy.',
              example: 120,
            },
            percentage: {
              type: 'integer',
              description: 'Porcentaje de consumo; puede ser negativo.',
              example: 15,
            },
          },
        },
        TodayFlow: {
          type: 'object',
          required: ['l_min', 'percentage'],
          properties: {
            l_min: {
              type: 'number',
              description:
                'Flujo promedio de hoy en L/min (ponderado por tiempo, solo intervalos con flujo > 0), con 2 decimales.',
              example: 3.45,
            },
            percentage: {
              type: 'integer',
              description:
                'Variación porcentual del flujo promedio respecto a ayer completo; puede ser negativo. 0 si ayer no tuvo flujo.',
              example: -12,
            },
          },
        },
        LastHourFlowBucket: {
          type: 'object',
          required: ['time', 'l_min'],
          properties: {
            time: {
              type: 'string',
              format: 'date-time',
              description: 'Inicio del bucket de 5 min, en ISO 8601 UTC.',
              example: '2026-11-25T14:25:00.000Z',
            },
            l_min: {
              type: 'number',
              description:
                'Flujo promedio del bucket en L/min (ponderado por tiempo, solo intervalos con flujo > 0), con 2 decimales. 0 si no hay intervalos con flujo > 0.',
              example: 2.57,
            },
          },
        },
        Consumption: {
          type: 'object',
          required: ['timestamp', 'liters'],
          properties: {
            timestamp: {
              type: 'string',
              format: 'date-time',
              description: 'Inicio del intervalo, en ISO 8601 UTC.',
              example: '2026-11-18T06:00:00.000Z',
            },
            liters: {
              type: 'integer',
              description: 'Litros consumidos en el intervalo.',
              example: 42,
            },
          },
        },
        Alert: {
          type: 'object',
          required: ['id', 'type', 'is_read', 'message', 'start_time', 'end_time'],
          properties: {
            id: {
              type: 'integer',
              description: 'Identificador de la alerta.',
              example: 1,
            },
            type: {
              type: 'string',
              enum: ['LLAVE_ABIERTA', 'FUGA'],
              description: 'Tipo de alerta.',
              example: 'FUGA',
            },
            is_read: {
              type: 'boolean',
              description: 'Indica si la alerta ya fue leída.',
              example: false,
            },
            message: {
              type: 'string',
              description: 'Mensaje de la alerta.',
              example: 'Posible fuga de agua detectada',
            },
            start_time: {
              type: 'string',
              format: 'date-time',
              description: 'Inicio de la alerta, en ISO 8601 UTC.',
              example: '2026-11-29T14:25:00.000Z',
            },
            end_time: {
              type: 'string',
              format: 'date-time',
              nullable: true,
              description: 'Fin de la alerta, en ISO 8601 UTC. null si sigue abierta.',
              example: '2026-11-29T14:40:00.000Z',
            },
          },
        },
        Error: {
          type: 'object',
          required: ['error'],
          properties: {
            error: {
              type: 'string',
              description: 'Mensaje de error.',
              example: 'Parámetros inválidos',
            },
          },
        },
      },
    },
  },
  apis: [path.join(import.meta.dirname, '../routes/*.{ts,js}')],
};

export const swaggerSpec = swaggerJsdoc(options);

import express from 'express';

import { getToday, getLastHour } from '../controllers/flow.js';

const router = express.Router();

/**
 * @openapi
 * /flow/today:
 *   get:
 *     summary: Flujo promedio de hoy
 *     description: >
 *       Devuelve el flujo promedio de hoy en L/min (ponderado por tiempo, solo intervalos
 *       con flujo > 0) y su variación porcentual respecto al promedio de ayer completo.
 *     responses:
 *       200:
 *         description: Flujo promedio de hoy.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TodayFlow'
 *       500:
 *         description: Error interno del servidor.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/today', getToday);

/**
 * @openapi
 * /flow/last-hour:
 *   get:
 *     summary: Flujo de la última hora en buckets de 5 minutos
 *     description: >
 *       Devuelve 12 buckets de 5 minutos alineados al reloj (el más antiguo primero), incluido
 *       el bucket en curso, que es parcial. Cada `l_min` es el flujo promedio del bucket en
 *       L/min (ponderado por tiempo, solo intervalos con flujo > 0); 0 si no hubo ninguno.
 *     responses:
 *       200:
 *         description: Flujo promedio por bucket de 5 minutos.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               minItems: 12
 *               maxItems: 12
 *               items:
 *                 $ref: '#/components/schemas/LastHourFlowBucket'
 *       500:
 *         description: Error interno del servidor.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/last-hour', getLastHour);

export default router;

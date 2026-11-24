import express from 'express';

import { getToday, getPerHour, getPerDay, getPerMonth } from '../controllers/consumption.js';

const router = express.Router();

/**
 * @openapi
 * /consumption/today:
 *   get:
 *     summary: Consumo de hoy
 *     description: Devuelve los litros consumidos hoy y el porcentaje de consumo.
 *     responses:
 *       200:
 *         description: Consumo de hoy.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/TodayConsumption'
 *       500:
 *         description: Error interno del servidor.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/today', getToday);
router.get('/per/hour', getPerHour);
router.get('/per/day', getPerDay);
router.get('/per/month', getPerMonth);

export default router;

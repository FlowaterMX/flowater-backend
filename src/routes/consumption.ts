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
/**
 * @openapi
 * /consumption/per/hour:
 *   get:
 *     summary: Consumo por hora
 *     description: >
 *       Devuelve el consumo agrupado por hora en el rango [from, to):
 *       `from` es inclusivo y `to` es exclusivo. Debe cumplirse `from < to`.
 *     parameters:
 *       - in: query
 *         name: from
 *         required: true
 *         description: Inicio del rango (inclusivo), en ISO 8601 con zona horaria.
 *         schema:
 *           type: string
 *           format: date-time
 *           example: '2026-11-18T00:00:00-06:00'
 *       - in: query
 *         name: to
 *         required: true
 *         description: Fin del rango (exclusivo), en ISO 8601 con zona horaria.
 *         schema:
 *           type: string
 *           format: date-time
 *           example: '2026-11-19T00:00:00-06:00'
 *     responses:
 *       200:
 *         description: Consumo por hora dentro del rango.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Consumption'
 *       400:
 *         description: Parámetros inválidos o ausentes.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Error interno del servidor.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/per/hour', getPerHour);
router.get('/per/day', getPerDay);
router.get('/per/month', getPerMonth);

export default router;

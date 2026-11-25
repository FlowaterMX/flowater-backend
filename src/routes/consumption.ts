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
/**
 * @openapi
 * /consumption/per/day:
 *   get:
 *     summary: Consumo por día
 *     description: >
 *       Devuelve el consumo agrupado por día en el rango [from, to]:
 *       ambos extremos son inclusivos. Debe cumplirse `from <= to`.
 *     parameters:
 *       - in: query
 *         name: from
 *         required: true
 *         description: Primer día del rango (inclusivo), en formato YYYY-MM-DD.
 *         schema:
 *           type: string
 *           example: '2026-11-18'
 *       - in: query
 *         name: to
 *         required: true
 *         description: Último día del rango (inclusivo), en formato YYYY-MM-DD.
 *         schema:
 *           type: string
 *           example: '2026-11-20'
 *     responses:
 *       200:
 *         description: Consumo por día dentro del rango.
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
router.get('/per/day', getPerDay);
/**
 * @openapi
 * /consumption/per/month:
 *   get:
 *     summary: Consumo por mes
 *     description: >
 *       Devuelve el consumo agrupado por mes en el rango [from, to]:
 *       ambos extremos son inclusivos. Debe cumplirse `from <= to`.
 *     parameters:
 *       - in: query
 *         name: from
 *         required: true
 *         description: Primer mes del rango (inclusivo), en formato YYYY-MM.
 *         schema:
 *           type: string
 *           example: '2026-09'
 *       - in: query
 *         name: to
 *         required: true
 *         description: Último mes del rango (inclusivo), en formato YYYY-MM.
 *         schema:
 *           type: string
 *           example: '2026-11'
 *     responses:
 *       200:
 *         description: Consumo por mes dentro del rango.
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
router.get('/per/month', getPerMonth);

export default router;

import express from 'express';

import { getAlerts, getUnseenAlerts, markAlertAsSeen } from '../controllers/alert.js';

const router = express.Router();

/**
 * @openapi
 * /alerts:
 *   get:
 *     summary: Listado de alertas
 *     description: Todas las alertas guardadas, de la más reciente a la más antigua.
 *     tags: [Alerts]
 *     responses:
 *       200:
 *         description: Alertas ordenadas por start_time e id descendentes.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Alert'
 *       500:
 *         description: Error al consultar las alertas.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/', getAlerts);

/**
 * @openapi
 * /alerts/unseen:
 *   get:
 *     summary: Listado de alertas no vistas
 *     description: Alertas con is_read en false, de la más reciente a la más antigua.
 *     tags: [Alerts]
 *     responses:
 *       200:
 *         description: Alertas no vistas ordenadas por start_time e id descendentes.
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Alert'
 *       500:
 *         description: Error al consultar las alertas no vistas.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/unseen', getUnseenAlerts);

router.patch('/:id', markAlertAsSeen);

export default router;

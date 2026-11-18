import express from 'express';

import { getToday, getPerHour, getPerWeek, getPerMonth } from '../controllers/consumption.js';

const router = express.Router();

router.get('/today', getToday);
router.get('/per/hour', getPerHour);
router.get('/per/week', getPerWeek);
router.get('/per/month', getPerMonth);

export default router;

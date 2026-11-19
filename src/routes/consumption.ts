import express from 'express';

import { getToday, getPerHour, getPerDay, getPerMonth } from '../controllers/consumption.js';

const router = express.Router();

router.get('/today', getToday);
router.get('/per/hour', getPerHour);
router.get('/per/day', getPerDay);
router.get('/per/month', getPerMonth);

export default router;

import express from 'express';

import { getToday, getLastHour } from '../controllers/flow.js';

const router = express.Router();

router.get('/today', getToday);
router.get('/last-hour', getLastHour);

export default router;

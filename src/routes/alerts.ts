import express from 'express';

import { getAlerts } from '../controllers/alert.js';

const router = express.Router();

router.get('/', getAlerts);

router.get('/unseen', () => {});

router.patch('/:id', () => {});

export default router;

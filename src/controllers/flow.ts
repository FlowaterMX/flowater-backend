import type { Request, Response } from 'express';

import { getAverageFlowBetween } from '../helpers/flow/get-average-flow-between.js';
import type { TodayFlow } from '../models/flow.js';

export const getToday = async (_req: Request, res: Response<TodayFlow | { error: string }>) => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);

  try {
    const todayAverage = await getAverageFlowBetween(startOfToday, now);
    const yesterdayAverage = await getAverageFlowBetween(startOfYesterday, startOfToday);

    const percentage =
      yesterdayAverage === 0 ? 0 : ((todayAverage - yesterdayAverage) / yesterdayAverage) * 100;

    res.json({ l_min: Math.round(todayAverage * 100) / 100, percentage: Math.round(percentage) });
  } catch (error) {
    console.error('Error al obtener los datos de flujo de hoy:', error);
    res.status(500).json({ error: 'Error al obtener los datos de flujo de hoy' });
  }
};

export const getLastHour = () => {};

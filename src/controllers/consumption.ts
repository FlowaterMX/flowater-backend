import type { Request, Response } from 'express';

import { getLitersBetween } from '../helpers/get-liters-between.js';
import type { TodayConsumption } from '../models/consumption.js';

export const getToday = async (
  _req: Request,
  res: Response<TodayConsumption | { error: string }>,
) => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);

  try {
    const todayLiters = await getLitersBetween(startOfToday, now);
    const yesterdayLiters = await getLitersBetween(startOfYesterday, startOfToday);

    const percentage =
      yesterdayLiters === 0 ? 0 : ((todayLiters - yesterdayLiters) / yesterdayLiters) * 100;

    res.json({ liters: Math.round(todayLiters), percentage: Math.round(percentage) });
  } catch (error) {
    console.error('Error al obtener los datos de consumo de hoy:', error);
    res.status(500).json({ error: 'Error al obtener los datos de consumo de hoy' });
  }
};
export const getPerHour = () => {};
export const getPerWeek = () => {};
export const getPerMonth = () => {};

import type { Request, Response } from 'express';

import { getLitersBetween } from '../helpers/get-liters-between.js';
import { hourBucketStart } from '../helpers/bucket-starts.js';
import { getLitersPerBucketBetween } from '../helpers/get-liters-per-bucket-between.js';
import type { Consumption, TodayConsumption } from '../models/consumption.js';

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

export const getPerHour = async (
  req: Request,
  res: Response<Consumption[] | { error: string }>,
) => {
  const { from, to } = req.query;

  if (typeof from !== 'string' || typeof to !== 'string') {
    res.status(400).json({ error: 'Los parámetros from y to son obligatorios' });
    return;
  }

  const fromDate = new Date(from);
  const toDate = new Date(to);

  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    res.status(400).json({ error: 'from y to deben ser fechas ISO 8601 válidas' });
    return;
  }

  if (fromDate.getTime() >= toDate.getTime()) {
    res.status(400).json({ error: 'from debe ser anterior a to' });
    return;
  }

  try {
    const hourly = await getLitersPerBucketBetween(
      fromDate,
      toDate,
      hourBucketStart(fromDate),
    );
    res.json(hourly);
  } catch (error) {
    console.error('Error al obtener el consumo por hora:', error);
    res.status(500).json({ error: 'Error al obtener el consumo por hora' });
  }
};

export const getPerDay = () => {};
export const getPerMonth = () => {};

import type { Request, Response } from 'express';

import { getLitersBetween } from '../helpers/consumption/get-liters-between.js';
import {
  dayBucketStart,
  hourBucketStart,
  monthBucketStart,
} from '../helpers/consumption/bucket-starts.js';
import { getLitersPerBucketBetween } from '../helpers/consumption/get-liters-per-bucket-between.js';
import { parseLocalDate, parseLocalMonth } from '../helpers/consumption/parse-local-period.js';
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
    const hourly = await getLitersPerBucketBetween(fromDate, toDate, hourBucketStart(fromDate));
    res.json(hourly);
  } catch (error) {
    console.error('Error al obtener el consumo por hora:', error);
    res.status(500).json({ error: 'Error al obtener el consumo por hora' });
  }
};

export const getPerDay = async (req: Request, res: Response<Consumption[] | { error: string }>) => {
  const { from, to } = req.query;

  if (typeof from !== 'string' || typeof to !== 'string') {
    res.status(400).json({ error: 'Los parámetros from y to son obligatorios' });
    return;
  }

  const fromDate = parseLocalDate(from);
  const toDate = parseLocalDate(to);

  if (fromDate === null || toDate === null) {
    res
      .status(400)
      .json({ error: 'from y to deben tener formato YYYY-MM-DD y ser fechas válidas' });
    return;
  }

  if (fromDate.getTime() > toDate.getTime()) {
    res.status(400).json({ error: 'from debe ser anterior o igual a to' });
    return;
  }

  const end = new Date(toDate.getFullYear(), toDate.getMonth(), toDate.getDate() + 1);

  try {
    const daily = await getLitersPerBucketBetween(fromDate, end, dayBucketStart(fromDate));
    res.json(daily);
  } catch (error) {
    console.error('Error al obtener el consumo por día:', error);
    res.status(500).json({ error: 'Error al obtener el consumo por día' });
  }
};

export const getPerMonth = async (
  req: Request,
  res: Response<Consumption[] | { error: string }>,
) => {
  const { from, to } = req.query;

  if (typeof from !== 'string' || typeof to !== 'string') {
    res.status(400).json({ error: 'Los parámetros from y to son obligatorios' });
    return;
  }

  const fromDate = parseLocalMonth(from);
  const toDate = parseLocalMonth(to);

  if (fromDate === null || toDate === null) {
    res.status(400).json({ error: 'from y to deben tener formato YYYY-MM y ser meses válidos' });
    return;
  }

  if (fromDate.getTime() > toDate.getTime()) {
    res.status(400).json({ error: 'from debe ser anterior o igual a to' });
    return;
  }

  const end = new Date(toDate.getFullYear(), toDate.getMonth() + 1, 1);

  try {
    const monthly = await getLitersPerBucketBetween(fromDate, end, monthBucketStart(fromDate));
    res.json(monthly);
  } catch (error) {
    console.error('Error al obtener el consumo por mes:', error);
    res.status(500).json({ error: 'Error al obtener el consumo por mes' });
  }
};

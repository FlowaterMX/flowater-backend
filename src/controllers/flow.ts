import type { Request, Response } from 'express';

import { FLOW_BUCKET_COUNT, FLOW_BUCKET_MINUTES } from '../constants.js';
import { minuteBucketStart } from '../helpers/consumption/bucket-starts.js';
import { getAverageFlowBetween } from '../helpers/flow/get-average-flow-between.js';
import { getFlowPerBucketBetween } from '../helpers/flow/get-flow-per-bucket-between.js';
import type { LastHourFlowBucket, TodayFlow } from '../models/flow.js';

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

export const getLastHour = async (
  _req: Request,
  res: Response<LastHourFlowBucket[] | { error: string }>,
) => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const h = now.getHours();
  const floor5 = now.getMinutes() - (now.getMinutes() % FLOW_BUCKET_MINUTES);
  const from = new Date(y, m, d, h, floor5 - (FLOW_BUCKET_COUNT - 1) * FLOW_BUCKET_MINUTES);
  const end = new Date(y, m, d, h, floor5 + FLOW_BUCKET_MINUTES);

  try {
    const buckets = await getFlowPerBucketBetween(
      from,
      end,
      minuteBucketStart(from, FLOW_BUCKET_MINUTES),
    );
    res.json(buckets);
  } catch (error) {
    console.error('Error al obtener los datos de flujo de la última hora:', error);
    res.status(500).json({ error: 'Error al obtener los datos de flujo de la última hora' });
  }
};

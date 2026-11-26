import type { ReadingRow } from '../../models/reading.js';
import { calculateFlowTime } from './calculate-flow-time.js';
import pool from '../config/mysql-config.js';

export const getAverageFlowBetween = async (start: Date, end: Date): Promise<number> => {
  const [previousRows] = await pool.query<ReadingRow[]>(
    'SELECT * FROM reading WHERE timestamp < ? ORDER BY timestamp DESC LIMIT 1',
    [start],
  );
  const [rows] = await pool.query<ReadingRow[]>(
    'SELECT * FROM reading WHERE timestamp >= ? AND timestamp < ? ORDER BY timestamp ASC',
    [start, end],
  );

  const { liters, minutes } = calculateFlowTime(rows, previousRows[0] ?? null);
  return minutes === 0 ? 0 : liters / minutes; // L/min sin redondear
};

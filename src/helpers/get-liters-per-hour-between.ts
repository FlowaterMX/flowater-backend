import type { HourlyConsumption } from '../models/consumption.js';
import type { ReadingRow } from '../models/reading.js';
import { calculateLitersPerHour } from './calculate-liters-per-hour.js';
import pool from './mysql-config.js';

export const getLitersPerHourBetween = async (
  from: Date,
  to: Date,
): Promise<HourlyConsumption[]> => {
  const [previousRows] = await pool.query<ReadingRow[]>(
    'SELECT * FROM reading WHERE timestamp < ? ORDER BY timestamp DESC LIMIT 1',
    [from],
  );
  const [rows] = await pool.query<ReadingRow[]>(
    'SELECT * FROM reading WHERE timestamp >= ? AND timestamp < ? ORDER BY timestamp ASC',
    [from, to],
  );

  return calculateLitersPerHour(rows, previousRows[0] ?? null, from, to);
};

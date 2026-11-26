import type { ReadingRow } from '../../models/reading.js';
import { calculateLiters } from './calculate-liters.js';
import pool from '../config/mysql-config.js';

export const getLitersBetween = async (start: Date, end: Date): Promise<number> => {
  const [previousRows] = await pool.query<ReadingRow[]>(
    'SELECT * FROM reading WHERE timestamp < ? ORDER BY timestamp DESC LIMIT 1',
    [start],
  );
  const [rows] = await pool.query<ReadingRow[]>(
    'SELECT * FROM reading WHERE timestamp >= ? AND timestamp < ? ORDER BY timestamp ASC',
    [start, end],
  );

  return calculateLiters(rows, previousRows[0] ?? null);
};

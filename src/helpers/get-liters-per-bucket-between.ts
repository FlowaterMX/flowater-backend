import type { Consumption } from '../models/consumption.js';
import type { ReadingRow } from '../models/reading.js';
import { calculateLitersPerBucket } from './calculate-liters-per-bucket.js';
import pool from './mysql-config.js';

export const getLitersPerBucketBetween = async (
  from: Date,
  to: Date,
  bucketStart: (i: number) => Date,
): Promise<Consumption[]> => {
  const [previousRows] = await pool.query<ReadingRow[]>(
    'SELECT * FROM reading WHERE timestamp < ? ORDER BY timestamp DESC LIMIT 1',
    [from],
  );
  const [rows] = await pool.query<ReadingRow[]>(
    'SELECT * FROM reading WHERE timestamp >= ? AND timestamp < ? ORDER BY timestamp ASC',
    [from, to],
  );

  return calculateLitersPerBucket(
    rows,
    previousRows[0] ?? null,
    to,
    bucketStart,
  );
};

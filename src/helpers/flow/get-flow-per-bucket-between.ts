import type { LastHourFlowBucket } from '../../models/flow.js';
import type { ReadingRow } from '../../models/reading.js';
import { calculateFlowPerBucket } from './calculate-flow-per-bucket.js';
import pool from '../config/mysql-config.js';

export const getFlowPerBucketBetween = async (
  from: Date,
  to: Date,
  bucketStart: (i: number) => Date,
): Promise<LastHourFlowBucket[]> => {
  const [previousRows] = await pool.query<ReadingRow[]>(
    'SELECT * FROM reading WHERE timestamp < ? ORDER BY timestamp DESC LIMIT 1',
    [from],
  );
  const [rows] = await pool.query<ReadingRow[]>(
    'SELECT * FROM reading WHERE timestamp >= ? AND timestamp < ? ORDER BY timestamp ASC',
    [from, to],
  );

  return calculateFlowPerBucket(rows, previousRows[0] ?? null, to, bucketStart);
};

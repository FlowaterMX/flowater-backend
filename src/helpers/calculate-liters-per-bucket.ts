import type { Consumption } from '../models/consumption.js';
import type { Reading } from '../models/reading.js';
import { calculateLiters } from './calculate-liters.js';

export const calculateLitersPerBucket = (
  rows: Reading[],
  previous: Reading | null,
  to: Date,
  bucketStart: (i: number) => Date,
): Consumption[] => {
  const result: Consumption[] = [];
  let lastSeen = previous;
  let cursor = 0;

  for (let i = 0; ; i++) {
    const start = bucketStart(i);
    if (start.getTime() >= to.getTime()) break;
    const end = bucketStart(i + 1);

    const bucketRows: Reading[] = [];
    while (
      cursor < rows.length &&
      new Date(rows[cursor].timestamp).getTime() < end.getTime()
    ) {
      bucketRows.push(rows[cursor]);
      cursor++;
    }

    const liters = Math.round(calculateLiters(bucketRows, lastSeen));
    result.push({ timestamp: start, liters });

    if (bucketRows.length > 0) lastSeen = bucketRows[bucketRows.length - 1];
  }

  return result;
};

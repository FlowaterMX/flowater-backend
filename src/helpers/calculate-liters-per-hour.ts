import type { HourlyConsumption } from '../models/consumption.js';
import type { Reading } from '../models/reading.js';
import { calculateLiters } from './calculate-liters.js';

export const calculateLitersPerHour = (
  rows: Reading[],
  previous: Reading | null,
  from: Date,
  to: Date,
): HourlyConsumption[] => {
  const year = from.getFullYear();
  const month = from.getMonth();
  const day = from.getDate();
  const hour = from.getHours();

  const result: HourlyConsumption[] = [];
  let lastSeen = previous;
  let cursor = 0;

  // Buckets de hora de reloj local; new Date(y, m, d, h + i) respeta DST
  for (let i = 0; ; i++) {
    const bucketStart = new Date(year, month, day, hour + i);
    if (bucketStart.getTime() >= to.getTime()) break;
    const bucketEnd = new Date(year, month, day, hour + i + 1);

    const bucketRows: Reading[] = [];
    while (
      cursor < rows.length &&
      new Date(rows[cursor].timestamp).getTime() < bucketEnd.getTime()
    ) {
      bucketRows.push(rows[cursor]);
      cursor++;
    }

    const liters = Math.round(calculateLiters(bucketRows, lastSeen));
    result.push({ hour: bucketStart.toISOString(), liters });

    if (bucketRows.length > 0) lastSeen = bucketRows[bucketRows.length - 1];
  }

  return result;
};

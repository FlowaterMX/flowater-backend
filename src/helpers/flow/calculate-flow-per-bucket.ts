import type { LastHourFlowBucket } from '../../models/flow.js';
import type { Reading } from '../../models/reading.js';
import { calculateFlowTime } from './calculate-flow-time.js';

export const calculateFlowPerBucket = (
  rows: Reading[],
  previous: Reading | null,
  to: Date,
  bucketStart: (i: number) => Date,
): LastHourFlowBucket[] => {
  const result: LastHourFlowBucket[] = [];
  let lastSeen = previous;
  let cursor = 0;
  let i = 0;
  let start = bucketStart(i);

  while (start.getTime() < to.getTime()) {
    const end = bucketStart(i + 1);

    const bucketRows: Reading[] = [];
    while (cursor < rows.length && new Date(rows[cursor].timestamp).getTime() < end.getTime()) {
      bucketRows.push(rows[cursor]);
      cursor++;
    }

    const { liters, minutes } = calculateFlowTime(bucketRows, lastSeen);
    const l_min = minutes === 0 ? 0 : Math.round((liters / minutes) * 100) / 100;
    result.push({ time: start, l_min });

    if (bucketRows.length > 0) lastSeen = bucketRows[bucketRows.length - 1];

    i++;
    start = end;
  }

  return result;
};

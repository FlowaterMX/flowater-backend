import { MAX_DELTA_S } from '../../constants.js';
import type { Reading } from '../../models/reading.js';
import { getEffectiveFlow } from './get-effective-flow.js';

export const calculateFlowTime = (
  rows: Reading[],
  previous: Reading | null,
): { liters: number; minutes: number } => {
  let liters = 0;
  let minutes = 0;
  let prev = previous;

  for (const row of rows) {
    if (prev) {
      const deltaS =
        (new Date(row.timestamp).getTime() - new Date(prev.timestamp).getTime()) / 1000;
      const flow = getEffectiveFlow(row);
      if (deltaS <= MAX_DELTA_S && flow > 0) {
        liters += (flow * deltaS) / 60; // L/min · s → L
        minutes += deltaS / 60;
      }
    }
    prev = row;
  }

  return { liters, minutes };
};

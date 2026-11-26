import { MAX_DELTA_S } from '../../constants.js';
import type { Reading } from '../../models/reading.js';
import { getEffectiveFlow } from '../flow/get-effective-flow.js';

export const calculateLiters = (rows: Reading[], previous: Reading | null): number => {
  let liters = 0;
  let prev = previous;

  for (const row of rows) {
    if (prev) {
      const deltaS =
        (new Date(row.timestamp).getTime() - new Date(prev.timestamp).getTime()) / 1000;
      if (deltaS <= MAX_DELTA_S) {
        liters += (getEffectiveFlow(row) * deltaS) / 60; // L/min · s → L
      }
    }
    prev = row;
  }

  return liters;
};

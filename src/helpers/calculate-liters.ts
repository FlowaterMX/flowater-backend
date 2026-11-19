import type { Reading } from '../models/reading.js';

const MEDIUM_FLOW_MIN_L_MIN = 1; // mínimo fiable del YF-S201
const MAX_DELTA_S = 7; // sobre este Δt el intervalo se descarta (aporta 0 L)

export const calculateLiters = (rows: Reading[], previous: Reading | null): number => {
  let liters = 0;
  let prev = previous;

  for (const row of rows) {
    if (prev) {
      const deltaS =
        (new Date(row.timestamp).getTime() - new Date(prev.timestamp).getTime()) / 1000;
      if (deltaS <= MAX_DELTA_S) {
        const flow = row.medium_flow >= MEDIUM_FLOW_MIN_L_MIN ? row.medium_flow : row.light_flow;
        liters += (flow * deltaS) / 60; // L/min · s → L
      }
    }
    prev = row;
  }

  return liters;
};

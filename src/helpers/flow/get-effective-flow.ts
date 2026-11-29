import { MEDIUM_FLOW_MIN_L_MIN } from '../../constants.js';
import type { Reading } from '../../models/reading.js';

export const getEffectiveFlow = (row: Pick<Reading, 'light_flow' | 'medium_flow'>): number =>
  row.medium_flow >= MEDIUM_FLOW_MIN_L_MIN ? row.medium_flow : row.light_flow;

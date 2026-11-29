import { MAX_DELTA_S } from '../../constants.js';
import type { AlertEpisode, AlertRule } from '../../models/alert.js';
import type { Reading } from '../../models/reading.js';
import { getEffectiveFlow } from '../flow/get-effective-flow.js';

export type AlertAction = { type: 'create'; start_time: Date } | { type: 'close'; end_time: Date };

export type FlowReading = Pick<Reading, 'timestamp' | 'light_flow' | 'medium_flow'>;

const secondsBetween = (from: Date, to: Date): number => (to.getTime() - from.getTime()) / 1000;

// Un episodio sin alerta se cierra sin escribir nada
const closeAction = (episode: AlertEpisode, end_time: Date): AlertAction | null =>
  episode.alerted ? { type: 'close', end_time } : null;

export const detectEpisode = (
  rule: AlertRule,
  episode: AlertEpisode | null,
  reading: FlowReading,
): { episode: AlertEpisode | null; action: AlertAction | null } => {
  const { timestamp } = reading;
  const inRange = rule.isInRange(getEffectiveFlow(reading));
  let current = episode;
  let action: AlertAction | null = null;

  // Hueco: se cierra el episodio y la lectura se evalúa desde cero
  if (current && secondsBetween(current.last_reading_at, timestamp) > MAX_DELTA_S) {
    action = closeAction(current, current.first_out_at ?? current.last_reading_at);
    current = null;
  }

  if (!current) {
    return {
      episode: inRange
        ? {
            start_time: timestamp,
            last_reading_at: timestamp,
            out_count: 0,
            first_out_at: null,
            alerted: false,
          }
        : null,
      action,
    };
  }

  if (!inRange) {
    const out_count = current.out_count + 1;
    const first_out_at = current.first_out_at ?? timestamp;

    if (out_count >= rule.closeOutReadings) {
      return { episode: null, action: closeAction(current, first_out_at) };
    }

    return {
      episode: { ...current, last_reading_at: timestamp, out_count, first_out_at },
      action: null,
    };
  }

  const shouldAlert =
    !current.alerted && secondsBetween(current.start_time, timestamp) >= rule.alertAfterS;

  return {
    episode: {
      ...current,
      last_reading_at: timestamp,
      out_count: 0,
      first_out_at: null,
      alerted: current.alerted || shouldAlert,
    },
    action: shouldAlert ? { type: 'create', start_time: current.start_time } : null,
  };
};

import {
  MAX_DELTA_S,
  TAP_CLOSE_LOW_READINGS,
  TAP_OPEN_ALERT_AFTER_S,
  TAP_OPEN_MIN_L_MIN,
} from '../../constants.js';
import type { TapEpisode } from '../../models/alert.js';
import type { Reading } from '../../models/reading.js';
import { getEffectiveFlow } from '../flow/get-effective-flow.js';

export type TapAction = { type: 'create'; start_time: Date } | { type: 'close'; end_time: Date };

export interface TapDetection {
  episode: TapEpisode | null;
  action: TapAction | null;
}

export type TapReading = Pick<Reading, 'timestamp' | 'light_flow' | 'medium_flow'>;

const secondsBetween = (from: Date, to: Date): number => (to.getTime() - from.getTime()) / 1000;

// Un episodio sin alerta se cierra sin escribir nada
const closeAction = (episode: TapEpisode, end_time: Date): TapAction | null =>
  episode.alerted ? { type: 'close', end_time } : null;

export const detectOpenTap = (episode: TapEpisode | null, reading: TapReading): TapDetection => {
  const { timestamp } = reading;
  const isOpen = getEffectiveFlow(reading) >= TAP_OPEN_MIN_L_MIN;
  let current = episode;
  let action: TapAction | null = null;

  // Hueco: se cierra el episodio y la lectura se evalúa desde cero
  if (current && secondsBetween(current.last_reading_at, timestamp) > MAX_DELTA_S) {
    action = closeAction(current, current.first_low_at ?? current.last_reading_at);
    current = null;
  }

  if (!current) {
    return {
      episode: isOpen
        ? {
            start_time: timestamp,
            last_reading_at: timestamp,
            low_count: 0,
            first_low_at: null,
            alerted: false,
          }
        : null,
      action,
    };
  }

  if (!isOpen) {
    const low_count = current.low_count + 1;
    const first_low_at = current.first_low_at ?? timestamp;

    if (low_count >= TAP_CLOSE_LOW_READINGS) {
      return { episode: null, action: closeAction(current, first_low_at) };
    }

    return {
      episode: { ...current, last_reading_at: timestamp, low_count, first_low_at },
      action: null,
    };
  }

  const shouldAlert =
    !current.alerted && secondsBetween(current.start_time, timestamp) >= TAP_OPEN_ALERT_AFTER_S;

  return {
    episode: {
      ...current,
      last_reading_at: timestamp,
      low_count: 0,
      first_low_at: null,
      alerted: current.alerted || shouldAlert,
    },
    action: shouldAlert ? { type: 'create', start_time: current.start_time } : null,
  };
};

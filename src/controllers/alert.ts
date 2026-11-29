import { TAP_OPEN_ALERT_MESSAGE, TAP_OPEN_ALERT_TYPE } from '../constants.js';
import { detectOpenTap, type TapReading } from '../helpers/alert/detect-open-tap.js';
import pool from '../helpers/config/mysql-config.js';
import type { TapEpisode } from '../models/alert.js';

let tapEpisode: TapEpisode | null = null;

export const evaluateTapAlert = async (reading: TapReading) => {
  const { episode, action } = detectOpenTap(tapEpisode, reading);
  tapEpisode = episode;
  if (!action) return;

  try {
    if (action.type === 'create') {
      await pool.execute(
        'INSERT INTO alert (type, is_read, message, start_time, end_time) VALUES (?, ?, ?, ?, NULL)',
        [TAP_OPEN_ALERT_TYPE, 0, TAP_OPEN_ALERT_MESSAGE, action.start_time],
      );
    } else {
      await pool.execute('UPDATE alert SET end_time = ? WHERE type = ? AND end_time IS NULL', [
        action.end_time,
        TAP_OPEN_ALERT_TYPE,
      ]);
    }
  } catch (error) {
    // Sin alerta guardada: la siguiente lectura abierta del episodio reintenta
    if (action.type === 'create' && tapEpisode) tapEpisode.alerted = false;
    console.error('Error al escribir alerta de llave abierta:', error);
  }
};

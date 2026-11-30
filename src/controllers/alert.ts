import type { Request, Response } from 'express';

import { leakRule, openTapRule } from '../helpers/alert/alert-rules.js';
import { detectEpisode, type FlowReading } from '../helpers/alert/detect-episode.js';
import pool from '../helpers/config/mysql-config.js';
import type { AlertEpisode, AlertResponse, AlertRow, AlertRule } from '../models/alert.js';

// Cada regla lleva su propio estado de episodio
const trackers: { rule: AlertRule; episode: AlertEpisode | null }[] = [openTapRule, leakRule].map(
  (rule) => ({
    rule,
    episode: null,
  }),
);

const evaluateRule = async (tracker: (typeof trackers)[number], reading: FlowReading) => {
  const { rule } = tracker;

  try {
    const { episode, action } = detectEpisode(rule, tracker.episode, reading);
    tracker.episode = episode;
    if (!action) return;

    if (action.type === 'create') {
      try {
        await pool.execute(
          'INSERT INTO alert (type, is_read, message, start_time, end_time) VALUES (?, ?, ?, ?, NULL)',
          [rule.type, 0, rule.message, action.start_time],
        );
      } catch (error) {
        // Sin alerta guardada: la siguiente lectura en rango del episodio reintenta
        if (tracker.episode) tracker.episode.alerted = false;
        throw error;
      }
    } else {
      await pool.execute('UPDATE alert SET end_time = ? WHERE type = ? AND end_time IS NULL', [
        action.end_time,
        rule.type,
      ]);
    }
  } catch (error) {
    console.error(`Error al evaluar alerta ${rule.type}:`, error);
  }
};

export const evaluateAlerts = async (reading: FlowReading) => {
  for (const tracker of trackers) {
    await evaluateRule(tracker, reading);
  }
};

// Llamar antes de conectar MQTT: así la última lectura es anterior al reinicio
export const closeOrphanAlerts = async () => {
  for (const { rule } of trackers) {
    try {
      await pool.execute(
        'UPDATE alert SET end_time = (SELECT MAX(timestamp) FROM reading) WHERE type = ? AND end_time IS NULL',
        [rule.type],
      );
    } catch (error) {
      console.error(`Error al cerrar alertas huérfanas ${rule.type}:`, error);
    }
  }
};

const toBool = (value: 0 | 1): boolean => value === 1;

export const getAlerts = async (
  _req: Request,
  res: Response<AlertResponse[] | { error: string }>,
) => {
  try {
    const [rows] = await pool.execute<AlertRow[]>(
      'SELECT id, type, is_read, message, start_time, end_time FROM alert ORDER BY start_time DESC, id DESC',
    );

    res.json(rows.map((row) => ({ ...row, is_read: toBool(row.is_read) })));
  } catch (error) {
    console.error('Error al obtener las alertas:', error);
    res.status(500).json({ error: 'Error al obtener las alertas' });
  }
};

export const getUnseenAlerts = async (
  _req: Request,
  res: Response<AlertResponse[] | { error: string }>,
) => {
  try {
    const [rows] = await pool.execute<AlertRow[]>(
      'SELECT id, type, is_read, message, start_time, end_time FROM alert WHERE is_read = 0 ORDER BY start_time DESC, id DESC',
    );

    res.json(rows.map((row) => ({ ...row, is_read: toBool(row.is_read) })));
  } catch (error) {
    console.error('Error al obtener las alertas no vistas:', error);
    res.status(500).json({ error: 'Error al obtener las alertas no vistas' });
  }
};

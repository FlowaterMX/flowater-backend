import type { Request, Response } from 'express';
import type { ResultSetHeader } from 'mysql2';

import { leakRule, openTapRule } from '../helpers/alert/alert-rules.js';
import { detectEpisode, type FlowReading } from '../helpers/alert/detect-episode.js';
import { publishAlert } from '../helpers/alert/live-alerts.js';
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
      let insertId: number;
      try {
        const [result] = await pool.execute<ResultSetHeader>(
          'INSERT INTO alert (type, is_read, message, start_time, end_time) VALUES (?, ?, ?, ?, NULL)',
          [rule.type, 0, rule.message, action.start_time],
        );
        insertId = result.insertId;
      } catch (error) {
        // Sin alerta guardada: la siguiente lectura en rango del episodio reintenta
        if (tracker.episode) tracker.episode.alerted = false;
        throw error;
      }

      // Fuera del manejo del reintento: un fallo al publicar no debe poner alerted = false (duplicaría la alerta)
      try {
        publishAlert({
          id: insertId,
          type: rule.type,
          is_read: false,
          message: rule.message,
          start_time: action.start_time,
          end_time: null,
        });
      } catch (error) {
        console.error(`Error al publicar alerta ${rule.type}:`, error);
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

export const markAlertAsSeen = async (
  req: Request<{ id: string }>,
  res: Response<{ error: string }>,
) => {
  const { id } = req.params;

  // Validar que el id es un número entero positivo
  if (!/^[1-9]\d*$/.test(id)) {
    res.status(404).json({ error: 'Alerta no encontrada' });
    return;
  }

  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'UPDATE alert SET is_read = 1 WHERE id = ?',
      [id],
    );

    // FOUND_ROWS: cuenta filas encontradas, así una alerta ya vista da 1
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Alerta no encontrada' });
      return;
    }

    res.status(204).end();
  } catch (error) {
    console.error('Error al marcar la alerta como vista:', error);
    res.status(500).json({ error: 'Error al marcar la alerta como vista' });
  }
};

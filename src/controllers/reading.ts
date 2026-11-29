import pool from '../helpers/config/mysql-config.js';
import type { NewReading } from '../models/reading.js';
import { evaluateTapAlert } from './alert.js';

export const saveReading = async ({ light_flow, medium_flow, water_distance }: NewReading) => {
  const timestamp = new Date(); // momento de recepción del mensaje
  try {
    await pool.execute(
      'INSERT INTO reading (timestamp, light_flow, medium_flow, water_distance) VALUES (?, ?, ?, ?)',
      [timestamp, light_flow, medium_flow, water_distance],
    );
  } catch (error) {
    console.error('Error al guardar lectura:', error);
    return;
  }
  await evaluateTapAlert({ timestamp, light_flow, medium_flow });
};

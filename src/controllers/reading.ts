import pool from '../helpers/config/mysql-config.js';
import type { NewReading } from '../models/reading.js';

export const saveReading = async ({ light_flow, medium_flow, water_distance }: NewReading) => {
  try {
    await pool.execute(
      'INSERT INTO reading (timestamp, light_flow, medium_flow, water_distance) VALUES (?, ?, ?, ?)',
      [new Date(), light_flow, medium_flow, water_distance],
    );
  } catch (error) {
    console.error('Error al guardar lectura:', error);
  }
};

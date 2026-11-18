import pool from '../helpers/mysql-config.js';

export interface Reading {
  light_flow: number;
  medium_flow: number;
  water_distance: number;
}

export const saveReading = async ({ light_flow, medium_flow, water_distance }: Reading) => {
  try {
    await pool.execute(
      'INSERT INTO reading (timestamp, light_flow, medium_flow, water_distance) VALUES (?, ?, ?, ?)',
      [new Date(), light_flow, medium_flow, water_distance],
    );
  } catch (error) {
    console.error('Error al guardar lectura:', error);
  }
};

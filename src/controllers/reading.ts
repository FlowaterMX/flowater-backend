import pool from '../helpers/config/mysql-config.js';
import { publishLiveFlow } from '../helpers/config/websocket-server.js';
import type { NewReading } from '../models/reading.js';
import { evaluateAlerts } from './alert.js';

let readingQueue: Promise<void> = Promise.resolve();

const processReading = async (
  { light_flow, medium_flow, water_distance }: NewReading,
  timestamp: Date,
) => {
  try {
    await pool.execute(
      'INSERT INTO reading (timestamp, light_flow, medium_flow, water_distance) VALUES (?, ?, ?, ?)',
      [timestamp, light_flow, medium_flow, water_distance],
    );
  } catch (error) {
    console.error('Error al guardar lectura:', error);
    return;
  }
  await evaluateAlerts({ timestamp, light_flow, medium_flow });
};

export const saveReading = (reading: NewReading) => {
  const timestamp = new Date(); // momento de recepción, antes de encolar
  try {
    publishLiveFlow(reading, timestamp); // sin esperar a la BD
  } catch (error) {
    console.error('Error al publicar flujo en vivo:', error);
  }
  // El catch evita que un error rompa la cadena para las lecturas siguientes
  readingQueue = readingQueue
    .then(() => processReading(reading, timestamp))
    .catch((error) => console.error('Error al procesar lectura:', error));
  return readingQueue;
};

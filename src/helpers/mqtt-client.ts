import mqtt from 'mqtt';
import { saveReading, type Reading } from '../controllers/reading.js';

const TOPIC_TO_COLUMN: Record<string, keyof Reading> = {
  LIGHT_FLOW: 'light_flow',
  MEDIUM_FLOW: 'medium_flow',
  WATER_DISTANCE: 'water_distance',
};

const BUFFER_TIMEOUT_MS = 5000;

let buffer: Partial<Reading> = {};
let startedAt = 0;

export const startMqtt = () => {
  const client = mqtt.connect(process.env.MQTT_URL!, {
    username: process.env.MQTT_USER,
    password: process.env.MQTT_PASSWORD,
    reconnectPeriod: 5000,
    clientId: `flowater-backend-${Math.random().toString(16).slice(2, 10)}`,
  });

  client.on('connect', () => {
    console.log('MQTT conectado');
    client.subscribe(Object.keys(TOPIC_TO_COLUMN), { qos: 1 }, (err) => {
      if (err) console.error('Error al suscribirse:', err);
    });
  });

  client.on('message', (topic, payload) => {
    const column = TOPIC_TO_COLUMN[topic];
    const value = Number(payload.toString());

    if (!column || Number.isNaN(value)) {
      console.warn(`Mensaje ignorado en ${topic}: ${payload.toString()}`);
      return;
    }

    const now = Date.now();
    if (Object.keys(buffer).length > 0 && now - startedAt > BUFFER_TIMEOUT_MS) {
      console.warn('Lectura incompleta descartada:', buffer);
      buffer = {};
    }
    if (Object.keys(buffer).length === 0) startedAt = now;

    buffer[column] = value;

    if (
      buffer.light_flow !== undefined &&
      buffer.medium_flow !== undefined &&
      buffer.water_distance !== undefined
    ) {
      const reading = buffer as Reading;
      buffer = {};
      void saveReading(reading);
    }
  });

  client.on('error', (err) => console.error('MQTT error:', err));
  client.on('reconnect', () => console.log('MQTT reconectando...'));
  client.on('offline', () => console.warn('MQTT offline'));
};

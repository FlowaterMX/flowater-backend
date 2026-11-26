import mqtt from 'mqtt';
import { saveReading } from '../../controllers/reading.js';
import type { NewReading } from '../../models/reading.js';

const TELEMETRY_TOPIC = 'telemetria';

export const startMqtt = () => {
  const client = mqtt.connect(process.env.MQTT_URL!, {
    username: process.env.MQTT_USER,
    password: process.env.MQTT_PASSWORD,
    reconnectPeriod: 5000,
    clientId: `flowater-backend-${Math.random().toString(16).slice(2, 10)}`,
  });

  client.on('connect', () => {
    console.log('MQTT conectado');
    client.subscribe(TELEMETRY_TOPIC, { qos: 1 }, (err) => {
      if (err) console.error('Error al suscribirse:', err);
    });
  });

  client.on('message', (topic, payload) => {
    if (topic !== TELEMETRY_TOPIC) return;

    let data: Record<string, unknown>;
    try {
      data = JSON.parse(payload.toString());
    } catch {
      console.warn(`JSON inválido en ${topic}: ${payload.toString()}`);
      return;
    }

    const reading: NewReading = {
      light_flow: Number(data.LIGHT_FLOW),
      medium_flow: Number(data.MEDIUM_FLOW),
      water_distance: Number(data.WATER_DISTANCE),
    };

    if (
      data.LIGHT_FLOW == null ||
      data.MEDIUM_FLOW == null ||
      data.WATER_DISTANCE == null ||
      !Object.values(reading).every(Number.isFinite)
    ) {
      console.warn(`Lectura inválida en ${topic}: ${payload.toString()}`);
      return;
    }

    void saveReading(reading);
  });

  client.on('error', (err) => console.error('MQTT error:', err));
  client.on('reconnect', () => console.log('MQTT reconectando...'));
  client.on('offline', () => console.warn('MQTT offline'));
};

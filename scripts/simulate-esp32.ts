import mqtt from 'mqtt';
import {
  LEAK_ALERT_AFTER_S,
  LEAK_MAX_L_MIN,
  LEAK_MIN_L_MIN,
  MAX_DELTA_S,
  TAP_OPEN_ALERT_AFTER_S,
  TAP_OPEN_MIN_L_MIN,
} from '../src/constants.js';

const TELEMETRY_TOPIC = 'telemetria';
const INTERVAL_MS = Number(process.env.INTERVAL_MS ?? 5000);
const openTap = process.argv.includes('--open-tap');
const leak = process.argv.includes('--leak');
const spamAlerts = process.argv.includes('--spam-alerts');

if ([openTap, leak, spamAlerts].filter(Boolean).length > 1) {
  console.error('--open-tap, --leak y --spam-alerts son mutuamente excluyentes');
  process.exit(1);
}

if (spamAlerts && INTERVAL_MS > MAX_DELTA_S * 1000) {
  console.error(`--spam-alerts requiere INTERVAL_MS <= ${MAX_DELTA_S * 1000}`);
  process.exit(1);
}

type Mode = 'open' | 'leak' | 'closed';

const random = (min: number, max: number) => min + Math.random() * (max - min);
const round = (value: number) => Math.round(value * 100) / 100;

let waterDistance = 50;

// Cada fase dura lo justo para disparar su alerta; +1 lectura de margen por jitter de red
const SPAM_PHASE_READINGS =
  Math.ceil((Math.max(TAP_OPEN_ALERT_AFTER_S, LEAK_ALERT_AFTER_S) * 1000) / INTERVAL_MS) + 1;
let spamMode: 'open' | 'leak' = 'open';
let spamCount = 0;

// Los rangos son disjuntos: cada fase cierra el episodio anterior y permite una alerta nueva
const nextSpamMode = (): Mode => {
  if (spamCount === SPAM_PHASE_READINGS) {
    spamMode = spamMode === 'open' ? 'leak' : 'open';
    spamCount = 0;
  }
  spamCount++;
  return spamMode;
};

const pickMode = (): Mode => {
  if (spamAlerts) return nextSpamMode();
  if (openTap) return 'open';
  if (leak) return 'leak';
  return Math.random() < 0.3 ? 'open' : 'closed';
};

const generateFlows = (mode: Mode) => {
  switch (mode) {
    case 'open':
      return {
        LIGHT_FLOW: random(TAP_OPEN_MIN_L_MIN, 8),
        MEDIUM_FLOW: random(TAP_OPEN_MIN_L_MIN, 15),
      };
    case 'leak':
      // medium < 1 → el flujo efectivo es LIGHT_FLOW; margen para que el redondeo no llegue a LEAK_MAX
      return {
        LIGHT_FLOW: random(LEAK_MIN_L_MIN, LEAK_MAX_L_MIN - 0.1),
        MEDIUM_FLOW: random(0, 0.5),
      };
    case 'closed':
      return {
        LIGHT_FLOW: random(0, LEAK_MIN_L_MIN - 0.05),
        MEDIUM_FLOW: random(0, LEAK_MIN_L_MIN - 0.05),
      };
  }
};

const generateReading = () => {
  const { LIGHT_FLOW, MEDIUM_FLOW } = generateFlows(pickMode());
  waterDistance = Math.min(100, Math.max(10, waterDistance + random(-2, 2)));

  return {
    LIGHT_FLOW: round(LIGHT_FLOW),
    MEDIUM_FLOW: round(MEDIUM_FLOW),
    WATER_DISTANCE: round(waterDistance),
  };
};

const client = mqtt.connect(process.env.MQTT_URL!, {
  username: process.env.MQTT_USER,
  password: process.env.MQTT_PASSWORD,
  reconnectPeriod: 5000,
  clientId: `esp32-sim-${Math.random().toString(16).slice(2, 10)}`,
});

const publishReading = () => {
  if (!client.connected) return;

  const payload = JSON.stringify(generateReading());
  client.publish(TELEMETRY_TOPIC, payload, { qos: 1 }, (err) => {
    if (err) console.error('Error al publicar:', err);
    else console.log(`${TELEMETRY_TOPIC} ← ${payload}`);
  });
};

client.on('connect', () => {
  console.log(
    `MQTT conectado. Publicando cada ${INTERVAL_MS} ms${openTap ? ' (llave abierta)' : leak ? ' (fuga)' : spamAlerts ? ' (spam de alertas)' : ''}`,
  );
  publishReading();
});

client.on('error', (err) => console.error('MQTT error:', err));

const timer = setInterval(publishReading, INTERVAL_MS);

process.on('SIGINT', () => {
  clearInterval(timer);
  client.end();
});

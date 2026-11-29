export const MEDIUM_FLOW_MIN_L_MIN = 1; // mínimo fiable del YF-S201
export const MAX_DELTA_S = 7; // sobre este Δt el intervalo se descarta
export const FLOW_BUCKET_MINUTES = 5;
export const FLOW_BUCKET_COUNT = 12;

// Constantes de alertas de llave abierta
export const TAP_OPEN_MIN_L_MIN = 1.5;
export const TAP_OPEN_ALERT_AFTER_S = 30;
export const TAP_CLOSE_LOW_READINGS = 3;
export const TAP_OPEN_ALERT_TYPE = 'LLAVE_ABIERTA';
export const TAP_OPEN_ALERT_MESSAGE = 'Llave abierta detectada';

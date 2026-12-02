import { createWebSocketChannel } from '../config/websocket-server.js';
import type { AlertResponse } from '../../models/alert.js';

export const liveAlertsChannel = createWebSocketChannel<AlertResponse>('/alerts/live');

export const publishAlert = (alert: AlertResponse) => {
  liveAlertsChannel.broadcast(alert);
};

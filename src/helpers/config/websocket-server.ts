import type { Server } from 'node:http';
import { WebSocketServer } from 'ws';
import type { LiveFlowMessage } from '../../models/flow.js';

const LIVE_FLOW_PATH = '/flow/live';

const currentState: LiveFlowMessage = { flow: null, timestamp: null };

export const startWebSocketServer = (server: Server) => {
  const wss = new WebSocketServer({ server, path: LIVE_FLOW_PATH });

  wss.on('connection', (socket) => {
    // Sin este listener, un error del socket tumbaría el proceso
    socket.on('error', (error) => console.error('Error en cliente WebSocket:', error));
    socket.send(JSON.stringify(currentState));
  });

  // ws reemite aquí los errores del servidor HTTP
  wss.on('error', (error) => console.error('Error en servidor WebSocket:', error));
};

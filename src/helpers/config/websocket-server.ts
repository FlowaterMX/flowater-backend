import type { Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { LIVE_FLOW_STALE_AFTER_MS } from '../../constants.js';
import { getEffectiveFlow } from '../flow/get-effective-flow.js';
import type { LiveFlowMessage } from '../../models/flow.js';
import type { NewReading } from '../../models/reading.js';

export interface WebSocketChannel<T> {
  path: string;
  wss: WebSocketServer; // creado con noServer: true
  broadcast: (message: T) => void; // solo a clientes abiertos de este canal
}

export const createWebSocketChannel = <T>(
  path: string,
  onConnect?: (socket: WebSocket) => void,
): WebSocketChannel<T> => {
  const channelWss = new WebSocketServer({ noServer: true });

  channelWss.on('connection', (socket) => {
    // Sin este listener, un error del socket tumbaría el proceso
    socket.on('error', (error) => console.error(`Error en cliente WebSocket (${path}):`, error));
    onConnect?.(socket);
  });

  channelWss.on('error', (error) => console.error(`Error en servidor WebSocket (${path}):`, error));

  const channelBroadcast = (message: T) => {
    const data = JSON.stringify(message);
    channelWss.clients.forEach((socket) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(data);
    });
  };

  return { path, wss: channelWss, broadcast: channelBroadcast };
};

const LIVE_FLOW_PATH = '/flow/live';

let currentState: LiveFlowMessage = { flow: null, timestamp: null };
let wss: WebSocketServer | undefined;
let staleTimer: NodeJS.Timeout | undefined;

const broadcast = (message: LiveFlowMessage) => {
  const data = JSON.stringify(message);
  wss?.clients.forEach((socket) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(data);
  });
};

export const publishLiveFlow = (reading: NewReading, timestamp: Date) => {
  currentState = { flow: getEffectiveFlow(reading), timestamp };

  // setTimeout y no setInterval: un solo aviso por silencio
  clearTimeout(staleTimer);
  staleTimer = setTimeout(() => {
    currentState = { flow: null, timestamp };
    broadcast(currentState);
  }, LIVE_FLOW_STALE_AFTER_MS);

  broadcast(currentState);
};

export const startWebSocketServer = (server: Server) => {
  wss = new WebSocketServer({ server, path: LIVE_FLOW_PATH });

  wss.on('connection', (socket) => {
    // Sin este listener, un error del socket tumbaría el proceso
    socket.on('error', (error) => console.error('Error en cliente WebSocket:', error));
    socket.send(JSON.stringify(currentState));
  });

  // ws reemite aquí los errores del servidor HTTP
  wss.on('error', (error) => console.error('Error en servidor WebSocket:', error));
};

import type { Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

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

export const startWebSocketServer = (server: Server, channels: WebSocketChannel<never>[]) => {
  server.on('upgrade', (request, socket, head) => {
    const channel = channels.find((c) => c.path === request.url);
    if (!channel) return socket.destroy();
    channel.wss.handleUpgrade(request, socket, head, (ws) =>
      channel.wss.emit('connection', ws, request),
    );
  });
};

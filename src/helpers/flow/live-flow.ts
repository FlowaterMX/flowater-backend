import { LIVE_FLOW_STALE_AFTER_MS } from '../../constants.js';
import { createWebSocketChannel } from '../config/websocket-server.js';
import { getEffectiveFlow } from './get-effective-flow.js';
import type { LiveFlowMessage } from '../../models/flow.js';
import type { NewReading } from '../../models/reading.js';

let currentState: LiveFlowMessage = { flow: null, timestamp: null };
let staleTimer: NodeJS.Timeout | undefined;

export const liveFlowChannel = createWebSocketChannel<LiveFlowMessage>('/flow/live', (socket) => {
  socket.send(JSON.stringify(currentState));
});

export const publishLiveFlow = (reading: NewReading, timestamp: Date) => {
  currentState = { flow: getEffectiveFlow(reading), timestamp };

  // setTimeout y no setInterval: un solo aviso por silencio
  clearTimeout(staleTimer);
  staleTimer = setTimeout(() => {
    currentState = { flow: null, timestamp };
    liveFlowChannel.broadcast(currentState);
  }, LIVE_FLOW_STALE_AFTER_MS);

  liveFlowChannel.broadcast(currentState);
};

import express from 'express';
import swaggerUi from 'swagger-ui-express';
import cors from 'cors';
import { swaggerSpec } from './docs/swagger.js';
import alertRoutes from './routes/alerts.js';
import consumptionRoutes from './routes/consumption.js';
import flowRoutes from './routes/flow.js';
import { startMqtt } from './helpers/config/mqtt-client.js';
import { startWebSocketServer } from './helpers/config/websocket-server.js';
import { liveFlowChannel } from './helpers/flow/live-flow.js';
import { liveAlertsChannel } from './helpers/alert/live-alerts.js';
import { closeOrphanAlerts } from './controllers/alert.js';

const app = express();

app.use(express.json());
app.use(cors());

if (process.env.NODE_ENV !== 'production') {
  app.get('/docs.json', (_req, res) => {
    res.json(swaggerSpec);
  });
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

app.use('/alerts', alertRoutes);
app.use('/flow', flowRoutes);
app.use('/consumption', consumptionRoutes);

await closeOrphanAlerts();
startMqtt();

const server = app.listen(3000, () => {
  console.log('Servidor iniciado en el puerto 3000');
});

startWebSocketServer(server, [liveFlowChannel, liveAlertsChannel]);
